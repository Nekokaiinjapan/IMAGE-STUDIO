# Image Studio GitHub 发布脚本
#
# 用法：
#   .\tools\release.ps1 -Version 1.0.5                       # 改版本 + 同步 + 构建验签 + git commit/tag
#   .\tools\release.ps1 -Version 1.0.5 -Push                 # 顺带推送分支和 tag 到 GitHub
#   .\tools\release.ps1 -Version 1.0.5 -GhRelease            # 一键推送并创建/更新 GitHub Release（自动上传 APK）
#   .\tools\release.ps1 -Version 1.0.5 -GhRelease -Notes "修复图片编辑问题"
#   .\tools\release.ps1 -Version 1.0.5 -SkipBuild -GhRelease # 已打好包，直接提交、推送并发 GitHub Release
#   .\tools\release.ps1 -Version 1.0.5 -SkipGit              # 仅本地升版本、同步资源并打包验签
#
# 流程：
#   1. 同步 android/app/build.gradle（同版本不重复自增 versionCode）与 web/app.js APP_VERSION
#   2. 同步 web/* 静态资源到 android/app/src/main/assets/
#   3. gradlew assembleRelease 构建 release APK（有 android/keystore.properties 用正式签名）
#   4. apksigner 验签并打印证书指纹，归档到 dist/ImageStudio-<Version>.apk
#   5. git commit + tag（-SkipGit 可跳过）
#   6. 推送分支与 tag 到 GitHub，并可选通过 gh CLI 创建/更新 GitHub Release 上传 APK

param(
    [Parameter(Mandatory = $true)][string]$Version,
    [switch]$Push,
    [switch]$GhRelease,
    [string]$Notes = '',
    [switch]$Draft,
    [switch]$SkipBuild,
    [switch]$SkipGit
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    throw "版本号格式不对，应为 1.2.3 这样的三段式"
}

$tag = "v$Version"
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

# ---------- 1. 版本号 ----------
$gradleFile = Join-Path $root 'android\app\build.gradle'
$gradle = Get-Content $gradleFile -Raw -Encoding utf8
$oldCode = [int]([regex]::Match($gradle, 'versionCode (\d+)').Groups[1].Value)
$currentName = [regex]::Match($gradle, "versionName '([\d.]+)'").Groups[1].Value

if ($currentName -eq $Version) {
    $newCode = $oldCode
    Write-Host "版本已是 $Version，versionCode 保持 $newCode" -ForegroundColor Yellow
} else {
    $newCode = $oldCode + 1
    $gradle = [regex]::Replace($gradle, 'versionCode \d+', "versionCode $newCode")
    $gradle = [regex]::Replace($gradle, "versionName '[\d.]+'", "versionName '$Version'")
    [System.IO.File]::WriteAllText($gradleFile, $gradle, $utf8NoBom)
    Write-Host "版本：$Version（versionCode $newCode）" -ForegroundColor Cyan
}

$appJsFile = Join-Path $root 'web\app.js'
$appJs = Get-Content $appJsFile -Raw -Encoding utf8
$appJsUpdated = [regex]::Replace($appJs, "const APP_VERSION = '[\d.]+';", "const APP_VERSION = '$Version';")
if ($appJsUpdated -ne $appJs) {
    [System.IO.File]::WriteAllText($appJsFile, $appJsUpdated, $utf8NoBom)
}

# ---------- 2. 同步网页资源 ----------
$webAssets = @('index.html', 'app.js', 'prompt-ai.js', 'styles.css', 'caps.js', 'manifest.json',
    'icon.png', 'icon-192.png', 'icon-512.png',
    'icon-night-192.png', 'icon-night-256.png', 'icon-night-512.png')
foreach ($name in $webAssets) {
    $src = Join-Path $root "web\$name"
    if (Test-Path $src) { Copy-Item $src (Join-Path $root 'android\app\src\main\assets') -Force }
}
Write-Host "web -> assets 同步完成（$($webAssets.Count) 个文件）" -ForegroundColor Cyan

# ---------- 3. 环境检查 & 构建 ----------
function Get-JavaMajorVersion {
    param([string]$HomeDir)
    if (-not $HomeDir) { return 0 }
    $javaExe = [System.IO.Path]::Combine($HomeDir, 'bin', 'java.exe')
    if (-not [System.IO.File]::Exists($javaExe)) { return 0 }
    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $verOut = (& $javaExe -version 2>&1) -join "`n"
    } finally {
        $ErrorActionPreference = $prevEap
    }
    $m = [regex]::Match($verOut, 'version "(\d+)(?:\.(\d+))?')
    if (-not $m.Success) { return 0 }
    $first = [int]$m.Groups[1].Value
    if ($first -eq 1 -and $m.Groups[2].Success) { return [int]$m.Groups[2].Value }
    return $first
}

$javaMajor = Get-JavaMajorVersion $env:JAVA_HOME
if ($javaMajor -lt 11) {
    $jbr = 'C:\Program Files\Android\Android Studio\jbr'
    if ((Get-JavaMajorVersion $jbr) -ge 11) {
        if ($env:JAVA_HOME) {
            $reason = if ($javaMajor -gt 0) { "JDK $javaMajor（需要 11+）" } else { '不可用或低于 JDK 11' }
            Write-Host "当前 JAVA_HOME $reason，已自动切换至 Android Studio JBR" -ForegroundColor Yellow
        }
        $env:JAVA_HOME = $jbr
    } elseif (-not $SkipBuild) {
        throw "找不到可用的 JDK 11+，请先设置 JAVA_HOME（当前值：$env:JAVA_HOME）"
    }
}
if (-not $env:ANDROID_SDK_ROOT -or -not [System.IO.Directory]::Exists($env:ANDROID_SDK_ROOT)) {
    $env:ANDROID_SDK_ROOT = [System.IO.Path]::Combine($env:LOCALAPPDATA, 'Android', 'Sdk')
}

$apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'

if (-not $SkipBuild) {
    Write-Host "构建 release..." -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & (Join-Path $root 'android\gradlew.bat') -p (Join-Path $root 'android') assembleRelease --console=plain
        $buildExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($buildExit -ne 0) { throw '构建失败' }
}

if (-not (Test-Path $apk)) { throw "找不到构建产物：$apk" }

# ---------- 4. 验签 ----------
$buildTools = Get-ChildItem (Join-Path $env:ANDROID_SDK_ROOT 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [version]($_.Name -replace '[^\d.]', '') } -Descending | Select-Object -First 1
$apksigner = if ($buildTools) { Join-Path $buildTools.FullName 'apksigner.bat' } else { $null }

if ($apksigner -and (Test-Path $apksigner)) {
    Write-Host "验签：" -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $verifyOut = & $apksigner verify --print-certs $apk 2>&1
        $verifyExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($verifyExit -ne 0) { throw "APK 验签失败：$verifyOut" }
    $verifyOut | Select-String 'DN|SHA-256'
} else {
    Write-Warning '没找到 apksigner，跳过验签'
}

# ---------- 5. 归档产物 ----------
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$target = Join-Path $dist "ImageStudio-$Version.apk"
Copy-Item $apk $target -Force
Write-Host "产物：$target（$([math]::Round((Get-Item $target).Length / 1KB)) KB）" -ForegroundColor Green

if ($SkipGit) {
    Write-Host "已跳过 git 提交与发布。后续一键发布到 GitHub：" -ForegroundColor Yellow
    Write-Host "  .\tools\release.ps1 -Version $Version -SkipBuild -GhRelease" -ForegroundColor Yellow
    return
}

# ---------- 6. git commit & tag ----------
$branch = (& git branch --show-current).Trim()
if (-not $branch) { $branch = 'main' }

& git add -A
if ((& git status --porcelain)) {
    & git commit -m "release: $tag"
    if ($LASTEXITCODE -ne 0) { throw 'git commit 失败' }
    Write-Host "已提交：release: $tag" -ForegroundColor Cyan
} else {
    Write-Host '没有文件变更，跳过提交' -ForegroundColor Yellow
}

& git tag -f $tag
if ($LASTEXITCODE -ne 0) { throw "打标签 $tag 失败" }
Write-Host "已打标签 $tag" -ForegroundColor Cyan

# ---------- 7. 推送 & GitHub Release ----------
$needPush = $Push -or $GhRelease
if ($needPush) {
    Write-Host "推送分支 $branch 和标签 $tag 到 GitHub..." -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & git push origin $branch
        $pushBranchExit = $LASTEXITCODE
        if ($pushBranchExit -eq 0) {
            & git push origin $tag --force
            $pushTagExit = $LASTEXITCODE
        }
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($pushBranchExit -ne 0) { throw "推送分支 $branch 失败" }
    if ($pushTagExit -ne 0) { throw "推送标签 $tag 失败" }
    Write-Host '已推送到 GitHub' -ForegroundColor Green
} else {
    Write-Host "如需推送并发布 GitHub Release：" -ForegroundColor Yellow
    Write-Host "  .\tools\release.ps1 -Version $Version -SkipBuild -GhRelease" -ForegroundColor Yellow
}

if ($GhRelease) {
    $gh = Get-Command gh -ErrorAction SilentlyContinue
    if (-not $gh) {
        throw '未找到 GitHub CLI (gh)，请先安装并执行 gh auth login'
    }
    Write-Host "发布 GitHub Release $tag ..." -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & gh release view $tag 2>&1 | Out-Null
        $releaseExists = ($LASTEXITCODE -eq 0)
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($releaseExists) {
        Write-Host "Release $tag 已存在，覆盖上传 APK..." -ForegroundColor Yellow
        $prevEap = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            & gh release upload $tag $target --clobber
            $uploadExit = $LASTEXITCODE
            $editExit = 0
            if ($uploadExit -eq 0 -and $Notes) {
                & gh release edit $tag --notes $Notes
                $editExit = $LASTEXITCODE
            }
        } finally {
            $ErrorActionPreference = $prevEap
        }
        if ($uploadExit -ne 0) { throw 'gh release upload 失败' }
        if ($editExit -ne 0) { throw 'gh release edit 失败' }
    } else {
        $ghArgs = @('release', 'create', $tag, $target, '--title', "Image Studio $tag")
        if ($Notes) {
            $ghArgs += @('--notes', $Notes)
        } else {
            $ghArgs += '--generate-notes'
        }
        if ($Draft) { $ghArgs += '--draft' }
        $prevEap = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            & gh @ghArgs
            $createExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevEap
        }
        if ($createExit -ne 0) { throw 'gh release create 失败' }
    }
    Write-Host "GitHub Release $tag 发布完成！" -ForegroundColor Green
}
