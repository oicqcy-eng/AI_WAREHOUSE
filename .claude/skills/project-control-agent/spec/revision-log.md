# 五份规格交叉审计与修订对照表（阶段0B收口）

> 输入：①ChatGPT第二轮自我审计（6项修正+4缺口）②千问round1 13项发现 ③千问round2验证+新增4遗漏 ④用户拍板（①Task边界=A独立Decision ②ProgressEvent=A候选列人工确认 ③决策台账=A最小台账）
> 证据边界声明：本表只声称"修订已写入五份规格文本"，不声称"能力已实现"；实现证据由阶段1按测试矩阵产出。

| 审计项 | 级别 | 修订动作 | 落点文件 | 状态 |
|--------|------|----------|----------|------|
| 2.1 W3输出状态歧义 | P0 | 通用三段式写入协议+确认人工具指名表；W3副作用控制重写 | workflow-spec、capability-spec(C8)、role-permission | ✅已修 |
| 2.2 缺失数据规则/过期数据虚假精确 | P0 | 输入分级（必需/可降级/可选）+2自然日过期降级规则+三类时间口径 | workflow-spec通用规则、capability-spec(C3) | ✅已修 |
| 2.4 W5决策日期"今日"冲突 | P0 | 决策日期必须人工确认输入，Agent禁用运行日；W4占位不填 | workflow-spec(W4/W5)、capability-spec(C5)、data-model | ✅已修 |
| 3.1 Task/Decision/Action边界 | P0 | 用户拍板①A：Task仅计划/执行；Decision独立台账；Action内嵌actions[]；防双写规则 | data-model对象边界总则、capability-spec(C2) | ✅已修 |
| 4.1 无可执行测试用例 | P0(千问升级) | 15例统一测试矩阵+四件套测试集+双层指标；v1.0不设百分比门槛只设红线 | capability-spec文末、acceptance-criteria.md(新文件) | ✅已修 |
| 遗漏6 Progress Event写入权限 | P1 | 候选列→用户确认→追加；历史列只读；冲突停而不覆盖 | workflow-spec(W2副作用)、role-permission(指名表)、data-model(存储映射) | ✅已修 |
| 遗漏1 跨工作流依赖 | P1 | 新增"跨工作流依赖与协调"节（依赖链+互斥+回退） | workflow-spec | ✅已修 |
| 遗漏4 第五段缺推荐意见 | P1 | 推荐意见设为必填并给格式模板；与W4输出契约对齐 | meeting-pack-spec(第五段)、workflow-spec(W4) | ✅已修 |
| 1.1 Meeting Pack缺WBS明细/行动表 | P1 | 主结构+附录A/B/C分层原则（六段管结论、附录管明细、同源一致） | meeting-pack-spec | ✅已修 |
| 4.3 C5/C6职责重叠 | P1 | "方案vs执行"分界：执行字段只允许C6写、C5只出占位 | capability-spec(架构说明+C5/C6) | ✅已修 |
| 4.2 C8横切性质 | P1 | C8声明为横切约束嵌入C1-C7 | capability-spec(架构说明+C8标题) | ✅已修 |
| 3.2 Risk/Issue表述不一致 | P1(千问提级) | 统一RiskIssue对象+type字段；三清单=过滤视图，写入data-model与C4 | data-model、capability-spec(C4) | ✅已修 |
| 2.3 IT总监权限表述 | P2 | 双重角色区分（本项目批准人 vs 跨项目协调人） | role-permission(二点六) | ✅已修 |
| 3.3 阻塞独立处理 | P2 | 并入RiskIssue type=阻塞+48小时处理节奏 | capability-spec(C4)、data-model | ✅已修 |
| 3.4 字段级事实标注臃肿 | P2 | 对象级+关键字段（日期/数值/状态）混合标注 | capability-spec(C8)、data-model | ✅已修 |
| 1.2 项目数据混入规范 | P2 | 正文改占位符，真实案例限examples/ | meeting-pack-spec | ✅已修 |
| report-board集成映射 | P2 | 阶段1落地（Meeting Pack字段→HTML变量映射清单随试点产出） | 阶段1任务 | ⏳待阶段1 |
| schemas字段级对齐 | P2 | 已并入data-model存储映射表（枚举真源=worklog-schema.js实测值） | data-model | ✅已修 |

## 未采纳项及理由
| 审计建议 | 处置 | 理由 |
|----------|------|------|
| "完成全部审计再冻结"的无限审计倾向 | 一轮收口即冻结候选 | 实践-验证-沉淀顺序已由用户定版；剩余问题交试点暴露 |
| 六段式改为六大组件平铺结构 | 不采纳主结构改动 | 六段是总监认可的口径；组件需求以附录A/B/C满足（保留其实质） |
| 预设百分比验收门槛 | 只保留红线100% | 无基线设门槛=自欺（终版方案1.2(4)同此结论） |

## 与千问"终版方案"的对齐说明
千问终版的 6能力V1缩减、C5决策请求单一等公民、不决策代价量化、AI/人责任边界四条已全部体现；其V1范围裁剪建议（4条工作流先行）采纳为**阶段1实施顺序**：W2→W4→W5→W1简版→W3增强→W6，而非删规格。
