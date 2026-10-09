# system-map — 排查路由表

> **用途**：收到报错证据后，快速定位「去哪个系统 → 用哪个 profile → 进入哪条排查路径」。
> **边界**：本文件**只做路由**，不做第二套知识库。真正的 SQL、表、字段、根因、历史案例全部留在 `ops-knowledge/`。

---

## 路由表

| 特征（报错关键词） | 系统 | Profile | 排查入口 | Evidence |
|---|---|---|---|---|
| 没有产品流程 / 二维码打印失败 | sMES_Home_Prod | `home` | 产品流程检查 → `TBLPRDPRODUCTPROCESS` → `TBLPRSPROCESSBASIS` | CONFIRMED |
| 工单不存在 / 上不了料 / 条码不存在 | sMES_Home_Prod | `home` | 工单基础资料 → `TBLOEMOBASIS` → 生产批 → `TBLWIPLOTBASIS` → ESB | CONFIRMED |
| 扫码上料数量核对 / 发料异常 | sMES_Home_Prod | `home` | 发料明细 → `Tbloemomateriallist` | CONFIRMED |
| 页面空白 / 按钮消失 / 无权限 | sMES_Home_Prod | `home` | 用户群组权限 → `TBLOPUSERBASIS` → `TBLOPGROUPPERMISSION` | CONFIRMED |
| License许可异常 / 序列号授权 | U9C | `u9c` | License 层校验 → 鼎捷支持 | CONFIRMED |
| 重庆厂区报工 / 数采 | 重庆 sMES | `cq` | 工单/报工表 | CONFIRMED |
| LIMS 检验 / 实验室数据 | LIMS | 待接入 | **NEEDS_CONFIRMATION** | NEEDS_CONFIRMATION |
| 老 MES 玖坤点检表 | 玖坤 MES | 待接入 | **NEEDS_CONFIRMATION** | NEEDS_CONFIRMATION |

---

## 置信度定义

| 级别 | 含义 | 行为 |
|------|------|------|
| **CONFIRMED** | 截图/报错中有明确证据（页面标题、系统名、明确的错误文案） | 允许进入只读查询 |
| **INFERRED** | 根据报错特征推断，但无直接证据 | 展示推断依据，等用户确认后再查 |
| **NEEDS_CONFIRMATION** | 无已知排查路径 | 不查库，说明缺什么，建议用户提供更多信息 |

---

## 详细排查路径

### sMES_Home_Prod（`--profile home`）

| 场景 | 表 | 关键 SQL |
|------|----|---------|
| 产品流程缺失 | `TBLPRDPRODUCTPROCESS` → `TBLPRSPROCESSBASIS` | `SELECT PRODUCTNO, PROCESSNO, ISSUESTATE FROM TBLPRDPRODUCTPROCESS WHERE PRODUCTNO LIKE '%<产品编码>%'` |
| 工单不存在 | `TBLOEMOBASIS` | `SELECT MONO, MOSTATE, PRODUCTNO, MOQTY FROM TBLOEMOBASIS WHERE MONO LIKE '%<工单号>%'` |
| 生产批不存在 | `TBLWIPLOTBASIS` | `SELECT BASELOTNO, MONO, PRODUCTNO, LOTSTATE FROM TBLWIPLOTBASIS WHERE MONO LIKE '%<工单号>%'` |
| ESB 同步状态 | `esb_iqc_receipt_outbox` | `SELECT sync_status, last_error, created_time FROM esb_iqc_receipt_outbox WHERE item_code='<产品编码>' ORDER BY created_time DESC` |
| 发料明细 | `Tbloemomateriallist` | `SELECT MONO, REQUIREQTY, ORGMATERIALQTY FROM Tbloemomateriallist WHERE MONO='<工单号>'` |
| 用户权限 | `TBLOPUSERBASIS` + `TBLOPGROUPPERMISSION` | `SELECT u.USERNAME, g.GROUPNO, p.PRIVTYPE, p.MENU_NO FROM TBLOPUSERBASIS u LEFT JOIN TBLOPGROUPBASIS g ON u.GROUPNO=g.GROUPNO LEFT JOIN TBLOPGROUPPERMISSION p ON g.GROUPNO=p.GROUPNO WHERE u.USERNAME='<工号>'` |

> 完整 SQL 模板和根因链见 `ops-knowledge/快速判定规则.md`

### 重庆 sMES（`--profile cq`）

| 场景 | 表 | 关键 SQL |
|------|----|---------|
| 工单/报工查询 | 按需 | 参照 sMES 路径，profile 换为 `cq` |

### U9C（`--profile u9c`）

| 场景 | 说明 |
|------|------|
| License 异常 | License 层校验在应用层，不在数据库。联系鼎捷支持。 |
| 申购/采购/付款 | 参照 `ops-knowledge/U9C表映射速查.md` |

---

## 工具链

| 资产 | 路径 | 用途 |
|------|------|------|
| OCR | `.claude/skills/archive-learning/scripts/ocr.ps1` | 截图精确字符提取 |
| 连库查询 | `agent/mes-implement-expert/tools/query-mes.js` | 多 profile 只读查询 |
| 排障知识 | `delivery/projects/hw-spring-mes/ops-knowledge/` | 表映射、判定规则、历史排障卡 |
| 知识归档 | `.claude/skills/archive-learning/` | 排障卡 Draft → 用户确认 → 正式入库 |

---

## 更新日志

| 日期 | 更新内容 | 来源 |
|------|---------|------|
| 2026-09-25 | 初版建立，覆盖 sMES/重庆/U9C 三个 CONFIRMED 系统 + LIMS/玖坤 NEEDS_CONFIRMATION | ops-knowledge 现有排障资产 |