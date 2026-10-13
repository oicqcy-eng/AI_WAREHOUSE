---
name: smes-v61-training-library
description: 鼎捷MES V6.1官方培训沉淀库已建立(smes-v61-training/)，标准功能vs客户实测差异视角，用户会持续投放剩余模块
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-23T10:46:49.042Z
---

鼎捷 sMES V6.1 官方培训文件的学习沉淀库：`agent/mes-implement-expert/data/smes-v61-training/`（2026-08-23 第一批 5 模块：PL101/201/208/210/214）。

**归属判定**：官方培训为**跨客户通用产品知识**，非任何具体项目/厂区 → 共用项目资产放 `data/` 下与 smes-621/iiot/u9-sql 平级；原件 PDF 入 `raw/`（gitignore）。后续收到的 V6.1 培训 PDF 同样归档此处。

**Why**：用户要求以「自我批判、自我验证」眼光学习官方标准培训（标准功能 vs 客户可能有差异），完整捕获每模块功能点位/说明/描述。后续收集完剩下的还会继续投放让我学习。

**How to apply**：
- 每个模块沉淀统一结构：模块概述 / 功能作业一览表（菜单权限↔在线报工平台编号全收录）/ 作业说明 / **标准vs实测差异栏**（✅已实测 ⚠️待厂区验证 ❓与实测不符）/ 关联资产 / 待验证
- 回答鼎捷 MES 功能/模块操作/标准流程问题查 `[smes-v61-training]`
- 新到 V6.1 培训 PDF → 入 `smes-v61-training/raw/` + 新增模块沉淀 + 更新 README 模块清单
- 已有库内实测资产可交叉验证：smes-621 数据字典/`[smes-v621-sql]` 查询/`[iiot]`/各厂区设备口径卡
