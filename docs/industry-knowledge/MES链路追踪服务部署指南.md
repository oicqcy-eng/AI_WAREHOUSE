# MES 链路追踪服务部署指南（v1.0）

> **适用版本**：hwaway-sanchang-xiaohuang-mes-trace-8099  
> **最后更新**：2026-11-26  
> **目标读者**：运维人员、实施工程师（无需编程基础）

---

## 一、概述

### 1.1 什么是 MES 链路追踪？

MES 链路追踪是一个**运维诊断工具**，用于排查工单在生产过程中的各个环节是否正常。通过输入一个工单号，自动查询 5 个关键数据节点，快速定位问题所在。

**排查链路（5步）**：

| 步骤 | 检查内容 | 数据库 | 说明 |
|------|----------|--------|------|
| ① | 工单主表 | sMES_Home_Prod | 工单是否存在、状态是什么 |
| ② | 生产批 | sMES_Home_Prod | 批次是否已开立 |
| ③ | 产品流程 | sMES_Home_Prod | 流程是否签核关联 |
| ④ | 发料明细 | sMES_Home_Prod | U9 需求 vs 已领料 |
| ⑤ | IQC 收货同步 | U9C ERP | 材料是否同步到 MES |

### 1.2 服务架构

```
┌─────────────────────────────────────────────────────┐
│                   用户浏览器                          │
│           http://192.168.200.21:8099/trace          │
└───────────────────────┬─────────────────────────────┘
                        │ HTTP GET /api/trace?mono=XXX
┌───────────────────────▼─────────────────────────────┐
│         Flask Web 服务（Python 3.11）                │
│         监听端口：8099                              │
│         Windows 服务：HwawayXiaohuangMesTrace8099   │
└───────────────────────┬─────────────────────────────┘
                        │ pyodbc
        ┌───────────────┼───────────────┐
        ▼               ▼               ▼
┌───────────────┐ ┌───────────┐ ┌──────────────┐
│ sMES_Home_    │ │ sMES_Home │ │ U9C ERP      │
│ Prod (共库)   │ │ _Prod (重庆)│ │ HWAWAYU9CDB  │
│ 192.168.200.18│ │172.16.64.11│ │192.168.200.16│
└───────────────┘ └───────────┘ └──────────────┘
```

### 1.3 与产量追溯服务的区别

| 对比项 | 产量追溯服务（8087） | 链路追踪服务（8099） |
|--------|---------------------|---------------------|
| **用途** | 生产报表展示 | 运维故障诊断 |
| **面向用户** | 操作工、班组长 | IT 运维、项目经理 |
| **端口** | 8087 | 8099 |
| **Windows 服务名** | HwawayXiaohuangProductionTrace8087 | HwawayXiaohuangMesTrace8099 |
| **访问地址** | http://IP:8087/ | http://IP:8099/trace |

> ⚠️ **重要**：两个服务使用不同的 Windows 服务名和端口，可以同时运行互不干扰。

> 💡 **备选启动方式（Node.js）**：本文档为 Python Flask + Windows 服务（waitress）方式。另有 Node.js 轻量方式（`hwaway-sanchang-xiaohuang-mes-trace-node-service` 包，3000 端口，bat 启停），两种方式可同机共存，优势对比与选择建议见《MES前端工具服务部署通用指南》§1.3 / §四-B。

---

## 二、部署前准备

### 2.1 服务器要求

| 项目 | 最低配置 | 推荐配置 |
|------|----------|----------|
| 操作系统 | Windows Server 2016+ | Windows Server 2019+ |
| Python | 3.10 - 3.12（64位） | 3.11.9（已验证） |
| ODBC 驱动 | Microsoft ODBC Driver 18 for SQL Server (x64) | 同上 |
| 内存 | 512 MB | 1 GB |
| 磁盘 | 200 MB | 500 MB |
| 网络 | 能访问 192.168.200.18、192.168.200.16 | 同上 |

### 2.2 如何检查 Python 是否已安装

打开 CMD（命令提示符），执行：

```cmd
python --version
```

如果输出 `Python 3.11.x` 则已安装，否则需要先安装 Python：
- 下载地址：https://www.python.org/downloads/
- 选择 **Windows installer (64-bit)**
- 安装时勾选 **"Add Python to PATH"**

### 2.3 如何检查 ODBC 驱动

```cmd
python -c "import pyodbc; print(pyodbc.drivers())"
```

应该看到 `ODBC Driver 18 for SQL Server` 在列表中。如果没有，需要安装：
- 下载地址：https://docs.microsoft.com/en-us/sql/connect/odbc/download-odbc-driver-for-sql-server

### 2.4 网络连通性测试

```cmd
:: 测试 sMES 共库（192.168.200.18）
telnet 192.168.200.18 1433

:: 测试 U9C ERP（192.168.200.16）
telnet 192.168.200.16 1433
```

如果 telnet 不通，请联系 IT 部门开放防火墙规则。

---

## 三、部署步骤（详细版）

### 步骤 1：拷贝部署包到服务器

将本机的部署文件夹复制到服务器的固定目录。

**方式一：局域网共享拷贝**
```cmd
:: 在你的电脑上执行（替换为你的服务器 IP）
net use \\192.168.200.21\ipc$ "密码" /user:"用户名"
xcopy /E /I /Q "D:\AI_WAREHOUSE\delivery\inbox\hwaway-sanchang-xiaohuang-mes-trace-8099" "\\192.168.200.21\D$\Apps\MesTrace"
```

**方式二：U盘拷贝**
1. 将整个 `hwaway-sanchang-xiaohuang-mes-trace-8099` 文件夹拷贝到 U 盘
2. 在服务器上插入 U 盘
3. 复制文件夹到 `D:\Apps\MesTrace`

### 步骤 2：配置数据库凭据

进入配置文件目录：
```cmd
cd D:\Apps\MesTrace\config
notepad config.json
```

配置格式如下：

```json
{
  "port": 8099,
  "host": "0.0.0.0",
  "profiles": {
    "home": {
      "server": "192.168.200.18",
      "port": 1433,
      "database": "sMES_Home_Prod",
      "username": "mes_report_readonly",
      "password": "你的密码",
      "options": {"encrypt": false, "trustServerCertificate": true}
    },
    "u9c": {
      "server": "192.168.200.16",
      "port": 1433,
      "database": "HWAWAYU9CDB",
      "username": "u9_readonly_user",
      "password": "你的密码",
      "options": {"encrypt": false, "trustServerCertificate": true}
    }
  }
}
```

> 💡 **提示**：如果不确定数据库账号密码，请联系项目负责人或查看 `db.local.json`（位于仓库的 `agent/mes-implement-expert/config/` 目录）。

保存并关闭记事本。

### 步骤 3：激活 Python 虚拟环境（首次启动）

```cmd
cd D:\Apps\MesTrace
.venv\Scripts\activate
```

成功后命令行前面会出现 `(venv)` 标识，表示虚拟环境已激活。

> 如果 `.venv` 目录不存在，先执行：
> ```cmd
> python -m venv .venv
> .venv\Scripts\activate
> pip install --no-index --find-links vendor\wheels -r requirements.txt
> ```

### 步骤 4：安装 Windows 服务

以**管理员身份**打开 CMD，执行：

```cmd
cd D:\Apps\MesTrace
install_service.bat
```

看到以下输出表示成功：
```
Service installed successfully.
[OK] Service installed. Start with: manage_service.bat start
```

### 步骤 5：启动服务

```cmd
manage_service.bat start
```

成功标志：
```
Service is running. Local address: http://127.0.0.1:8099/
LAN address: http://192.168.200.21:8099/
```

### 步骤 6：验证服务正常运行

**方法一：浏览器访问**
打开浏览器输入：
```
http://192.168.200.21:8099/trace
```
能看到「MES 链路追踪」页面即成功。

**方法二：CMD 测试**
```cmd
curl http://localhost:8099/api/trace?mono=MO1012610050025&profile=home
```
返回 JSON 数据表示 API 正常。

**方法三：检查端口监听**
```cmd
netstat -ano | findstr :8099
```
应该看到 `LISTENING` 状态的行。

---

## 四、常用运维命令

### 4.1 服务管理

```cmd
cd D:\Apps\MesTrace

:: 查看服务状态
manage_service.bat status

:: 停止服务
manage_service.bat stop

:: 重启服务
manage_service.bat restart

:: 卸载服务
manage_service.bat uninstall
```

### 4.2 手动启动（调试用）

如果不希望通过 Windows 服务运行，可以直接启动：

```cmd
cd D:\Apps\MesTrace
.venv\Scripts\activate
python app.py
```

按 `Ctrl+C` 可停止。

### 4.3 查看日志

```cmd
:: 安装日志（服务注册过程）
type service-install.log

:: 运行时日志（错误信息）
type service-logs\*.log
```

---

## 五、MES 前端菜单挂载

服务跑起来后，还需要在 MES 系统里添加菜单入口。

### 5.1 登录 MES 管理后台

浏览器打开：
```
http://192.168.200.17/SMES_prod_Backend/
```

### 5.2 进入菜单管理

左侧菜单 → 「看板与报表管理」→ 「页面设计」

### 5.3 新建外部链接

点击「新增」按钮，填写：

| 字段 | 值 |
|------|-----|
| 编号 | MESTRACE |
| 名称 | MES 链路追踪 |
| 类型 | 外部系统 / 外部链接 |
| 链接地址 | http://192.168.200.21:8099/trace |
| 父级菜单 | 三厂小簧（或其他合适分类） |
| 排序 | 根据需要设置 |

点击「保存」。

### 5.4 刷新主界面

在主界面刷新页面，左侧菜单应该能看到「MES 链路追踪」入口。

---

## 六、故障排查

### 6.1 服务无法启动

**现象**：执行 `start_dashboard.bat` 后无反应或报错

**排查步骤**：

1. **检查 Python 环境**
   ```cmd
   cd D:\Apps\MesTrace
   .venv\Scripts\python.exe --version
   ```

2. **检查端口占用**
   ```cmd
   netstat -ano | findstr :8099
   ```
   如果有其他进程占用，记下 PID 并杀掉：
   ```cmd
   taskkill /PID <PID> /F
   ```

3. **检查配置文件**
   ```cmd
   cd D:\Apps\MesTrace\config
   notepad config.json
   ```
   确认 JSON 格式正确（可用在线 JSON 校验工具）。

### 6.2 数据库连接失败

**现象**：页面能打开，但查询时报错「Database connection failed」

**排查步骤**：

1. **测试数据库连通性**
   ```cmd
   telnet 192.168.200.18 1433
   ```

2. **检查账号密码**
   ```cmd
   cd D:\Apps\MesTrace\config
   notepad config.json
   ```
   确认 `username` 和 `password` 是否正确。

3. **查看详细错误日志**
   ```cmd
   type service-logs\*.log
   ```

### 6.3 两个服务冲突

**现象**：启动了 8099 服务后，8087 服务无法访问

**原因**：Windows 服务名相同导致覆盖

**解决**：确保两个包的服务名不同：
- 8087 包：`HwawayXiaohuangProductionTrace8087`
- 8099 包：`HwawayXiaohuangMesTrace8099`

如果已经冲突，先卸载再重装：
```cmd
:: 卸载旧服务
manage_service.bat uninstall

:: 重新安装
install_service.bat

:: 启动
manage_service.bat start
```

### 6.4 U9C 步骤查询失败

**现象**：步骤 1-4 显示绿色 ✅，步骤 5（U9C IQC）显示红色 ❌

**可能原因**：
- U9C 数据库账号密码错误
- U9C 数据库不在同一网络段
- esb_iqc_receipt_outbox 表不存在

**解决**：检查 `config.json` 中 `u9c` profile 的配置，联系 DBA 确认权限。

---

## 七、安全注意事项

### 7.1 凭据保护

`config.json` 包含明文数据库密码，请注意：

- ❌ 不要提交到 Git 仓库（已在 `.gitignore` 中排除）
- ❌ 不要随意拷贝给无关人员
- ✅ 限制文件夹访问权限（仅管理员可读）

### 7.2 防火墙规则

确保服务器防火墙放行 8099 端口：

```cmd
:: 以管理员身份执行
netsh advfirewall firewall add rule name="MES Trace 8099" dir=in action=allow protocol=TCP localport=8099
```

### 7.3 HTTPS（可选）

当前服务为 HTTP 明文传输。如需要 HTTPS，建议在前端加一层反向代理（如 Nginx）做 SSL 终止。

---

## 八、附录

### 8.1 文件清单

```
D:\Apps\MesTrace\
├── HwawayXiaohuangMesTrace8099.exe    ← Windows 服务包装器
├── HwawayXiaohuangMesTrace8099.xml     ← 服务配置文件
├── app.py                             ← Flask 应用主程序
├── config/
│   ├── config.json                    ← 数据库连接配置（需填写）
│   └── config.example.json            ← 配置模板
├── templates/
│   ├── index.html                     ← 产量追溯页面（原版）
│   └── trace.html                     ← 链路追踪页面
├── scripts/service_control.ps1        ← 服务控制脚本
├── vendor/wheels/                     ← Python 依赖离线安装包
├── start_dashboard.bat                ← 一键启动
├── install_service.bat                ← 安装服务
└── manage_service.bat                 ← 管理服务（stop/start/restart/status）
```

### 8.2 API 接口说明

**查询链路追踪**
```
GET /api/trace?mono={工单号}&profile={home|cq}
```

参数：
| 参数 | 必填 | 说明 |
|------|------|------|
| mono | 是 | 工单号，如 MO1012610050025 |
| profile | 否 | 数据库 profile，home=共库，cq=重庆 |

返回示例：
```json
{
  "mono": "MO1012610050025",
  "profile": "home",
  "steps": [
    {
      "id": 1,
      "name": "工单主表查询",
      "table": "TBLOEMOBASIS",
      "ok": true,
      "rows": [{"MONO": "...", "MOSTATE": "3", ...}]
    },
    ...
  ]
}
```

### 8.3 常见问题 FAQ

**Q: 为什么步骤 5（U9C）一直失败？**
A: 可能是 U9C 数据库没有这个产品号的同步记录，这是正常的。只有部分材料会走 ESB 同步队列。

**Q: 可以修改端口吗？**
A: 可以。修改 `config.json` 中的 `port` 字段，然后重启服务。同时需要修改防火墙规则和 MES 菜单配置。

**Q: 如何备份配置？**
A: 只需备份 `config.json` 文件即可，其他文件都是代码不需要备份。

**Q: 如何升级版本？**
A: 停止服务 → 替换 app.py 和 templates 文件 → 重新启动服务即可。

---

**文档版本**：v1.0  
**编写日期**：2026-11-26  
**维护人**：华纬科技 IT 部
