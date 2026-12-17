---
name: codex-video-editor
description: >
  Codex 高级视频编辑 Skill——文本叠加、高级转场、多轨合成、速度调节、色彩分级等专业编辑能力，与 media-pipeline 互补，适合需要精细控制视频输出的场景。
version: 1.0.0
lastUpdated: 2026-12-04
---

# Codex 高级视频编辑 Skill

## 概述

为已有 media-pipeline 的基础图片转视频能力增加 **高级编辑功能**，包括文本叠加、多种转场效果、多轨合成、速度调节、色彩分级等。

适用场景：MES 报工教学视频、产品演示、培训材料、专业级自媒体内容。

---

## 前置依赖

| 组件 | 版本要求 | 检查命令 |
|------|---------|---------|
| FFmpeg | ≥ 5.0 | `ffmpeg -version` |
| Python | 3.9+ | `python --version` |
| Pillow | ≥ 9.0 | `python -c "import PIL; print(PIL.__version__)"` |
| opencv-python | ≥ 4.5 | `pip show opencv-python` |
| imageio | ≥ 2.20 | `pip show imageio` |

---

## 使用方法

### 1. 添加文本叠加（add-text-overlay）

```powershell
.\scripts\add-text-overlay.py --input input.mp4 --output output.mp4 `
  --text "MES 报工流程第一步" `
  --position bottom-center `
  --font-size 48 `
  --font-color "#FFFFFF" `
  --bg-color "#000000" `
  --bg-opacity 0.6 `
  --duration 3.0
```

参数说明：
- `--input`：输入视频路径
- `--output`：输出视频路径
- `--text`：叠加文本内容
- `--position`：位置（top-left/top-center/top-right/bottom-left/bottom-center/bottom-right/center）
- `--font-size`：字体大小（默认 48）
- `--font-color`：字体颜色，十六进制（默认 #FFFFFF）
- `--bg-color`：背景色，十六进制（可选）
- `--bg-opacity`：背景透明度 0-1（可选）
- `--duration`：显示时长（秒，不填则全程显示）

### 2. 应用高级转场（advanced-transitions）

```powershell
.\scripts\advanced-transitions.py --input-dir ".\clips\" --output output.mp4 `
  --transition wipe-left `
  --duration 0.5 `
  --width 1280 --height 720
```

支持转场类型：
- `fade`：淡入淡出（默认）
- `wipe-left`：向左擦除
- `wipe-right`：向右擦除
- `wipe-up`：向上擦除
- `wipe-down`：向下擦除
- `slide-left`：向左滑入
- `slide-right`：向右滑入
- `zoom-in`：放大进入
- `zoom-out`：缩小退出
- `dissolve`：溶解过渡

### 3. 多轨合成（multi-track-compose）

```powershell
.\scripts\multi-track-compose.py `
  --video-track video.mp4,overlay.mp4 `
  --audio-track voiceover.mp3,background.mp3 `
  --audio-volumes 1.0,0.3 `
  --output final.mp4
```

参数说明：
- `--video-track`：视频轨道列表，逗号分隔路径
- `--audio-track`：音频轨道列表，逗号分隔路径
- `--audio-volumes`：各音频轨道音量（0.0-1.0，逗号分隔）
- `--output`：输出路径

### 4. 速度调节（speed-adjust）

```powershell
.\scripts\edit-video.ps1 --input input.mp4 --output output.mp4 `
  --speed 0.5 `
  --reverse
```

参数说明：
- `--speed`：播放倍速（0.5=慢速，2.0=快速，默认 1.0）
- `--reverse`：倒放
- `--start`：起始时间（秒）
- `--end`：结束时间（秒）

### 5. 色彩分级（color-grade）

```powershell
.\scripts\edit-video.ps1 --input input.mp4 --output output.mp4 `
  --filter cinematic
```

支持滤镜：
- `cinematic`：电影风格
- `warm`：暖色调
- `cool`：冷色调
- `vintage`：复古风格
- `none`：无滤镜（默认）

---

## 与 media-pipeline 配合使用

**工作流示例：**

```powershell
# Step 1: 用 media-pipeline 生成基础图片视频
.\media-pipeline\scripts\image-seq-to-vid.ps1 -ImageDir ".\photos\trip" -DurationPerSlide 5

# Step 2: 用 Codex 编辑器添加文本叠加
.\codex-video-editor\scripts\add-text-overlay.py --input output.mp4 --output final.mp4 --text "标题"

# Step 3: 应用转场效果
.\codex-video-editor\scripts\advanced-transitions.py --input-dir ".\clips\" --output final.mp4 --transition wipe-left

# Step 4: 多轨合成背景音乐
.\codex-video-editor\scripts\multi-track-compose.py --video-track final.mp4 --audio-track voiceover.mp3,bgm.mp3 --audio-volumes 1.0,0.3 --output delivered.mp4
```

---

## 输出规范

- 分辨率：支持 720p / 1080p / 4K（可配置）
- 编码：H.264 (libx264) + AAC
- 格式：MP4
- 像素格式：yuv420p

---

## 故障排查

| 现象 | 可能原因 | 处理 |
|------|---------|------|
| ffmpeg not found | PATH 未配置 | 安装 FFmpeg 或添加到 PATH |
| 字体渲染异常 | 缺少中文字体 | 确保系统有「微软雅黑」或「SimHei」 |
| 转场效果不明显 | 时长过短 | 增加 `--duration` 参数 |
| 音频不同步 | 多轨时长不一致 | 检查各轨道时长，必要时截断 |

---

## 文件结构

```
codex-video-editor/
├── SKILL.md              # 本文件
├── scripts/
│   ├── edit-video.ps1    # 主编辑入口（速度、滤镜、裁剪等）
│   ├── add-text-overlay.py      # 文本叠加
│   ├── advanced-transitions.py  # 高级转场
│   ├── multi-track-compose.py   # 多轨合成
│   └── utils.py               # 公共工具函数
├── templates/
│   ├── news-style.json       # 新闻风格模板
│   ├── tutorial-style.json   # 教程风格模板
│   └── promo-style.json      # 宣传风格模板
└── references/
    └── editing-styles.md     # 编辑风格参考
```