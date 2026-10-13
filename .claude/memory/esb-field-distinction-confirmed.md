---
name: esb-field-distinction-confirmed
description: ESB配置问题结论修订：实际为回调目标配置(CALLECID/CALLECIP)缺失，非RESTful URL为空
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-10T12:29:26.201Z
---

**问题**：日志大量出现 `[sMES_EAI.EAIServiceProvider.GetSettings]RESTful URL 1/2/3: ` 错误，初步结论认为RESTful URL为空。

**连库验证结果**（sMES_Home_Prod, EAI_TYPE=1）：
- ERP_WSURL = `http://192.168.200.20:3301/WebService.asmx?wsdl` ✅ 有值
- CALLEDID   = `U9C_DB_Production` ✅ 有值（被调用方系统 ID）
- CALLECID   = `''` (空) ← 实际问题字段
- CALLECIP   = `''` (空) ← 回调回传 IP

**关键区分**：
- `CALLEDID` = 被调用方系统 ID（有值）
- `CALLECID` = 回调回传 ID（空）
- `CALLECIP` = 回调回传 IP（空）
- 日志中 `RESTful URL 1/2/3` 实际对应程序读取的 `CALLEDIP/CALLECID/CALLECIP` 字段，而非 ERP_WSURL

**修正后结论**："回调回传配置（CALLECID/CALLECIP）缺失"

**后续行动**：生成发给鼎捷的确认清单，待业务确认哪些功能依赖这些回调配置。

**相关文件**：
- `ops-knowledge/TROUBLESHOOTING_ESB_RESTFUL_EMPTY.md`（修订版 v2）
- `ops-knowledge/2026-10-10_ESB字段确认清单_致鼎捷.md`