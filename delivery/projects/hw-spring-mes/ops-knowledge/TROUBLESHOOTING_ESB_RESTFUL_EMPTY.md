# 排障卡草稿：ESB/ERP 接口配置疑似缺失（修订版）

> **系统**：sMES ｜ **类别**：ESB_RESTFUL_EMPTY ｜ **生成时间**：2026-10-09T15:48:14
>
> **⚠️ 2026-10-10 审计修订**：原结论"RESTful URL 为空"不准确，实际为回调目标配置缺失。

---

## 症状

日志大量出现：
```
[sMES_EAI.EAIServiceProvider.GetSettings]RESTful URL 1: |
[sMES_EAI.EAIServiceProvider.GetSettings]RESTful URL 2: |
[sMES_EAI.EAIServiceProvider.GetSettings]RESTful URL 3: select * from tblsyserpsetting A where A.EAI_TYPE = 1|
```

**观测统计**（74天/625,361条日志）：
- ESB_RESTFUL_EMPTY 共 435,237 次（占全部 ERROR 的 70%）
- 分为 3 个聚类（url1/url2/url3），各约 145,079 次
- 从 2026-06-01 持续至 2026-10-10，每日均有记录

---

## 连库验证结果

### tblsyserpsetting 表配置

| 字段 | EAI_TYPE=0 (MMP) | EAI_TYPE=1 (OTHER) | EAI_TYPE=3 |
|------|------------------|-------------------|------------|
| ERP_WSURL | '' (空) | `'http://192.168.200.20:3301/WebService.asmx?wsdl'` | `'http://'` (不完整) |
| CALLEDIP | null | `'192.168.200.16'` | null |
| CALLEDID | null | `'U9C_DB_Production'` | null |
| **CALLECID** | null | **''** (空字符串) | null |
| CALLECIP | null | **''** (空字符串) | null |
| ESIDEFAULT | 0 | 0 | 1 |
| ISSUESTATE | null | 2 | 2 |

### 关键发现

1. **ERP_WSURL 不为空**：EAI_TYPE=1 的 ERP_WSURL 有有效值 `http://192.168.200.20:3301/WebService.asmx?wsdl`
2. **CALLEDID 有值**：EAI_TYPE=1 的 CALLEDID='U9C_DB_Production'（**注意：不是 CALLECID**）
3. **CALLECID 为空**：EAI_TYPE=1 的 **CALLECID=''**（空字符串）← 这是问题字段
4. **CALLECIP 为空**：回调服务器 IP 未配置
5. **字段区分**：
   - `CALLEDID` = 调用目标系统 ID（如 U9C_DB_Production）✓ 已配置
   - `CALLECID` = 回调回传 ID ✗ 为空
   - `CALLECIP` = 回调回传 IP ✗ 为空
6. **日志含义**：`RESTful URL 1/2/3` 实际对应程序读取的 `CALLEDIP/CALLECID/CALLECIP` 字段，而非 ERP_WSURL

---

## 修正后的结论

| 原结论 | 修正后 |
|--------|--------|
| "RESTful URL 1/2/3 为空" | **"回调回传配置（CALLECID/CALLECIP）缺失"** |
| ESB 接口配置缺失 | **ERP_WSURL 和 CALLEDID 已配置，但回调回传地址（CALLECID/CALLECIP）未配置** |
| 需检查 URL 字段 | **需检查 CALLEDID（已配置）/CALLECID（空）/CALLECIP（空）** |

---

## 字段说明（待鼎捷确认）

| 字段名 | 当前值 | 可能含义 | 确认状态 |
|--------|--------|---------|---------|
| `ERP_WSURL` | `http://192.168.200.20:3301/WebService.asmx?wsdl` | ERP WebService 地址 | ✅ 已配置 |
| `CALLEDIP` | `192.168.200.16` | 被调用方 IP（U9C） | ✅ 已配置 |
| `CALLEDID` | `U9C_DB_Production` | 被调用方系统 ID | ✅ 已配置 |
| `CALLECID` | `''` (空) | **回调回传 ID** | ❌ 未配置 |
| `CALLECIP` | `''` (空) | **回调回传 IP** | ❌ 未配置 |

> **重要区分**：`CALLEDID`（被调用方 ID）与 `CALLECID`（回调回传 ID）是两个不同字段，前者有值，后者为空。

---

## 建议核查步骤

```sql
-- 1. 确认回调配置
SELECT EAI_TYPE, ERP_NAME, 
       ERP_WSURL,
       CALLEDIP, CALLEDID,
       CALLECIP, CALLECID
FROM tblsyserpsetting
WHERE EAI_TYPE IN (1, 3);

-- 2. 检查哪些功能依赖 CALLEDID/CALLECID
-- 需要联系鼎捷确认 EAIServiceProvider.GetSettings() 方法的读取逻辑
```

---

## 影响评估

- **数据事实**：CALLECID 和 CALLECIP 为空，这是确定的
- **业务影响**：待确认 — 需知道哪些功能依赖这些回调配置
- **修复建议**：联系鼎捷确认 CALLEDID/CALLECID/CALLECIP 应该配置为什么值

---

## 修订记录

| 日期 | 修订内容 |
|------|---------|
| 2026-10-09 | 初始版本：结论"RESTful URL 为空" |
| 2026-10-10 | 审计修订：发现 ERP_WSURL 有值，实际为空的是 CALLEDID/CALLECID/CALLECIP |

---

> **状态**：UNVERIFIED（需确认回调配置缺失的业务影响）
> **优先级**：待业务确认后定级