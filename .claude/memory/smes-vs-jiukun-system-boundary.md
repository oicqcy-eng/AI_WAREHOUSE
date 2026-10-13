---
name: smes-vs-jiukun-system-boundary
description: 鼎捷sMES vs 老MES(玖坤)两个系统：SQL/数据字典全是sMES，玖坤只涉设备点检表导出，勿混为一套体系
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-11T01:52:36.977Z
---

华纬三厂存在**两套 MES 体系**，勿混：

- **鼎捷 sMES**（新系统，三厂小簧正在实施）：所有 SQL/数据字典/接口开发都在这套上
- **老 MES（玖坤）**（旧系统）：只涉**设备点检表导出**这一件事（8-10 验证确认：无模板导出功能，点检表均手动创建、无法批量导出）

**Why:** 三套系统边界认知错误会导致 SQL/字典查错库、数据迁移范围判断错。U9 ERP 是第三套（发料/来料检接口），三者独立。

**How to apply:**
- 涉及 SQL/数据字典 → 全是 sMES
- 涉及设备点检表历史数据 → 玖坤（需替代方案：后台 DB 提取 / RPA）
- 涉及 U9 → 发料 / IQC 来料检接口对接

相关边界见 [[qms-iqc-needs-u9-pqc-independent]]。
