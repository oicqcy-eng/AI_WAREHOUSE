# CHANGELOG

## [1.1.0] - 2026-12-11

### Changed
- **迁移到仓库唯一维护源**：从 `C:\Users\Administrator\.claude\skills\report-to-pptx\` 迁入 `.claude/skills/report-to-pptx/`。原先只存在用户级目录 —— 换机必丢，且与 `.claude/skills/README.md`「本目录为唯一维护源」的定版冲突。
- **去硬编码路径**：`report_to_pptx.ps1` 改用 `$PSScriptRoot` 定位 `md_to_pptx.py`（保留用户级路径作兼容回落）；SKILL.md 命令行示例改为相对仓库根，换机不改。
- **补 frontmatter**：新增 `version` / `lastUpdated`，对齐 `scripts/check-skill-standards.js` 六项标准。

### Verified
- 从仓库路径跑 `问题管制SOP_简易版_2026-11-09.md` → 26 页 PPTX + WPS COM 视觉 QA 全页 PNG 导出，exit 0。

## [1.0.0] - 2026-11-22

### Added
- 初始定版：MD/Excel → 深色投影 PPTX（16:9，深墨蓝 #0A1628 + 青绿信号 #00D9A6 + 琥珀警示 #FFB020）
- MD 解析器：`#` 封面 / `##` 新页 / `###` 小节 / 表格行 → PPT 表格对象
- 表格超 8 行自动拆页并加「（续）」标题
- WPS Kingsoft COM（`KWPP.Application`）逐页导出 PNG 做视觉 QA，无需 LibreOffice

### Verified
- 三厂小簧 2026-11-04 周报 → 34 页 PPT 通过（2026-11-22）

### Known issues
- `scripts/gen-template.py` 为废弃旧方案（会向 PPT 追加 6 张垃圾占位页），保留未删，勿调用
