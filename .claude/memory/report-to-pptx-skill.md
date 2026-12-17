---
name: report-to-pptx-skill
description: 自建 skill report-to-pptx——周报/管控卡/进度表 MD/Excel 一键转深色投影版 PPTX，已实测 34 页周报全流程通过
metadata:
  node_type: memory
  type: project
  originSessionId: 8489936b-61e8-4208-bfdb-e2d38ed30cb7
  modified: 2026-11-22T09:47:23.673Z
---

自建 skill `report-to-pptx`（2026-11-22 定版）。**2026-12-11 已迁到仓库唯一维护源 `.claude/skills/report-to-pptx/`**（原先只存在 `C:\Users\Administrator\.claude\skills\`，换机必丢）；入口脚本已改为 `$PSScriptRoot` 相对定位，不再硬编码 C 盘路径。

**Why**：用户高频做周报/管控卡/项目周期汇报 PPT，市面上无现成对口 skill；已有 project-control-agent / report-board / progress-tracking-table 只出 MD/HTML/Excel，缺 PPT 出口。

**How to apply**：
- 入口：`scripts\report_to_pptx.ps1 -InPath <md/xlsx>`（参数名用 `-InPath/-ReportType/-TitleText`，**勿用 `$Input`——PS 保留变量**）
- 核心：`scripts\md_to_pptx.py`（无模板直出，16:9，深墨蓝 #0A1628 + 青绿 #00D9A6 + 琥珀 #FFB020，表格超 8 行自动拆页加"（续）"）
- 本机 Python 必须用 `py` 启动器（`python` 是 Microsoft Store 占位符，exit 49）
- PS1 必须 UTF-8 with BOM（[[bootstrap-config-hub]] 铁律）
- 依赖 python-pptx 1.0.2 / openpyxl / pandas（已装）
- `scripts\gen-template.py` 已废弃（旧模板方案会向 PPT 追加 6 张垃圾占位页），保留未删（权限拒绝），可手动删
- 已实测：三厂小簧 2026-11-04 周报 → 34 页 PPT 通过（2026-11-22）

关联：[[report-board-html-style]]（同款配色）、[[report-deliverables-default-md]]（PPT 属"按需补"格式）
