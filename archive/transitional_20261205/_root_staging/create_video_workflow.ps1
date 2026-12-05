"""
完整视频工作流示例：从图片生成视频，添加文本，合成背景音乐
用法：.\\create_video_workflow.ps1 -ImageDir ".\test_photos" -Output "final_video.mp4"
"""
param(
    [Parameter(Mandatory = $true)][string]$ImageDir,
    [Parameter(Mandatory = $true)][string]$Output
)

# 1. 生成基础视频（使用 media-pipeline 的 image-seq-to-vid）
$baseVideo = Join-Path $env:TEMP "base_video.mp4"
.\media-pipeline\scripts\image-seq-to-vid.ps1 -ImageDir $ImageDir -OutputPath $baseVideo

# 2. 添加文本叠加
$labeledVideo = Join-Path $env:TEMP "labeled_video.mp4"
.\codex-video-editor\scripts\add-text-overlay.py `
    --input $baseVideo `
    --output $labeledVideo `
    --text "MES 报工流程" `
    --position bottom-center `
    --font-size 48 `
    --font-color "#FFFFFF" `
    --bg-color "#000000" `
    --bg-opacity 0.6

# 3. 多轨合成背景音乐
$finalVideo = $Output
.\codex-video-editor\scripts\multi-track-compose.py `
    --video-tracks $labeledVideo `
    --audio-tracks ".\bgm.mp3" `
    --audio-volumes 1.0,0.3 `
    --output $finalVideo

Write-Host "视频生成完成: $finalVideo" -ForegroundColor Green
Write-Host "请在 output 目录查看最终视频" -ForegroundColor Cyan