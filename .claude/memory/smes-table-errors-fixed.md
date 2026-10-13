---
name: smes-table-errors-fixed
description: sMES工单主表是TBLOEMOBASIS（字段MONO），不是TBLORDERBASIS；产品流程需两步查询：TBLPRDPRODUCTPROCESS→TBLPRSPROCESSBASIS。09-25复盘时修正了所有排障卡和系统文档。
metadata:
  node_type: memory
  type: reference
  date: 2026-09-25
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-25T04:09:11.471Z
---

## 错误修正（2026-09-25）

### 错误 1：工单主表名写错
- **错误**：`TBLORDERBASIS WHERE ORDERNO LIKE '%工单号%'`
- **正确**：`TBLOEMOBASIS WHERE MONO LIKE '%工单号%'`
- **影响**：`TBLORDERBASIS` 存的是系统配置项（按钮、仓库、设备），不是生产工单
- **教训**：首次排查就查错了表，导致 005/006/007/008 全部误判

### 错误 2：产品流程查询路径错误
- **错误**：`SELECT * FROM TBLPRSPROCESSBASIS WHERE PROCESSNO LIKE '%产品编码%'`
- **正确**：先 `TBLPRDPRODUCTPROCESS WHERE PRODUCTNO LIKE '%产品编码%'` 拿到 PROCESSNO，再查 `TBLPRSPROCESSBASIS WHERE PROCESSNO = '<流程编号>'`
- **教训**：PROCESSNO 存的是流程编号（如 CS05），不是产品编码

### 已修正文件
- `ops-knowledge/快速判定规则.md` — 核心表清单 + SQL 模板 + 流程图
- `ops-knowledge/U9C表映射速查.md` — 表映射表 + 排查流程
- `ops-knowledge/2026-09-24_*_*.md` — 排障卡 005/006/007 的 SQL 和步骤
- `ops-knowledge/2026-09-25_*全量未同步*.md` — 标 ⚠️ 废弃
- `ops-knowledge/2026-09-25_*数据已同步*.md` — 正确结论
- `.claude/skills/troubleshoot-mes/references/system-map.md` — 路由表
