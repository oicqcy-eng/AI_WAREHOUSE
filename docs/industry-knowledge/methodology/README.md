# 方法论手册 — 索引

> **定位**：本项目所有方法论、思维模型、处理问题框架的**统一知识库**。
> **用法**：按关键词搜索，或按模块分类阅读。每次新问题出现时先来这里找，找不到再沉淀新条目。
> **最后更新**：2026-12-11

---

## 目录

| 模块 | 文件 | 内容 |
|------|------|------|
| **一、科学方法** | [`scientific-methods.md`](./scientific-methods.md) | 复利思维、二八原则、数据验证四步法 |
| **二、管理思路** | [`management-framework.md`](./management-framework.md) | 四步法排查框架、资产思维 vs 时间变现、蒸馏流程 |
| **三、处理问题** | [`troubleshooting.md`](./troubleshooting.md) | 排障卡模板、快速判定规则、案例库索引 |
| **四、为人出事** | [`interpersonal-skills.md`](./interpersonal-skills.md) | 向上管理九原则、汇报 SOP、体系 > 灵感 |
| **五、Mindset** | `../mindset/` | 认知提升、成长思维、个人品牌方法论 |
| **5.1 副业方向对照** | [`../mindset/副业方向对照分析.md`](../mindset/副业方向对照分析.md) | 35+转型方向 × 资产思维对照（2026-10-25） |
| **5.2 心理学连载沉淀** | [`../mindset/xiaohongshu-workbuddy-心理学连载.md`](../mindset/xiaohongshu-workbuddy-心理学连载.md) | WorkBuddy2026 14 期连载 × 资产思维/复利/四步法/体系>灵感映射（2026-10-26） |
| **六、项目资产** | `../mes/` | MES 实施方法论（鼎捷服务3.0）、仪表盘开发教训 |
| **七、AI Agent 上生产** | [`anthropic-fde-agent-production-5x13.md`](./anthropic-fde-agent-production-5x13.md) | Anthropic FDE 5 阶段 13 步方法论：两检查点/可建清单/快照式评测集/影子模式/锁线。**适用边界：Agent 代客户执行业务动作时启用，当前个人复核场景不适用**（2026-12-11） |
| **使用记录** | [`usage-log.md`](./usage-log.md) | 已验证 / 待验证条目追踪，两周无 ★ 则标记待验证 |

---

## 本周核心（已验证 ★）

| # | 方法 | 怎么用 |
|---|------|--------|
| 1 | 排障四步法 | Step 1 工单 → Step 2 节点 → Step 3 批次 → Step 4 报工 |
| 2 | 快速判定规则 | 报错关键词 → 大概率根因 → 优先查哪张表 |
| 3 | 向上管理 #3 | 抛问题必带 2-3 个方案 |

## 快速检索

### 按场景搜索

| 你遇到的情况 | 去哪里找 |
|-------------|---------|
| 报工报错不知道怎么排查 | `troubleshooting.md` → 四步法 |
| 想建一个长期副业但不确定方向 | `management-framework.md` → 资产思维 |
| 不知道要不要投入时间做某件事 | `scientific-methods.md` → 复利思维 |
| 向领导汇报不知道怎么组织语言 | `interpersonal-skills.md` → 汇报 SOP |
| 想建立自己的方法论体系 | 本手册全部，重点读"蒸馏流程" |
| 评估某场景该不该建 AI Agent / 怎么推上生产 | `anthropic-fde-agent-production-5x13.md` → 两检查点 + 13 步 |
| AI 产出怎么建立信任（影子模式/评测集） | `anthropic-fde-agent-production-5x13.md` → Step 07/10 |

### 按关键词搜索

| 关键词 | 所在文件 |
|--------|---------|
| 复利 | `scientific-methods.md` |
| 二八原则 | `scientific-methods.md` |
| 资产思维 | `management-framework.md` |
| 蒸馏 | `management-framework.md` |
| 四步法 | `troubleshooting.md` |
| 向上管理 | `interpersonal-skills.md` |
| 体系 | `interpersonal-skills.md` |
| 排障卡 | `troubleshooting.md` |
| 排障卡 015 | `troubleshooting.md` → 案例 015 |
| 排障卡 020 | `troubleshooting.md` → 案例 020 |

---

## 新增条目规则

每次沉淀新方法论/新认知时：

1. **先查本手册是否已有类似条目**，避免重复
2. **有则更新**，在原有条目下追加案例或修正表述
3. **无则新建**，按上述目录结构归类
4. **更新本 README 的目录和快速检索表**

> **为什么重要**：手册的价值在于"可检索"。如果每次都要翻遍所有文件才能找到想要的东西，就等于没有手册。

---

## 与 Memory 的关系

| 工具 | 用途 | 存哪里 |
|------|------|--------|
| **Memory** | 持久记忆（跨会话有效），记录事实/偏好/决策 | `.claude/memory/` |
| **本手册** | 方法论/思维模型/处理问题的框架，需要时查阅 | `docs/industry-knowledge/methodology/` |
| **排障卡** | 具体报错案例的排查记录 | `delivery/projects/hw-spring-mes/ops-knowledge/` |

**三者的关系**：
- Memory 是"我记得什么"
- 本手册是"我该怎么想/怎么做"
- 排障卡是"我遇到过什么/怎么修的"

---

*本手册由项目管控引擎自动维护，每次沉淀后更新。最新版本见 `docs/industry-knowledge/methodology/README.md`。*
