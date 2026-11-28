# delivery_notes — 重庆 sMES 交付备注

> 由 `archive-learning` 维护。经验沉淀与可复用标签。

## 2026-10-30 — 数采里程碑验收归档

- **触发**：用户告知「数采里程碑节点全部完成，用户刘总签字确认」，INBOX 投喂两份重庆数采文件
- **归属判定**：重庆 sMES 项目 → `input/c_q_mes/raw/`（厂区专属，非共用资产）
- **归档动作**：
  - 复制原件到 `input/c_q_mes/raw/`（二进制不入 git，仅留本地）
  - 提炼知识卡 K-CQ-001 / K-CQ-002
  - 登记待确认 CQ-Q-001 / CQ-Q-002
  - file_index 登记 CQ-F-029 / CQ-F-030
  - worklog 登记日志 L-d94d091a17 + 任务 T-426ef8675d（已闭环）
- **经验沉淀**：
  - **PDF 签字页可直读**：单页 PDF 若内嵌 JPEG 图像（DCTDecode），可直接用 Read 读取，无需 poppler；若为纯文本 PDF 可用 JS+inflate 解析
  - **docx 可用 JSZip 解析**：`word/document.xml` 正则抽 `<w:p>`/`<w:t>`，无需 mammoth
  - **知识 vs 动作 拆分**：「里程碑完成+签字确认」这个事件是动作 → worklog 日志+任务闭环；比对清单里沉淀出的「采集范围 33 台口径 + 屏显比对验收方式」是知识 → 知识卡 K-CQ-001/002。同一批资料两轨并行
- **可复用标签**：`数采里程碑` `验收签字` `鼎捷服务报告` `设备屏显比对`

## 2026-11-09 — 重庆 sMES 服务器配置核查 + 内存调整

- **触发**：用户投喂重庆服务器监控报表截图 + CrystalDiskMark 截图，询问"重庆服务器11的设置"
- **归属判定**：重庆 sMES 项目 → `input/c_q_mes/knowledge/`（厂区专属）
- **核查动作**：连库实测 `sys.configurations` / `sys.databases` / `sys.database_files` / `tempdb.sys.database_files` / `msdb.dbo.backupset`，与监控报表逐项对账
- **用户确认**：`max server memory` 由 25,600 → **46,080 MB** 为用户 2026-11-09 本人修改，响应 11-06 纪要中刘贝贝"只给了数据库 25G"的反馈
- **沉淀产出**：知识卡 K-CQ-003（内存变更）、K-CQ-004（兼容级别 100）、K-CQ-005（tempdb growth 8 GB）
- **经验沉淀**：
  - **监控报表会过期**：报表生成后服务器配置若被改，报表数字就 stale。本次 25,600 vs 实测 46,080 就是案例。**涉及"当前配置"的汇报，每次先连库实测再出数**，不要直接引用旧报表
  - **只读账号够用**：`sys.configurations` / `sys.databases` / `msdb.dbo.backupset` 均无需特权即可读，服务器配置核查不需要 sa
  - **版本号要记全**：实测到 `15.0.2000.5` + `Developer Edition (64-bit)` + `compatibility_level = 100` 三层，单记"SQL Server 2019"会漏掉兼容级别这个关键项
  - **截图也是证据源**：用户投喂的 SSMS 界面截图（Query Store 操作模式、数据库大小、SSMS 版本）与实测 SQL 交叉验证后，可以作为知识卡来源。本次截图直接暴露了 Query Store 开启但 OFF 的问题，纯实测路径反而容易漏掉这个配置项
  - **SSMS 版本 ≠ 实例版本**：SSMS v18.8 / SMO 16.100.46041.41 ≠ SQL Server 2019 (15.0.2000.5)，两者要分开记
- **可复用标签**：`服务器配置` `兼容级别` `tempdb` `备份` `性能排查` `Query Store` `SSMS`

## 2026-11-09 — 鼎捷MES查询性能异常排查报告归档

- **触发**：用户投喂 `鼎捷MES查询性能异常排查报告_V1.0.docx`（INBOX）
- **归属判定**：sMES_Home_Prod 共库性能排查 → `input/c_q_mes/raw/`（厂区专属、影响全厂区 sMES）
- **归档动作**：
  - 原件复制到 `input/c_q_mes/raw/2026-11-09_鼎捷MES查询性能异常排查报告_V1.0.docx`
  - 提炼知识卡 K-CQ-008 / K-CQ-009 / K-CQ-010
  - file_index 登记 CQ-F-032
  - pending_questions 登记 CQ-Q-004
- **关键发现**：
  - 设备产量统计 SQL（shucailog）1.22 亿条，平均执行 49.16 秒，每分钟执行一次，CPU 104.71 秒，逻辑读取 5.35 GiB
  - 事务日志写入延迟异常：最新 30 秒均值 147.53 ms（历史 773.17 ms）
  - ModelQuery 接口 12-22 秒延迟，尚未证明直接因果
- **建议跟进**：
  1. 推动鼎捷提供 SQL 优化方案 + 索引评估
  2. DBA 排查事务日志 I/O 延迟根因（磁盘/虚拟化/备份软件）
  3. 验证 ModelQuery 是否因慢 SQL 影响
- **可复用标签**：`MES性能排查` `慢SQL` `事务日志I/O` `设备产量统计`

---

*生成日期：2026-10-30*　｜　*最后更新：2026-11-09*