# CHANGELOG — hw-spring-mes 项目

记录本项目交付过程中的关键节点。

## [0.3.0] - 2026-09-19

- **智能驾驶舱 V7 发布**：两重要求落地
  - 进展事件表新增「鼎捷模块」列（PL 编码映射）
  - 能力矩阵恢复完整结构（10行→14行），含 PL 归属字段
- **数据快照**：522条日志 + 229条任务，契约校验 error=0，legacy=98
- **配套资产**：progress-events.json（4条）、mes-module-taxonomy.md（14项映射）

## [0.2.0] - 2026-08-15

- 新增运维排障知识库 `ops-knowledge/`（排障卡模板 + 索引；报错投喂入口 `delivery/inbox/日常运维报错截图/`）
- 首张占位排障卡：一厂大簧 sMES digiwin.kmi.smes 报错（截图待补全内容）

## [0.1.0] - 2026-08-03

- 初始化项目骨架: input(requirements/sql/report_ui/interfaces) + knowledge + output
- 示例项目，用于演示 delivery/ 区结构与规范
