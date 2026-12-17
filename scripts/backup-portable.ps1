# backup-portable.ps1 — AI-WAREHOUSE 一键备份（换机迁移用）
# ============================================================
# 用途: 打包"git 管不到但工作必需"的仓库外依赖 + 被忽略的客户资料，
#       生成一个 portable zip，拷到新电脑后用 restore-new-pc.ps1 一键还原。
# 备份内容:
#   [1] _claude/       用户级 Claude 配置 + 本项目持久记忆(memory/)
#   [2] _db/           DB 连接凭据 db.local.json（gitignore，不入库）
#   [3] 仓库被忽略资料  各厂 raw/ 原件 + 被忽略快照（不含 delivery/inbox/，见 [5]）
#        （自动用 git ls-files --ignored 枚举）
#        跳过可重建依赖：tmp/、node_modules/、__pycache__/、*.pyc、*.log
#        —— 新电脑靠 npm install / pip 重建，打进 zip 只放大体积且撞 MAX_PATH
#        跳过的依赖树写进 _skipped_deps.txt，还原时按它重建
#   [5] delivery/inbox/ 不备份（2026-12-13 用户定版）——收件暂存区留在本机，
#        归档后资料已进 input/knowledge 层（git 管理），换机无需搬运
#   [4] 记忆对齐提醒：备份前先跑 node scripts\check-memory-sync.js --fix --skills
# 用法:
#   powershell -ExecutionPolicy Bypass -File scripts\backup-portable.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\backup-portable.ps1 -OutDir E:\迁移
#   powershell -ExecutionPolicy Bypass -File scripts\backup-portable.ps1 -Name backup-20260823
#   powershell -ExecutionPolicy Bypass -File scripts\backup-portable.ps1 -IncludeDeps  # 连可重建依赖一起打包（体积大、长路径风险）
# 注意: 需要在仓库目录内执行（脚本用 $PSScriptRoot 定位仓库根，位置无关）
# ============================================================
param(
    [string]$OutDir = "",            # zip 输出目录，默认 = 仓库上一级
    [string]$Name   = "",            # zip 文件名(不带 .zip)，默认 AI-WAREHOUSE-portable-<时间戳>
    [switch]$IncludeDeps             # 连 node_modules/__pycache__ 等可重建依赖一起打包
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot          # scripts/.. = 仓库根
$TimeStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ($OutDir -eq '') { $OutDir = Split-Path -Parent $RepoRoot }
if ($Name   -eq '') { $Name = "AI-WAREHOUSE-portable-$TimeStamp" }
$ZipPath = Join-Path $OutDir ($Name + '.zip')

# 暂存目录必须短：Windows MAX_PATH=260，仓库内已有 215 字符的相对路径，
# 若用 %TEMP%（本机 61 字符）拼路径 → 复制中途 DirectoryNotFoundException 整轮失败。
# 放到盘根短名；不可写时回落 TEMP 并给出警告。
$Staging = Join-Path (Split-Path -Qualifier $RepoRoot) ('aiwbak-' + $TimeStamp)
try {
    New-Item -ItemType Directory -Force -Path $Staging -ErrorAction Stop | Out-Null
} catch {
    $Staging = Join-Path $env:TEMP ('aiwbak-' + $TimeStamp)
    New-Item -ItemType Directory -Force -Path $Staging | Out-Null
    Write-Host "[!] 暂存目录回落 $Staging（较长，超 260 字符的路径可能被跳过）" -ForegroundColor Yellow
}

Write-Host '=== AI-WAREHOUSE 一键备份 ===' -ForegroundColor Cyan
Write-Host "仓库根: $RepoRoot"
Write-Host "输出:   $ZipPath"

# ---- [1] 用户级 Claude 配置 + 本项目记忆 ----
$claudeBase = Join-Path $HOME '.claude'
$projMemory = Join-Path $claudeBase 'projects\d--AI-WAREHOUSE\memory'
if (Test-Path $projMemory) {
    Copy-Item $projMemory (Join-Path $Staging '_claude\memory') -Recurse -Force
    Write-Host "[1] Claude 记忆  → $((Get-ChildItem $projMemory -File).Count) 条"
} else {
    Write-Host '[1] ⚠ Claude 记忆目录未找到，跳过' -ForegroundColor Yellow
}
$usrSettings = Join-Path $claudeBase 'settings.json'
if (Test-Path $usrSettings) {
    $claudeDst = Join-Path $Staging '_claude'
    New-Item -ItemType Directory -Force -Path $claudeDst | Out-Null
    Copy-Item $usrSettings (Join-Path $claudeDst 'settings.json') -Force
    Write-Host '[1] 用户级 settings.json → 已备份'
}

# ---- [2] DB 凭据 ----
$dbLocal = Join-Path $RepoRoot 'agent\mes-implement-expert\config\db.local.json'
if (Test-Path $dbLocal) {
    $dbDst = Join-Path $Staging '_db'
    New-Item -ItemType Directory -Force -Path $dbDst | Out-Null
    Copy-Item $dbLocal (Join-Path $dbDst 'db.local.json') -Force
    Write-Host '[2] DB 凭据 db.local.json → 已备份'
} else {
    Write-Host '[2] ⚠ db.local.json 未找到（新电脑用 db.local.example.json 手工填）' -ForegroundColor Yellow
}

# ---- [2b] tmp 的 npm 清单（gitignore 排除，但还原后 `cd tmp; npm install` 要用）----
$metaDst = Join-Path $Staging '_meta\tmp'
$nMeta = 0
foreach ($mf in 'package.json','package-lock.json') {
    $s = Join-Path $RepoRoot ('tmp\' + $mf)
    if (Test-Path -LiteralPath $s) {
        New-Item -ItemType Directory -Force -Path $metaDst | Out-Null
        Copy-Item -LiteralPath $s -Destination (Join-Path $metaDst $mf) -Force
        $nMeta++
    }
}
if ($nMeta -gt 0) { Write-Host "[2b] tmp npm 清单 → $nMeta 个（还原时放回 tmp/）" }

# ---- [2c] 插件/MCP 注册清单（插件本体 230MB 不打包，只带可照抄的清单）----
$plugSrc = Join-Path $HOME '.claude\plugins'
foreach ($pf in 'installed_plugins.json','known_marketplaces.json') {
    $s = Join-Path $plugSrc $pf
    if (Test-Path -LiteralPath $s) {
        New-Item -ItemType Directory -Force -Path (Join-Path $Staging '_claude\plugins') | Out-Null
        Copy-Item -LiteralPath $s -Destination (Join-Path $Staging ('_claude\plugins\' + $pf)) -Force
        Write-Host "[2c] 插件注册 $pf → 已备份（插件本体需按清单重装）"
    }
}

# ---- [3] 仓库被忽略资料（git 枚举）----
# 排除：tmp/ 临时、*.log 日志、以及可重建依赖（node_modules/__pycache__/*.pyc）
# 可重建依赖新电脑用 npm install / pip 重建，打包只放大体积且最容易撞 MAX_PATH。
$ignored = git -c core.quotepath=false -C $RepoRoot ls-files --others --ignored --exclude-standard 2>$null
$nCopied = 0; $nSkippedDeps = 0; $nSkippedZips = 0; $nPathFail = 0; $nSkippedInbox = 0
$skippedLog = New-Object System.Collections.Generic.List[string]
foreach ($f in $ignored) {
    $rel = $f.Trim('"')                                   # git 可能对特殊字符加引号
    if ($rel -eq '') { continue }
    if ($rel -like 'tmp/*') { continue }                  # 临时目录/依赖，不备份
    if ($rel -like '*.log') { continue }
    if ($rel -match '(^|[\\/])delivery[\\/]inbox[\\/]') { # 收件暂存区不备份（2026-12-13 用户定版）
        $nSkippedInbox++; continue
    }
    # 我们自己的便携备份 zip（命名 AI-WAREHOUSE-portable-*）绝不打进 zip——
    #   防止把上一轮输出（若落在仓库内）再套一层 → 体积爆炸。客户/归档的其它 zip 不受影响。
    if ((($rel -split '[\\/]')[-1] -like 'AI-WAREHOUSE-portable*.zip')) {
        $nSkippedZips++; Write-Host "  [i] 跳过上一轮备份 zip（避免自我嵌套）: $rel" -ForegroundColor DarkGray; continue
    }
    if (-not $IncludeDeps -and ($rel -match '(^|/)node_modules/' -or $rel -match '(^|/)__pycache__/' -or $rel -match '(^|/)\.venv/' -or $rel -match '\.pyc$')) {
        $nSkippedDeps++; $skippedLog.Add($rel); continue
    }
    $src = Join-Path $RepoRoot $rel
    if (-not (Test-Path -LiteralPath $src)) { continue }
    $dst = Join-Path $Staging $rel
    try {
        New-Item -ItemType Directory -Force -Path (Split-Path $dst -Parent) | Out-Null
        Copy-Item -LiteralPath $src -Destination $dst -Force
        $nCopied++
    } catch {
        # 单个文件失败（多为超 260 字符长路径）不得中断整轮备份
        $nPathFail++
        Write-Host "  [!] 跳过（路径/复制失败）: $rel" -ForegroundColor Yellow
    }
}
Write-Host "[3] 被忽略资料（raw/原件+快照）→ $nCopied 个文件"
if ($nSkippedInbox -gt 0) { Write-Host "[3] delivery/inbox/ 收件暂存区已跳过 → $nSkippedInbox 个（2026-12-13 定版：不备份，留本机）" -ForegroundColor Cyan }
if ($nSkippedZips -gt 0) { Write-Host "[3] 上一轮备份 zip 已跳过 → $nSkippedZips 个（避免自我嵌套）" -ForegroundColor DarkGray }
if ($nSkippedDeps -gt 0) {
    Write-Host "[3] 可重建依赖已跳过 → $nSkippedDeps 个（新电脑跑 npm install / pip 重建；如需打包加 -IncludeDeps）" -ForegroundColor Cyan
    Set-Content -Path (Join-Path $Staging '_skipped_deps.txt') -Value $skippedLog -Encoding UTF8
}
if ($nPathFail -gt 0) { Write-Host "[3] ⚠ $nPathFail 个文件复制失败（多为超 260 字符长路径），已列出未中断" -ForegroundColor Yellow }

# ---- [3b] 覆盖边界自检：未跟踪且未忽略 = git 与 zip 两边都不收 ----
# 本脚本只打包 gitignore 的资料（靠 git ls-files --others --ignored 枚举）；
# git clone 只拿已 push 的提交。所以"未跟踪 + 未忽略"的文件两处都不在 → 换机即丢。
# ls-files --others --exclude-standard（不带 --ignored）正是"未跟踪且未忽略"的集合。
$untracked = @(git -c core.quotepath=false -C $RepoRoot ls-files --others --exclude-standard 2>$null | Where-Object { $_ -ne '' })
if ($untracked.Count -gt 0) {
    Write-Host ''
    Write-Host "[3b] ⚠ $($untracked.Count) 个文件『未跟踪且未忽略』—— git 与备份 zip 两边都不收，换机会丢！" -ForegroundColor Red
    Write-Host '     备份前请先 commit（必要时 push）。前 20 个：' -ForegroundColor Yellow
    $untracked | Select-Object -First 20 | ForEach-Object { Write-Host "       $_" -ForegroundColor Yellow }
    if ($untracked.Count -gt 20) { Write-Host "       … 其余 $($untracked.Count - 20) 个见 git status" -ForegroundColor Yellow }
} else {
    Write-Host '[3b] 覆盖边界 OK：无『未跟踪且未忽略』文件' -ForegroundColor Green
}

# 未推送提醒：新电脑 git clone 只拿远端有的东西
# 注意：git 无上游时往 stderr 写 "fatal: no upstream configured"，
#       PS 5.1 在 $ErrorActionPreference='Stop' 下会把 native stderr 包成终止错误直接中断备份，
#       故这两处调用临时降为 Continue。
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$up = ((git -C $RepoRoot rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>$null) | Out-String).Trim()
if ($up) {
    $unpushed = [int](((git -C $RepoRoot rev-list --count '@{u}..HEAD' 2>$null) | Out-String).Trim())
    if ($unpushed -gt 0) { Write-Host "[3b] ⚠ 当前分支 $unpushed 个提交未推送到 $up —— 新电脑 clone 拿不到，请先 git push" -ForegroundColor Yellow }
    else { Write-Host "[3b] 当前分支已全部推送到 $up" -ForegroundColor Green }
} else {
    Write-Host '[3b] ⚠ 当前分支无上游跟踪（未 push 过）—— 新电脑 clone 拿不到本分支任何提交' -ForegroundColor Yellow
}
$ErrorActionPreference = $prevEAP

# ---- manifest ----
$manifest = @"
AI-WAREHOUSE 便携备份清单
备份时间: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
仓库:     $RepoRoot
git HEAD: $(git -C $RepoRoot log -1 --format=%h 2>$null) ($(git -C $RepoRoot branch --show-current 2>$null))
还原:     新电脑 git clone 后运行  scripts\restore-new-pc.ps1 -ZipPath <本zip路径>
内容:     _claude/(用户级Claude配置+记忆)  _db/(DB凭据)  <仓库被忽略资料按相对路径>
记忆对齐: 备份前应跑  node scripts\check-memory-sync.js --fix --skills
可重建依赖: $nSkippedDeps 个未打包（见 _skipped_deps.txt；新电脑 cd tmp; npm install + pip 重建）
复制失败: $nPathFail 个
插件/MCP:  按 bootstrap\claude-plugin-mcp-registry.json 清单重建（插件本体不在 zip 内）
"@
Set-Content -Path (Join-Path $Staging '_manifest.txt') -Value $manifest -Encoding UTF8

# ---- 打包 ----
Write-Host '打包中…' -ForegroundColor Cyan
Compress-Archive -Path (Join-Path $Staging '*') -DestinationPath $ZipPath -CompressionLevel Optimal
$size = [math]::Round((Get-Item $ZipPath).Length / 1MB, 1)
Remove-Item $Staging -Recurse -Force

Write-Host '' -ForegroundColor Cyan
Write-Host "✅ 备份完成 → $ZipPath ($size MB)" -ForegroundColor Green
Write-Host ''
Write-Host '下一步：把 zip 拷到新电脑，' -ForegroundColor Yellow
Write-Host '  1) git clone https://github.com/oicqcy-eng/AI_WAREHOUSE.git' -ForegroundColor Yellow
Write-Host "  2) powershell -ExecutionPolicy Bypass -File scripts\restore-new-pc.ps1 -ZipPath <zip>" -ForegroundColor Yellow
Write-Host '  3) cd tmp; npm install' -ForegroundColor Yellow
