---
name: capability-catalog-lookup
description: 用户要任何文档输出（周报/报表/驾驶舱/管控卡/审计等）时，先查能力总目录匹配编号再出，勿凭记忆猜格式版本
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-12-05T04:26:25.974Z
---

用户要**任何已定版的文档输出**时，先查 `delivery/projects/hw-spring-mes/output/能力总目录.md`，按「请求方式」列匹配自然语言→编号，再去 `定版登记表.md` 取当前定版文件路径。

**Why:** 用户 2026-10-18 反馈——仓库沉淀了大量定版输出（周报/月报/驾驶舱/管控卡/报表等 90 项），但时间久了记不住定版是哪个、也说不清要什么格式，导致需求不明确或输出有偏差。编号（A1/B12/G5）无意义、人记不住，但目录的「请求方式」列是给人话准备的，用户只需说自然语言。

**How to apply:**
- 用户说"出XX周报/报表/驾驶舱/管控卡/简报/审计…"→ **先读能力总目录**匹配，再按定版登记表的路径和格式出，不要凭本会话记忆或猜测模板
- 产出品落在哪：A-F、H 区在 `output/`，**G 区（管控卡/驾驶舱沉淀）在 `knowledge/`** —— 盘点/查找时两处都扫，勿只扫 output/（第一版盘点就漏了 knowledge/ 的管控卡）
- 出完后：数据刷新 = 更新 `定版登记表.md` 的「上次重跑」列；模板改版 = 另记 `版本演进记录.md`
- 用户记不住编号是正常的，不要要求用户报编号；编号是内部索引，人话请求是接口
- 若目录里匹配不到用户描述，列为候选让用户选，勿硬猜
- **跨项目标准不在能力总目录登记版本**：数采标准三件套等真源在仓库 `docs/`（索引真源 = `docs/README.md`），能力总目录只留一条「跨层标准」指向。用户问"新设备采购支持哪些协议/招标条款/到货验收/新项目能否做数采"→ 去 `docs/数采标准化方案_V1.md` + `docs/数采标准附件/`（A~I），不要在 output/ 找、也不要新增编号区重复登记。`output/` 里的数采字典类 xlsx 是**厂区实例数据**，非标准

**2026-12-05 定版口径改版（见 [[transitional-files-cleanup-20261205]]）：**
- 周期汇报类（A 区：周报/月报/简报）**没有固定定版文件**，每次按当期生成，旧实例进归档
- `output/` 只留四类：索引 / 模板与口径真源 / 活数据（脚本要读的 xlsx、SQL、CSV、二维码）/ 可复用成品
- 历次旧实例在 `archive/transitional_20261205/`（附 `_MANIFEST.tsv`），不在 output 堆版本
- 编号集合与定版文件已重排（旧 90 项 → A7/B15/C3/D6/E13/F18/G5/H4），勿再用旧编号取数
- 指针存在性已脚本化：`node scripts/check-registry-pointers.js`（已并入 `validate-contract.js` 第 5 维）

相关：[[hwit-generation-workflow]] [[report-deliverables-default-md]] [[v7-dashboard-lessons]] [[report-board-html-style]] [[transitional-files-cleanup-20261205]]