# MES 点检运维指导手册（略懂版）

> **适用对象**：内部 IT 运维人员、有一点点服务器基础的同事、MES 运维进阶学习者
> **定位**：含已验证只读 SQL 体检、服务管理命令、重启/备份步骤、排障决策树
> **最后更新**：2026-11-29
> **核心口诀**：只读查询/图形化服务管理/遇事先截图找 DBA，不会的默认不做，先备份再动手

---

## 1. 适用读者与前置提示

> 这份手册比《新手版》更进一步：你**会敲命令、会看日志、懂点基础的 SQL**，但**不具备 DBA 资格**。所以：

- ✅ 可以做**只读查询**（本手册只给安全的 SELECT 语句）
- ✅ 可以**图形化/已验证的命令行**操作服务/磁盘/备份
- ❌ **不可以**自行执行 DELETE/INSERT/TRUNCATE/重启数据库/改配置/清理表
- ⚠️ 不确定的 → 默认不做，先备份，再问 DBA

> 💡 **你已具备的能力**（相对新手）：可以打开 CMD/PowerShell、用 SSMS 连库跑查询、知道怎么看服务状态、会基本的磁盘管理、会复制/粘贴路径。

---

## 2. 服务管理命令速查表

> 以下命令在 MES 项目中常用的工具服务器（Windows Server）上执行，基于已验证的 `MES前端工具服务部署通用指南.md` 中的实践。
> **首选 PowerShell + `services.msc` 图形界面**（最稳、最直观）；`sc` 命令较老且对空格/等号敏感，仅作参考。

| 编号 | 操作 | 首选命令（PowerShell） | 图形化 / 备用 | 说明 |
|------|------|------------------------|---------------|------|
| S1 | **查看所有服务** | `Get-Service` | `services.msc`（开始→运行） | 列表里找对应服务名（如 `HwawayXiaohuangMesTrace8099`） |
| S2 | **查看指定服务状态** | `Get-Service -Name "HwawayXiaohuangMesTrace8099"` | `services.msc` 里看“状态”列 | 状态应显示 `Running` |
| S3 | **启动服务** | `Start-Service "HwawayXiaohuangMesTrace8099"` | `services.msc` 右键→启动 | 需在**管理员** PowerShell / 管理员身份运行 |
| S4 | **停止服务** | `Stop-Service "HwawayXiaohuangMesTrace8099"` | `services.msc` 右键→停止 | 避免在业务高峰期执行 |
| S5 | **重启服务** | `Restart-Service "HwawayXiaohuangMesTrace8099"` | 或先 `Stop-Service` 再 `Start-Service` | 推荐先停后启，确保干净。**注意：`sc` 没有 `restart` 子命令，勿用** |
| S6 | **卸载 Windows 服务** | `Stop-Service <名> -Force; Remove-Service <名>`（需 PSService 模块）或 WinSW 自带 `manage_service.bat uninstall` | `sc delete <名>`（管理员 CMD） | **`sc` 没有 `uninstall` 子命令**；用 `sc delete` 或 `manage_service.bat uninstall`。需谨慎 |
| S7 | **查看服务依赖** | `Get-Service <名> \| Select-Object DependsOnService` | `services.msc` 右键→属性 | 防止误停关联服务 |
| S8 | **查看服务错误日志** | `Get-EventLog -Log Application -Source <服务名> -Newest 20` | `eventvwr.msc` → Windows 日志 → 应用程序 | 图形化最直观 |

> ⚠️ **关于 `sc` 命令的严谨提醒**：`sc` 是 Windows 自带的老旧工具，对参数空格非常敏感（例如 `sc query state=all` 不能写成 `sc query state= all`），且**没有** `sc restart`、`sc uninstall`。生产环境一律优先用 **PowerShell（`Get/Start/Stop/Restart/Remove-Service`）** 或 **`services.msc` 图形界面**，二者更可靠、可读性更强。

### 2.1 工具服务专用（8087/8099/3000）

根据 `MES前端工具服务部署通用指南.md`，这些服务通常在 `D:\Apps\<服务名>\` 目录下：

| 服务名 | 端口 | 启停方式 | 备注 |
|--------|------|----------|------|
| `HwawayXiaohuangMesTrace8099` | 8099 | `manage_service.bat start/stop/restart` | WinSW 包装，推荐生产环境 |
| `HwawayXiaohuangMesTrace3000` | 3000 | `start_service.bat`（Node.js） 或直接 `node server.js` | 轻量，无服务名唯一性问题 |
| 方式一 Python 包 | 8087/8099 | WinSW 服务，服务名全局唯一 | 复制包忘改 `<id>` 会互相覆盖 ⚠️ |
| 方式二 Node 包 | 3000 | bat 脚本，前台/后台运行 | 无服务名，共存更稳 |

> 💡 **关键红线**：如果是 WinSW 包装的 Python 服务（8087/8099），**修改服务名前必须改 XML 中的 `<id>` 和对应 exe 文件名**，否则复制包会互相覆盖冲突。

### 2.2 停服务前的“黄金法则”

1. **确认业务低峰期**（避免上午 8:30-11:30，下午 14:00-17:00）
2. **提前做一次备份**（库/配置/程序）——参考管理规范第 4 节
3. **先 `Stop-Service "<服务名>"`**，观察一段时间（5-10 分钟）看业务是否受影响
4. **再执行实际操作**（重装、改配置等）
5. **`Start-Service "<服务名>"` 重启服务**，验证业务正常（登录报工/打印/查询）

> 💡 **提醒**：`sc` 是老旧工具，**生产环境一律用 PowerShell `Stop-Service/Start-Service` 或 `services.msc` 图形界面**。

---

## 3. 已验证只读 SQL 体检（安全查询）

> **一条硬规则**：所有语句仅 `SELECT`，**绝对不能**含 `DELETE/INSERT/UPDATE/TRUNCATE/DROP` 等写操作。账号仅 `db_datareader`。若要验证更复杂的内容，找 DBA。

> ⚠️ **连接方式**：在 SSMS 中新建查询窗口 → 连接服务器选择**只读账号**（如 `mes_report_readonly`） → 粘贴语句 → 执行 → 仅看结果，不做任何改动。

> 📌 **关于单位换算的严谨说明（请务必理解，避免误判）**：SQL Server 中 `sys.files.size` 的单位是**8KB 页**，`FILEPROPERTY(name,'SpaceUsed')` 返回的是**当前数据文件使用的 8KB 页数**。因此换算公式为：
> - **总大小 MB = `size` × 8.0 / 1024**
> - **已用 MB = `FILEPROPERTY(name,'SpaceUsed')` × 8.0 / 1024**
> - **剩余 MB = 总大小 − 已用**
> （不要把 `size` 或 `SpaceUsed` 直接除以 128.0——那是错误写法，会得到差约 8000 倍的错误数字。）

### 3.1 磁盘与库容量体检（只读）

| 编号 | 查询目的 | 只读查询语句 | 预期输出 / 关注点 |
|------|----------|-------------|-------------------|
| Q1 | **sMES_Home_Prod 数据库文件剩余空间** | ```sql SELECT DB_NAME() AS 数据库名, name AS 逻辑文件名, type_desc AS 文件类型, CAST(size AS BIGINT) * 8.0 / 1024 AS 总大小_MB, CAST(FILEPROPERTY(name, 'SpaceUsed') AS BIGINT) * 8.0 / 1024 AS 已用_MB, (CAST(size AS BIGINT) - CAST(FILEPROPERTY(name, 'SpaceUsed') AS BIGINT)) * 8.0 / 1024 AS 剩余_MB FROM sys.files; ``` | 剩余 > 1GB 为✅；< 1GB 为 ⚠️ 需关注/申请扩容；< 500MB 为 ❌ 报障 |
| Q2 | **各表占用空间 Top 10**（仅查看，不做改动） | ```sql SELECT TOP 10 t.name AS 表名, SUM(ps.used_page_count) * 8.0 / 1024 AS 已用_MB FROM sys.tables t JOIN sys.dm_db_partition_stats ps ON t.object_id = ps.object_id WHERE ps.index_id IN (0,1) GROUP BY t.name ORDER BY SUM(ps.used_page_count) DESC; ``` | 用于判断是否有异常膨胀的表；仅供观察 |
| Q3 | **日志文件已用率** | ```sql SELECT DB_NAME() AS 数据库名, name AS 逻辑日志名, CAST(size AS BIGINT) * 8.0 / 1024 AS 总_MB, CAST(FILEPROPERTY(name, 'SpaceUsed') AS BIGINT) * 8.0 / 1024 AS 已用_MB, CAST(FILEPROPERTY(name, 'SpaceUsed') AS BIGINT) * 100.0 / NULLIF(size,0) AS 已用百分比 FROM sys.database_files WHERE type_desc = 'LOG'; ``` | 已用率 < 80% 为✅；> 80% 为 ⚠️；> 95% 为 ❌ 需紧急处理 |

### 3.2 连接与会话体检（只读）

| 编号 | 查询目的 | 只读查询语句 | 预期输出 / 关注点 |
|------|----------|-------------|-------------------|
| Q4 | **当前连接数概览** | ```sql SELECT db_name(database_id) AS 数据库名, COUNT(session_id) AS 当前连接数, COUNT(CASE WHEN status='running' THEN 1 END) AS 活跃会话 FROM sys.dm_exec_sessions WHERE is_user_process = 1 GROUP BY database_id; ``` | 正常峰值：每小时 100-300 级别视情况；突然暴涨 (>500) 为 ⚠️ |
| Q5 | **阻塞的会话**（可能导致报工慢） | ```sql SELECT session_id, login_name, status, command, wait_type, wait_time/1000.0 AS wait_sec FROM sys.dm_exec_requests WHERE session_id != @@SPID AND wait_type IS NOT NULL; ``` | 有阻塞会话时，记录 session_id + wait_type，找 DBA 分析是否需要 kill |

> 💡 **注意**：已移除原“登录历史”查询（`sys.server_principals` 只能看账号存在性，不能看登录次数）。如需审计登录历史，需启用 SQL Server 审计/扩展事件，请找 DBA。

### 3.3 备份验证（只读核对）

| 编号 | 查询目的 | 只读查询语句 | 预期输出 / 关注点 |
|------|----------|-------------|-------------------|
| Q7 | **最近一次全量备份的完成时间与大小** | ```sql SELECT TOP 1 backup_finish_date, backup_size/1024/1024 AS backup_size_MB, database_name, type FROM msdb.dbo.backupset WHERE database_name = N'sMES_Home_Prod' ORDER BY backup_finish_date DESC; ``` | 查看最近一次全备时间、大小；`type='D'` 为全备；若很久没全备 → ⚠️ 需安排备份演练 |
| Q8 | **近 5 次备份链完整性** | ```sql SELECT backup_start_date, backup_finish_date, type, backup_size/1024/1024 AS backup_size_MB FROM msdb.dbo.backupset WHERE database_name = N'sMES_Home_Prod' ORDER BY backup_start_date DESC OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY; ``` | 检查近 5 次备份链是否完整、是否有间隔过大（`type='D'`全备、`I'`差异、`'L'`日志） |

> 💡 **如何用**：在 SSMS 中连 `192.168.200.18`（sMES共库）或对应 IP，登录只读账号，跑 Q1-Q8 即可。结果保存为 `.sql` 或截图留档。

---

## 4. 磁盘/备份操作步骤（已验证）

> 以下操作均在 Windows 资源管理器 / 服务器管理器 中完成，**不涉及 SQL 写操作**。

### 4.1 磁盘剩余空间检查与清理

| 步骤 | 操作 | 说明 |
|------|------|------|
| D1 | **右键 C 盘 → “属性”** | 查看“已用空间/可用空间”。阈值：< 10GB → ⚠️；< 5GB → ❌ 报障 |
| D2 | **删除浏览器缓存/下载文件** | 清理 `C:\Users\<用户>\AppData\Local\Temp`、`C:\Users\<用户>\Downloads`，释放空间通常 1-5GB |
| D3 | **清理旧日志**（`D:\service-logs\`） | 删除 `*.log` 文件超过 30 天的，或保留最近 7 天的重要日志。慎删系统/运行时日志。 |
| D4 | **迁移大文件**（如有） | 把 `D:\Apps\旧服务包\` 或历史导出的 XLSX/CSV 迁移到归档盘/NAS，腾出空间 |
| D5 | **再次确认剩余** | 重复 D1，确保已腾出空间至安全阈值 (>10GB) |

> 💡 **新手/略懂共同**：磁盘满是服务宕机常见原因。及时清理/申请扩容，避免业务中断。

### 4.2 备份操作（图形化/已验证）

> **参考管理规范第 4 节**：备份必须验证可恢复，不能只备份不演练。

| 步骤 | 操作 | 说明 |
|------|------|------|
| B1 | **备份 config.json / db.local.json** | 复制 `D:\Apps\<服务名>\config.json` 到 `D:\Apps\<服务名>\config_backup_YYYYMMDD\` 或网络共享。建议把备份放在非系统盘（如 D 盘）或 NAS。 |
| B2 | **备份 SQL 数据库**（由 DBA 主导，略懂人员可协助） | 在 SSMS 右键数据库 → “任务 → 备份” → 选择“完整备份” → 保存至网络共享或 D 盘 |
| B3 | **验证备份文件完整性** | 备份完成后，在 SSMS 中右键备份集 → “验证”，或尝试还原至测试环境（由 DBA 主导） |
| B4 | **保留备份记录** | 记录备份时间、路径、大小，留在运维日志/点检表中 |

> 💡 **重要**：`config.json` 包含明文数据库密码，**备份后妥善保管，不得发送到群里、不得提交 Git**。备份文件同样需要权限控制。

### 4.3 重启服务/数据库流程（已验证顺序）

> **绝对禁忌**：不得在业务高峰期（上午 8:30-11:30，下午 14:00-17:00）随意重启数据库。重启前必须确认有备份。

| 步骤 | 操作 | 说明 |
|------|------|------|
| R1 | **检查业务时间** | 确认当前非高峰期，或提前 1 小时告知业务方“将进行服务重启，预计 X 分钟停服” |
| R2 | **先做一次备份**（参考 B1-B4） | 尤其重要：有备份才能放心重启 |
| R3 | **停止工具服务** | `Stop-Service "<服务名>"`（管理员 PowerShell）或 `manage_service.bat stop` |
| R4 | **停止 SQL 服务**（仅在 DBA + 项目经理授权下） | `net stop MSSQLSERVER` 或在服务器上右键 SQL Server 服务 → 停止 |
| R5 | **等待 5-10 分钟** | 确认无连接、无事务后再进行后续操作 |
| R6 | **执行后续操作**（重装、改配置、清理等） | 按实际需求操作 |
| R7 | **启动 SQL 服务** | `net start MSSQLSERVER` |
| R8 | **启动工具服务** | `Start-Service "<服务名>"`（管理员 PowerShell）或 `manage_service.bat start` |
| R9 | **验证业务正常** | 打开浏览器登录 sMES、查询工单、打印标签，确认全部正常 |
| R10 | **记录时间** | 记录“几点开始重启、几点恢复业务”，留作交接和复盘 |

> 💡 **快速版**（仅服务，不涉及数据库）：R1 → R3 → 操作 → R7 → R8 → R9。数据库相关必须有 R2-Backup。

---

## 5. 排障决策树（只读查询 + 服务检查）

> **决策口诀**：先查 SQL（只读），再看服务，最后截图报障。

### 5.1 场景 A：服务起不来（服务状态异常）

```mermaid
flowchart TD
    A[服务显示“已停止”] --> B{用 services.msc 或 Get-Service 查状态}
    B -- RUNNING --> C[业务正常，结束]
    B -- STOPPED --> D{是否业务高峰期?}
    D -- 是 --> E[等待低峰期或上报]
    D -- 否 --> F{能否尝试 Start-Service <服务名>?}
    F -- 是 --> G[执行 Start-Service，观察 5 分钟]
    G -- 启动成功 --> C
    G -- 启动失败 --> H{查看事件查看器/服务日志}
    H -- 错误码/报错 --> I[记录错误信息 + 截图 → 报障给 DBA]
    H -- 无明显错误 --> J[可能依赖服务未启动，检查 Get-Service <名> | Select-Object DependsOnService]
```

> **关键判断**：如果 `Start-Service` 失败且报错提示“错误 1058”或“依赖服务未启动”，检查依赖服务，或直接报障。

### 5.2 场景 B：连不上数据库/查询报错

```mermaid
flowchart TD
    A[打开工具/SSMS 报错] --> B{是网络连通?}
    B -- 不通 --> C{ping 目标 IP (192.168.200.18/172.16.64.11/192.168.200.16)}
    C -- 不通 --> D[检查网线/VPN/防火墙 → 网络管理员]
    C -- 通 --> E{尝试用只读账号连 SSMS 查 Q1}
    E -- 能连 --> F[连接正常，问题可能在工具配置，检查 config.json]
    E -- 连不上 --> G{检查 telnet IP 1433}
    G -- 超时 --> H[数据库服务可能挂了，联系 DBA]
    G -- 通 --> I[账号/密码错误，核对 config.json 中的 username/password]
```

> **关键判断**：如果 `telnet IP 1433` 通畅但 SSMS 连不上 → 检查账号密码；如果 telnet 超时 → 网络或数据库服务挂了 → 找 DBA/网络管理员。

### 5.3 场景 C：报表/查询变慢

```mermaid
flowchart TD
    A[发现报表/查询慢] --> B{只读体检：跑 Q4（连接数）和 Q2（表空间 Top 10）}
    B -- 连接数异常激增 --> C{跑 Q5（阻塞会话），记录 session_id 发给 DBA}
    B -- 正常 --> D{跑 Q2，检查是否有膨胀的大表}
    D -- 有膨胀 --> E[记录表名 + 已用_MB，上报 DBA 判断是否需索引/归档]
    D -- 无异常 --> F{跑 Q3（日志已用率），> 80% 则日志可能膨胀}
    F -- 是 --> G[上报 DBA 判断是否需要日志备份/截断]
    F -- 否 --> H[现象暂无法从数据库侧解释，记录时间/频率 → 报障]
```

> **关键判断**：所有 SQL 仅用 `SELECT`，**结果直接上报/DBA 处理**，不自行执行任何写操作。

---

## 6. 红线（略懂版：比新手版更细）

> 以下动作**略懂人员也禁止**，必须经 DBA + 项目经理审批且已备份：

| 编号 | 禁止事项 | 理由/风险 |
|------|----------|-----------|
| S1 | **敲任何含 `DELETE/INSERT/UPDATE/TRUNCATE/DROP` 的 SQL** | 只读账号约束，执行会报错；写操作可能误删业务数据 |
| S2 | **无备份就重启 SQL Server 数据库服务** | 数据未保存风险，可能导致报工记录丢失 |
| S3 | **使用 `sa` 或管理员账号查询/操作** | 权限失控，审计不通，一旦改错全厂区受影响 |
| S4 | **擅自清理/删除数据库备份文件** | 可能删到可恢复的历史数据，违规 |
| S5 | **在生产高峰期执行服务重启/变更** | 影响报工/打印/扫码，务必等低峰期或先上报 |
| S6 | **自行修改数据库文件路径/日志路径** | 可能导致库启动失败，恢复困难 |
| S7 | **用未验证的脚本/工具批量操作数据库** | 参考 `smes-pre-go-live-cleanup-scope.md`：清库工具有风险，未验证勿用 |
| S8 | **把明文密码/凭据发群发/写进文档** | 安全泄露，可能导致账号被锁/被恶意使用 |

> 💡 **口诀**：只读查询/图形化服务管理/遇事先截图找 DBA，不会的默认不做，先备份再动手

---

## 7. 关键联系人与交接

| 角色 | 联系方式 | 适用场景 |
|------|----------|----------|
| **DBA**（数据库管理员） | 钉号/邮箱/电话 | ① 跨库查询优化、② 备份恢复、③ 账号权限变更、④ 任意写操作的审批与执行 |
| **MES 运维**（项目经理/内部 IT） | 钉号/邮箱/电话 | ① 日常点检确认、② 服务启停、③ 报障受理、④ 巡检记录交接 |
| **项目负责人** | 钉号/邮箱/电话 | ① 重大故障、② 需跨部门协调、③ 预算/资源申请、④ 服务重启前的业务告知 |

> **交接要点**：每次巡检/操作后，简要记录“今天做了什么、查了什么、没问题/发现的异常”，作为交接和复盘依据。

---

## 8. 文档说明与版本

| 项目 | 内容 |
|------|------|
| **文档版本** | v1.0 |
| **编写日期** | 2026-11-29 |
| **目标受众** | 内部 IT 运维、MES 运维进阶学习者 |
| **审计提醒** | 只读查询为准，任何写操作必须经 DBA 批准并走变更审批。参考 `smes-pre-go-live-cleanup-scope.md`：清库需授权+备份。<br>SQL 全部为安全的 `SELECT` 语句，绝对不含写操作。 |
| **关联文档** | `docs/MES服务器管理规范_非DBA角度.md`（管理制度层）<br>`docs/MES点检运维指导手册_新手版.md`（新手图形化+点检表+报障）<br>`docs/industry-knowledge/smes-pre-go-live-cleanup-scope.md`（清库风险与授权）<br>`docs/industry-knowledge/mes/equipment-checkup-control-modes.md`（点检控管模式）<br>`docs/industry-knowledge/MES前端工具服务部署通用指南.md`（服务管理命令参考） |

---

> **每日必背**：只读查询/图形化服务管理/遇事先截图找 DBA，不会的默认不做，先备份再动手。

> **本手册目的**：让有一点服务器基础的同事能安全地做只读体检、服务管理、磁盘/备份基础操作，以及在遇到疑难问题时知道怎么查、怎么上报。所有涉及数据库“写”的操作，必须回到管理规范 → 找 DBA → 走变更审批流程。不懂的、不确定的，**默认不做**，先记录问题，找对人协助。