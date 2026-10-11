<#
.SYNOPSIS
    Extract frames from video and perform OCR to convert video content to text.
.DESCRIPTION
    Uses ffmpeg to extract key frames from a video, then uses Windows built-in
    OCR engine to recognize text in each frame. Outputs a timeline of recognized
    text with timestamps.
.PARAMETER Path
    Path to the video file (.mp4, .avi, .mov, etc.)
.PARAMETER Fps
    Frames per second to extract (default: 0.5 = 1 frame per 2 seconds)
.PARAMETER Width
    Output frame width in pixels (default: 1200 for better OCR accuracy)
.PARAMETER OutputDir
    Directory to save extracted frames (default: same as video file)
.EXAMPLE
    .\video-ocr.ps1 -Path "C:\Users\Administrator\Downloads\video.mp4"
    .\video-ocr.ps1 -Path "video.mp4" -Fps 1/5 -Width 800
#>
param(
    [Parameter(Mandatory=$true)]
    [string]$Path,

    [string]$Fps = "1/2",
    [int]$Width = 1200,
    [string]$OutputDir = $null
)

# Normalize path: handle WSL-style /d/ paths and forward slashes
$origPath = $Path
$Path = $Path -replace '^/([a-z])/', '$1:/' -replace '/', '\'
Write-Host "Input path resolved: $Path"
if (-not (Test-Path $Path)) {
    Write-Error "File not found: $Path (original: $origPath)"
    exit 1
}

# Resolve ffmpeg path
$ffmpegPaths = @(
    "C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe",
    "C:\Program Files\ffmpeg\bin\ffmpeg.exe",
    "C:\ffmpeg\bin\ffmpeg.exe",
    "ffmpeg"
)
$ffmpeg = $null
foreach ($p in $ffmpegPaths) {
    if (Test-Path $p) {
        $ffmpeg = $p
        break
    }
}
if (-not $ffmpeg) {
    Write-Error "ffmpeg not found. Please install via: winget install ffmpeg"
    exit 1
}

# Resolve output directory
if (-not $OutputDir) {
    $OutputDir = Join-Path (Split-Path $Path -Parent) "video_frames_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
}
$OutputDir = $OutputDir -replace '^/([a-z])/', '$1:/' -replace '/', '\'
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

Write-Host "Extracting frames from: $Path"
Write-Host "Output directory: $OutputDir"
Write-Host "FPS: $Fps, Width: $Width"
Write-Host ""

# Extract frames
$framePattern = Join-Path $OutputDir "frame_%04d.jpg"
$filter = "fps=$Fps,scale=$Width`:-1"
$ffmpegArgs = @(
    "-i", $Path,
    "-vf", $filter,
    "-q:v", "2",
    $framePattern
)

$proc = Start-Process -FilePath $ffmpeg -ArgumentList $ffmpegArgs -Wait -NoNewWindow -PassThru
if ($proc.ExitCode -ne 0) {
    Write-Error "Failed to extract frames"
    exit 1
}

$frames = Get-ChildItem (Join-Path $OutputDir "frame_*.jpg") | Sort-Object Name
Write-Host "Extracted $($frames.Count) frames"
Write-Host ""

# OCR each frame
Write-Host "Running OCR on frames..."
Write-Host ""

Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataWriter, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime] | Out-Null

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    if ($netTask.Exception) { throw $netTask.Exception }
    $netTask.Result
}

$lang = New-Object Windows.Globalization.Language "zh-Hans-CN"
$ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
if (-not $ocr) { $ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $ocr) {
    Write-Error "OCR engine not available"
    exit 1
}

# Calculate frame duration for timestamp estimation
$parts = $Fps -split '/'
$frameDuration = [double]$parts[1] / [double]$parts[0]

$results = @()
for ($i = 0; $i -lt $frames.Count; $i++) {
    $frame = $frames[$i]
    $timestampSec = [math]::Floor($i * $frameDuration)
    $timestampMin = [math]::Floor($timestampSec / 60)
    $timestampSecRem = $timestampSec % 60
    $timestamp = "{0}:{1:D2}" -f [int]$timestampMin, [int]$timestampSecRem

    Write-Host "Processing frame $($i+1)/$($frames.Count) at $timestamp..."

    try {
        $bytes = [System.IO.File]::ReadAllBytes($frame.FullName)
        $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
        $dw = New-Object Windows.Storage.Streams.DataWriter($stream)
        $dw.WriteBytes($bytes)
        Await ($dw.StoreAsync()) ([System.UInt32]) | Out-Null
        $dw.DetachStream() | Out-Null
        $stream.Seek(0)
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $result = Await ($ocr.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        $stream.Dispose()

        # Fixed: Use -join instead of Join-String (not available in PS 5.1)
        $text = ($result.Lines | ForEach-Object { $_.Text }) -join "`n"

        $results += [PSCustomObject]@{
            Frame = $i + 1
            Timestamp = $timestamp
            Text = $text
        }

        if ($text) {
            Write-Host "  [$timestamp] $text"
        } else {
            Write-Host "  [$timestamp] (no text recognized)"
        }
    }
    catch {
        Write-Warning "Failed to OCR frame $($i+1): $_"
    }
}

Write-Host ""
Write-Host "=== OCR Results Summary ==="
Write-Host "Total frames processed: $($results.Count)"
Write-Host "Frames with text: $(($results | Where-Object { $_.Text }).Count)"
Write-Host ""

# Save OCR results to timestamped file
$ocrResultsFile = Join-Path $OutputDir "ocr_results_$(Get-Date -Format 'yyyyMMdd_HHmmss').txt"
$results | ForEach-Object {
    "$($_.Timestamp) - Frame $($_.Frame): $($_.Text)"
} | Out-File -FilePath $ocrResultsFile -Encoding UTF8
Write-Host "OCR results saved to: $ocrResultsFile"

Write-Host "Output saved to: $OutputDir"
Write-Host "Frames: $framePattern"