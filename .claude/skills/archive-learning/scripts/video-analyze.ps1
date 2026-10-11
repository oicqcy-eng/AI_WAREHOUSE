<#
.SYNOPSIS
    Extract audio from video and transcribe using Whisper (strongest available).
.DESCRIPTION
    Uses ffmpeg to extract audio from video, then runs OpenAI Whisper for
    speech-to-text transcription. Outputs timestamped transcript.
.PARAMETER Path
    Path to the video file
.PARAMETER Model
    Whisper model size (tiny, base, small, medium, large) - default: base
.PARAMETER OutputDir
    Directory to save output files
.EXAMPLE
    .\video-analyze.ps1 -Path "video.mp4"
    .\video-analyze.ps1 -Path "video.mp4" -Model small
#>
param(
    [Parameter(Mandatory=$true)]
    [string]$Path,

    [string]$Model = "base",
    [string]$OutputDir = $null
)

# Normalize path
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
# Ensure ffmpeg directory is in PATH for whisper
if ($ffmpeg -notmatch '^[a-zA-Z]:\\') {
    # It's a relative or just a name, get full path
    $ffmpeg = (Get-Command $ffmpeg).Source
}
$ffmpegDir = Split-Path $ffmpeg
if (-not ($env:PATH -split ';' | Where-Object { $_ -ieq $ffmpegDir })) {
    $env:PATH = "$ffmpegDir;$env:PATH"
}

# Resolve output directory
if (-not $OutputDir) {
    $OutputDir = Join-Path (Split-Path $Path -Parent) "video_analysis_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
}
$OutputDir = $OutputDir -replace '^/([a-z])/', '$1:/' -replace '/', '\'
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

Write-Host "Extracting audio from: $Path"
Write-Host "Output directory: $OutputDir"
Write-Host "Whisper model: $Model"
Write-Host ""

# Extract audio as WAV
$audioFile = Join-Path $OutputDir "audio.wav"
$ffmpegArgs = @(
    "-i", $Path,
    "-vn",                    # no video
    "-acodec", "pcm_s16le",   # 16-bit PCM
    "-ar", "16000",           # 16kHz sample rate (Whisper optimal)
    "-ac", "1",               # mono
    $audioFile
)

$proc = Start-Process -FilePath $ffmpeg -ArgumentList $ffmpegArgs -Wait -NoNewWindow -PassThru
if ($proc.ExitCode -ne 0 -or -not (Test-Path $audioFile)) {
    Write-Error "Failed to extract audio"
    exit 1
}

Write-Host "Audio extracted: $audioFile"
Write-Host ""

# Check for whisper
$whisperCmd = Get-Command whisper -ErrorAction SilentlyContinue
if (-not $whisperCmd) {
    Write-Host "Whisper not installed. Installing..."
    pip install openai-whisper 2>&1 | Out-Null
    $whisperCmd = Get-Command whisper -ErrorAction SilentlyContinue
    if (-not $whisperCmd) {
        Write-Error "Failed to install whisper"
        exit 1
    }
}

# Run whisper transcription with basic settings
Write-Host "Running Whisper transcription with model: $Model..."
Write-Host ""

$transcriptFile = Join-Path $OutputDir "transcript.txt"
$whisperArgs = @(
    $audioFile,
    "--model", $Model,
    "--output_format", "txt",
    "--output_dir", $OutputDir,
    "--language", "zh"
)

& $whisperCmd @whisperArgs 2>&1 | ForEach-Object { Write-Host "  $_" }

# Rename output to transcript.txt
$generatedFile = Join-Path $OutputDir "audio.txt"
if (Test-Path $generatedFile) {
    Move-Item -Path $generatedFile -Destination $transcriptFile -Force
    Write-Host ""
    Write-Host "=== Transcript ==="
    Get-Content $transcriptFile | ForEach-Object { Write-Host "  $_" }
} else {
    Write-Warning "Transcript file not found at expected location"
}

Write-Host ""
Write-Host "Output saved to: $OutputDir"
Write-Host "Transcript: $transcriptFile"