# file_index — LIMS（实验室信息管理系统）资产

> 归档来源: `delivery/projects/hw-spring-mes/input/lims_system/`（华纬专属资料在项目侧，本目录登记通用/可复用资产与知识提炼）。更新：2026-08-13。

## LIMS 资产（2 个）→ `data/lims/`

| # | 文件 | 类型 | 归档位置 | 状态 |
|---|------|------|----------|:----:|
| 1 | Windows_Server项目部署安装手册文档.pdf | 部署手册（通用） | `raw/`（仅本地） | ✅ 已归档 |
| 2 | 华纬实验室系统LIMS项目_服务器配置.docx | 服务器规格要求 | `raw/`（仅本地） | ✅ 已归档；Windows Server 2016+/CentOS 7.9 + MySQL 8.0 + Nginx + Java/Vue |

## 项目侧提炼（华纬专属）→ `delivery/projects/hw-spring-mes/input/lims_system/knowledge/`

| 知识卡 | 内容 |
|--------|------|
| 需求调研分析报告.md | LIMS 需求调研分析报告 127 页全量提炼：项目背景/范围(ISO 17025)/4 条核心流程/编码规则/15 大模块需求/关键备注（审核人、CNAS、客户代码控制） |
| 方案评估与部署确认.md | 检测结果录入三方案评估（推荐全页面录入，34 原始记录模板+13 报告模板）+ 部署确认单（2026-03-30，11 主模块/57 子模块） |
| 基础资料画像.md | 人员/导入模板/检测费用/设备/试验机/量检具 9 份基础数据表画像 |
| 问题跟踪表数据模型.md | 问题跟踪表 xlsx 列结构/状态枚举/子模块→主模块映射/34模板提取方式/解析注意事项（openpyxl 崩溃绕行） |

## 解析工具

| 工具 | 位置 | 说明 |
|------|------|------|
| parse-lims-tracker.py | `delivery/projects/hw-spring-mes/scripts/` | 绕开 openpyxl styles.xml 解析崩溃，输出统计 + 全量 JSON；用法见文件头 |

## 备注

- **体系边界**：LIMS 是独立系统独立库，与 sMES（鼎捷）、U9（用友）均不同体系，查询/字典分目录存放，不得混用
- **原始资料暂存**：客户提供的 LIMS 文档原件统一在 `delivery/projects/hw-spring-mes/input/lims_system/raw/`（仅本地），提炼后知识卡登记到项目侧 knowledge/
- 敏感信息检查：归档时确认无连接串/账号/密码/IP；跨库库名仅作表定位用
