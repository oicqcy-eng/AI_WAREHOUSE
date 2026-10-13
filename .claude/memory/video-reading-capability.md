---
name: video-reading-capability
description: 视频识别能力组合（video-ocr.ps1 + video-analyze.ps1），处理 inbox 视频投喂；已知中文 OCR 部分识别与 Whisper 静音幻听两个局限
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-10T23:36:46.481Z
---

智能体已具备视频读取能力（2026-10-11 建成），脚本在 `.claude/skills/archive-learning/scripts/`，流程登记在 archive-learning SKILL.md §1.3：

- **video-ocr.ps1** — ffmpeg 抽帧（默认 1帧/2秒, 1200px 宽）+ Windows 内置 WinRT OCR（zh-Hans-CN），结果带时间戳打印并落盘 `ocr_results_*.txt`（UTF-8，规避控制台 GBK 乱码）
- **video-analyze.ps1** — ffmpeg 提取音频（16kHz 单声道 WAV）+ Whisper base 模型中文转写

**两个已知局限**（分析视频时不要误判）：
1. WinRT OCR 对视频帧中文识别不完整（"华纬 sMES" 只认出 "sMES"），英文/数字可靠——中文内容需结合帧截图人工/AI 看图确认
2. Whisper 对低语音量音频会幻听（工厂录屏实测输出"炸面/製作"等无意义词）——转录结果先看量，语音少的视频以 OCR 通道为准

**踩过的坑**（PS 5.1 环境）：`[math]::Floor()` 返回 Double，`.ToString("D2")` 和 `-f "{1:D2}"` 都抛 FormatException，须先 `[int]` 转换；Whisper CLI 不接受 `--repetition_penalty`/`--condition_on_previous_text true`（版本不兼容）；脚本需把 ffmpeg 所在目录注入 PATH，否则 Whisper 子进程找不到 ffmpeg 报 WinError 2。

处理流程中间产物（帧/音频/转录）放 `video_frames_*/`、`video_analysis_*/`，用完即删；原始视频留 inbox。相关：[[image-ocr-utility]] [[ocr-screenshot-read]]
