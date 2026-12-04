<#
.SYNOPSIS
    AI 数字人口播视频生成（骨架实现）
.DESCRIPTION
    当前为占位符版本。运行时会提示用户选择外部服务商（D-ID / HeyGen / Synthesia），
    并预留 API 调用接口。后续接入具体服务商后替换 placeholder 逻辑。
.PARAMETER Script
    口播脚本文本（必填）
.PARAMETER Avatar
    虚拟形象名称/ID（可选，留空则列出可用形象供选择）
.PARAMETER Voice
    TTS 语音 ID（可选，默认 zh-CN-YunxiNeural）
.PARAMETER OutputPath
    输出视频路径
.EXAMPLE
    .\talking-head.ps1 -Script "欢迎观看本期视频..."
    .\talking-head.ps1 -Script $script -Avatar "anna" -Voice zh-CN-XiaoxiaoNeural
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$Script,

    [string]$Avatar = "",
    [string]$Voice = "zh-CN-YunxiNeural",
    [string]$OutputPath = ""
)

$ErrorActionPreference = "Stop"

Write-Host "=== Media Pipeline: Talking Head ===" -ForegroundColor Cyan
Write-Host "注意：此模块为骨架实现，需要外接数字人 API 服务。" -ForegroundColor Yellow
Write-Host ""

# 列出推荐服务商
Write-Host "推荐服务商：" -ForegroundColor White
Write-Host "  1. D-ID   (did.ai)   — 免费额度试用，API 成熟"
Write-Host "  2. HeyGen (heygen.com) — 画质优秀，有中文支持"
Write-Host "  3. Synthesia (synthesia.io) — 企业级，成本高"
Write-Host ""

Write-Host "下一步操作：" -ForegroundColor White
Write-Host "  1. 在上述平台注册账号并获取 API Key"
Write-Host "  2. 将 API Key 保存到 .env 文件（KEY_DID / KEY_HEYGEN）"
Write-Host "  3. 修改此脚本中的 call_external_api() 函数实现具体对接"
Write-Host ""

Write-Host "当前脚本已就绪，等待接入外部服务后可直接运行。" -ForegroundColor Green
exit 0
