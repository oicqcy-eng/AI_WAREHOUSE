---
name: cp-template-sip-mes-pipeline
description: 三厂小簧控制计划标准作业流：7份最新CP(陈海林9-8版)为模板基准→转换工具(默认v4.18)生成SIP+产品流程→导入MES；计量/计数转换规则见 F-070/K-033
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-12-09T05:59:59.943Z
---

2026-09-08 用户确立三厂小簧控制计划（CP）的默认作业模式："后续控制计划没什么情况就按这个模式做"。

**对接人**：陈海林（三厂小簧 CP/资料投喂方，9-8 经 `delivery/inbox/MES资料文件-陈海林/` 投喂）。

**标准作业流**：
1. **模板基准** = F-018 的 7 份最新 CP（陈海林 9-8 版，全量覆盖了 09-01 旧版）：382-M0991C131/C433/E116、568-004970003053/129/361、35300400116。新产品 CP 照此格式整理。
2. **生成** = 用控制计划转换工具跑 CP → 产出 SIP 导入文件（.sql/.xlsx）+ 产品流程文件（.xlsx）。命令行批量：`py knowledge/cp_convert_runner.py <CP.xlsx>`。
   - **2026-12-07 工具升版到 v4.18（F-071），runner 默认引擎已切 v4.18**；v4.5（F-025）保留作历史口径对照（`--engine v4.5`）。v4.18 新增 `exact_value_with_unit` 解析器 + `force_count_item_keywords:["保温时间"]` 配置。
3. **导入 MES** = SIP/产品流程导入 sMES（QMS 检验项 + 工艺流程）。
4. **计量/计数口径（2026-12-07 鼎捷标准 F-070 + 12-09 增强版 F-072，K-033 V2.1）** = H 列能解析出上限或下限→计量（QCITEMTYPE 1），否则→计数（0）；项目名称优先 E 列（无有效名取 F 列），含「保温时间」强制计数；**25 条写法对照表**（基础 19 + 外径/刚度增强 6，F-072）见 `knowledge/控制计划解析-计量与计数转换规则.md`。已连 v4.18 引擎 `cp_convert_runner.py --selftest` 复测 **26/26** 一致。仅下限项 USL=99999 为工具约定值、非业务限值。**外径转计量首选 `下限~上限mm`（如 28.3~30mm），勿填 Φ 单值/Φ 不等式（落计数）**。

**已知坑**（K-013/K-014）：XH_C05 超声波清洗段"Follow 母表"特性易被误判为计数（规格文本正则接不住单位前置 `~`、时间无模式、复合配方等）；清洗参数以母表 F-022（HW/WI-22-09-14/A1）为准。**v4.18 已缓解但未消除**（实测 E116 清洗段由 37 全计数→9 计量+28 计数；温度可解析，复合配方/时间复合/滤网周期仍落计数）。生成后须核对清洗段残余未解析项。

**事实源**：`delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/README.md` 的「控制计划（CP）标准作业流」节 + file_index F-018/F-070/F-071 + 知识卡 K-033。客户原始 xlsx 留本地不入 git。工具拆解见 [[customer-tool-source-disassembly]]；沉淀纪律见 [[always-settle-knowledge]]。
