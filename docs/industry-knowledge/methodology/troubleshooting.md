# 三、处理问题

> 排障卡模板、快速判定规则、案例库索引

---

## 3.1 排障卡模板

见 [`management-framework.md`](./management-framework.md#25-排障卡沉淀规范)

---

## 3.2 快速判定规则

### 子类报错 → 根因速查

| 报错关键词 | 大概率根因 | 优先查 |
|-----------|-----------|--------|
| "出站数量不可大于0" | 前道工序未报工 → 在制品=0 | Step 3（报工记录） |
| "查无数据，请确认是否已开立或已完工" | ①批次不存在 ②PDA缓存残留 | Step 3 + Step 4 |
| "条码不存在 ESB_MATERIALLOTNO" | ESB 物料批号未同步 | 查 ESB 表 |
| "已报过" / "重复报工" | 该工序已报工 | Step 4 查报工历史 |
| "流程未签核" | `TBLOEMOBASIS.ISSUESTATE ≠ 2` | Step 1 |
| "二维码打印失败" | 产品-流程未绑定 | 查 `TBLPRDPRODUCTPROCESS` |
| "主键冲突" | 导入数据有重复 | 查 `PRIMARY KEY` 约束 |
| "无产品流程" | `TBLPRDPRODUCTPROCESS` 无记录 | 新同步产品必查此表 |
| "查无数据"（PC能查到，PDA查不到） | PDA缓存残留 | Step 3 + Step 4 对比 |

### 同报错不同根因的案例

| 报错 | 案例 | 实际根因 |
|------|------|---------|
| "出站数量不可大于0" | 015（一厂大簧） | 首道工序 C01 完全没报，在制品=0 |
| "出站数量不可大于0" | 011（一厂大簧） | 中间工序 C04 漏报，在制品不足 |
| "查无数据" | 020（金晟） | 批次已完工，PDA 缓存残留 |

---

## 3.3 案例库索引

| 编号 | 厂区 | 报错 | 根因 | 排障卡 |
|------|------|------|------|--------|
| 011 | 一厂大簧 | 出站数量不可大于0 | 中间工序 C04 漏报 | `2026-10-08_一厂大簧_sMES_子作业报工出站数量不可大于0.md` |
| 015 | 一厂大簧 | 出站数量不可大于0 | 首道工序 C01 完全没报 | `2026-10-24_一厂大簧_sMES_子作业报工出站数量不可大于0_批次流程节点未报工.md` |
| 020 | 金晟 | PDA扫码查无数据 | 批次已完工，PDA缓存残留 | `2026-10-25_金晟_sMES_PDA扫码查无数据_批已完工PDA缓存残留.md` |

### 同根因分类

**首道工序未报工**：
- 015（一厂大簧）：CS04 流程仅 1 节点，批次从未报工
- 011（一厂大簧）：CS18 流程完整，但中间工序 C04 漏报

**PDA 缓存类**：
- 020（金晟）：批次已完工，PDA 今日任务列表缓存残留

---

## 3.4 数据验证四步法（MES 专项版）

| 步骤 | 目的 | 关键 SQL | 涉及表 |
|------|------|---------|--------|
| **Step 1** | 确认工单状态 | `SELECT * FROM TBLOEMOBASIS WHERE MONO = '<工单号>'` | TBLOEMOBASIS |
| **Step 2** | 确认工艺节点 | `SELECT * FROM TBLOEMOPROCESS WHERE MONO = '<工单号>' ORDER BY PROCESSORDER` | TBLOEMOPROCESS |
| **Step 3** | 确认批次状态 | `SELECT * FROM TBLWIPLOTBASIS WHERE BASELOTNO = '<批号>'` | TBLWIPLOTBASIS |
| **Step 4** | 确认报工记录 | `SELECT * FROM TBLWIPCONT_PARTIALOUT WHERE LOTNO LIKE '<批号>%' ORDER BY EVENTTIME` | TBLWIPCONT_PARTIALOUT |

### 关键列名提醒

| 表 | 查批号的列名 | 查报工的列名 |
|----|-----------|------------|
| TBLWIPLOTBASIS | **BASELOTNO**（不是 LOTNO） | — |
| TBLWIPCONT_PARTIALOUT | — | **LOTNO** |
| TBLOEMOBASIS | MONO | MOSTATE(状态) / ISSUESTATE(签核) |
| TBLOEMOPROCESS | MONO | OPNO(作业站) / PROCESSORDER(工序序) |

---

*最后更新：2026-10-25*
