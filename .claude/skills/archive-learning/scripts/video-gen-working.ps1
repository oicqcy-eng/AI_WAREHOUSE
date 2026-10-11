<#
.SYNOPSIS
    Generate video from text using edge-tts for audio and System.Drawing for slides.
.DESCRIPTION
    Takes text input, generates Chinese neural voice audio via edge-tts,
    creates a visual slide with the text using GDI+ (via a separate script to avoid escaping issues),
    then combines them into an MP4 video using ffmpeg.
.PARAMETER Text
    Text content to convert to speech and display on slide
.PARAMETER OutputPath
    Output video file path (default: video_output_<timestamp>.mp4)
.PARAMETER Voice
    edge-tts voice to use (default: zh-CN-XiaoxiaoNeural)
.PARAMETER Duration
    Minimum video duration in seconds (default: 5)
.EXAMPLE
    .\video-gen-working.ps1 -Text "欢迎使用AI视频生成系统" -OutputPath "welcome.mp4"
    .\video-gen-working.ps1 -Text "系统状态正常" -Duration 3
#>
param(
    [Parameter(Mandatory=$true)]
    [string]$Text,

    [string]$OutputPath = "",
    [string]$Voice = "zh-CN-XiaoxiaoNeural",
    [int]$Duration = 5
)

# Normalize paths for WSL-style paths
$Text = $Text -replace '^/([a-z])/', '$1:/' -replace '/', '\'

# Set output path if not provided
if (-not $OutputPath) {
    $timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $OutputPath = Join-Path (Get-Location) "video_output_$timestamp.mp4"
}
$OutputPath = $OutputPath -replace '^/([a-z])/', '$1:/' -replace '/', '\'

# Create temporary directory for assets
$tempDir = Join-Path $env:TEMP "video_gen_$(Get-Random)"
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

try {
    Write-Host "Generating audio from text using edge-tts..."
    $audioFile = Join-Path $tempDir "speech.mp3"

    # Generate audio using edge-tts
    & "C:/Users/Administrator/AppData/Local/Programs/Python/Python311/Scripts/edge-tts.exe" `
        --text $Text `
        --voice $Voice `
        --write-media $audioFile

    if (-not (Test-Path $audioFile)) {
        Write-Error "Failed to generate audio file"
        exit 1
    }

    Write-Host "Audio generated: $audioFile"

    Write-Host "Creating visual slide with text..."
    $slideFile = Join-Path $tempDir "slide.png"

    # Create a PowerShell script to draw the text on an image (to avoid escaping issues in the main script)
    $drawScriptPath = Join-Path $tempDir "draw_slide.ps1"
    @"
param(
    [Parameter(Mandatory=$true)]
    [string]$Text,
    [Parameter(Mandatory=$true)]
    [string]$OutputPath
)

Add-Type -AssemblyName System.Drawing
try {
    \$bitmap = New-Object System.Drawing.Bitmap 1280,720
    \$graphics = [System.Drawing.Graphics]::FromImage(\$bitmap)

    # Background - dark blue gradient
    \$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        [System.Drawing.PointF]::Empty,
        [System.Drawing.PointF]::new(0, 720),
        [System.Drawing.Color]::DarkBlue,
        [System.Drawing.Color]::LightBlue
    )
    \$graphics.FillRectangle(\$brush, 0, 0, 1280, 720)

    # Text settings
    try {
        \$fontFamily = '微软雅黑'
        if (-not [System.Drawing.FontFamily]::Families.Contains(\$fontFamily)) {
            \$fontFamily = 'Arial'
        }
    } catch {
        \$fontFamily = 'Arial'
    }
    \$fontSize = [Math]::Min(1280, 720) / 20  # Dynamic sizing
    \$font = New-Object System.Drawing.Font(\$fontFamily, \$fontSize, [System.Drawing.FontStyle]::Bold)
    \$textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)

    # Measure text to center it
    \$textSize = \$graphics.MeasureString(\$Text, \$font)
    \$x = (1280 - \$textSize.Width) / 2
    \$y = (720 - \$textSize.Height) / 2

    # Add text shadow for readability
    \$shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(128, 0, 0, 0))
    \$graphics.DrawString(\$Text, \$font, \$shadowBrush, \$x + 2, \$y + 2)
    \$graphics.DrawString(\$Text, \$font, \$textBrush, \$x, \$y)

    \$graphics.Dispose()
    \$bitmap.Save(\$OutputPath)
    \$bitmap.Dispose()
} catch {
    Write-Error \"Error in slide generation: \$\_
    exit 1
}
"@ | Out-File -FilePath $drawScriptPath -Encoding UTF8

    # Execute the slide generation script
    & powershell -NoProfile -File $drawScriptPath -Text $Text -OutputPath $slideFile

    if (-not (Test-Path $slideFile)) {
        Write-Error "Failed to generate slide image"
        exit 1
    }

    Write-Host "Slide generated: $slideFile"

    Write-Host "Getting audio duration..."
    # Get audio duration using ffprobe
    $durationOutput = & "ffprobe.exe" -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$audioFile"
    $audioDuration = [double]$durationOutput.Trim()

    if ($audioDuration -le 0) {
        Write-Warning "Could not determine audio duration, using default: $Duration seconds"
        $audioDuration = $Duration
    }

    # Ensure minimum duration
    $finalDuration = [Math]::Max($audioDuration, $Duration)

    Write-Host "Audio duration: $audioDuration seconds"
    Write-Host "Final video duration: $finalDuration seconds"

    Write-Host "Generating final video with ffmpeg..."
    # Generate video using ffmpeg: loop the slide image and add audio
    & "ffmpeg.exe" `
        -loop 1 `
        -i "$slideFile" `
        -i "$audioFile" `
        -c:v libx264 `
        -t $finalDuration `
        -pix_fmt yuv420p `
        -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2" `
        -c:a aac `
        -b:a 192k `
        -shortest `
        "$OutputPath"

    if (-not (Test-Path $OutputPath)) {
        Write-Error "Failed to generate video file"
        exit 1
    }

    Write-Host ""
    Write-Host "=== Video Generation Complete ==="
    Write-Host "Input Text: $Text"
    Write-Host "Voice: $Voice"
    Write-Host "Audio Duration: $audioDuration seconds"
    Write-Host "Video Duration: $finalDuration seconds"
    Write-Host "Resolution: 1280x720"
    Write-Host "Output File: $OutputPath"
    Write-Host ""

} finally {
    # Cleanup temporary files
    if (Test-Path $tempDir) {
        Remove-Item -Recurse -Force $tempDir | Out-Null
        Write-Host "Cleaned up temporary files"
    }
}