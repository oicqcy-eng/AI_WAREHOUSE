---
name: image-ocr-utility
description: Windows 内置 OCR 工具使用指南，Claude Code 对话中可直接识别图片
metadata:
  type: reference
---

## OCR 工具

**位置**: `tmp/ocr.ps1`（基于 Windows Media OCR，无需安装额外软件）

**用法**:
```powershell
powershell -File D:/AI_WAREHOUSE/tmp/ocr.ps1 "D:/path/to/image.png"
```

**支持格式**: PNG、JPG、JPEG、GIF、BMP、WebP
**识别语言**: 中文简体 + 英文

## Claude Code 内置图片识别

在 VS Code 的 Claude Code 会话中，**可以直接拖入图片**或**粘贴图片**，Claude 会自动调用 vision API 识别内容。

**触发方式**:
1. 在聊天对话框中粘贴图片（Ctrl+V）
2. 拖拽图片到 VS Code 编辑器
3. 使用 `/capture` 命令截图

**无需任何配置**， Anthropic API 原生支持 vision。
