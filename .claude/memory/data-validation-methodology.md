---
name: data-validation-methodology
description: 口径验证四坑清单：证伪式审计、结论带适用条件、GROUP BY聚合防DISTINCT合并漏算、JOIN双侧时间过滤、字段语义实测
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-14T15:08:12.905Z
---

验证/审计沉淀口径时用「证伪式」：不只跑通，要主动构造「什么情况下会错」；当前样本没有 ≠ 未来没有，逻辑缺陷照样修。四坑：

1. **同组多行想求和 → 永远 GROUP BY+SUM**；`DISTINCT(组,量)` 在同组两次量相同时会合并漏算（静默错误）。
2. **当日视角查询 → JOIN 每一侧都加时间过滤**，不只主表（防跨期污染：跨天组历史成员带入今日）。
3. **字段语义以实测为准**，不凭列名/取值猜（如两张表都有 ENDTIME，语义可相反；RESCLASS 取值枚举不能想当然）。
4. **验证结论必须带适用条件**（如「仅对无分次续报组成立」），不写无条件断言——单形态样本 ≠ 普适结论。

**Why:** 2026-08-14 报工口径二轮审计发现 3 个「当前未触发但逻辑缺陷真实」的隐患（同量合并/跨天污染/一厂分次续报致"两表逐条一致"不成立）。用户要求严谨审计、举一反三避免重复踩坑。
**How to apply:** 沉淀任何 SQL 口径前对照此清单；验证结论标注验证日期+样本范围+适用前提；改口径四处同步（模板/口径卡/规范/报表）。完整方法见仓库 `docs/industry-knowledge/数据口径验证方法.md`。关联 [[db-asset-layering-policy]]（沉淀四类分层）、[[always-settle-knowledge]]。
