---
name: contract-validation-layer
description: 架构质检员 contract-keeper — 四大维度校验（Data Schema/Tool Contract/Knowledge Index/Skills Reference）
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-15T10:46:57.036Z
---

**2026-09-15 定版**：新建 `contract-validation-layer` 作为 AI-WAREHOUSE 的契约质检层。

## 核心设计原则

1. **只读不写** — 不改任何现有文件，不自动修复
2. **复用真源** — 直接 require `worklog-schema.js` 等，不重造轮子
3. **三级输出** — PASS/WARN/FAIL，FAIL 才阻断工作流
4. **阶段推进** — V1 先跑通，稳定后再加 Hook 自动拦截

## 四大检查维度

| 维度 | 真源 | 检查什么 |
|------|------|---------|
| Data Schema | `worklog-schema.js` | 枚举完整性、必填字段、_id 格式、关联任务引用 |
| Tool Contract | `worklog-append.js` | CLI 子命令可用、JSON 参数解析正常 |
| Knowledge Index | `knowledge-index.json` | version/schemaVersion/entries 类型合法 |
| Skills Reference | `.claude/skills/*/SKILL.md` | 引用文件存在性 |

## 已发现契约问题（V1 首次运行结果）

```
PASS: 5  WARN: 1  FAIL: 5

[FAIL] 关联任务引用了不存在的任务 ID：
  - V6.1培训后续模块学习沉淀 (2026-08.json)
  - T-xxxx (2026-09.json)
  - T-20260910a/b/c (2026-09.json)

[WARN] _id 格式不规范：L- (空后缀)
```

这些是**存量治理清单**，不是本次引入的新问题。

## 执行命令

```bash
# 全量检查
node scripts/validate-contract.js

# 只看某个维度
node scripts/validate-contract.js --phase schema
node scripts/validate-contract.js --phase tools
node scripts/validate-contract.js --phase knowledge
node scripts/validate-contract.js --phase skills

# JSON 输出（供 CI 集成）
node scripts/validate-contract.js --json

# 通过 Claude Code Skill 调用
/contract-keeper
```

## 未来扩展

- **阶段 2**：加 `git pre-commit hook`，FAIL 时拦截提交
- **阶段 3**：加 Claude Code `PostToolUse` hook，修改敏感文件后自动检查
- **阶段 4**：对接 `validateReport()` 的 JSON 输出，细化检查规则

## 相关文件

- `scripts/validate-contract.js` — 主入口
- `scripts/check-worklog-schema.js` — Data Schema 检查
- `scripts/check-tool-contracts.js` — Tool Contract 检查
- `scripts/knowledge-index-check.js` — Knowledge Index 检查
- `scripts/refs-check.js` — Skills Reference 检查
- `.claude/skills/contract-keeper/SKILL.md` — Claude Code 入口 Skill
- `docs/contract-validation-plan.md` — 完整设计文档
- `docs/contract-validation-baseline.md` — **V1 首次运行基线记录（2026-09-15）**，含已知 FAIL/WARN 清单与观察期计划

## 基线文件说明

`docs/contract-validation-baseline.md`（V1r3，2026-09-15）记录两类基线：
- **架构质检层**：5 个 FAIL（关联任务引用）+ 1 个 WARN（L- 格式）
- **深层校验全景**（worklog-append.js validate）：legacy 172 / error 8 / warn 14；legacy 分布：项目阶段 41、业务模块 27、结果类型 21、所属项目 19、_id 25、关联任务 5

**基线原则**：不为消除存量问题而修改检查器，存量问题单独治理。观察期 2026-09-15 ~ 2026-09-29，期间不接入 pre-commit / PostToolUse Hook。legacy 清零是切 strict 模式的判据。
