---
name: worklog-tools-pitfalls
description: "worklog 工具用法——先 schema 看字段+search-task 找关联任务；update是部分字段合并、日期用本地时间、findTask返回{rec,file}、停服务再写、/tmp路径、改后同步三处输出、批量改ID从文件读"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-12-08T07:24:34.269Z
---

操作 worklog 数据/工具时的坑（完整清单在 `data/worklog-local.md` §10，这里记最易再犯的）：

0. **投喂前先查契约，别绕圈探测**：字段/schema 用 `node .../worklog-append.js schema` 一次打印（必填/默认/结果类型词表）；找应关联的任务用 `node .../worklog-append.js search-task '<关键词>'`（返回 `_id` 未闭环优先）。2026-09-04 投喂曾靠现场 Object.keys 探测 task-pool 字段 + grep 才找到任务，故 09-05 给工具补了这两个只读子命令——**以后先调 schema/search-task 再写，省去手工翻文件**。

1. **update-log/update-task 是「原记录+patch 合并」**：只传要改的字段，未传字段保留原值。曾经因整体替换把 `归集标题/对应项目/优先级` 抹掉、`发现日期` 误覆盖成当天，只能从 git HEAD 找回。
2. **日期加减用本地时间拼 `YYYY-MM-DD`**：别用 `toISOString()`（UTC 时区，中国 +8 会少一天）。`new Date(d+'T00:00:00').setDate(+N)` 后用 getFullYear/getMonth/getDate 拼。
3. **findTask/findLog 返回 `{rec, file}`** 不是记录本身，取值用 `.rec`。
4. **服务运行期间别直接 CLI 改文件**：先 `taskkill //F //IM node.exe` 停服务，改完重启。
5. **Git Bash `/tmp` ≠ node `D:\tmp`**：临时文件放工作区 `tmp/`。
6. **改任务/日志后同步刷新三处**：周报 md → md-to-docx docx → generate-dashboard 仪表盘，计数要对上。
7. **批量更新日志的 _id 必须从文件读取，别凭记忆/摘要复制**：审计翻转 240 条时 2 条因 ID 差一位匹配失败（`L-abfd18dc1b2` 实际是 `L-abd18dc1b2`，`L-90b43e3eb9` 实际是 `L-90b43e3baf`）。批量脚本的 ID 列表先读 json 生成，勿手抄。

8. **JSON 参数只能用 Bash 工具传，PowerShell 工具会剥掉双引号**（2026-12-08 实测）：PowerShell 5.1 向 native 命令传参时 `'{..中文键..}'` 里的 `"` 被剥 → `JSON.parse` 报 `Expected property name`；改 `\"` 转义后仍会在字符串中途被截断（实测含 `%）` `；` 的长中文串只送达前半段）。可用做法：**Bash 工具 + 单引号内联 JSON 实测完整送达**（含全角括号/%/#//）；PowerShell 侧只能 `Get-Content -Raw` 存变量再传（也易被改），或直接 `require('worklog-append.js')` 用模块 API（`module.exports` 已导出 `appendLog/appendTask/updateTask`，`if (require.main === module)` 守卫，require 不会触发 CLI）。
   替代建议（未实施，决策权在用户）：给 `worklog-append.js` 加 `@<file>` 或 stdin 读参支持，一次性消除该坑。

**Why:** 2026-08-10 闭环 3 条 P1 时因坑1 破坏数据、坑2 算错日期，都当场发现并修复，但教训必须沉淀防再犯（[[always-settle-knowledge]]）。

**How to apply:** 任何改 worklog 数据的操作前先过一遍这份清单；改完验证直接读 json 文件，别依赖 find 返回值。
