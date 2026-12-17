<#
.SYNOPSIS
    report-to-pptx entry: weekly report / control card / progress xlsx -> PPTX
.DESCRIPTION
    Calls md_to_pptx.py via py launcher. UTF-8 with BOM encoding required for PS 5.1.
    Usage:
      .\report_to_pptx.ps1 -InPath "output\reports\weekly.md"
      .\report_to_pptx.ps1 -InPath "output\reports\card.md" -ReportType control-card
      .\report_to_pptx.ps1 -InPath "output\reports\track.xlsx" -ReportType excel
#>

param(
    [Parameter(Mandatory = $true)][string]$InPath,
    [ValidateSet("md", "excel", "control-card")][string]$ReportType = "md",
    [string]$TitleText = "",
    [string]$SubtitleText = "",
    [string]$OutPath = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# 脚本随仓库走：优先取与本脚本同目录的 md_to_pptx.py（仓库 .claude/skills/ 为唯一维护源），
# 兼容旧的 user-level 安装位置 $env:USERPROFILE\.claude\skills\report-to-pptx\scripts\
$scriptPath = Join-Path $PSScriptRoot "md_to_pptx.py"
if (-not (Test-Path $scriptPath)) {
    $scriptPath = "$env:USERPROFILE\.claude\skills\report-to-pptx\scripts\md_to_pptx.py"
}

if (-not (Test-Path $scriptPath)) {
    Write-Error "Skill script not found: $scriptPath"
    exit 1
}

$resolved = Resolve-Path -LiteralPath $InPath
if (-not (Test-Path -LiteralPath $resolved)) {
    Write-Error "Input file not found: $InPath"
    exit 1
}

# Default output: same dir as input, <name>_report-<date>.pptx
if (-not $OutPath) {
    $dir = Split-Path $resolved -Parent
    $name = [IO.Path]::GetFileNameWithoutExtension($resolved)
    $dateStr = Get-Date -Format "yyyy-MM-dd"
    $OutPath = Join-Path $dir "${name}_huibao_${dateStr}.pptx"
}

$outDir = Split-Path $OutPath -Parent
if (-not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

# Default title/subtitle
if (-not $TitleText) {
    $TitleText = switch ($ReportType) {
        "md" { "Weekly Report" }
        "control-card" { "Project Control Card" }
        "excel" { "Progress Tracking" }
        default { "Project Report" }
    }
}
if (-not $SubtitleText) {
    $SubtitleText = "Data as of $(Get-Date -Format 'yyyy-MM-dd HH:mm') | HW MES"
}

Write-Host "[..] Generating: $($resolved.Path) -> $OutPath"

& py "$scriptPath" `
    "$($resolved.Path)" `
    -o "$OutPath" `
    -t $TitleText `
    -s $SubtitleText `
    --type $ReportType

if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] Done: $OutPath"
    # Visual QA: export every slide to PNG via WPS COM (pywin32) so the model/user can inspect Chinese rendering / overflow
    $qaPy = Join-Path (Split-Path $scriptPath -Parent) "ppt_qa.ps1"
    if (Test-Path $qaPy) {
        powershell -NoProfile -ExecutionPolicy Bypass -File "$qaPy" -PptxPath "$OutPath"
        if ($LASTEXITCODE -eq 0) {
            $name = [IO.Path]::GetFileNameWithoutExtension($OutPath)
            $pngs = Get-ChildItem "$outDir\$name.qa\slide_*.png" -ErrorAction SilentlyContinue | Sort-Object Name
            if ($pngs) {
                Write-Host "[QA] Slides exported to: $($pngs[0].DirectoryName)"
                Write-Host "[QA] Inspect via Read tool; then re-generate if corrections needed."
            }
        }
    }
} else {
    Write-Error "Generation failed, exit code $LASTEXITCODE"
    exit $LASTEXITCODE
}
