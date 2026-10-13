---
name: ocr-screenshot-read
description: 截图无法用 Read 读图时，用 Windows 内置 OCR（WinRT）+ InMemoryRandomAccessStream 方案识别
metadata: 
  node_type: memory
  type: reference
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-16T13:42:26.617Z
---

本环境（VSCode extension + 当前模型）Read 工具对图片返回 `[Unsupported Image]`（PNG/JPEG 均不支持，非图片损坏）。用户常投喂 SSMS 截图/报错截图到 `delivery/inbox/`，需要 OCR 提取文字。

**方案（2026-08-16 实测可用）**：Windows 11 内置 OCR（`Windows.Media.Ocr`）经 PowerShell 5.1 调用：
1. 加载 `Add-Type -AssemblyName System.Runtime.WindowsRuntime` + WinRT 类型（ContentType=WindowsRuntime）
2. **关键坑**：`StorageFile.GetFileFromPathAsync` 的 `.Wait()` 会抛 AggregateException（PS 5.1 互操作 bug）——必须用 `.NET ReadAllBytes → InMemoryRandomAccessStream + DataWriter → BitmapDecoder.CreateAsync` 绕过
3. AsTask 泛型反射 helper 获取 WinRT async 的 .NET Task，`Wait(-1)` 后取 `.Result`
4. 脚本须纯 ASCII 编写（PS 5.1 读无 BOM 中文乱码），中文输出写 UTF-8 BOM 文件再 Read
5. 可参考脚本：`tmp/ocr-images.ps1`（保留）

OCR 精度有限（中文列名/函数易误读），SQL 截图识别后**不能照抄**，需连库验证表结构/口径再沉淀。无 tesseract / 无真 python / 无 Windows SDK（无 csc+winmd），WinRT OCR 是唯一本机方案。
