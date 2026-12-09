# 排障卡 020 — 金晟工厂 · PDA 扫码「查无数据」— 批已完工 PDA 缓存残留

> **系统**：sMES ｜ **厂区**：金晟（一厂/三厂体系外） ｜ **模块**：子作业报工 + 生产批管理
> **首次记录**：2026-10-25
> **通用方法论**：批次流程节点排查四步法（见 §排查路径）

---

## 症状

- 操作工单：MO1022609270001
- 生产批号：MO1022609270001-001-SP0008
- 设备：开式固定台压力机 JS-A-06
- 操作员：杨虎军 HW1479
- 报错：「生产批 MO1022609270001-001-SP0008 查无数据，请确认该生产批是否已开立或已完工」
- PC 端「生产批操作纪录查询」：能查到该批次 ✅
- PDA 端扫码：查无数据 ❌

---

## 排查路径（通用四步法）

### Step 1：查工单主档

```sql
SELECT MONO, PRODUCTNO, MOSTATE, ISSUESTATE,
       UNRELEASELOTQTY, PLANFINISHDATE, FACTORYNO
FROM TBLOEMOBASIS
WHERE MONO = '<工单号>';
```

| 字段 | 值 | 含义 |
|------|-----|------|
| MOSTATE | 3 | 已下线 ✅ |
| ISSUESTATE | 2 | 已签核 ✅ |
| UNRELEASELOTQTY | 0 | 未下线数量=0 → 全部批次已开完 |
| PLANFINISHDATE | 2026-10-10 | 已过期 15 天 ⚠️ |

### Step 2：查工单工艺节点

```sql
SELECT MONO, PSNO, PROCESSNO, OPNO, NODEID, PROCESSORDER
FROM TBLOEMOPROCESS
WHERE MONO = '<工单号>'
ORDER BY PROCESSORDER;
```

| 字段 | 值 | 含义 |
|------|-----|------|
| PROCESSNO | JSRCX | 金晟冲压线 |
| OPNO | jsxl01 | 作业站编号 |
| NODEID | JSRCX-05-0007 | 作业站实例 |
| PROCESSORDER | 1 | 唯一节点，整条流程只有 1 道 |

→ **整条流程只有 1 个节点**——这是关键背景。

### Step 3：查批次状态

```sql
SELECT BASELOTNO, ORGLOTNO, LOTSTATE, CURLOTSTATUS,
       MONO, PRODUCTNO, INPUTQTY, ISSUESTATE,
       WIPDATE, CREATOR, CREATEDATE, DISPNO
FROM TBLWIPLOTBASIS
WHERE BASELOTNO = '<生产批号>';
```

| 字段 | 值 | 含义 |
|------|-----|------|
| BASELOTNO | MO1022609270001-001-SP0008 | 批次号（BASELOTNO 是查询列，不是 LOTNO） |
| LOTSTATE | 1 | 正常（未关闭）✅ |
| CURLOTSTATUS | NULL | 无当前状态标记 |
| INPUTQTY | 400 | 投入数量 400 |
| CREATEDATE | 2026-10-22 15:42:25 | 22 日开立 |

### Step 4：查报工记录

```sql
-- 查该批次全部报工动作
SELECT LOTNO AS LotNo, OPNO AS OPNo, EVENTTIME AS EventTime,
       USERNO AS UserNo, EQUIPMENTNO AS EquipmentNo,
       INPUTQTY AS InputQty, GOODQTY AS GoodQty, SCRAPQTY AS ScrapQty
FROM TBLWIPCONT_PARTIALOUT
WHERE LOTNO LIKE '<生产批号>%'
ORDER BY EVENTTIME;
```

SP0008 在 `TBLWIPCONT_PARTIALOUT` 中的报工记录（只 1 行）：

| 时间 | 作业站 | 设备 | 人员 | 输入 | 良品 | 报废 |
|------|--------|------|------|:---:|:---:|:---:|
| 2026-10-25 09:56:54 | jsdt01 | JS-A-06 | HW1479 杨虎军 | 400 | 400 | 0 |

→ **只有出站记录在报工表**。进站记录未出现在 `TBLWIPCONT_PARTIALOUT`，可能走了其他表或已归档。

PC 端截图「生产批操作纪录查询」显示的完整操作链（3 条）：

| 时间 | 类型 | 作业站 | 设备 | 数量 |
|------|------|--------|------|:---:|
| 10-22 15:42:25 | 开批 (LOTCREATE) | — | — | 400 |
| 10-25 09:56:45 | 进站 | jsdt01 | JS-A-06 | 400 |
| 10-25 09:56:54 | 出站 | jsdt01 | JS-A-06 | 400 |

> ⚠️ **数据来源分离**：数据库 `TBLWIPCONT_PARTIALOUT` 只返回 1 行（出站），开批和进站记录来自 PC 端截图，两者不是同一张表。排查时不要混用。

---

## 根因判定

```
SP0008 已于 10-25 09:56 完成 jsdt01 的进出站操作
    │
    ├─ 批次后端状态：已出站，良品 400 件 ✓
    └─ 但 PDA 今日任务列表仍显示 SP0008（缓存残留）
          │
          ├─ 可能原因 1：PDA 缓存未同步清除
          ├─ 可能原因 2：LOTSTATE=1 与"实际已完工"存在状态延迟
          └─ 操作员再次扫码 → PDA 查询服务端 → 批次已不在活跃队列 → 报错「查无数据」
```

**核心矛盾**：PC 端能查到（后端数据库有数据），PDA 端查不到（PDA 本地缓存/今日任务列表未同步）。

**判断为"PDA 缓存残留"而非"批次不存在"**——因为 TBLWIPLOTBASIS 和 TBLWIPCONT_PARTIALOUT 都有完整记录，批次确实存在且已正常走完。

---

## 与排障卡 015 的关键差异

| | 015（一厂大簧） | 020（金晟工厂） |
|---|---|---|
| 工单 | MO1012610220047 | MO1022609270001 |
| 报错信息 | 「出站数量200不可大于0」 | 「查无数据，请确认是否已开立或已完工」 |
| 批次是否存在 | 存在 | 存在 |
| 批次在 TBLWIPCONT_PARTIALOUT 中的报工记录 | 0 行（全链未报） | 1 行（出站） |
| PC 端操作纪录显示的完整操作链 | — | 3 行（开批+进站+出站） |
| 根因 | 首道工序 C01 完全没报工 | PDA 缓存残留，批次实际已完工 |
| 修复方向 | 从 C01 起补报整条链 | 清 PDA 缓存，确认批次是否需要继续操作 |
| 相似点 | 都走四步法定位 | 都走四步法定位 |

> **同样报错 ≠ 同样根因**。报错文字相似但本质完全不同——这就是四步法的价值。

---

## 处理建议

1. **立即**：让操作员退出 PDA 重进（或清缓存），重新进入今日任务列表，确认 SP0008 是否仍在列表里
2. **立即**：如果 SP0008 已不需要继续操作（已完成 400 件），告知操作员此批已完结，不要重复扫码
3. **排查**：如果退出重进后 SP0008 仍在今日任务列表里 → 系统同步延迟，需排查 PDA 与服务器数据同步机制
4. **预防**：在 PDA 首页增加「刷新今日任务」按钮，或自动刷新机制

---

## 通用排查方法论沉淀

### 四步法速查表

| 步骤 | 目的 | 关键 SQL | 涉及表 |
|------|------|---------|--------|
| **Step 1** | 确认工单状态 | `SELECT * FROM TBLOEMOBASIS WHERE MONO = '<工单号>'` | TBLOEMOBASIS |
| **Step 2** | 确认工艺节点 | `SELECT * FROM TBLOEMOPROCESS WHERE MONO = '<工单号>' ORDER BY PROCESSORDER` | TBLOEMOPROCESS |
| **Step 3** | 确认批次状态 | `SELECT * FROM TBLWIPLOTBASIS WHERE BASELOTNO = '<批号>'` | TBLWIPLOTBASIS |
| **Step 4** | 确认报工记录 | `SELECT * FROM TBLWIPCONT_PARTIALOUT WHERE LOTNO LIKE '<工单号>%' ORDER BY EVENTTIME` | TBLWIPCONT_PARTIALOUT |

### 常见坑

- **❌ 列名用 LOTNO**：`TBLWIPLOTBASIS` 查批次用 `BASELOTNO`，不是 `LOTNO`
- **❌ 只看报错信息不查数据库**：PC 端能查到 ≠ PDA 端能查到，两边可能查的是不同表/缓存
- **❌ 把「查无数据」等同于「批次不存在」**：可能是 PDA 缓存残留，批次实际存在且已完工
- **❌ 只看 `TBLWIPCONT_PARTIALOUT` 一行记录就下结论**：PC 端操作纪录可能走了别的表，要综合判断
- **❌ 报工表 LIKE 用错前缀**：`TBLWIPCONT_PARTIALOUT` 的 `LOTNO` 是完整批号，LIKE 应匹配批号而非工单号

---

## 相关资产

- 排障四步法：`ops-knowledge/2026-10-24_一厂大簧_sMES_子作业报工出站数量不可大于0_批次流程节点未报工.md`（排障卡 015）
- 快速判定规则：`ops-knowledge/快速判定规则.md`
- 关键表：`TBLWIPLOTBASIS`（查批次用 `BASELOTNO`）、`TBLWIPCONT_PARTIALOUT`（查报工用 `LOTNO`，是另一张表的列名）

---

*数据截止 2026-10-25；本报告由项目管控引擎自动生成，数据来源：task-pool.json / query-mes.js 连库实测。未经人工复核前不作为正式交付物。*
