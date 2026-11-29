# Image Studio 发布脚本
#
#   .\tools\release.ps1 -Version 1.0.4            # 构建 + 提交 + 打 tag
#   .\tools\release.ps1 -Version 1.0.4 -Push      # 顺带推送分支和 tag
#
# 做六件事：
#   1. versionCode +1，versionName 写成 -Version
#   2. web/app.js 里的 APP_VERSION 同步
#   3. web/* 同步到 android/app/src/main/assets/
#   4. 用 gradlew 构建 release（需要 android/keystore.properties）
#   5. apksigner 验签并打印指纹，产物拷到 dist/
#   6. git commit + tag

param(
    [Parameter(Mandatory = $true)][string]$Version,
    [switch]$Push,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    throw "版本号格式不对，应为 1.2.3 这样的三段式"
}

# ---------- 1. 版本号 ----------
$gradleFile = Join-Path $root 'android\app\build.gradle'
$gradle = Get-Content $gradleFile -Raw
$oldCode = [int]([regex]::Match($gradle, 'versionCode (\d+)').Groups[1].Value)
$currentName = [regex]::Match($gradle, "versionName '([\d.]+)'").Groups[1].Value

if ($currentName -eq $Version) {
    # 重复执行同一个版本时不重复加 versionCode
    $newCode = $oldCode
    Write-Host "版本已是 $Version，versionCode 保持 $newCode" -ForegroundColor Yellow
} else {
    $newCode = $oldCode + 1
    $gradle = [regex]::Replace($gradle, 'versionCode \d+', "versionCode $newCode")
    $gradle = [regex]::Replace($gradle, "versionName '[\d.]+'", "versionName '$Version'")
    Set-Content $gradleFile $gradle -NoNewline -Encoding utf8
    Write-Host "版本：$Version（versionCode $newCode）" -ForegroundColor Cyan
}

$appJsFile = Join-Path $root 'web\app.js'
$appJs = Get-Content $appJsFile -Raw
$appJs = [regex]::Replace($appJs, "const APP_VERSION = '[\d.]+';", "const APP_VERSION = '$Version';")
Set-Content $appJsFile $appJs -NoNewline -Encoding utf8

Write-Host "版本：$Version（versionCode $newCode）" -ForegroundColor Cyan

# ---------- 2. 同步网页资源 ----------
$webAssets = @('index.html', 'app.js', 'styles.css', 'caps.js', 'manifest.json',
    'icon.png', 'icon-192.png', 'icon-512.png',
    'icon-night-192.png', 'icon-night-256.png', 'icon-night-512.png')
foreach ($name in $webAssets) {
    $src = Join-Path $root "web\$name"
    if (Test-Path $src) { Copy-Item $src (Join-Path $root 'android\app\src\main\assets') -Force }
}
Write-Host "web -> assets 同步完成（$($webAssets.Count) 个文件）" -ForegroundColor Cyan

# ---------- 3. 构建 ----------
$apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'

if (-not $SkipBuild) {
    # JAVA_HOME 可能指向不存在的旧路径，存在可用 java 才沿用
    $javaOk = $env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))
    if (-not $javaOk) {
        $jbr = 'C:\Program Files\Android\Android Studio\jbr'
        if (Test-Path (Join-Path $jbr 'bin\java.exe')) {
            $env:JAVA_HOME = $jbr
        } else {
            throw "找不到可用的 JDK，请先设置 JAVA_HOME（当前值：$env:JAVA_HOME）"
        }
    }
    if (-not $env:ANDROID_SDK_ROOT -or -not (Test-Path $env:ANDROID_SDK_ROOT)) {
        $env:ANDROID_SDK_ROOT = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    }

    Write-Host "构建 release..." -ForegroundColor Cyan
    & (Join-Path $root 'android\gradlew.bat') -p (Join-Path $root 'android') assembleRelease --console=plain
    if ($LASTEXITCODE -ne 0) { throw '构建失败' }
}

if (-not (Test-Path $apk)) { throw "找不到构建产物：$apk" }

# ---------- 4. 验签 ----------
$buildTools = Get-ChildItem (Join-Path $env:ANDROID_SDK_ROOT 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [version]($_.Name -replace '[^\d.]', '') } -Descending | Select-Object -First 1
$apksigner = if ($buildTools) { Join-Path $buildTools.FullName 'apksigner.bat' } else { $null }

if ($apksigner -and (Test-Path $apksigner)) {
    Write-Host "验签：" -ForegroundColor Cyan
    & $apksigner verify --print-certs $apk | Select-String 'DN|SHA-256'
} else {
    Write-Warning '没找到 apksigner，跳过验签'
}

# ---------- 5. 产物 ----------
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$target = Join-Path $dist "ImageStudio-$Version.apk"
Copy-Item $apk $target -Force
Write-Host "产物：$target（$([math]::Round((Get-Item $target).Length / 1KB)) KB）" -ForegroundColor Green

# ---------- 6. git ----------
& git add -A
if ((& git status --porcelain)) {
    & git commit -m "release: v$Version"
} else {
    Write-Host '没有文件变更，跳过提交'
}
& git tag -f "v$Version"
Write-Host "已打标签 v$Version" -ForegroundColor Cyan

if ($Push) {
    & git push origin main
    & git push origin "v$Version" --force
    Write-Host '已推送' -ForegroundColor Green
} else {
    Write-Host '如需推送：git push origin main --tags --force' -ForegroundColor Yellow
}
