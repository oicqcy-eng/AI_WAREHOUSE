---
name: cp-template-sip-mes-pipeline
description: 三厂小簧控制计划标准作业流：7份最新CP(陈海林9-8版)为模板基准→转换工具v4.5生成SIP+产品流程→导入MES
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-08T15:19:42.464Z
---

2026-09-08 用户确立三厂小簧控制计划（CP）的默认作业模式："后续控制计划没什么情况就按这个模式做"。

**对接人**：陈海林（三厂小簧 CP/资料投喂方，9-8 经 `delivery/inbox/MES资料文件-陈海林/` 投喂）。

**标准作业流**：
1. **模板基准** = F-018 的 7 份最新 CP（陈海林 9-8 版，全量覆盖了 09-01 旧版）：382-M0991C131/C433/E116、568-004970003053/129/361、35300400116。新产品 CP 照此格式整理。
2. **生成** = 用控制计划转换工具 v4.5（F-025，解析逻辑见知识卡 K-014）跑 CP → 产出 SIP 导入文件（.sql/.xlsx）+ 产品流程文件（.xlsx），生成物形态见 F-019/F-023/F-024。
3. **导入 MES** = SIP/产品流程导入 sMES（QMS 检验项 + 工艺流程）。

**已知坑**（K-013/K-014）：XH_C05 超声波清洗段"Follow 母表"特性易被误判为计数（规格文本正则接不住单位前置 `~`、时间无模式、复合配方等）；清洗参数以母表 F-022（HW/WI-22-09-14/A1）为准。生成后须核对清洗段。

**事实源**：`delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/README.md` 的「控制计划（CP）标准作业流」节 + file_index F-018。客户原始 xlsx 留本地不入 git。工具拆解见 [[customer-tool-source-disassembly]]；沉淀纪律见 [[always-settle-knowledge]]。
