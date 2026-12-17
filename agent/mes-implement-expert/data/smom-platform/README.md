# smom-platform — DigiHua sMOM 低代码平台资产库

> **系统体系定位**：sMES 的**低代码开发/调度后台**（鼎华智能 DigiHua sMOMDev v2.0.0-release1-396）。
> 与 `smes-621/`（数据字典）、`smes-621-sql/`（查询模板）、`smes-v61-training/`（厂商培训）平级，**不混入**。
> 归属判定：跨厂区共用资产（sMES 主厂区共库背后的平台），用户 2026-12-08 确认。

## 这套东西是什么

一个低代码平台，把 sMES 的**数据模型、页面、业务流程、报表、标签打印**都做成可配置的，并且内置**定时任务调度器**（用户口中的「API 调度」）。

三个入口，同一台 AP（`192.168.200.17`）、同一台 DB（`192.168.200.18:1433`）：

| 入口 | 地址 | 用途 |
|---|---|---|
| 开发端（工作台） | `http://192.168.200.17:20191/` | 开发框架本体；管应用、环境、模型、页面、业务流程 |
| 测试区应用后端 | `http://192.168.200.17/sMES_Test_backend/` | 对应库 `sMES_Home_Test` |
| 正式区应用后端 | `http://192.168.200.17/sMES_Prod_backend/` | 对应库 `sMES_Home_Prod`（我方连库用的就是这个库） |

URL 里的 `paramsCode` 是**环境路由码**，换码即切到另一套环境/另一张应用卡片，不是随机串。

## 本目录文件

| 文件 | 内容 | 生成方式 |
|---|---|---|
| [接口清单.md](接口清单.md) | 正式区 1405 个接口按 30 个模块分组 | 解析公开 swagger JSON |
| [任务与调度台账.md](任务与调度台账.md) | 69 条任务 + 68 条调度，含启停/频率/目标 API/参数 | `tools/smom-api.js ledger` |
| [数据模型实体清单.md](数据模型实体清单.md) | 2830 个实体，按包类型/模块；**140 个客制**单列 | `tools/smom-api.js ledger` |
| [菜单与页面清单.md](菜单与页面清单.md) | 265 个页面（表单）及其菜单路径 | `tools/smom-api.js ledger` |
| [安全问题清单.md](安全问题清单.md) | 7 条已实测暴露面 + 巡检 SQL | 只读勘察 |
| [knowledge_cards.md](knowledge_cards.md) | 知识卡 K-SPM-01 起 | 上述实测提炼 |
| [pending_questions.md](pending_questions.md) | 待确认问题 Q-01 起 | — |
| [file_index.md](file_index.md) | 资料索引 | — |

台账可重跑刷新：

```powershell
node agent/mes-implement-expert/tools/smom-api.js ledger --out-dir agent/mes-implement-expert/data/smom-platform
```

## 三条最该记住的结论

1. **「API 调度」是两层结构**：任务（JobQuery）=调哪个 API + 传什么参数；调度（ScheduleQuery）=多久调一次 + 启停。启停**以调度的 state 为准**——任务与调度的 state 对 300002~300038 整段相反，取错会得出完全相反的答案。

2. **定时任务的执行痕迹在数据库，不在平台界面**。平台侧 `enableLog=false`、`ScheduleRecord` 返回空，看着像"没记录"；真值在 `TBLSYSSCHEDULELOG`（百万行、滚动约 3 周）。

3. **正式区只有 13 条调度在跑**，其中 10 条是消息泵（`Module_JOB.API.RunMsg`），真正的主数据同步只有 3 条：产品/物料（6 小时一次）、单位、用户。**其余 ERP 主数据同步全部处于暂停**。

## 使用边界

- 工具与勘察**一律只读**。`smom-api.js` 硬编码拦截写操作，无绕过开关。
- 凭据在 `config/smom.local.json`（gitignore），模板为 `smom.local.example.json`。
- 需要字段级定义 → 回 `smes-621/` 数据字典或连库 `sys.columns` 实测；**不要从本目录的接口/实体清单推断字段**。
- 平台界面里的改动（启停调度、改模型）属生产变更，须厂商确认后进行。

## 来源

全部来自 2026-12-08 我方实测：公开 swagger、平台 API（只读）、连库 `sys.tables`/`TBLSYSSCHEDULELOG`、开发端界面导航。未采用任何厂商文档，未做任何推测性补全。
