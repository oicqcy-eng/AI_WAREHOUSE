---
name: report-to-pptx
description: 将已有的周报/月报/项目管控卡/进度轨迹表（MD/Excel）一键转换为 PPT 汇报版。Use when: 用户说"周报转PPT""管控卡出PPT""汇报PPT""把报告做成幻灯片""项目周期汇报PPT"。直接读取 MD/Excel，按深墨蓝+青绿信号+琥珀警示配色方案生成投影版 PPTX，无需外部模板。勿用于纯 HTML 汇报页（用 report-board）或纯 MD 报告（直接写 MD）。
version: 1.1.0
lastUpdated: 2026-12-11
---

# 报告转 PPT（report-to-pptx）

**目标**：把你已有的报告资产（周报 MD / 管控卡 MD / 进度轨迹 Excel）转成可投影的 PPTX，深色投影风格、全量表格自动拆页、数字原样搬运。

## 触发词
- "周报转 PPT" / "把周报做成 PPT"
- "管控卡出 PPT" / "项目周期汇报 PPT"
- "汇报 PPT" / "幻灯片版报告"

## 工作流（三步）

### Step 1：识别输入源
| 输入类型 | 典型路径 | 提取内容 |
|---------|---------|---------|
| 周报/月报 MD | `delivery/projects/<客户>/output/reports/*.md` | 标题、关键指标表、风险/待办、结论段 |
| 项目管控卡 MD | `output/reports/*管控卡*.md` | 目标章程、WBS、里程碑、风险登记册、决策请求 |
| 进度轨迹 Excel | `output/reports/*.xlsx`（progress-tracking-table 产出） | 时间序列对比表 → 转 Markdown 表格 |

### Step 2：解析结构化内容
调用 `scripts/md_to_pptx.py`：
- MD 解析器自动切分：`#` → 封面、`##` → 新页、`###` → 小节标题、表格行 → PPT 表格对象、普通段落 → 文本块
- 表格超 8 行自动拆页；长页续页时加"（续）"标题
- [待确认] 标记不删改、保持琥珀色高亮

### Step 3：视觉 QA（自动）
生成后自动调用 `scripts/ppt_qa.py`：
- 通过 WPS Kingsoft COM (`KWPP.Application`) 导出每页到 `<输出名>.qa/slide_NNN.png`
- **无需安装 LibreOffice / pdftoppm**；已验证 Python3.11 + pywin32 可用
- 下一步由模型调用 Read 工具逐一检查每张 PNG，对照下方检查清单逐项核对

#### 视觉 QA 检查清单（必做）
| 维度 | 关注点 |
|---|---|
| 文字溢出 | 标题/正文是否超出 shape 边界、被裁切 |
| 中文渲染 | 是否有乱码、缺字、断行异常 |
| 对比度 | 深墨蓝底上的青绿/琥珀/白色是否清晰可读 |
| 留白 | 内容块之间 ≥0.3″，距幻灯片边缘 ≥0.5″ |
| 表格对齐 | 列宽一致、表头居中加粗、行交替色正确 |
| 续页完整 | “（续）”页的 header 位置与首张一致 |

如有问题，修改 `md_to_pptx.py` 相关参数后重跑（不删源 MD）。

### Step 4：输出规范
- **版式**：16:9（13.333 × 7.5 in），深墨蓝底（#0A1628）、青绿信号（#00D9A6）、琥珀警示（#FFB020）、等宽字体 Consolas 显示日期
- **结构**：封面 → 目录（自动生成）→ 正文页（每页 ≤ 1 主题）→ 页脚（数据截至 + 页码）
- **铁律**：数字原样搬运，禁止四舍五入改写；快照时点必须带

## 命令行调用
```powershell
# 默认：周报 MD -> PPTX（仓库为唯一维护源，路径相对仓库根，换机不改）
& ".claude\skills\report-to-pptx\scripts\report_to_pptx.ps1" `
    -InPath "delivery/projects/hw-spring-mes/output/reports/三厂小簧MES项目周报_最终版_20261104.md"

# 指定输出路径与标题
& .\scripts\report_to_pptx.ps1 `
    -InPath "<input.md>" `
    -OutPath "<output.pptx>" `
    -TitleText "项目周报" `
    -SubtitleText "数据截至 2026-11-22"
```

## 依赖与安装
```powershell
py -m pip install python-pptx openpyxl pandas --quiet
```
- **python-pptx ≥ 1.0**：PPTX 生成核心
- **openpyxl**：Excel 读取（进度轨迹表）
- **pandas**：可选，MD/表格处理增强

## 相关 skill
- `project-control-agent`：先生成管控卡 MD（本 skill 只负责转格式）
- `report-board`：HTML 投影版（与 PPT 二选一或并存）
- `progress-tracking-table`：Excel 进度轨迹（本 skill 可直接读其输出）
- `document-skills:pptx`：底层 pptx 读写能力（本 skill 的执行引擎）
