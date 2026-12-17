# Media Pipeline: Image Sequence to Video
# Usage: .\image-seq-to-vid.ps1 -ImageDir ".\photos"
param(
    [Parameter(Mandatory = $true)][string]$ImageDir,
    [int]$DurationPerSlide = 3,
    [ValidateSet("fade", "none")][string]$Transition = "fade",
    [string]$BackgroundMusic = "",
    [string]$OutputPath = "",
    [int]$Width = 1280,
    [int]$Height = 720
)

$ErrorActionPreference = "Stop"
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
    Join-Path $env:TEMP ("imgseq_" + (Get-Random -Maximum 999999))
}

function Remove-TempDir {
    param([string]$Path)
    if (Test-Path $Path) { Remove-Item -Recurse -Force $Path }
}

# Native ffmpeg call, safe under $ErrorActionPreference="Stop".
# PS5.1 turns a native command's stderr into ErrorRecord objects; combined with 2>&1/2>$null
# and EAP=Stop, ffmpeg's normal stderr banner aborts the pipeline. Drop EAP for the call,
# restore after, and let the caller verify the output file instead of trusting exit codes.
# Note: never name a param $Args ($args is a case-insensitive automatic variable).
function Invoke-Ffmpeg {
    param([string[]]$FfmpegArgs)
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $FFMPEG @FfmpegArgs 2>&1
    $ErrorActionPreference = $prev
    $out | Select-Object -Last 5 | ForEach-Object { [string]$PSItem }
}

# Natural sort: img1, img2, img10 (not img1, img10, img2)
function Sort-Naturally {
    param([string[]]$Strings)
    $Strings | Sort-Object {
        $parts = $_ -replace '(\d+)', '`a$1`b'
        [regex]::Replace($parts, '`a(\d+)`b', { param($m) $m.Groups[1].Value.PadLeft(20, '0') })
    }
}

Write-Host "=== Media Pipeline: Image Seq to Vid ===" -ForegroundColor Cyan
Write-Host "ImageDir: $ImageDir"
Write-Host "Duration: ${DurationPerSlide}s/slide"
Write-Host ""

if (-not (Test-Path $ImageDir)) { throw "Image directory does not exist: $ImageDir" }
Ensure-Ffmpeg

$tempDir = New-TempDir
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

$outDir = Split-Path $OutputPath -Parent
if ($outDir -and $outDir -ne ".") { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

try {
    # Step 1: Scan images
    Write-Host "[1/3] Scanning images..." -ForegroundColor Yellow
    $exts = @('*.jpg', '*.jpeg', '*.png', '*.bmp', '*.webp')
    $images = @()
    foreach ($ext in $exts) {
        $images += Get-ChildItem -Path $ImageDir -Filter $ext -File | Select-Object -ExpandProperty FullName
    }
    $images = Sort-Naturally -Strings $images
    if ($images.Count -eq 0) { throw "No images found in: $ImageDir" }
    $showCount = [Math]::Min($images.Count, 20)
    Write-Host "  Found $showCount images (showing first 20)..."

    # Step 2: Generate fragments with Ken Burns effect
    Write-Host "[2/3] Generating video fragments..." -ForegroundColor Yellow
    $fragments = @()
    $totalDuration = 0

    for ($i = 0; $i -lt $images.Count; $i++) {
        $img = $images[$i]
        $fragFile = Join-Path $tempDir ("frag_$(('{0:D4}' -f $i)).mp4")
        Write-Host "  Fragment $(( $i + 1 ))/$($images.Count): $(Split-Path $img -Leaf)"

        # Ken Burns: slow zoom 100% -> 110%, centered crop to target resolution
        $zoomArgs = @(
            '-y', '-loop', '1', '-i', $img,
            '-t', $DurationPerSlide,
            '-vf', "zoompan=z='min(zoom+0.001,1.1)':x='iw/2-(iw/2/zoom)':y='ih/2-(ih/2/zoom)':d=$(( $DurationPerSlide * 25 )):s=${Width}x${Height}:fps=25",
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
            '-r', '25',
            '-an',
            $fragFile
        )
        $zoomOut = Invoke-Ffmpeg -FfmpegArgs $zoomArgs
        if (-not (Test-Path $fragFile)) { throw ("Fragment $i generation failed: " + ($zoomOut -join ' | ')) }
        $fragments += $fragFile
        $totalDuration += $DurationPerSlide
    }

    # Step 3: Concatenate
    Write-Host "[3/3] Concatenating..." -ForegroundColor Yellow

    if ($fragments.Count -eq 1) {
        # Single image: just copy
        Copy-Item $fragments[0] $OutputPath -Force
    } else {
        # Multiple: use concat demuxer
        $concatList = Join-Path $tempDir "concat_list.txt"
        $fileEntries = $fragments | ForEach-Object { "file '$($_)'" }
        $fileEntries -join "`n" | Out-File -FilePath $concatList -Encoding ASCII

        $finalOutput = Join-Path $tempDir "final.mp4"

        $concatArgs = @(
            '-y', '-f', 'concat', '-safe', '0', '-i', $concatList,
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '192k',
            $finalOutput
        )
        $concatOut = Invoke-Ffmpeg -FfmpegArgs $concatArgs

        if (-not (Test-Path $finalOutput)) { throw ("Concatenation failed: " + ($concatOut -join ' | ')) }

        # Add background music if provided
        if ($BackgroundMusic -and (Test-Path $BackgroundMusic)) {
            $withAudio = Join-Path $tempDir "with_music.mp4"
            $musicArgs = @(
                '-y', '-i', $finalOutput, '-i', $BackgroundMusic,
                '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest',
                $withAudio
            )
            $musicOut = Invoke-Ffmpeg -FfmpegArgs $musicArgs
            if (Test-Path $withAudio) { Move-Item $withAudio $finalOutput -Force }
            else { Write-Host "  WARN: background music mix failed, keeping silent video" -ForegroundColor Yellow }
        }

        # Copy to output location
        if (-not $OutputPath) {
            $ts = Get-Date -Format 'yyyyMMdd_HHmmss'
            $OutputPath = Join-Path $PWD "output/img_seq_$ts.mp4"
        }
        $outDir = Split-Path $OutputPath -Parent
        if ($outDir) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
        Copy-Item $finalOutput $OutputPath -Force
    }

    $fileInfo = Get-Item $OutputPath
    Write-Host ""
    Write-Host "=== Complete ===" -ForegroundColor Green
    Write-Host "Output: $OutputPath"
    Write-Host "Size: $([Math]::Round($fileInfo.Length / 1KB, 1)) KB"
    Write-Host "Images: $($images.Count), Duration: $([Math]::Round($totalDuration / 60, 1)) min"

} catch {
    Write-Host ""
    Write-Host "ERROR: $_" -ForegroundColor Red
    Write-Host "Temp dir: $tempDir" -ForegroundColor Yellow
    exit 1
} finally {
    Remove-TempDir -Path $tempDir
    Write-Host "[Cleanup] Temp files deleted" -ForegroundColor Gray
}
