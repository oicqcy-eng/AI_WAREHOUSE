---
name: project-control-agent-capability
description: Project Control Agent 甲方项目经理能力现状与演进路径。Stage 4.6 完成（L2维持），16例测试矩阵0/16执行，L3升级条件明确。
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-19T12:08:14.437Z
---

Project Control Agent 是用户打造的「可复用甲方项目经理能力」，不是单个版本的管控卡。

**能力成熟度：L2（辅助分析级）—— 2026-10-19 复评维持，不宣称升级**

- L1 报告生成级 ✅ 已达到
- L2 辅助分析级 ✅ 已达到（Stage 1B 完成 + Stage 4.1–4.6 治理底座强化）
- L3 闭环管控级 ❌ 未达到（16 例测试矩阵 0/16 执行，红线无机制证据）
- L4 跨项目复用级 ◐ 脚本已参数化、三项目共用一份 config；一厂/重庆缺 deadline+trackFile 导致部分指标显示缺数据
- L5 持续改进级 ❌ 未达到

**Stage 4.1–4.6 本轮完成（2026-10-19）**
- 4.1 仪表盘生成器（5 段式 HTML，三项目跑通）
- 4.3 v2 改动：设备进度条（闭合性铁律）+ 结论卡两段式 + KPI 来源标注
- 4.4 B0 来源证据自校验：sourceValidation 三项校验失败**真正阻断下游**（测试实证）
- 4.5 决策契约卡六字段 + 交付影响三等级 + 跨项目概览行（口径差异显式标注）
- 4.6 里程碑区块 + P1 逾期交付影响分析表
- 三厂小簧仪表盘共 9 区块，全部由 pca-metrics.js 单一真源驱动

**L3 升级条件（按 spec 自身规则）**：
1. 建立 `evaluation/` 并跑完 16 例（冻结输入快照+预期+判定+实际，覆盖 ≥2 项目）
2. C4 RiskIssue 台账落地（R- 前缀最小台账，风险影响量化到目标）
3. 红线从"约定"变"机制"：越权写请求有拦截代码路径 + 拦截记录样本
4. 风险分级/升级规则获用户批准（当前全部 trial，批准即转正，但批准动作必须是人的决定）

**复评报告**：`delivery/projects/hw-spring-mes/output/reports/项目管控能力成熟度复评_2026-10-19.md`

**调用方式**：`node .claude/skills/project-control-agent/scripts/project-control-agent.js <项目名>`
产出：`tmp/pca_draft/<项目名>项目管控卡_草稿_<数据截止>.md`（草稿，需人工确认后写盘）
仪表盘：`node .claude/skills/project-control-agent/scripts/dashboard.js <项目名>`
产出：`tmp/pca_dashboard/<项目名>_仪表盘_<数据截止>.html`（已归档 output/reports/）

**规范真源**：`.claude/skills/project-control-agent/spec/`（C1-C8 八大能力 + W1-W6 六类工作流）
**验收标准**：`spec/acceptance-criteria.md`（16 例测试矩阵为唯一测试真源）

**待补数据**：一厂大簧sMES / 重庆sMES 的 deadline + trackFile（config 已置 null，仪表盘会显式标 gap-tag，不编造）。用户 2026-10-18 确认「只要有标准规范和能力就行，数据缺失不重要」——能力框架已就绪，数据按需补。

**Stage 1A 事实与规则契约**（已固化到脚本行为）：
- 五类事实性质：观测事实/人工确认事实/推导结果/预测/建议
- 四档证据状态：已验证/部分验证/待确认/存在冲突
- 关键数字格式：数值+单位+统计口径+来源定位+截止+计算规则+证据状态
- T3 方案C：历史 121 条无证据闭环任务降级标注"完成状态待验证"，新任务强制证据

相关：[[capability-catalog-lookup]] [[hwit-generation-workflow]] [[v7-dashboard-lessons]]