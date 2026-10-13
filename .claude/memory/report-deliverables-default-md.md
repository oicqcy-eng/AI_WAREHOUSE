---
name: report-deliverables-default-md
description: 汇报文件默认只出 MD；DOCX/HTML 按用户明确要求补，DOCX 免费随时可转
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-24T12:35:13.595Z
---

用户偏好（2026-08-24 确认）：输出汇报文件时，**默认只交付 MD**；需要 DOCX/HTML 时用户明确指出，再补。

**成本真相（用户已确认按此建议执行）：** DOCX 由本地 `md-to-docx.js` 脚本从 md 转换，**模型不参与、不消耗模型 token**，随时补转都免费（只多一次工具调用，不到 1% 开销）；真正烧 token 的是 HTML（内容重复、模型要重写版式）。所以「默认只出 MD」是为**流程简单**，不是 DOCX 贵——用户要 DOCX 时痛快补转，不必替用户心疼 token。

**How to apply:** 默认流程 = 写 md 交付（入库留痕）；用户说「DOCX / 可编辑版」→ 直接 `node agent/mes-report-agent/tools/md-to-docx.js <md> <docx> <title>` 补转；用户说「投屏 / HTML / 汇报版」→ 再出 HTML（版式复用 [[report-board-html-style]]）。
