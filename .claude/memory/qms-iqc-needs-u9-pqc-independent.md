---
name: qms-iqc-needs-u9-pqc-independent
description: QMS检验模块边界：IQC(来料检)需对接U9来料检数据，不对接IQC用不起来；PQC(过程检)不依赖U9对接可独立使用
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-11T01:52:31.866Z
---

QMS 检验功能模块中，**IQC 与 PQC 是两个不同检验环节，依赖关系不同**：

- **IQC（来料检验）**：需对接 U9 来料检数据——`U9C到货单SQL → QMS生成IQC检验单据`。**不对接则 IQC 用不起来**。
- **PQC（过程检验）**：不依赖 U9 对接，**可独立使用**——业务模拟/上线时 PQC 流程不受 IQC 对接阻塞。

**Why:** 2026-08-11 用户澄清。此前 I分析把「IQC 被卡」表述为「业务阻塞 IQC 无米之炊」，容易让人以为整个检验/流程模拟都被卡死；实际被卡的是**来料检这一环**，过程检流程本身可跑。明确此边界后，判断「什么环节真的受影响」才不会误伤。

**How to apply:**
- 涉及 IQC 对接（T-f768f52017）的阻塞判断：只说「IQC 来料检受影响」，**不能说「检验/流程整体被卡」**——PQC 可独立推进
- 业务模拟/上线评估时，PQC 相关流程（进站/出站报工中的过程检）不因 IQC 对接未落地而阻塞
- 周报/汇报里 IQC 对接的措辞保持精确：**「影响来料检验环节」**，避免夸大影响范围

相关系统边界见 [[smes-vs-jiukun-system-boundary]]。
