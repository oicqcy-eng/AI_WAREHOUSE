"""
主编辑入口：速度调节、反转、裁剪、滤镜等基础编辑功能
"""
param(
    [Parameter(Mandatory = $true)][string]$input,
    [Parameter(Mandatory = $true)][string]$output,
    [string]$speed = "1.0",
    [switch]$reverse,
    [double]$start = 0.0,
    [double]$end = 0.0,
    [string]$filter = "none"
)

$ErrorActionPreference = "Stop"

# 检查输入文件
if (-not (Test-Path $input)) {
    throw "输入文件不存在: $input"
}

# 动态查找 ffmpeg
$FFMPEG = $null
if (Get-Command ffmpeg -ErrorAction SilentlyContinue) {
    $FFMPEG = (Get-Command ffmpeg).Source
} elseif (Test-Path "C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe") {
    $FFMPEG = "C:/Users/Administrator/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"
} else {
    throw "ffmpeg not found. Install via: winget install Gyan.FFmpeg"
}

# 构建参数
$filterChain = @()
$inputArg = $input
$tempFiles = @()

# 1. 裁剪时间范围
if ($start -gt 0 -or $end -gt $start) {
    if ($end -le $start) { $end = 999999 } # 到文件结束
    $trimFile = Join-Path $env:TEMP ("codex_trim_" + [System.IO.Path]::GetRandomFileName() + ".mp4")
    $trimArgs = @(
        "-y", "-ss", $start, "-t", $end - $start,
        "-i", $inputArg,
        "-c", "copy",
        $trimFile
    )
    & $FFMPEG @trimArgs | Out-Null
    if (-not (Test-Path $trimFile)) {
        throw "裁剪失败"
    }
    $tempFiles += $trimFile
    $inputArg = $trimFile
}

# 2. 速度调节
if ($speed -ne "1.0") {
    $speedFile = Join-Path $env:TEMP ("codex_speed_" + [System.IO.Path]::GetRandomFileName() + ".mp4")
    $speedArgs = @(
        "-y", "-i", $inputArg,
        "-vf", "setpts=PTS*$speed",
        "-af", "atempo=$speed",
        $speedFile
    )
    & $FFMPEG @speedArgs | Out-Null
    if (-not (Test-Path $speedFile)) {
        throw "速度调节失败"
    }
    $tempFiles += $speedFile
    $inputArg = $speedFile
}

# 3. 反转（水平翻转）
if ($reverse) {
    $reverseFile = Join-Path $env:TEMP ("codex_reverse_" + [System.IO.Path]::GetRandomFileName() + ".mp4")
    $reverseArgs = @(
        "-y", "-i", $inputArg,
        "-vf", "hflip",
        $reverseFile
    )
    & $FFMPEG @reverseArgs | Out-Null
    if (-not (Test-Path $reverseFile)) {
        throw "反转失败"
    }
    $tempFiles += $reverseFile
    $inputArg = $reverseFile
}

# 4. 滤镜
if ($filter -ne "none") {
    $filterMap = @{
        "cinematic" = "colorchannelmixer=aa=1:contrast=1:brightness=1:saturation=1"
        "warm" = "colorchannelmixer=aa=1:contrast=1:brightness=1:saturation=1.2"
        "cool" = "colorchannelmixer=aa=1:contrast=1:brightness=1:saturation=0.8"
        "vintage" = "colorchannelmixer=aa=1:contrast=1:brightness=1:saturation=0.6"
    }
    $vf = $filterMap[$filter]
    if (-not $vf) {
        $vf = "colorchannelmixer=aa=1:contrast=1:brightness=1:saturation=1"
    }

    & $FFMPEG @(
        "-y", "-i", $inputArg,
        "-vf", $vf,
        "-c:a", "copy",
        $output
    ) | Out-Null
} else {
    # 无滤镜，直接复制
    Copy-Item $inputArg $output -Force
}

# 清理临时文件
foreach ($tf in $tempFiles) {
    if (Test-Path $tf) { Remove-Item $tf -Force }
}

Write-Host "编辑完成: $output" -ForegroundColor Green