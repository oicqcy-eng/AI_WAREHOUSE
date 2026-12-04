---
name: media-pipeline
description: >
  自媒体视频生成 Skill — 三条路径：全自动化流水线(auto-pipeline)、图文转短视频(image-seq-to-vid)、AI数字人口播(talking-head)。
  Use when: 用户说"帮我做一个视频""生成视频""把图片做成视频""做个口播视频""自媒体视频""自动出片"。
version: 0.1.0
lastUpdated: 2026-12-04
---

# Media Pipeline — 自媒体视频生成

## 概述

为 Claude Code 用户提供一键式自媒体视频生成能力，无需离开对话即可产出 MP4 视频。

## 三种模式

### A. 全自动化流水线（auto-pipeline）
输入主题 → 自动扩写分镜 → 生成配音+画面 → 拼接成片。

**触发词**："帮我做个关于XX的视频"、"自动出片"、"/video-auto <主题>"

**用法**：
```powershell
.\scripts\auto-pipeline.ps1 -Topic "量子计算入门" -Voice zh-CN-YunxiNeural
.\scripts\auto-pipeline.ps1 -Topic "MES系统报工流程" -Style education -OutputDir .\output
```

### B. 图文转短视频（image-seq-to-vid）
投喂图片目录 → Ken Burns 动效 + crossfade 过渡 → 幻灯片视频。

**触发词**："把图做成视频"、"图片转视频"、"/video-img <目录>"

**用法**：
```powershell
.\scripts\image-seq-to-vid.ps1 -ImageDir ".\photos\trip"
.\scripts\image-seq-to-vid.ps1 -ImageDir ".\product_images" -DurationPerSlide 5
```

### C. AI 数字人口播（talking-head）
输入脚本 + 选择虚拟形象 → 调用外部 API 生成口播视频（骨架实现，需外接 D-ID/HeyGen）。

**触发词**："虚拟主持人"、"口播视频"、"/video-talking-head"

## 前置依赖

| 组件 | 版本要求 | 检查命令 |
|------|---------|---------|
| FFmpeg | ≥ 5.0 | `ffmpeg -version` |
| Python | 3.9+ | `"C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe" --version` |
| edge-tts | ≥ 7.0 | `pip show edge-tts` |
| Pillow | ≥ 9.0 | `python -c "import PIL; print(PIL.__version__)"` |

## 输出规范

- 分辨率：1280×720（HD）
- 编码：H.264 (libx264) + AAC
- 码率：视频 2Mbps，音频 192kbps
- 格式：MP4 (pixel format: yuv420p)

## 临时文件管理

所有中间产物写入 `$env:TEMP/media-pipeline-<随机数>/`，生成完成后自动清理。若生成中断，路径会在错误信息中打印，方便手动排查。

## 中文语音选项

详见 [references/voice-options.md](references/voice-options.md)。常用：
- `zh-CN-XiaoxiaoNeural` — 女声，亲切自然
- `zh-CN-YunxiNeural` — 男声，新闻播报风
- `zh-CN-YunjianNeural` — 男声，综艺解说风

## 故障排查

| 现象 | 可能原因 | 处理 |
|------|---------|------|
| ffmpeg not found | PATH 未配置 | 用全路径 `"C:\Program Files\ffmpeg\bin\ffmpeg.exe"` |
| edge-tts 网络错误 | 无法访问 Microsoft TTS 服务器 | 检查代理设置（国内需用代理） |
| 中文显示方块 | 字体缺失 | 确保系统有「微软雅黑」或「SimHei」 |
| 视频时长不对 | ffprobe 读取失败 | 检查音频文件是否完整生成 |
