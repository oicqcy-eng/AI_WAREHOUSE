---
name: issue-barcode-matching-tables
description: sMES 发料条码卡控真值表是 CUS_ESBIssueV2Event / CUS_ESBIssueBarcodeLink；tblWIPBarCode 不含原材料发料条码，用它验证必误判
metadata:
  node_type: memory
  type: reference
  originSessionId: 8f8f0490-29f3-47fc-b2c3-1974f057cb39
  modified: 2026-12-09T03:15:02.708Z
---

排查「当前条码不存在MES中 / 扫码上料」时的**直接证据表**（2026-12-02 连库实测，profile=home）：

- `CUS_ESBIssueV2Event`：发料事件队列，`MatchState` = 待匹配 / 已保留 / 已匹配
- `CUS_ESBIssueBarcodeLink`：匹配落链结果，有行 = 条码已绑定该工单用料清单
- `TBLWIPEQPMATERIALSTATE`：车间上料现况

⛔ **判「料号不一致」不能用 `CUS_ESBIssueV2Event.MATERIALNO` vs `SUBSTITUTE_MATERIALNO`**（2026-12-09 全库实测 3,019 行 / 462 工单，两列 100% 相同，都存实发料号）→ 照此判卡 026 会输出"一致"，掩盖根因。MES 侧期望料号只能从 `TBLOEMOMATERIALLIST` / `TBLOEMOMATERIALLIST_ERP` 取，做两侧交叉（已固化为 `发料查询-SQL.sql` 视角⑤）。另：镜像表 `STDQTY` 有 4,444/7,766 组合等于主表 **SUBSTITUTESTDQTY** 而非 STDQTY，算用量只认主表。

⛔ **`tblWIPBarCode` 不含原材料发料条码**——全库 `BarCodeNo LIKE 'Y1%'` 实测 0 行，连已成功上料工单（MO1012611080003）的 4 张 Y 条码也不在其中。排障卡 024 的 12-01 原版曾用它做 Step 4，照它查必得 0 行 → 会误判成「条码从未进入条码主表」。该卡已于 12-02 纠正。

**三个状态必须分开读**：`已发料`（U9C `MO_IssueDoc`/`MO_IssueDocLine` 领料单过账，看 `SubstituteQty` 是否为 0）≠ `已匹配`（条码绑定工单清单）≠ `已上料`。12-02 实测：已匹配的 105 个工单中 26 个仍未上料；待匹配 1513 行中 998 行超 7 天 —— 积压长期存在，不能当同步时差等待。

**同产品横向对照法**比单工单排查快：`Tbloemomateriallist` JOIN `TBLOEMOBASIS` WHERE PRODUCTNO=... 按 CreateDate 排，清单料号何时切换、是否与实发一致一眼可见。

详见 delivery/projects/hw-spring-mes/ops-knowledge/2026-12-01_..._BOM料号与实发料号不一致.md §5。相关：[[verify-field-from-sql-not-guess]] [[smes-dict-flattens-tables]] [[u9c-issue-check-ops-knowledge-first]]
