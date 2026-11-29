# 一键发布：改版本 → 同步 web 到 assets → 构建 release APK → 校验签名 → 输出到 dist → 打 tag
#
# 用法：
#   .\tools\release.ps1 -Version 1.0.1
#   .\tools\release.ps1 -Version 1.0.1 -Push        # 顺带推送分支和 tag
#
# 前置：android\keystore.properties 存在（含签名口令），否则会退回 debug 签名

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

# ---------- 1. 改版本 ----------
$gradleFile = Join-Path $root 'android\app\build.gradle'
$content = Get-Content $gradleFile -Raw
$oldCode = [int]([regex]::Match($content, 'versionCode (\d+)').Groups[1].Value)
$newCode = $oldCode + 1
$content = [regex]::Replace($content, 'versionCode \d+', "versionCode $newCode")
$content = [regex]::Replace($content, "versionName '[\d.]+'", "versionName '$Version'")
Set-Content $gradleFile $content -NoNewline -Encoding utf8
Write-Host "版本：$Version（versionCode $newCode）" -ForegroundColor Cyan

# ---------- 2. 同步网页资源 ----------
Copy-Item (Join-Path $root 'web\*') (Join-Path $root 'android\app\src\main\assets') -Force
Write-Host "web -> assets 同步完成" -ForegroundColor Cyan

# ---------- 3. 构建 ----------
if (-not $SkipBuild) {
    if (-not $env:JAVA_HOME) {
        $jbr = 'C:\Program Files\Android\Android Studio\jbr'
        if (Test-Path $jbr) { $env:JAVA_HOME = $jbr }
    }
    if (-not $env:ANDROID_SDK_ROOT) {
        $env:ANDROID_SDK_ROOT = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    }
    Write-Host "开始构建 release..." -ForegroundColor Cyan
    & (Join-Path $root 'android\gradlew.bat') -p (Join-Path $root 'android') assembleRelease --console=plain
    if ($LASTEXITCODE -ne 0) { throw '构建失败' }
}

$apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) { throw "找不到构建产物：$apk" }

# ---------- 4. 校验签名 ----------
$buildTools = Get-ChildItem (Join-Path $env:ANDROID_SDK_ROOT 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [version]($_.Name -replace '[^\d.]', '') } -Descending | Select-Object -First 1
if ($buildTools) {
    $apksigner = Join-Path $buildTools.FullName 'apksigner.bat'
    if (Test-Path $apksigner) {
        Write-Host "签名信息：" -ForegroundColor Cyan
        & $apksigner verify --print-certs $apk | Select-String 'DN|SHA-256'
    }
}

# ---------- 5. 输出 ----------
New-Item -ItemType Directory -Path (Join-Path $root 'dist') -Force | Out-Null
$target = Join-Path $root "dist\ImageStudio-$Version.apk"
Copy-Item $apk $target -Force
Write-Host "产物：$target（$([math]::Round((Get-Item $target).Length / 1KB)) KB）" -ForegroundColor Green

# ---------- 6. git ----------
& git add -A
& git commit -m "release: v$Version"
& git tag "v$Version"
Write-Host "已提交并打标签 v$Version" -ForegroundColor Cyan

if ($Push) {
    & git push origin main
    & git push origin "v$Version"
    Write-Host "已推送" -ForegroundColor Green
} else {
    Write-Host "如需推送：git push origin main --tags" -ForegroundColor Yellow
}
