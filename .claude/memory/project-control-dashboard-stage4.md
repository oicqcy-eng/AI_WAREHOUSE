---
name: project-control-dashboard-stage4
description: Project Control Agent Stage 4 完成：dashboard.js 三项目跑通，pca-metrics.js 为唯一计算真源
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-19T11:48:29.260Z
---

Project Control Agent Stage 4（HTML 仪表盘）已完成，三项目（三厂小簧/一厂大簧/重庆）全部跑通。

**架构**：`scripts/pca-metrics.js` 是管控卡（MD）与仪表盘（HTML）的**唯一计算真源**，两份产出数字一致。dashboard.js 只负责渲染，不做项目判断。

**产出**：`tmp/pca_dashboard/<项目名>_仪表盘_<数据截止>.html` → 已归档到 `delivery/projects/hw-spring-mes/output/reports/`。

**5 段式**：01 核心结论 / 02 里程碑与卡点 / 03 待决事项 / 04 逾期 P1 行动清单 / 05 就绪度一页纸。report-board 深墨蓝+青绿信号色，深/浅双主题，响应式 860px。

**Stage 4.2 修复的 4 个 bug**：
1. 轨迹文件 `replace(/[^0-9]/g,'')` 把 `24台(22.9%)` 吞成 24229 → 改为先匹配 `(\d+)\s*台`
2. `tlRows` 数组直接插模板调用 `Array.toString()` 出现逗号 → 改为 `.join('\n')`
3. `p1Cards`/`actionRows` 空数据分支重新赋值但用 `const` → 改为 `let`
4. 缺数据源时 `totalDevices` 为 `null` 渲染成 "null 台" → 新增 `disp()` 显示为 `—`，顶部加 `.gap-tag` 显式标注

**缺省兜底增强**：deadline 缺省由 2099-12-31 改为当前+90天（2099 会让预测完全失真），新增 `missingDeadline`/`trackFileMissing` 标志位。

**Stage 4.3 仪表盘 v2 改动（2026-10-19）**：
- 改动2：设备级三段进度条（24/56/25），闭合性铁律——三段合计≠总量时不输出看似完整分布
- 改动6：核心结论卡两段式——任务完成率 vs 设备完成率分别列出；瓶颈性质解读（责任缺失 vs 工作量本身）
- 改动7：KPI chip 下方统一标注来源+证据状态（已核实/待核实/试算），不正文贴标签

**Stage 4.4 来源与证据自校验（B0，2026-10-19）**：
- pca-metrics.js 返回值新增 `sourceValidation` 对象：trackFile/totalDevices/riskRules 三项轻量校验
- 关键原则：校验失败必须真正阻断下游计算，不是只换标签（T2测试：totalDevices=0 → 设备完成率=null，不输出虚假数字）
- 辩证吸收 ChatGPT 三层框架建议：采纳"阻断下游"原则，拒绝新框架（过度设计，现有字段已覆盖；解析Excel不可行）
- 验收4项：trackFile路径无效/totalDevices=0/riskRules非法/基线对照，全部通过

**Stage 4.5 决策契约卡 + 跨项目概览（第二批，2026-10-19）**：
- 改动1：决策契约卡六字段（决策请求/决策责任/最晚决策时间/备选方案/推荐依据/不决策后果）+ 交付影响三等级（可量化/待验证/影响未知，缺则标"影响未知"脚本不猜）
- 备选方案全量列出（A/B/C），不只展示第一个——旧版只取[0]会隐藏决策者真正需要的对比
- 改动5：跨项目概览行，三项目并排对比，口径差异显式标注（缺设备台数/截止日标"不可比较"）
- 三厂小簧实测：D-20261016-01 全量展示，含超时规则和来源溯源

**Stage 4.6 项目级里程碑 + P1交付影响分析（第三批，2026-10-19）**：
- 改动3：里程碑独立区块（从milestoneTask取最新闭环节点，缺数据不伪造）
- 改动4：P1逾期交付影响分析表（从决策池「不决策的代价」提取，无待决时显示"无可供分析"）
- 与Stage4.5互为补充：契约卡展示"要做什么"，影响表展示"不做会怎样"

**当前缺口**：一厂大簧/重庆缺 `deadline` 和 `trackFile`（config 已置 null，仪表盘会显式标 gap-tag），需用户提供后补齐。

**当前缺口**：一厂大簧/重庆缺 `deadline` 和 `trackFile`（config 已置 null，仪表盘会显式标 gap-tag），需用户提供后补齐。