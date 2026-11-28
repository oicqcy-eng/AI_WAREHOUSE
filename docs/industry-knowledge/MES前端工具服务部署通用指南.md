# MES 前端工具服务部署通用指南（v2.1）

> **适用场景**：所有挂载到 MES 前端的独立工具服务（Python Flask / Node.js 两种运行方式并存，按服务器环境自选）  
> **目标读者**：实施工程师、运维人员（无需编程基础）  
> **最后更新**：2026-11-26（v2.1 新增 Node.js 部署方式，两种方式并存可选）

---

## 一、先搞明白：这是什么东西？

### 1.1 一句话说明

> **这是一个"挂在 MES 系统里的独立小工具"** —— 用户在 MES 主界面点一个菜单，弹出一个新页面，这个页面帮你查数据、做诊断、展示报表，但它本身是一个完全独立的小程序，不依赖 MES 的代码，只是把它的链接挂到了 MES 的导航栏里。

### 1.2 为什么要这么搞？

| 方式 | 优点 | 缺点 |
|------|------|------|
| **A. 改 MES 源码** | 深度集成 | 每次升级 MES 都要重新改代码，容易冲突 |
| **B. 独立服务 + 菜单挂载** ✅ | 独立升级、互不影响、随时可摘除 | 需要多维护一个服务 |

> 💡 **结论**：对于华纬这种多厂区、多版本的场景，选 **B** 更稳妥。

### 1.3 独立服务的两种运行方式（并存，按服务器环境自选）

独立服务（B 方式）落地时有两种技术路线，**两种部署包同时在仓库里共存**，部署时按目标服务器已装环境选择：

| 维度 | 方式一：Python Flask + Windows 服务（旧） | 方式二：Node.js 轻量服务（新） |
|------|------------------------------------------|--------------------------------|
| 运行环境 | Python 3.10–3.12 + venv + 离线 wheel + ODBC Driver 18 | 仅需 Node.js（PATH 里有 node.exe 即可） |
| 常驻方式 | WinSW 包装成 Windows 服务，开机自启、崩溃自动拉起 | bat 脚本 `node server.js`，前台/后台运行，无服务注册 |
| 依赖安装 | 需 `python -m venv` + `pip install`（离线 wheel） | 一次性 `npm install mssql`（包内不带 node_modules，约 1 分钟） |
| 冲突风险 | Windows 服务名必须全局唯一，复制包忘改 `<id>` 会互相覆盖 | 无服务名概念，多个包共存天然不冲突 |
| 升级/摘除 | 需 `manage_service.bat` 停止/卸载 | 停掉 bat 即摘除，最轻 |
| 适合场景 | 生产长期常驻、要求开机自启（如 8087/8099 已上线服务） | 快速试点、临时诊断、服务器没装 Python 的环境 |

> ⚠️ **选择原则**：目标机器已有 Python 且要求常驻 → 方式一；没 Python / 只想快速跑起来 / 避免服务名冲突 → 方式二。两种方式可**同时部署**（端口不同即可，如 8099 与 3000）。

### 1.4 整体长什么样？（方式一）

```
┌──────────────────────────────────────────────────────────┐
│                    你的浏览器                             │
│              http://192.168.200.21:8099/trace            │
└───────────────────────┬──────────────────────────────────┘
                        │ 点击菜单后打开新标签页
┌───────────────────────▼──────────────────────────────────┐
│                服务器 192.168.200.21                     │
│                                                          │
│   ┌─────────────────────────────────────────────────┐   │
│   │  Windows 服务 "HwawayXiaohuangMesTrace8099"     │   │
│   │  （开机自动启动，后台常驻运行）                   │   │
│   └───────────────────────┬─────────────────────────┘   │
│                           │                              │
│   ┌───────────────────────▼─────────────────────────┐   │
│   │         Python Flask 应用 (app.py)               │   │
│   │  监听端口：8099                                  │   │
│   │  收到请求 → 查数据库 → 返回 JSON/HTML             │   │
│   └───────────────────────┬─────────────────────────┘   │
│                           │                              │
│          ┌────────────────┼────────────────┐            │
│          ▼                ▼                ▼            │
│   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│   │ sMES_Home_  │  │ sMES_Home_  │  │ U9C ERP     │    │
│   │ Prod        │  │ Prod (cq)   │  │ HWAWAYU9CDB │    │
│   │ :1433       │  │ :1433       │  │ :1433       │    │
│   └─────────────┘  └─────────────┘  └─────────────┘    │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

---

## 二、专业名词解释（查字典用）

> ⚠️ **阅读提示**：本节可以跳过第一次阅读，遇到不懂的词再回来查。

| 术语 | 通俗解释 | 为什么用它 |
|------|----------|-----------|
| **Python** | 一种编程语言，类似 Excel 公式但更强大 | 开发快、库多、适合数据分析 |
| **Flask** | Python 的一个 Web 框架，帮你快速搭建网页服务 | 轻量、简单、社区活跃 |
| **waitress** | Python 的生产级 WSGI 服务器（非开发用） | 比 Flask 自带的开发服务器稳定，适合生产环境 |
| **pyodbc** | Python 连接 SQL Server 数据库的桥接器 | 标准 ODBC 驱动，稳定可靠 |
| **waitress** | Python 的 HTTP 服务器，用来托管 Flask 应用 | 生产环境用，比 Flask 自带的稳定 |
| **Windows 服务** | 后台常驻程序，随系统启动，不需要人工干预 | 稳定、可自动重启、便于管理 |
| **WinSW** | Windows Service Wrapper，一个把普通 exe 包装成 Windows 服务的工具 | 不用写复杂的 SCM 代码 |
| **venv / 虚拟环境** | Python 的"隔离宿舍"，每个项目用各自的依赖包 | 避免不同项目互相冲突 |
| **ODBC Driver 18** | 微软提供的数据库连接驱动，类似"翻译官" | Python 不懂 SQL Server 协议，靠它翻译 |
| **JSON** | 一种轻量级数据交换格式，类似简化版的 XML | 前后端通信的标准格式 |
| **API (Application Programming Interface)** | 应用程序接口，让别人能通过 URL 调用你的功能 | 前端调后端、服务调服务都用它 |
| **端口 (Port)** | 网络通信的"门牌号"，如 8087、8099 | 一台机器可以同时开多个服务，靠端口区分 |
| **URL Encode** | 把特殊字符转成安全格式的编码方式 | 工单号里有 `-`、`%` 等字符时需要处理 |

---

## 三、部署前的检查清单

在动手之前，确认以下项目都具备：

### 3.1 服务器环境检查

以管理员身份打开 CMD，依次执行以下命令：

```cmd
:: 1. 检查 Python 版本（应该输出 Python 3.10.x ~ 3.12.x）
python --version

:: 2. 检查 pip（Python 包管理器）
pip --version

:: 3. 检查 ODBC 驱动（应该看到 "ODBC Driver 18 for SQL Server"）
python -c "import pyodbc; print(pyodbc.drivers())"

:: 4. 测试网络连接（两个数据库都要通）
telnet 192.168.200.18 1433
telnet 192.168.200.16 1433
```

> 💡 **没有 Python？** 下载 https://www.python.org/downloads/ ，安装时勾选 **"Add Python to PATH"**。

### 3.2 网络防火墙检查

确保以下端口在服务器上开放入站规则：

| 端口 | 用途 | 操作 |
|------|------|------|
| 8099 | 本服务监听端口 | `netsh advfirewall firewall add rule name="ToolService8099" dir=in action=allow protocol=TCP localport=8099` |

---

## 四、方式一（旧）：Python Flask + Windows 服务部署（五步法）

> 本节为既有部署包（如 8087/8099）的标准流程，完整保留。

### 步骤 1：拷贝部署包

将完整文件夹复制到服务器的固定路径：

```cmd
:: 示例：从本机拷贝到服务器
xcopy /E /I /Q "D:\本地路径\hwaway-sanchang-xiaohuang-mes-trace-8099" "\\192.168.200.21\D$\Apps\MesTrace"
```

或者手动复制整个文件夹。

### 步骤 2：配置数据库连接

编辑 `config/config.json`，填入真实数据库凭据：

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
      "password": "这里填真实密码",
      "options": {"encrypt": false, "trustServerCertificate": true}
    },
    "u9c": {
      "server": "192.168.200.16",
      "port": 1433,
      "database": "HWAWAYU9CDB",
      "username": "u9_readonly_user",
      "password": "这里填真实密码",
      "options": {"encrypt": false, "trustServerCertificate": true}
    }
  }
}
```

> ⚠️ **重要**：
> - `username` 字段名称不要写成 `user`（代码会兼容，但建议统一）
> - password 是明文的，不要提交到 Git，不要发给无关人员
> - 如需启用加密连接，把 `"encrypt": false` 改为 `true`

### 步骤 3：创建虚拟环境（首次安装）

```cmd
cd D:\Apps\MesTrace

:: 创建虚拟环境（只需做一次）
python -m venv .venv

:: 激活虚拟环境
.venv\Scripts\activate

:: 安装依赖（使用离线 wheel 包，无需联网）
pip install --no-index --find-links vendor\wheels -r requirements.txt
```

成功标志：无任何报错输出，回到命令行提示符。

### 步骤 4：安装 Windows 服务

以**管理员身份**打开 CMD，执行：

```cmd
cd D:\Apps\MesTrace
install_service.bat
```

预期输出：
```
Installing Windows service: HwawayXiaohuangMesTrace8099
Service installed successfully.
[OK] Service installed. Start with: manage_service.bat start
```

### 步骤 5：启动服务并验证

**方式一：生产推荐（waitress 服务）**
```cmd
manage_service.bat start
```
> 这是通过 WinSW 包装成 Windows 服务的启动方式，底层调用 `run_waitress.py`，使用 waitress 稳定服务器，适合生产环境常驻。

**方式二：开发调试（直接跑 app.py）**
```cmd
cd D:\Apps\MesTrace
.venv\Scripts\activate
python app.py
```
> 直接运行 Flask 开发服务器，适合临时调试或测试，**关闭窗口即停止**，不会常驻。

看到以下输出表示成功（方式一）：
```
Service is running. Local address: http://127.0.0.1:8099/
LAN address: http://192.168.200.21:8099/
```

#### 验证服务是否正常

**方法 A：浏览器访问**
```
http://192.168.200.21:8099/trace
```
能看到页面 = ✅ 正常

**方法 B：CMD 命令行测试**
```cmd
curl http://localhost:8099/api/trace?mono=MO1012610050025&profile=home
```
返回 JSON 数据 = ✅ 正常

**方法 C：检查端口监听**
```cmd
netstat -ano | findstr :8099
```
看到 `LISTENING` 状态 = ✅ 正常

---

## 四-B、方式二（新）：Node.js 轻量服务部署（与方式一并存，可选）

> **适用包**：`delivery/inbox/hwaway-sanchang-xiaohuang-mes-trace-node-service/`
> 特点：自包含 Node HTTP 服务，5 步链路查询为纯 JS 实现（mssql 驱动），无需 Python/venv/ODBC 驱动/Windows 服务注册。

### B.1 部署前检查

```cmd
:: 1. 检查 Node.js（PATH 里必须有 node.exe）
node --version

:: 2. 测试数据库连通（同方式一）
telnet 192.168.200.18 1433
telnet 192.168.200.16 1433
```

> 没有 Node.js？下载 https://nodejs.org/ 的 LTS 版安装，安装完直接可用。

### B.2 步骤（四步）

**步骤 1：拷贝部署包**

```cmd
xcopy /E /I /Q "D:\本地路径\hwaway-sanchang-xiaohuang-mes-trace-node-service" "\\192.168.200.21\D$\Apps\MesTraceNode"
```

**步骤 2：配置数据库连接**

编辑 `config\config.json`（由 `config.example.json` 复制而来），填入三个 profile 的真实密码。

> ⚠️ 注意与方式一的字段差异：Node 包用 **`user`**（不是 `username`），且支持 `home` / `cq` / `u9c` 三个 profile（Step 5 固定走 u9c）。

```json
{
  "port": 3000,
  "host": "0.0.0.0",
  "profiles": {
    "home": { "server": "192.168.200.18", "database": "sMES_Home_Prod", "user": "mes_report_readonly", "password": "真实密码", "options": { "encrypt": false, "trustServerCertificate": true } },
    "cq":   { "server": "172.16.64.11", "database": "sMES_Home_Prod", "user": "cq只读账号", "password": "真实密码", "options": { "encrypt": false, "trustServerCertificate": true } },
    "u9c":  { "server": "192.168.200.16", "database": "HWAWAYU9CDB", "user": "u9_readonly_user", "password": "真实密码", "options": { "encrypt": false, "trustServerCertificate": true } }
  }
}
```

**步骤 3：启动服务**

```cmd
cd D:\Apps\MesTraceNode
start_service.bat
```

> 首次启动若报 `Failed to load mssql driver`，先装一次驱动（需联网）：
> ```cmd
> npm install mssql --prefix "D:\Apps\MesTraceNode"
> ```

预期输出：
```
[MES Trace Service] 监听地址：http://0.0.0.0:3000/
[MES Trace Service] API：http://0.0.0.0:3000/api/trace?mono=XXX&profile=home|cq
```

> 如需开机自启或崩溃自拉起（方式一的强项），可后期补装 nssm（`nssm install MesTraceNode3000 node D:\Apps\MesTraceNode\server.js`），当前 bat 方式为轻量前台运行。

**步骤 4：验证**

- 浏览器：`http://192.168.200.21:3000/` 输入工单号点「追踪」，5 步全绿 = ✅
- 命令行：`curl "http://localhost:3000/api/trace?mono=MO1012610050025&profile=home"`
- 停止：`stop_service.bat`（终止占用 3000 端口的 node 进程）

### B.3 方式二的优势与已知局限

**优势**：
1. 环境门槛低——只要 node.exe，省去 Python/venv/离线 wheel/ODBC 驱动四步
2. 无 Windows 服务名唯一性问题——复制包不会互相覆盖（方式一的核心坑）
3. 部署/摘除最轻——拷文件夹 + 改密码 + 一个 bat，三动作
4. 纯 JS 实现 5 步查询，无子进程调用，跨库路由（Step5 走 u9c）在代码内固化，行为可预期

**已知局限**（选方式二前需知晓）：
- 无常驻守护：node 进程被杀/服务器重启后不会自动拉起（方式一的 WinSW 会）
- 依赖 mssql 包：目标机若没有全局 mssql，需一次性 `npm install` 或随包携带 node_modules
- 仅适配新开发的工具包；8087/8099 等已上线服务仍是方式一

### B.4 两种方式共存说明

- 端口互不冲突即可同机共存：如 Python 包 8099 + Node 包 3000
- MES 菜单挂载（第五节）对两种方式完全一致：外部链接指向各自的服务地址
- 防火墙入站规则需对两种方式的监听端口分别放行

---

## 五、MES 前端菜单挂载

服务跑起来后，还需要在 MES 系统里添加菜单入口。

### 5.1 操作步骤

1. 登录 MES 管理后台：`http://192.168.200.17/SMES_prod_Backend/`
2. 左侧菜单 → 「看板与报表管理」→「页面设计」
3. 点击「菜单挂载」按钮
4. 新建一条记录：

| 字段 | 填写内容 |
|------|----------|
| 编号 | `MESTRACE`（自定义唯一标识） |
| 名称 | `MES 链路追踪` |
| 类型 | `外部系统` 或 `外部链接` |
| 链接地址 | `http://192.168.200.21:8099/trace` |
| 父级菜单 | 选择适合的分类（如「三厂小簧」） |
| 排序 | 根据需要设置数字 |

5. 保存后刷新 MES 主界面，左侧菜单应出现新入口

---

## 六、日常运维命令速查表

```cmd
cd D:\Apps\MesTrace

:: 方式一：Windows 服务管理（推荐生产使用）
:: 查看服务状态
manage_service.bat status

:: 停止服务
manage_service.bat stop

:: 重启服务
manage_service.bat restart

:: 卸载服务（彻底移除）
manage_service.bat uninstall

:: 方式二：直接启动（调试/临时使用）
:: 手动启动（调试用，关闭窗口即停止）
start_dashboard.bat  # 实际调用 manage_service.bat start（waitress 服务）

:: 手动运行 app.py（开发调试，需先激活虚拟环境，Flask 自带开发服务器）
.venv\Scripts\activate
python app.py

:: 查看安装日志
type service-install.log

:: 查看运行时日志
type service-logs\*.log
```

---

## 七、故障排查决策树

### 7.1 服务无法启动

```
┌─────────────────────────────────────┐
│ 现象：执行 start_dashboard.bat 无反应│
└──────────────┬──────────────────────┘
               ▼
┌─────────────────────────────┐
│ 是临时调试还是生产常驻？    │
├─────────────┬───────────────┤
│ 临时调试    │ 生产常驻      │
│ 方式二      │ 方式一        │
└──────┬───────┴───────┬──────┘
       ▼               ▼
┌──────────────┐ ┌──────────────────────┐
│ 直接运行      │ Windows 服务注册失败  │
│ python app.py│                      │
│              │ • 检查 Python 是否可用│
│ • 看到 (venv)│ • 看到 (venv) 前缀吗？│
│   前缀吗？   │ • 检查依赖是否安装    │
│              │ • 安装缺失的依赖      │
└──────────────┘ └──────────────────────┘
```

### 7.2 数据库连接失败

```
┌─────────────────────────────────────┐
│ 现象：页面能打开，查询时报错         │
└──────────────┬──────────────────────┘
               ▼
    ┌──────────────────────┐
    │ 检查 config.json      │
    │ username/password     │
    │ 是否正确填写？         │
    └──────────┬───────────┘
               ▼
    ┌──────────────────────┐
    │ 测试数据库连通性      │
    │ telnet IP 1433       │
    └──────────┬───────────┘
               ▼
    ┌──────────────────────┐
    │ 检查账号权限          │
    │ 该账号是否有 SELECT   │
    │ 权限？                 │
    └──────────┬───────────┘
               ▼
    ┌──────────────────────┐
    │ 查看详细错误日志      │
    │ type service-logs\*.log │
    └──────────────────────┘
```

### 7.3 两个服务冲突（只能跑一个）

```
┌─────────────────────────────────────┐
│ 现象：启动 8099 后 8087 无法访问     │
└──────────────┬──────────────────────┘
               ▼
    ┌──────────────────────┐
    │ 检查 Windows 服务名   │
    │ 是否相同？             │
    │ services.msc 中查看   │
    └──────────┬───────────┘
               ▼
    ┌──────────────────────┐
    │ 服务名相同 = 冲突！   │
    │ 修改 xml 中的 <id>   │
    │ 和对应的 .exe 文件名  │
    └──────────┬───────────┘
               ▼
    ┌──────────────────────┐
    │ 卸载旧服务 → 重装新服务│
    └──────────────────────┘
```

---

## 八、安全注意事项

### 8.1 凭据保护

`config.json` 包含明文数据库密码：
- ❌ 禁止提交到 Git 仓库（已在 `.gitignore` 中排除）
- ❌ 禁止通过微信/邮件发送给无关人员
- ✅ 限制文件夹访问权限为管理员 only
- ✅ 定期更换数据库密码时同步更新配置文件

### 8.2 最小权限原则

数据库账号应遵循：
- 仅授予 `db_datareader` 角色（只读）
- 不使用 `sa` 或管理员账号
- 不在 SQL 语句中使用 `INSERT/UPDATE/DELETE/DROP` 等操作

### 8.3 网络隔离

- 服务仅对内网开放（`0.0.0.0` 或具体内网 IP）
- 不暴露到公网
- 如必须远程访问，通过 VPN 或跳板机

---

## 九、版本升级流程

当需要更新服务代码时：

```cmd
:: 1. 停止服务
manage_service.bat stop

:: 2. 备份当前版本（可选但推荐）
copy D:\Apps\MesTrace app_backup_%date:~0,4%%date:~5,2%%date:~8,2% /Y

:: 3. 替换文件（只替换代码文件，不动 config.json）
copy /Y "新包\app.py" D:\Apps\MesTrace\
copy /Y "新包\run_waitress.py" D:\Apps\MesTrace\
copy /Y "新包\templates\*.html" D:\Apps\MesTrace\templates\

:: 4. 重启服务
manage_service.bat restart

:: 5. 验证新版本
curl http://localhost:8099/api/health
```

> 💡 若改动只涉及前端（templates/static），只替换 HTML/JS 后重启即可；若涉及后端逻辑则同时替换 `app.py`（由 `run_waitress.py` 用 waitress 托管）。

---

## 十、常见问题 FAQ

**Q1: 为什么步骤 5（U9C）一直显示红色叉？**  
A: 这可能是正常的 —— 如果该产品号没有走 ESB 中间件同步，U9C 库里就没有记录。只要步骤 1-4 正常，不影响主体功能。

**Q2: 可以修改监听端口吗？**  
A: 可以。修改 `config.json` 中的 `port` 字段，然后：
```cmd
manage_service.bat stop
manage_service.bat uninstall
install_service.bat
manage_service.bat start
```
同时记得更新防火墙规则和 MES 菜单配置。

**Q3: 如何批量查询多个工单？**  
A: 当前版本仅支持单个工单查询。如需批量，可编写脚本循环调用 `/api/trace` API。

**Q4: 服务崩溃了会自动重启吗？**  
A: 会的。XML 中配置了三级重试策略（5秒/15秒/30秒），Windows 服务会自动拉起。

**Q5: 如何备份配置？**  
A: 只需备份 `config.json` 文件即可，其他都是代码不需要备份。

**Q6: 可以在多台服务器上部署吗？**  
A: 可以，每个服务器独立部署一个实例，分配不同端口（如 8099、8100）。

**Q7: 方式一（Python）和方式二（Node）怎么选？可以同机共存吗？**  
A: 机器已有 Python 且要求开机自启/崩溃自拉起 → 方式一；没 Python、想最快跑起来、或避免 Windows 服务名冲突 → 方式二。两种**可以同机共存**：各自监听不同端口即可（如 8099 + 3000），MES 菜单各挂各的链接，防火墙对两个端口分别放行。

---

## 附录 A：典型目录结构

```
D:\Apps\<服务名>\
├── <服务名>.exe              ← WinSW 包装器（18MB）
├── <服务名>.xml              ← 服务定义配置
├── app.py                    ← Flask 主程序（核心业务逻辑）
├── personnel.py              ← 辅助模块（按需）
├── run_waitress.py           ← waitress 启动入口
├── requirements.txt          ← Python 依赖声明
├── config/
│   ├── config.json           ← 运行配置（⚠️ 含密码，勿入库）
│   └── config.example.json   ← 配置模板（供参考）
├── templates/
│   ├── index.html            ← 主页模板
│   └── trace.html            ← 子页面模板
├── static/
│   ├── app.js                ← 前端 JavaScript
│   └── style.css             ← 样式表
├── scripts/
│   └── service_control.ps1   ← PowerShell 服务控制脚本
├── vendor/wheels/            ← 离线安装包（无需联网）
├── start_dashboard.bat       ← 一键启动
├── install_service.bat       ← 安装 Windows 服务
├── manage_service.bat        ← 服务管理（start/stop/restart/status/uninstall）
├── stop_dashboard.bat        ← 一键停止
├── uninstall_service.bat     ← 卸载服务
├── README.md                 ← 简要说明
└── service-logs/             ← 运行时日志目录（自动生成）
```

---

## 附录 B：健康检查脚本

定期运行以下命令监控服务状态：

```powershell
# 检查服务是否在运行
Get-Service HwawayXiaohuangMesTrace8099 | Select-Object Name, Status

# 检查端口是否监听
netstat -ano | findstr :8099

# 测试 API 响应
$resp = Invoke-WebRequest -Uri "http://localhost:8099/api/trace?mono=MO1012610050025" -TimeoutSec 10
$resp.StatusCode
```

---

**文档版本**：v2.1  
**编写日期**：2026-11-26（v2.0 首版；v2.1 增补方式二 Node.js 部署，两种方式并存）  
**维护团队**：华纬科技 IT 部

---

## 附录 C：本次实战案例索引

> 本文档是通用模板，以下是对应的具体实现案例（三厂小簧 MES 链路追踪 8099 端口）。

### 相关文档位置

| 文档 | 路径 |
|------|------|
| **具体实例部署指南** | `docs/industry-knowledge/MES链路追踪服务部署指南.md` |
| **Memory 经验沉淀** | `.claude/memory/mes-trace-deployment-guide.md` |
| **方式一原始部署包** | `delivery/inbox/hwaway-sanchang-xiaohuang-mes-trace-8099/`（Python Flask） |
| **方式二原始部署包** | `delivery/inbox/hwaway-sanchang-xiaohuang-mes-trace-node-service/`（Node.js） |
| **技术债务记录** | `.claude/memory/use-fixed-trace-not-adhoc-probing.md` |

### 关键差异点（通用 vs 实例）

- 通用指南使用占位符 `<服务名>`、`<端口号>`、`<服务器IP>`
- 实例中已替换为实际值：`HwawayXiaohuangMesTrace8099`、`8099`、`192.168.200.21`
- 实例包含额外修复：U9C 空结果处理、config.json 双格式兼容等 bugfix

### 如何复用本方案？

1. 复制 `hwaway-sanchang-xiaohuang-mes-trace-8099` 目录
2. 重命名为新服务名（如 `xxx-tool-8100`）
3. 修改 XML 中的 `<id>` 为唯一标识
4. 修改 app.py 中的端口号
5. 按照本文档步骤重新部署
