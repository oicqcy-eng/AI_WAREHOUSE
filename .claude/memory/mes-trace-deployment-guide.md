---
name: mes-trace-deployment-guide
description: MES链路追踪服务（8099端口）完整部署方案和技术文档，基于实战经验编写
metadata:
  type: project
  created: 2026-11-26
  related: [[smes-vs-lims-system-boundary]], [[u9c-db-connected]]
---

## 部署包信息

- **包名**：hwaway-sanchang-xiaohuang-mes-trace-8099
- **位置**：`delivery/inbox/hwaway-sanchang-xiaohuang-mes-trace-8099/`
- **技术栈**：Python Flask + pyodbc（自包含，无需外部依赖）
- **端口**：8087（产量追溯）+ **8099**（链路追踪）= 共存不冲突
- **方式二（并存可选，2026-11-26 新增）**：Node.js 轻量包 `delivery/inbox/hwaway-sanchang-xiaohuang-mes-trace-node-service/`（3000端口，node server.js + bat启停，无需Python/venv/服务注册，config字段名用 `user` 非 `username`，支持 home/cq/u9c 三profile）；两种方式同机共存靠不同端口，通用指南已升 v2.1 并说明优势差异

## 关键设计要点

### 1. Windows服务名唯一性（核心坑点）
- 8087包：`HwawayXiaohuangProductionTrace8087`
- 8099包：`HwawayXiaohuangMesTrace8099`
- **必须不同**，否则互相覆盖导致只能跑一个服务

### 2. config.json 配置结构
```json
{
  "port": 8099,
  "profiles": {
    "home": { "server": "192.168.200.18", ... },
    "u9c": { "server": "192.168.200.16", ... }
  }
}
```
⚠️ 字段名必须是 `username`（不是 `user`），代码会兼容两种但建议统一。

### 3. U9C步骤空结果处理
- `cursor.description` 在查询无结果时为 None
- 修复：`cols = cur.description if cur.description else [...]`

## 部署流程（已验证通过）

1. 拷贝整个文件夹到服务器 `D:\Apps\MesTrace\`
2. 修改 `config.json` 填入数据库密码
3. 管理员 CMD 执行：`install_service.bat` → `start_dashboard.bat`
4. 浏览器访问 `http://192.168.200.21:8099/trace` 测试
5. MES前端「页面设计」→「菜单挂载」添加外部链接

## 两种启动方式（Python Flask 包）

- **生产推荐（waitress）**：`manage_service.bat start` → 底层调 `run_waitress.py`，用 waitress.serve() 稳定托管，常驻、随开机自启
- **开发调试（app.py）**：`.venv\Scripts\activate` + `python app.py` → 直接跑 Flask 开发服务器，关窗口即停，不常驻
- `start_dashboard.bat` 实际调用 `manage_service.bat start`（即 waitress 服务），非直接 app.py
- XML 中 `<executable>=.venv\Scripts\python.exe`、`<arguments>=-u run_waitress.py`，是 waitress 常驻的服务注册方式

## 故障排查速查

| 现象 | 原因 | 解决 |
|------|------|------|
| 启动后显示"Database connection failed" | 配置文件格式错误或密码错 | 检查 `username`/`password` 字段 |
| 两个服务冲突只能跑一个 | Windows服务名重复 | 确保 xml 中 `<id>` 值唯一 |
| 第5步U9C报错 | esb_iqc_receipt_outbox 表无数据 | 正常现象，说明走直接同步链路 |

## 相关文档

- **详细部署手册**：`docs/industry-knowledge/MES链路追踪服务部署指南.md`（498行，含架构图、FAQ）
- **原始需求**：交付物来自 `delivery/inbox/hwaway-sanchang-xiaohuang-production-trace-v1.0.6-windows-service/` 的架构分析
- **排查链路修复**：见 `.claude/memory/use-fixed-trace-not-adhoc-probing.md`

## 经验教训

1. **不要假设配置格式一致**——8087用顶层字段，用户尝试用profiles结构，需要代码兼容
2. **Windows服务必须唯一标识**——复制包时必须改exe和xml中的serviceId
3. **前端fetch调用API路径要匹配**——改路由后需同步更新html中的fetch URL
4. **日志优先于猜测**——`service-install.log` 和 `service-logs/*.log` 是排障第一手资料
