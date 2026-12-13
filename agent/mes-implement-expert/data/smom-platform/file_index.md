# file_index — sMES 低代码平台资产（SPM-0xx）

> 资产库级索引（编号前缀 `SPM-`，与 `SQL-0xx`/`U9-0xx`/`LIMS-0xx` 同级惯例）。
> 建档 2026-12-08。全部条目来源为**我方实测**（无厂商文档原件）。

| 编号 | 文件 / 成果 | 类型 | 来源方式 | 日期 | 状态 |
|---|---|---|---|---|---|
| SPM-001 | [README.md](README.md) | 模块入口 / 体系定位 | 实测勘察综合 | 2026-12-08 | ✅ 定版 |
| SPM-002 | [接口清单.md](接口清单.md) | 接口清单（1405 路径 / 30 模块） | 解析 `/sMES_Prod_backend/swagger/v1/swagger.json`（无认证） | 2026-12-08 | ✅ 可重抓 |
| SPM-003 | [任务与调度台账.md](任务与调度台账.md) | 运行台账（69 任务 / 68 调度 / 13 启用） | `tools/smom-api.js ledger` | 2026-12-08 | ✅ 可重跑 |
| SPM-004 | [数据模型实体清单.md](数据模型实体清单.md) | 模型清单（2830 实体 / 140 客制） | `tools/smom-api.js ledger` | 2026-12-08 | ✅ 可重跑 |
| SPM-005 | [菜单与页面清单.md](菜单与页面清单.md) | 页面清单（265 页面 + 菜单路径） | `tools/smom-api.js ledger` | 2026-12-08 | ✅ 可重跑 |
| SPM-006 | [安全问题清单.md](安全问题清单.md) | 安全暴露面清单（S-01~S-07）+ 巡检 SQL | 只读探测 + 连库 `TBLSYSSCHEDULELOG` | 2026-12-08 | ✅ 可对外提报 |
| SPM-007 | [knowledge_cards.md](knowledge_cards.md) | 知识卡 K-SPM-01~09 | 上述实测提炼 | 2026-12-08 | ✅ |
| SPM-008 | [pending_questions.md](pending_questions.md) | 待确认问题 Q-01~13 | — | 2026-12-08 | 🟡 待用户/厂商 |
| SPM-009 | `agent/mes-implement-expert/tools/smom-api.js` | **只读工具**（login/call/ledger/raw） | 本轮固化 | 2026-12-08 | ✅ 硬拦截写操作 |
| SPM-010 | `agent/mes-implement-expert/config/smom.local.example.json` | 凭据模板（真实值在 `smom.local.json`，gitignore） | 本轮固化 | 2026-12-08 | ✅ |

## 交叉验证记录（2026-12-08）

台账数字不靠单一来源，已两侧对齐：

| 断言 | 平台 API 侧 | 数据库侧 | 结果 |
|---|---|---|---|
| 正式区在跑的调度数 | `ScheduleQuery` `state=Normal` → **13** | `TBLSYSSCHEDULELOG` 近 24h `DISTINCT ScheduleName` → **13** | ✅ 一致 |
| 启停状态取哪一侧 | 取任务侧 → 36（错） | 数据库侧真值 13 | ✅ 取调度侧才对 |
| 「定时任务无执行痕迹」 | `ScheduleRecord` 空、`enableLog=false` | `TBLSYSSCHEDULELOG` **1,029,866 行** | ❌ 平台界面结论被推翻 |

## 规范

1. **只读铁律**：本目录一切探测不得触发 Create/Update/Delete/Execute/Control/Sync/Restore 类接口。`smom-api.js` 已硬编码拦截，无绕过开关。
2. **凭据**：真实值只存在于 `config/smom.local.json`（gitignore）；文档与清单内**不写任何口令值**，包括厂商库 `sa` 口令。
3. **勿由清单推断字段**：接口清单/实体清单只回答「有没有这个能力」。字段口径回 `data/smes-621/` 或连库 `sys.columns` 实测。
4. **台账可刷新**：重跑 `ledger` 即更新；刷新日期写在文件头，旧版直接覆盖（台账属「活数据」，适用 2026-12-05 过渡性产出清理口径）。
5. **体系边界**：本目录 = 低代码平台（sMOMDev）层。业务表结构 → `smes-621/`；查询模板 → `smes-621-sql/`；U9 → `u9-sql/`；IIoT → `iiot/`；LIMS → `lims/`。**互不混入**。
