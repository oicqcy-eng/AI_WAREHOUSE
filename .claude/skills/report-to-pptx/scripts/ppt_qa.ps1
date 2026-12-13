# WPS COM-based PPTX visual QA — exports every slide as PNG for inspection.
param(
    [Parameter(Mandatory = $true)][string]$PptxPath,
    [string]$OutDir = ""
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path -LiteralPath $PptxPath)) {
    Write-Host "[QA] FAIL: not found: $PptxPath" -ForegroundColor Red; exit 1
}
$pptx = Resolve-Path -LiteralPath $PptxPath
if (-not $OutDir) {
    $OutDir = Join-Path (Split-Path $pptx.Path -Parent) ("{0}.qa" -f [IO.Path]::GetFileNameWithoutExtension($pptx.Path))
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
try {
    $pp = New-Object -ComObject KWPP.Application
    try { $pp.Visible = $false } catch {}
    $doc = $pp.Presentations.Open($pptx.Path, $true, $false, $false)
    $count = $doc.Slides.Count
    Write-Host ("[PS-QA] Slides: " + $count)
    for ($i = 1; $i -le $count; $i++) {
        $png = Join-Path $OutDir ("slide_{0:D3}.png" -f $i)
        $sl = $doc.Slides.Item($i)
        $sl.Export($png, "PNG", 1600, 900) | Out-Null
        Write-Host ("[QA] slide_" + ("{0:D3}" -f $i) + ".png  " + (Get-Item $png).Length + " bytes") -ForegroundColor Green
    }
    $doc.Close()
    $pp.Quit()
}
catch {
    Write-Host ("[PS-QA] ERROR: " + $_.Exception.Message) -ForegroundColor Red
    try { $pp.Quit() } catch {}
    exit 1
}
$pngs = Get-ChildItem (Join-Path $OutDir "slide_*.png") -EA SilentlyContinue | Sort-Object Name
Write-Host ("[QA] Done. " + $pngs.Count + " slides in " + $OutDir)
