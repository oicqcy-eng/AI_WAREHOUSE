---
name: smes-equipment-checkup-fields
description: sMES设备点检两个关键字段易混——IsEnabled（是否执行点检）≠ ISSUESTATE（签核状态），以实际数据验证为准
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-11T05:16:37.132Z
---

**二厂大簧点检报错排查（2026-10-11）纠正认知：**

- `ISSUESTATE=2` = 该配置已签核生效，代表**设备基础资料已生效**，不决定是否执行点检
- `IsEnabled=1/否` = **是否执行点检**，改「否」可停掉该设备的点检要求（`点检控管=仅警告`时不阻断报工）
- 全库 462 条 TBLEQPEQUIPMENTCHECKUPRATE 记录，**所有 IsEnabled 都是 1**，没有任何一条为 0 的样本，所以这个结论来自业务逻辑推断，不是数据验证，需谨慎使用

**防错规则**：遇到"点检/启用"类字段冲突时，优先核对对应表的字段定义和实际数据，不要仅凭字段名称推断含义；不要在其他表/模块/系统里直接套用本条结论。

**本次沉淀来源**：用户周登攀纠正 AI 之前的错误理解；DH-RJ 点检表补项目后问题消失（根因是检验项目缺失，不是关 IsEnabled）。

**How to apply**: 下次遇到类似"是否启用"字段的疑问，先确认是哪个表、哪个字段，查几条样本数据再下结论，不要凭字段名臆断。
