---
name: new-product-process-binding-check
description: 新产品从ERP同步后必须检查是否绑定作业流程（TBLPRDPRODUCTPROCESS），否则二维码打印、报工等功能会失败
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-11T07:58:12.172Z
---

**事件背景（2026-10-11 二厂大簧OTS件）**：

两个OTS产品 `21101-016015`、`21101-016016` 从 ERP 同步到 sMES 后，二维码打印报错。排查后发现：
- 产品基础资料（TBLPRDPRODUCTBASIS）已存在，ISSUESTATE=2
- 但 **TBLPRDPRODUCTPROCESS 表中无记录**，即没有绑定作业流程
- 二维码打印程序需要从作业流程获取信息，缺少时报错拦截

**解决方案**：在 sMES「产品基础资料」界面手动绑定工艺路线+工序，并签核生效（由 HW2569 完成）。

**验证方法**：
```sql
-- 检查产品是否已绑定作业流程
SELECT PRODUCTNO, PSNO, PROCESSNO, ISSUESTATE, CreateDate
FROM TBLPRDPRODUCTPROCESS
WHERE PRODUCTNO IN ('产品编码');

-- 结果为空 = 未绑定，需要补绑
```

**适用场景**：
- 新产品从 ERP 同步后首次使用
- OTS/样品件（走临时工艺路线）
- 产品基础资料更新后功能异常

**关联记忆**：[[smes-equipment-checkup-fields]]（设备点检字段纠错）、[[node-signature-print-failure-verified]]（节点签核与打印关系）
