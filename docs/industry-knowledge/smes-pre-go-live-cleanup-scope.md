# sMES 上线前清除交易记录 — 配置范围审计记录

> **生成时间**：2026-10-10
> **来源**：`delivery/inbox/程序/MES资料/SMES_TOOL.exe` 及配套 JSON 配置文件
> **用途**：记录上线前清库工具的配置文件范围和已知限制
> **⚠️ 重要声明**：本文档是**配置范围的审计记录**，不是生产清理操作指南，**不构成执行授权**

---

## 一、工具概况

| 项目 | 内容 |
|------|------|
| 工具名称 | SMES_TOOL.exe（上线前清除交易记录工具） |
| 工具大小 | 52,736 bytes（51.5 KB） |
| 开发日期 | 2024-04-25（注释标注："MODIFY BY YUTING FOR 0162595"） |
| 修改说明 | "修改上線前清除交易工具 移除TBLUSRGROUPPRIV，TBLUSRGROUPBASIS" |
| 依赖库 | Newtonsoft.Json.dll、Oracle.ManagedDataAccess.dll |
| 数据库类型 | Oracle（从 config 和依赖判断） |
| 配置文件 | 4 个 JSON（见下文） |

### 配套文件

| 文件 | 大小 | MD5 | 用途 |
|------|------|-----|------|
| `SMES_TOOL.exe` | 52,736 B | - | 主程序 |
| `SMES_TOOL.exe.config` | 1,497 B | - | 连接配置（当前为 SampleDataSource，需修改） |
| `clean_table.json` | 18,816 B | aa235ea7... | 主清表配置 |
| `clean_table_jds.json` | 1,431 B | c797c2fd... | JDS 模块清表配置 |
| `clean_trx_table.json` | 10,030 B | 34091e85... | 主交易表配置 |
| `clean_trx_table_jds.json` | 563 B | 6e8983ff... | JDS 交易表配置 |
| `Newtonsoft.Json.dll` | 711,952 B | - | JSON 解析库 |
| `Oracle.ManagedDataAccess.dll` | 5,005,824 B | - | Oracle 驱动 |

---

## 二、配置文件内容

### 2.1 clean_table.json（主清表配置）

**说明**：文件头部包含 JSON 注释（非标准 JSON），实际解析时需去除注释

**注释内容**：
```
//20240425 MODIFY BY YUTING FOR 	0162595: 修改上線前清除交易工具 移除TBLUSRGROUPPRIV，TBLUSRGROUPBASIS
```

**统计表数量**：约 **576 张表**（JSON 解析失败，手动计数）

**表名类别分布**（从表名前缀判断）：

| 类别 | 前缀示例 | 推测用途 |
|------|----------|----------|
| WIP 交易 | `TBLWIP*`、`BKTB*` | 在制品交易流水 |
| 设备管理 | `TBLEMS*`、`TBLEQP*` | 设备状态/保养/配件 |
| 质量管理 | `TBLQC*`、`TBLSPC*` | 检验/SPC 数据 |
| 基础资料 | `TBLPRD*`、`TBLOP*`、`TBLSYS*` | 产品/工序/系统配置 |
| 用户权限 | `TBLUSR*` | 用户/角色/权限 |
| 调度排产 | `TBLMSA*`、`TBLJDS*` | 高级调度 |
| 报表 | `TBLRPT*` | 报表定义 |
| 异常处理 | `TBLABDCAR*` | 异常卡/围堵 |
| 库存管理 | `TBLINV*` | 库存交易 |

**排除的表**（从注释可知）：
- `TBLUSRGROUPPRIV` — 用户组权限表（已移除）
- `TBLUSRGROUPBASIS` — 用户组基础表（已移除）

> ⚠️ **重要**：这两个表被明确排除，说明清理范围有意避开用户权限配置。

---

### 2.2 clean_table_jds.json（JDS 模块清表配置）

**表数量**：**67 张表**

**主要类别**：

| 类别 | 表名示例 | 推测用途 |
|------|----------|----------|
| 用户/组织 | `TBLJDS_USER_GROUP`、`TBLJDS_SHOP` | 用户组/车间 |
| 工艺路线 | `TBLJDS_ITEM`、`TBLJDS_ITEM_ROUTE` | 物料/工艺路线 |
| 工序 | `TBLJDS_OP`、`TBLJDS_ITEM_OP` | 工序定义 |
| 设备 | `TBLJDS_EQUIPMENT` | 设备绑定 |
| 任务调度 | `TBLJDS_TASK`、`TBLJDS_DISPATCHED` | 派工任务 |
| 时间轴 | `TBLJDS_TIME_AXIS*` | 调度时间轴（多张） |

---

### 2.3 clean_trx_table.json（主交易表配置）

**表数量**：**431 张表**

**与 clean_table.json 的关系**：
- 两配置有重叠（均为清表，但 clean_trx 更聚焦交易流水）
- clean_trx 包含更多 WIP 交易类表（如 `TBLWIPLOTLOG`、`TBLWIPOPERATORSTATE`）
- clean_trx **不包含** 基础资料表（如 `TBLPRDPRODUCTBASIS`）

**主要类别**：

| 类别 | 表数估计 | 典型表名 |
|------|----------|----------|
| WIP 交易流水 | ~150 | `TBLWIPLOTLOG`、`TBLWIPOPERATORSTATE`、`TBLWIPLOTSTATE` |
| 库存交易 | ~50 | `TBLINV*`、`TBLINVMATERIAL*` |
| 设备状态 | ~30 | `TBLEMSEQUIPMENTSTATE`、`TBLEMSEQUIPMENTSTATELOG` |
| 质量检验 | ~40 | `TBLQCCATEGORYBASIS`、`TBLQCITEM*` |
| SPC | ~30 | `TBLSPC*`、`TBLSPCOQCFORM*` |
| 系统日志 | ~20 | `TBLSYSERRORLOG`、`TBLSYSEVENTLOG` |
| 用户登录 | ~10 | `TBLUSROPERATORLOGINLOG`、`TBLUSROPERATORLOGINSTATE` |
| 其他 | ~100 | 各类中间表、临时表 |

---

### 2.4 clean_trx_table_jds.json（JDS 交易表配置）

**表数量**：**24 张表**

**涵盖内容**：
- `TBLJDS_MO`、`TBLJDS_MO_MATERIAL` — 制造订单及物料
- `TBLJDS_LOT`、`TBLJDS_LOT_MATERIAL`、`TBLJDS_LOT_OP` — 批次信息
- `TBLJDS_DISPATCHED`、`TBLJDS_DISPATCHED_HIS`、`TBLJDS_DISPATCHED_WIP` — 派工记录
- `TBLJDS_TIME_AXIS*` — 时间轴历史
- `TBLJDS_SHOP_CONTROL`、`TBLJDS_OVERDUE_SETTLE` — 车间控制

---

## 三、关键发现与风险提示

### 3.1 配置覆盖范围

| 配置 | 表数量 | 主要用途 |
|------|--------|----------|
| clean_table.json | ~576 | 全量清表（含基础资料） |
| clean_table_jds.json | 67 | JDS 模块清表 |
| clean_trx_table.json | 431 | 交易流水清表（不含基础资料） |
| clean_trx_table_jds.json | 24 | JDS 交易清表 |

> **注意**：clean_table 与 clean_trx 有重叠但不完全相同。clean_table 范围更广（含基础资料），clean_trx 更聚焦流水。

### 3.2 已排除的表

以下表在 clean_table.json 注释中被明确排除：
- `TBLUSRGROUPPRIV` — 用户组权限
- `TBLUSRGROUPBASIS` — 用户组基础

**推测原因**：这两张表属于权限配置，不属于"交易记录"，不应在上线前清除。

### 3.3 连接配置风险

`SMES_TOOL.exe.config` 当前配置指向 Oracle 本地实例：
```xml
<dataSource alias="SampleDataSource" descriptor="(DESCRIPTION=(ADDRESS=(PROTOCOL=tcp)(HOST=localhost)(PORT=1521))(CONNECT_DATA=(SERVICE_NAME=ORCL)))"/>
```

**风险**：
- ⚠️ 需修改为实际目标服务器的连接字符串
- ⚠️ 需确认目标数据库为 Oracle（而非常见的 SQL Server）
- ⚠️ 需确认执行账号具有 DELETE/TRUNCATE 权限

### 3.4 数据库类型推断

从配置文件和依赖库判断：
- **SMES_TOOL.exe** 连接的是 **Oracle 数据库**（依赖 `Oracle.ManagedDataAccess.dll`）
- 而 sMES_Home_Prod 是 **SQL Server**（192.168.200.18）

**重要提示**：SMES_TOOL.exe 可能不直接适用于华纬的 SQL Server 环境，需确认：
1. 该工具是否为鼎捷针对不同数据库平台提供的不同版本？
2. 华纬环境是否有对应的 SQL Server 版本清库工具？

---

## 四、适用环境与前置条件（待确认）

| 项目 | 当前状态 | 需确认 |
|------|----------|--------|
| 目标数据库类型 | Oracle（从配置推断） | ❓ 华纬使用 SQL Server，是否适用？ |
| 执行权限 | 未知 | ❓ 需 DBA 权限执行 DELETE/TRUNCATE |
| 备份要求 | 未记录 | ⚠️ 强烈建议清库前全量备份 |
| 回滚方案 | 未记录 | ⚠️ 清库后无法自动恢复 |
| 执行窗口 | 未记录 | ❓ 需停机窗口配合 |
| 影响范围评估 | 未记录 | ❓ 需逐表确认是否影响业务 |

---

## 五、使用建议

### 5.1 执行前必须完成

1. **确认数据库类型兼容性**：联系鼎捷确认 SMES_TOOL.exe 是否支持 SQL Server
2. **获取正式授权**：本配置仅为参考，实际执行需书面批准
3. **全量备份**：清库前对目标库执行完整备份
4. **制定回滚方案**：确认备份可恢复后再执行
5. **停机窗口**：安排在业务低峰期执行

### 5.2 执行中注意事项

1. **逐表验证**：建议先小范围测试（选 3-5 张表）验证工具行为
2. **记录执行日志**：记录每张表的执行时间、行数、结果
3. **监控数据库性能**：清库可能释放大量空间，需监控磁盘和锁情况

### 5.3 执行后验证

1. 确认交易表数据已清除
2. 确认基础资料数据完整（未被误清）
3. 确认系统功能正常（登录、报工、打印等）

---

## 六、关联文档

| 文档 | 说明 |
|------|------|
| `inbox/程序/MES资料/clean_table.json` | 原始配置文件（勿修改） |
| `inbox/程序/MES资料/clean_table_jds.json` | JDS 清表配置 |
| `inbox/程序/MES资料/clean_trx_table.json` | 交易表清库配置 |
| `inbox/程序/MES资料/clean_trx_table_jds.json` | JDS 交易表清库配置 |
| `inbox/程序/MES资料/SMES_TOOL.exe` | 工具主程序（勿执行） |
| `inbox/程序/MES资料/上線前清除交易紀錄.zip` | 打包版本 |

---

**文档版本**：V1.0
**编制人**：Claude Code
**编制日期**：2026-10-10
**数据来源**：`delivery/inbox/程序/MES资料/`
**审计声明**：本文档仅为配置范围的客观记录，不构成执行授权或操作指南。实际使用前必须经 DBA 和项目负责人的正式审批。