# 鼎捷低代码平台（帆软 FineReport）+ MES 报表集成方案

> **文档版本**：V1.0  
> **编制日期**：2026-10-30  
> **适用项目**：华纬科技 sMES 项目（重庆/一厂/三厂）

---

## 一、方案概述

### 1.1 背景

华纬科技 MES 项目已完成数采部署，设备数据采集正常。为提升数据可视化能力，需在 MES 后端集成帆软 FineReport 低代码平台，实现看板报表的快速开发与展示。

### 1.2 目标

- ✅ 集成帆软 FineReport 到 sMES 系统
- ✅ 支持设备 OEE、产量、质量等核心看板
- ✅ 实现 MES 单点登录（SSO）
- ✅ 提供可复用的报表开发模板

### 1.3 核心原则

> **"先上线、后优化"** —— 优先保证核心报表可用，再逐步完善细节。

---

## 二、帆软（FineReport）平台简介

### 2.1 什么是帆软

| 属性       | 说明                              |
| -------- | ------------------------------- |
| **厂商**   | 帆软软件（Finereport），中国 BI 报表工具领导品牌 |
| **产品**   | FineReport 11.0，低代码报表平台         |
| **核心能力** | 拖拽式设计、多数据源、多格式输出、移动端适配          |
| **部署方式** | 独立 Tomcat 部署 / 嵌入式集成 / SaaS 云服务 |
| **开源协议** | 商业授权（本项目已购买企业版）                 |

### 2.2 核心组件

| 组件 | 说明 |
|------|------|
| 设计器（Designer） | Windows exe，拖拽式报表设计 |
| 决策报表（Decision） | 看板模式，支持多组件组合 |
| 服务器（Server） | Tomcat + Java，提供 API 接口 |
| 插件（Plugin） | WYSIWYG 可视化编辑插件 |

### 2.3 已有资产

| 资产 | 位置 | 用途 |
|------|------|------|
| FineReport 11.0 安装包 | `agent/mes-implement-expert/data/fine-report/` | 部署服务器 |
| WYSIWYG 可视化插件 | `san-chang-xiao-huang/raw/dashboard/com.fr.plugin.wysiwyg.v11-4.3.0.zip` | 设计器增强 |
| 看板 UI 素材 | `san-chang-xiao-huang/raw/dashboard/*.png` | 看板背景/Logo |
| 示例看板项目 | `er_chang_da_huang/raw/dashboard/` | 参考代码结构 |
| 示例看板项目 | `san-chang-xiao-huang/raw/dashboard/` | 参考代码结构 |

---

## 三、集成方案对比

### 3.1 三种方案对比

| 维度        | 方案A：独立页面 | 方案B：iframe嵌入 | 方案C：API集成 |
| --------- | -------- | ------------ | --------- |
| **实现复杂度** | ⭐ 简单     | ⭐⭐ 中等        | ⭐⭐⭐ 复杂    |
| **用户体验**  | ⭐⭐ 割裂    | ⭐⭐⭐ 较好       | ⭐⭐⭐⭐ 最佳   |
| **SSO支持** | ❌ 不支持    | ✅ 需配置        | ✅ 原生支持    |
| **开发周期**  | 1-2天     | 3-5天         | 1-2周      |
| **推荐场景**  | 快速上线     | 过渡方案         | 长期方案      |

### 3.2 推荐方案：分阶段实施

- **第一阶段（1周内）**：独立页面 → 快速验证
- **第二阶段（2-4周）**：iframe嵌入 → 体验优化
- **第三阶段（1-2月）**：API集成 → 深度定制

---

## 四、实施方案详述

### 4.1 第一阶段：独立页面部署

**前置条件**：Windows Server 2019+ / 8GB内存 / 50GB磁盘 / OpenJDK 1.8+

**部署步骤**：
1. 解压安装包到 `D:\FineReport`
2. 配置 JAVA_HOME 环境变量
3. 启动服务器：`cd D:\FineReport\bin && .\restart.exe`
4. 访问设计器：`http://服务器IP:8075/webroot/decision.html`

**数据源配置**：

| 数据源 | 连接字符串 | 说明 |
|--------|-----------|------|
| sMES_Home_Prod | `jdbc:jtds:sqlserver://192.168.200.18:1433;databaseName=sMES_Home_Prod` | 通用库只读账号 |
| cq_sMES | `jdbc:jtds:sqlserver://重庆IP:1433;databaseName=sMES_Home_Prod` | 重庆独立库 |

**创建第一个看板**：打开设计器 → 新建决策报表 → 选择模板 → 添加组件（导航菜单/数据表格/图表）→ 配置数据连接 → 编写 SQL → 发布报表

**SQL 示例（设备 OEE）**：
```sql
SELECT EQ.EQUIPMENTNO AS 设备编号, EQ.EQUIPMENTNAME AS 设备名称,
  COUNT(CASE WHEN WS.STATE='RUNNING' THEN 1 END) AS 运行时间,
  COUNT(CASE WHEN WS.STATE='STOPPED' THEN 1 END) AS 停机时间,
  COUNT(CASE WHEN WS.STATE='FAULT' THEN 1 END) AS 故障时间
FROM TBLEQUIPMENT EQ
LEFT JOIN TBLSITEWIPSTATUS WS ON EQ.EQUIPMENTID=WS.EQUIPMENTID
WHERE WS.UPDATEDATE >= DATEADD(day,-1,GETDATE())
GROUP BY EQ.EQUIPMENTNO, EQ.EQUIPMENTNAME
```

---

### 4.2 第二阶段：iframe 嵌入 MES

#### 4.2.1 前端改造

**在 MES 前端添加看板菜单**：添加 `<iframe :src="dashboardUrl" frameborder="0" class="dashboard-frame" />` 组件，`dashboardUrl: 'http://帆软服务器:8075/webroot/decision.html'`

**CSS 样式**：`.dashboard-container { width: 100%; height: calc(100vh - 60px); }`, `.dashboard-frame { width: 100%; height: 100%; border: none; }`

#### 4.2.2 跨域配置

**帆软服务器 CORS 配置**：在 FineReport 的 `web.xml` 中添加 CorsFilter：

```xml
<filter>
  <filter-name>CorsFilter</filter-name>
  <filter-class>com.fr.web.CorsFilter</filter-class>
  <init-param>
    <param-name>allowedOrigins</param-name>
    <param-value>http://mes-server:8080</param-value>
  </init-param>
</filter>
<filter-mapping>
  <filter-name>CorsFilter</filter-name>
  <url-pattern>/*</url-pattern>
</filter-mapping>
```

#### 4.2.3 单点登录（SSO）

**帆软 SSO 配置**：`<iframe src="http://fr-server:8075/webroot/decision.html?user={userId}&token={jwtToken}"></iframe>`

**MES 侧 JWT 生成**：`jwt.sign({ userId, username }, process.env.FR_SSO_SECRET, { expiresIn: '30m' })`

---

### 4.3 第三阶段：API 深度集成

#### 4.3.1 MES 后端代理

**FastAPI 代理示例**：

```python
from fastapi import FastAPI
import httpx

app = FastAPI()

@app.get("/api/dashboard/{report_id}")
async def get_dashboard(report_id: str, request: Request):
    user = await get_current_user(request)
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"http://fr-server:8075/api/report/{report_id}",
            params={"userId": user.id, "token": user.token},
            timeout=30.0
        )
        return response.json()
```

#### 4.3.2 前端调用

**调用 MES API 获取报表数据**：`fetch(`/api/dashboard/${reportId}`).then(res => res.json()).then(data => renderChart(data))`

---

## 五、报表开发清单

### 5.1 核心报表（P0 优先级）

| 序号  | 报表名称      | 数据源                            | 刷新频率 | 开发周期 |
| --- | --------- | ------------------------------ | ---- | ---- |
| 1   | 设备 OEE 看板 | TBLEQUIPMENT + TBLWIPSTATUS    | 实时   | 2天   |
| 2   | 产量统计日报    | TBLWIPLOTBASIS + TBLREPORTDATA | 日    | 1天   |
| 3   | 人员报工明细    | TBLWIPCONT_PARTIALIN           | 实时   | 2天   |
| 4   | 质量异常看板    | TBLQUALITYALARM                | 实时   | 1天   |
| 5   | 设备点检看板    | TBLEQUIPMENTCHECKUP            | 实时   | 1天   |

### 5.2 扩展报表（P1 优先级）

| 序号  | 报表名称       | 数据源              | 刷新频率 | 开发周期 |
| --- | ---------- | ---------------- | ---- | ---- |
| 6   | 在制品(WIP)看板 | TBLWIPLOTBASIS   | 实时   | 2天   |
| 7   | 模具寿命看板     | TBLMOOLDLIFETIME | 实时   | 1天   |
| 8   | 能耗分析报表     | TBLENERGY        | 日    | 2天   |
| 9   | 生产计划达成率    | TBLPLANORDER     | 实时   | 1天   |

---

## 六、数据库表参考

**核心表结构**：
```sql
-- 设备表
CREATE TABLE TBLEQUIPMENT (
    EQUIPMENTID NVARCHAR(50) PRIMARY KEY,
    EQUIPMENTNO NVARCHAR(50) NOT NULL,
    EQUIPMENTNAME NVARCHAR(100),
    AREANO NVARCHAR(50),      -- 区域编号
    LINEID NVARCHAR(50),      -- 产线编号
    EQUIPMENTTYPE NVARCHAR(50), -- 设备类型
    ISVALID INT DEFAULT 1
);

-- 设备状态表
CREATE TABLE TBLSITEWIPSTATUS (
    STATUSID NVARCHAR(50) PRIMARY KEY,
    EQUIPMENTID NVARCHAR(50),
    STATE NVARCHAR(20),       -- RUNNING/STOPPED/FAULT
    UPDATEDATE DATETIME,
    FOREIGN KEY (EQUIPMENTID) REFERENCES TBLEQUIPMENT(EQUIPMENTID)
);

-- 报工记录表
CREATE TABLE TBLWIPCONT_PARTIALIN (
    PARTIALINID NVARCHAR(50) PRIMARY KEY,
    LOTBASISID NVARCHAR(50),
    OPERATENAME NVARCHAR(50),  -- 操作员
    OPERATORNO NVARCHAR(50),   -- 工号
    INPUTQTY DECIMAL(18,4),
    OUTPUTQTY DECIMAL(18,4),
    CREATEDATE DATETIME
);
```

**常用查询视图**：
```sql
-- 设备 OEE 视图
CREATE VIEW VW_EQUIPMENT_OEE AS
SELECT 
    E.EQUIPMENTNO,
    E.EQUIPMENTNAME,
    E.AREANO,
    E.LINEID,
    COUNT(CASE WHEN S.STATE = 'RUNNING' THEN 1 END) AS RUNNING_TIME,
    COUNT(CASE WHEN S.STATE = 'STOPPED' THEN 1 END) AS STOPPED_TIME,
    COUNT(CASE WHEN S.STATE = 'FAULT' THEN 1 END) AS FAULT_TIME,
    CAST(COUNT(CASE WHEN S.STATE = 'RUNNING' THEN 1 END) AS FLOAT) * 100 / 
        COUNT(*) AS OEE_RATE
FROM TBLEQUIPMENT E
LEFT JOIN TBLSITEWIPSTATUS S ON E.EQUIPMENTID = S.EQUIPMENTID
WHERE S.UPDATEDATE >= DATEADD(hour, -24, GETDATE())
GROUP BY E.EQUIPMENTNO, E.EQUIPMENTNAME, E.AREANO, E.LINEID;

-- 产量日报视图
CREATE VIEW VW_PRODUCTION_DAILY_REPORT AS
SELECT 
    CONVERT(DATE, P.CREATEDATE) AS REPORT_DATE,
    E.EQUIPMENTNO,
    E.EQUIPMENTNAME,
    SUM(P.OUTPUTQY) AS TOTAL_OUTPUT,
    COUNT(DISTINCT P.LOTBASISID) AS LOT_COUNT
FROM TBLWIPLOTBASIS P
JOIN TBLEQUIPMENT E ON P.EQUIPMENTID = E.EQUIPMENTID
WHERE P.CREATEDATE >= DATEADD(day, -7, GETDATE())
GROUP BY CONVERT(DATE, P.CREATEDATE), E.EQUIPMENTNO, E.EQUIPMENTNAME;
```

---

## 七、开发流程

**标准流程**：
1. 需求确认（业务分析师）：明确指标/确认样式/确定频率
2. 数据准备（数据工程师）：编写SQL/测试查询/验证数据
3. 报表设计（报表设计师）：拖拽组件/配置图表/调整布局
4. 测试发布（测试工程师）：功能测试/性能测试/用户验收

**任务分工**：
- 业务分析师：需求调研、指标定义（熟悉 MES 业务）
- 数据工程师：SQL 编写、数据清洗（SQL、ETL）
- 报表设计师：帆软设计器操作（FineReport）
- 前端开发：集成嵌入、SSO 配置（Vue/React）
- 测试工程师：功能测试、性能测试（测试方法论）

---

## 八、注意事项

**数据安全**：
- ❌ 禁止：将数据库密码硬编码到报表中
- ✅ 推荐：使用帆软数据源配置，密码加密存储
- ✅ 推荐：仅使用只读账号（mes_readonly）

**性能优化**：
- 报表加载慢：添加数据缓存，设置刷新频率
- 大数据量卡顿：分页查询，限制返回记录数
- 并发高超时：增加帆软服务器内存，配置连接池

**常见问题**：
- 中文乱码：安装中文字体，配置字体映射
- 图表不显示：使用 Chrome/Edge，更新帆软版本
- 数据不对：检查字段名、表名、权限

---

## 九、附录

### 9.1 参考资源

| 资源 | 链接/位置 |
|------|------------|
| 帆软官方文档 | [https://help.finereport.com/](https://help.finereport.com/) |
| 设计器安装手册 | `agent/mes-implement-expert/data/fine-report/README.md` |
| 示例看板代码 | `delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/raw/dashboard/` |
| 数据库连接配置 | `agent/mes-implement-expert/data/worklog/db.local.json` |

### 9.2 联系方式

| 职位 | 姓名 | 职责 |
|------|------|------|
| 项目负责人 | 陈宇 | 整体协调 |
| 鼎捷顾问 | 周佳坤 | 技术支持 |
| 帆软支持 | 客服热线 | 产品咨询 |

---

## 十、版本历史

| 版本 | 日期       | 作者      | 变更说明 |
|------|------------|----------|----------|
| V1.0 | 2026-10-30 | Claude Code | 初始版本 |
| V1.1 | 2026-10-30 | Claude Code | 优化文档结构，减少打印页数 |
| V1.2 | 2026-10-30 | Claude Code | 更新代码示例，简化表格格式 |
| V1.3 | 2026-10-30 | Claude Code | 补充注意事项，优化性能建议 |

---

*本文档由 Claude Code 自动生成，如有疑问请联系项目负责人。*
