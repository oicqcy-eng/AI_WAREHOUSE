---
name: smes-dictionary-coverage-gap
description: sMES查表结构四层查找：192主字典→09补录68表→设计文档raw原件(580张,773总锚点)→连库；主字典只覆盖生产库1472表13%，"生产有/字典无"1281张=580设计文档可查+701真生产独有(2026-08-23甄审复核确认)
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-23T02:39:42.460Z
---

华纬 sMES 共库（`sMES_Home_Prod`）生产库实测 **1472 张表**；设计文档 `SMES_621数据库设计文档20250313.html` 实际有 **773 张表定义**（771 在生产库）；`agent/mes-implement-expert/data/smes-621/` 主字典只是**按 8 业务模块挑选解析**的 **192 张**（约 25%），**只覆盖生产库 ~13%**（2026-08-23 甄审修正：原记 189，01 中 `tblWIPCONT_PCSNoChangeLog` 拼接节实为 4 表拆分后 +3）。

- **「1281 生产有/字典无」细分**（2026-08-23 甄审复核）：**580 张设计文档本就有**（断连可查 `data/smes-621/raw/` HTML 原件 grep 表名锚点取结构，其中业务核心表 285 张）+ **701 张设计文档也无**（真·生产独有，断连无离线结构，只能连库；其中业务核心前缀 320 张）。校验 191+580+701=1472 ✓
- **68 张核心表补录**：22 个通用 SQL 查询模板实际 `FROM/JOIN` 的核心表不在 192 主字典——已 2026-08-21 连库实测补录 → `data/smes-621/09-core-ops-补录.md`（68 表/1727 列）。⚠️ 甄审复核：其中 **66 张设计文档本就有**（当时未先查 HTML 原件、直接连库实测，路径可选更优）、`TBLWIPCONT_RESOURCE` 为主字典拼接错位误判（01 亦有）、**真·设计文档也无仅 2 张**（`TBLUSRGROUPPRIVCONTROL`/`TBLWIPERFBASIS`）。注意：字典里只有 `TBLUSRUSERBASISGUID` 之类的 **GUID 列名**，不是表本身，别 grep 到列名就当表有
- 其余为平台/系统表（SPC/QC/PM/MSA/MSG/SYS/RPT/BKT备份）按「用到即沉淀」按需补；全量表地图见 `data/smes-621-sql/sMES全量表清单.md+csv`

**Why:** 主字典不是设计文档全量，是 8 模块挑选子集；设计文档 773 表本身是更大的断连资产（580 张可离线查原件）。若只查 192 主字典，会误判"这表没有/结构未知"，而核心报工/权限/生产批表的实际结构在补录文件 + 设计文档原件里。
**How to apply:** 查 sMES 表结构 → ① 192 主字典（08 模块文件）→ ② 09-core-ops-补录.md（68 核心表）→ ③ `data/smes-621/raw/` 设计文档 HTML 原件（580 张，grep 表名锚点）→ ④ 都没有则查 sMES全量表清单.md 确认存在后按需连库验证。查字典用 `grep -i` 别 `grep`，且留意 GUID 列名伪命中。关联 [[u9c-db-connected]]、[[db-asset-layering-policy]]、[[smes-vs-lims-system-boundary]]。
