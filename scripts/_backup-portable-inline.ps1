# backup-portable-inline.ps1 -- portable backup with path-length handling
param(
    [string]$OutDir = "D:\",
    [string]$Name   = "AI-WAREHOUSE-portable-20261123"
)

$ErrorActionPreference = 'Stop'
$ts       = Get-Date -Format "yyyyMMdd-HHmmss"
$staging  = Join-Path $env:TEMP ("aiw-portable-" + $ts)
New-Item -ItemType Directory -Force -Path $staging | Out-Null
$cld      = Join-Path $staging "_claude"
$dbd      = Join-Path $staging "_db"
New-Item -ItemType Directory -Force -Path $cld  | Out-Null
New-Item -ItemType Directory -Force -Path $dbd  | Out-Null

$outDirStr = [string]$OutDir
$nameStr    = [string]$Name

Write-Host "=== AI-WAREHOUSE Portable Backup ===" -ForegroundColor Cyan
Write-Host ("Output dir: " + $outDirStr)

# [1] Claude settings + memory
$sjson = Join-Path $HOME ".claude\settings.json"
$mmdir = Join-Path $HOME ".claude\projects\d--AI-WAREHOUSE\memory"
if (Test-Path $sjson) {
    Copy-Item $sjson (Join-Path $cld "settings.json") -Force
    Write-Host "[1a] settings.json -> backed up"
} else { Write-Host "[1a] WARNING: settings.json not found" -ForegroundColor Yellow }
if (Test-Path $mmdir) {
    Copy-Item $mmdir (Join-Path $cld "memory") -Recurse -Force
    $mc = (Get-ChildItem $mmdir -File -ErrorAction SilentlyContinue).Count
    Write-Host ("[1b] Memory files -> " + $mc + " items")
} else { Write-Host "[1b] WARNING: memory/ not found" -ForegroundColor Yellow }

# [2] DB credentials
$dbf = Join-Path "D:\AI_WAREHOUSE" "agent\mes-implement-expert\config\db.local.json"
if (Test-Path $dbf) {
    Copy-Item $dbf (Join-Path $dbd "db.local.json") -Force
    Write-Host "[2] db.local.json -> backed up"
} else { Write-Host "[2] WARNING: db.local.json not found" -ForegroundColor Yellow }

# [3] bootstrap sensitive files
$broot = Join-Path "D:\AI_WAREHOUSE" "bootstrap"
Copy-Item (Join-Path $broot "settings.user.local.json") (Join-Path $staging "bootstrap_settings.user.local.json") -Force -ErrorAction SilentlyContinue
Write-Host "[3a] bootstrap/settings.user.local.json -> backed up"
$feEnv = Join-Path $broot "freellmapi.local\.env"
$fdb   = Join-Path $broot "freellmapi.local\freeapi.db"
$fshm  = Join-Path $broot "freellmapi.local\freeapi.db-shm"
$fwal  = Join-Path $broot "freellmapi.local\freeapi.db-wal"
if (Test-Path $feEnv) {
    Copy-Item $feEnv (Join-Path $staging "freellmapi.env") -Force
    Write-Host "[3b] freellmapi.env -> backed up"
}
if (Test-Path $fdb) {
    Copy-Item $fdb (Join-Path $staging "freeapi.db") -Force
    Write-Host "[3c] freeapi.db -> backed up"
}
if (Test-Path $fshm) { Copy-Item $fshm (Join-Path $staging "freeapi.db-shm") -Force -ErrorAction SilentlyContinue }
if (Test-Path $fwal) { Copy-Item $fwal (Join-Path $staging "freeapi.db-wal") -Force -ErrorAction SilentlyContinue }

# [4] git ls-files ignored materials (skip tmp/, .venv/, node_modules/)
$repoRoot = "D:\AI_WAREHOUSE"
$ignoredList = & git -c core.quotepath=false -C $repoRoot ls-files --others --ignored --exclude-standard 2>$null
$nCopied = 0
foreach ($line in $ignoredList) {
    $rel = $line.Trim('"').Trim()
    if ($rel -eq "") { continue }
    if ($rel -like "tmp/*" -or $rel -like "*/__pycache__/*" -or $rel -like "*/.venv/*" -or $rel -like "node_modules/*") { continue }
    $src = Join-Path $repoRoot $rel
    if (-not (Test-Path $src)) { continue }
    try {
        $dst = Join-Path $staging $rel
        New-Item -ItemType Directory -Force -Path (Split-Path $dst -Parent) | Out-Null
        Copy-Item $src $dst -Force
        $nCopied++
    } catch {
        Write-Host ("  [SKIP] path too long: " + $rel.Substring(0, [Math]::Min(80, $rel.Length))) -ForegroundColor DarkGray
    }
}
Write-Host ("[4] Ignored repo materials (raw/inbox/snapshots) -> " + $nCopied + " files")

# manifest
$headHash = & git -C $repoRoot rev-parse --short HEAD 2>$null
$branch   = & git -C $repoRoot branch --show-current 2>$null
$manifestContent = "AI-WAREHOUSE Portable Backup Manifest`n"
$manifestContent += "Backup Time: " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "`n"
$manifestContent += "Repo:        " + $repoRoot + "`n"
$manifestContent += "git HEAD:    " + $headHash + " (" + $branch + ")`n"
$manifestContent += "`nContents:`n"
$manifestContent += "  _claude/           User-level Claude config (settings.json) + project memory (memory/)`n"
$manifestContent += "  _db/               DB connection credentials (db.local.json)`n"
$manifestContent += "  bootstrap_settings.user.local.json  Bootstrap repo config true value`n"
$manifestContent += "  freellmapi.env / freeapi.db / shm / wal   FreeLLMAPI credentials and database`n"
$manifestContent += "  <other paths>      raw/ originals + delivery/inbox/ inputs + other gitignore materials`n"
$manifestContent += "`nRestore on new PC:`n"
$manifestContent += "  1) git clone https://github.com/oicqcy-eng/AI_WAREHOUSE.git`n"
$manifestContent += "  2) powershell -ExecutionPolicy Bypass -File scripts\restore-new-pc.ps1 -ZipPath <this_zip>`n"
$manifestContent += "  3) cd tmp; npm install`n"
Set-Content -Path (Join-Path $staging "_manifest.txt") -Value $manifestContent -Encoding UTF8

# zip
$zipExt = ".zip"
$zipPath = Join-Path $outDirStr ($nameStr + $zipExt)
Write-Host "Packaging..." -ForegroundColor Cyan
Compress-Archive -Path (Join-Path $staging "*") -DestinationPath $zipPath -CompressionLevel Optimal
$size = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "" -ForegroundColor Cyan
Write-Host ("SUCCESS -> " + $zipPath + " (" + $size + " MB)") -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1) Copy this zip to USB drive" -ForegroundColor White
Write-Host "  2) On new PC: scripts\restore-new-pc.ps1 -ZipPath <zip>" -ForegroundColor White
Write-Host "  3) cd tmp; npm install" -ForegroundColor White
