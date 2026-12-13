# Media Pipeline: Auto-Pipeline - Full Automation Script
# Usage: .\auto-pipeline.ps1 -Topic "Quantum Computing" [-Voice zh-CN-YunxiNeural] [-Storyboard storyboard.json]
param(
    [Parameter(Mandatory=$true)][string]$Topic,
    [string]$Voice = "zh-CN-YunxiNeural",
    [string]$OutputDir = "./output",
    [ValidateSet("tech","education","light")][string]$Style = "education",
    [string]$Storyboard = "",
    [string]$Resolution = "1280x720"
)
$ErrorActionPreference = "Stop"
$PY = "C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe"
$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path

$FFMPEG = $null
if (Get-Command ffmpeg -ErrorAction SilentlyContinue) {
    $FFMPEG = (Get-Command ffmpeg).Source
} elseif (Test-Path "C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe") {
    $FFMPEG = "C:/Users/Administrator/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"
} else {
    throw "ffmpeg not found. Install via: winget install Gyan.FFmpeg"
}

function New-TempDir {
    Join-Path $env:TEMP ("media-pipeline_" + (Get-Random -Maximum 999999))
}

function Remove-TempDir {
    param([string]$Path)
    if (Test-Path $Path) { Remove-Item -Recurse -Force $Path }
}

# Run a native ffmpeg command without the PS5.1 pitfalls:
#  1) stderr redirected with 2>&1 becomes ErrorRecord, and $ErrorActionPreference="Stop"
#     turns it into a terminating error (ffmpeg prints its banner to stderr).
#     -> temporarily drop EAP to Continue for the native call.
#  2) NEVER name a param $Args: PS variable names are case-insensitive, so $Args/$args
#     collide with the automatic $args variable and splatting silently passes nothing
#     (ffmpeg then prints its usage banner and exits 0, looking like a false success).
# Returns last N output lines. Caller verifies the output file actually exists.
function Invoke-Ffmpeg {
    param([string[]]$FfmpegArgs)
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $FFMPEG @FfmpegArgs 2>&1
    $ErrorActionPreference = $prev
    $out | Select-Object -Last 5 | ForEach-Object { [string]$PSItem }
}

# Measured media duration (seconds) via ffprobe; 0 when unreadable.
# Never report an intended duration as an actual one - measure it.
function Get-MediaDuration {
    param([string]$Path)
    $probe = Join-Path (Split-Path -Parent $FFMPEG) 'ffprobe.exe'
    if (-not (Test-Path $probe)) { return 0.0 }
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $res = & $probe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $Path 2>&1
    $ErrorActionPreference = $prev
    $txt = ($res | ForEach-Object { [string]$PSItem }) -join ''
    $val = 0.0
    if ([double]::TryParse($txt.Trim(), [ref]$val)) { return $val }
    return 0.0
}

Write-Host "=== Media Pipeline: Auto-Pipeline ===" -ForegroundColor Cyan
Write-Host ("Topic : " + $Topic)
Write-Host ("Voice : " + $Voice)
Write-Host ""

$tempDir = New-TempDir
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

try {
    # Step 1: Build scene list - plain object array, no JSON roundtrip on default path
    if ($Storyboard -and (Test-Path $Storyboard)) {
        Write-Host ("[1/4] Reading custom storyboard: " + $Storyboard) -ForegroundColor Yellow
        $raw = Get-Content $Storyboard -Raw -Encoding UTF8
        # PS5.1 quirk: ConvertFrom-Json returns a JSON array as ONE Object[] object
        # (PS7 enumerates it). Unroll explicitly so $scenes is a flat scene list.
        $parsed = ConvertFrom-Json -InputObject $raw
        # Accept either [ {scene}, ... ] or { "scenes": [ {scene}, ... ] }.
        # Careful: on PS5.1 a member access on an array enumerates members per element,
        # so $array.scenes yields nulls - only unwrap when the root is a plain object.
        if ($parsed -isnot [System.Array]) {
            if ($null -eq $parsed.PSObject.Properties['scenes']) {
                throw "Storyboard must be a scene array or an object with a 'scenes' array: $Storyboard"
            }
            $parsed = $parsed.scenes
        }
        $scenes = @()
        foreach ($s in $parsed) { $scenes += $s }
        if ($scenes.Count -eq 0) { throw "Storyboard has no scenes: $Storyboard" }
    } else {
        Write-Host "[1/4] Generating default storyboard" -ForegroundColor Yellow
        $wordCount = ($Topic -split '\s').Count
        $n = [Math]::Min([Math]::Max($wordCount, 3), 7)
        $scenes = @()
        for ($k = 0; $k -lt $n; $k++) {
            $t = $Topic + " -- Part " + ($k + 1)
            $scenes += New-Object PSObject -Property @{ text = $t; duration = 5 }
        }
    }

    # Step 2: Render slide + audio per scene, capture real TTS duration
    Write-Host "[2/4] Rendering scenes" -ForegroundColor Yellow
    $slideFiles = @()
    $audioFiles = @()
    $durations = @()
    for ($i = 0; $i -lt $scenes.Count; $i++) {
        $text = [string]$scenes[$i].text
        if ([string]::IsNullOrWhiteSpace($text)) { $text = $Topic + " -- Part " + ($i + 1) }
        if ($scenes[$i].duration) { $minDur = [int]$scenes[$i].duration } else { $minDur = 5 }
        $idx = "{0:D2}" -f $i
        $slideFile = Join-Path $tempDir ("slide_" + $idx + ".png")
        $audioFile = Join-Path $tempDir ("audio_" + $idx + ".mp3")
        Write-Host ("  Scene " + ($i + 1) + "/" + $scenes.Count + " : " + $text)

        & $PY (Join-Path $SCRIPT_DIR "scene_renderer.py") slide --text $text --output $slideFile --width 1280 --height 720
        if (-not (Test-Path $slideFile)) { throw ("Slide render failed for scene " + $i) }

        $ttsOut = & $PY (Join-Path $SCRIPT_DIR "audio_synth.py") --text $text --voice $Voice --output $audioFile
        if (-not (Test-Path $audioFile)) { throw ("TTS failed for scene " + $i) }
        $actualDur = $minDur
        if ($ttsOut -and $ttsOut.Trim() -match '^\d+(\.\d+)?$') {
            $v = [double]$ttsOut.Trim()
            if ($v -gt 0) { $actualDur = [Math]::Max($v, $minDur) }
        }

        $slideFiles += $slideFile
        $audioFiles += $audioFile
        $durations += $actualDur
    }

    # Step 3: Compose per-scene video
    Write-Host "[3/4] Composing scenes" -ForegroundColor Yellow
    $parsedRes = $Resolution -split 'x'
    $w = [int]$parsedRes[0]
    $h = [int]$parsedRes[1]
    $sceneVideos = @()
    for ($i = 0; $i -lt $scenes.Count; $i++) {
        $idx = "{0:D2}" -f $i
        $sceneVideo = Join-Path $tempDir ("scene_" + $idx + ".mp4")
        $dur = $durations[$i]
        $vf = "scale=" + $w + ":" + $h + ":force_original_aspect_ratio=decrease,pad=" + $w + ":" + $h + ":(ow-iw)/2:(oh-ih)/2"
        $ffArgs = @("-y", "-loop", "1", "-i", $slideFiles[$i], "-i", $audioFiles[$i],
            "-c:v", "libx264", "-t", [string]$dur, "-pix_fmt", "yuv420p",
            "-vf", $vf, "-c:a", "aac", "-b:a", "192k", "-shortest", $sceneVideo)
        $ffOut = Invoke-Ffmpeg -FfmpegArgs $ffArgs
        if (-not (Test-Path $sceneVideo)) {
            throw ("Scene " + $i + " ffmpeg failed: " + ($ffOut -join ' | '))
        }
        $sceneVideos += $sceneVideo
    }

    # Step 4: Concatenate
    Write-Host "[4/4] Concatenating" -ForegroundColor Yellow
    $concatList = Join-Path $tempDir "concat_list.txt"
    $lines = @()
    foreach ($sv in $sceneVideos) { $lines += "file '" + $sv + "'" }
    ($lines -join "`n") | Out-File -FilePath $concatList -Encoding ASCII

    $ts = Get-Date -Format 'yyyyMMdd_HHmmss'
    $safeTopic = $Topic -replace '[\\/:*?"<>|]', '_'
    $outputFile = Join-Path $OutputDir ("video_" + $safeTopic + "_" + $ts + ".mp4")
    $ccArgs = @("-y", "-f", "concat", "-safe", "0", "-i", $concatList, "-c", "copy", $outputFile)
    $ccOut = Invoke-Ffmpeg -FfmpegArgs $ccArgs
    if (-not (Test-Path $outputFile)) {
        throw ("Concat failed: " + ($ccOut -join ' | '))
    }

    $fileSizeKB = [math]::Round((Get-Item $outputFile).Length / 1KB, 1)
    # Report what the file IS, not what we intended it to be.
    $measuredDur = Get-MediaDuration -Path $outputFile
    $intendedDur = 0
    foreach ($d in $durations) { $intendedDur += $d }
    Write-Host ""
    Write-Host "=== Complete ===" -ForegroundColor Green
    Write-Host ("Output   : " + $outputFile)
    Write-Host ("Size     : " + $fileSizeKB + " KB")
    Write-Host ("Scenes   : " + $scenes.Count)
    if ($measuredDur -gt 0) {
        Write-Host ("Duration : " + [math]::Round($measuredDur, 1) + "s (measured)")
    } else {
        Write-Host ("Duration : ~" + $intendedDur + "s (ffprobe unavailable, intended value)")
    }

} catch {
    Write-Host ""
    Write-Host ("ERROR: " + $_) -ForegroundColor Red
    Write-Host ("Temp dir preserved at: " + $tempDir + " (copy logs from there if needed)") -ForegroundColor Yellow
    exit 1
} finally {
    Remove-TempDir -Path $tempDir
    Write-Host "[Cleanup] Temp files deleted" -ForegroundColor Gray
}
