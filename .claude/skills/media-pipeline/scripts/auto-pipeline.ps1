# Media Pipeline: Auto-Pipeline - Full Automation Script
# Usage: .\auto-pipeline.ps1 -Topic "Quantum Computing Intro" [-Voice zh-CN-YunxiNeural]
param(
    [Parameter(Mandatory = $true)][string]$Topic,
    [string]$Voice = "zh-CN-YunxiNeural",
    [string]$OutputDir = "./output",
    [ValidateSet("tech", "education", "light")][string]$Style = "education",
    [string]$Storyboard = "",
    [string]$Resolution = "1280x720"
)

$ErrorActionPreference = "Stop"
$PY = "C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe"
$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path

# Dynamic ffmpeg lookup
$FFMPEG = $null
if (Get-Command ffmpeg -ErrorAction SilentlyContinue) {
    $FFMPEG = (Get-Command ffmpeg).Source
} elseif (Test-Path "C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe") {
    $FFMPEG = "C:/Users/Administrator/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"
} else {
    throw "ffmpeg not found. Install via: winget install Gyan.FFmpeg"
}

function Ensure-Ffmpeg {
    if (-not (Test-Path $FFMPEG)) { throw "ffmpeg not found at $FFMPEG" }
}

function New-TempDir {
    Join-Path $env:TEMP ("media-pipeline_" + (Get-Random -Maximum 999999))
}

function Remove-TempDir {
    param([string]$Path)
    if (Test-Path $Path) { Remove-Item -Recurse -Force $Path }
}

Write-Host "=== Media Pipeline: Auto-Pipeline ===" -ForegroundColor Cyan
Write-Host "Topic : $Topic"
Write-Host "Voice : $Voice"
Write-Host "Style : $Style"
Write-Host ""

Ensure-Ffmpeg

$tempDir = New-TempDir
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

try {
    # Step 1: Prepare storyboard
    if ($Storyboard -and (Test-Path $Storyboard)) {
        Write-Host "[1/4] Reading custom storyboard: $Storyboard" -ForegroundColor Yellow
        $storyboardJson = Get-Content $Storyboard -Raw -Encoding UTF8
    } else {
        Write-Host "[1/4] Generating default storyboard..." -ForegroundColor Yellow
        $wordCount = ($Topic -split '\s').Count
        $sceneCount = [Math]::Min([Math]::Max($wordCount, 3), 7)
        $scenes = @()
        for ($i = 0; $i -lt $sceneCount; $i++) {
            $scenes += @{ text = "$Topic -- Scene $($i + 1)"; duration = 5 }
        }
        $storyboardJson = $scenes | ConvertTo-Json -Depth 3 -Compress
    }

    # Step 2: Render each scene
    Write-Host "[2/4] Rendering scenes..." -ForegroundColor Yellow
    $storyboard = $storyboardJson | ConvertFrom-Json
    $sceneCount = $storyboard.Count
    $audioFiles = @()
    $slideFiles = @()

    for ($i = 0; $i -lt $sceneCount; $i++) {
        $scene = $storyboard[$i]
        $text = $scene.text
        $duration = if ($scene.duration) { [int]$scene.duration } else { 5 }
        Write-Host "  Scene $(( $i + 1 ))/$sceneCount: '$text' (${duration}s)"

        $slideFile = Join-Path $tempDir ("slide_$(('{0:D2}' -f $i)).png")
        $audioFile = Join-Path $tempDir ("audio_$(('{0:D2}' -f $i)).mp3")

        # Render slide
        & $PY (Join-Path $SCRIPT_DIR "scene_renderer.py") `
            --text $text `
            --output $slideFile `
            --width 1280 --height 720

        # Generate audio
        & $PY (Join-Path $SCRIPT_DIR "audio_synth.py") `
            --text $text `
            --voice $Voice `
            --output $audioFile

        $slideFiles += $slideFile
        $audioFiles += $audioFile
    }

    # Step 3: Compose video
    Write-Host "[3/4] Composing video..." -ForegroundColor Yellow
    $parsedRes = $Resolution -split 'x'
    $w = [int]$parsedRes[0]; $h = [int]$parsedRes[1]

    $sceneVideos = @()
    for ($i = 0; $i -lt $sceneCount; $i++) {
        $sceneVideo = Join-Path $tempDir ("scene_$(('{0:D2}' -f $i)).mp4")
        $durOutput = & $PY (Join-Path $SCRIPT_DIR "audio_synth.py") `
            --text $storyboard[$i].text `
            --voice $Voice `
            --output $audioFiles[$i] `
            --get-duration-only 2>$null
        $dur = if ($durOutput) { [double]$durOutput.Trim() } else { 5 }

        $vfFilter = "scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2"

        & $FFMPEG -y `
            -loop 1 -i $slideFiles[$i] `
            -i $audioFiles[$i] `
            -c:v libx264 -t $dur `
            -pix_fmt yuv420p `
            -vf $vfFilter `
            -c:a aac -b:a 192k -shortest `
            $sceneVideo 2>&1 | Out-Null

        if (-not (Test-Path $sceneVideo)) { throw "Scene $i video generation failed" }
        $sceneVideos += $sceneVideo
    }

    # Concatenate scenes
    $concatList = Join-Path $tempDir "concat_list.txt"
    $filesForList = $sceneVideos | ForEach-Object { "'$_'" }
    $filesForList -join "`n" | Out-File -FilePath $concatList -Encoding ASCII

    $outputFile = Join-Path $OutputDir ("video_$Topic_$((Get-Date -Format 'yyyyMMdd_HHmmss')).mp4")
    $outputFile = $outputFile -replace '[\\/:*?"<>|]', '_'

    & $FFMPEG -y -f concat -safe 0 -i $concatList -c copy $outputFile 2>&1 | Out-Null

    if (-not (Test-Path $outputFile)) { throw "Final video generation failed" }

    $fileSizeKB = [math]::Round((Get-Item $outputFile).Length / 1KB, 1)
    Write-Host ""
    Write-Host "=== Complete ===" -ForegroundColor Green
    Write-Host "Output: $outputFile"
    Write-Host "Size: ${fileSizeKB} KB"
    Write-Host "Scenes: $sceneCount, Total duration: ~$([math]::Sum(($storyboard | ForEach-Object { $_.duration })) )s"

} catch {
    Write-Host ""
    Write-Host "ERROR: $_" -ForegroundColor Red
    Write-Host "Temp dir preserved at: $tempDir (for debugging)" -ForegroundColor Yellow
    exit 1
} finally {
    Remove-TempDir -Path $tempDir
    Write-Host "[Cleanup] Temp files deleted" -ForegroundColor Gray
}
