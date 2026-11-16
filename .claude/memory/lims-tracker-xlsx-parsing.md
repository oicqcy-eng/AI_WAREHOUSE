---
name: lims-tracker-xlsx-parsing
description: 华纬LIMS问题跟踪表 xlsx 解析——openpyxl 3.1.5 styles.xml 崩溃，须用自研脚本 parse-lims-tracker.py
metadata:
  type: reference
---

`delivery/inbox/华纬LIMS系统测试&试用问题跟踪表.xlsx`（26.8MB，含 2 工作表 + 87 张截图）用 openpyxl 3.1.5 / pandas / markitdown 全部解析失败——`TypeError: Fill() takes no arguments`，根因在 styles.xml。

**绕行方案**：`delivery/projects/hw-spring-mes/scripts/parse-lims-tracker.py`，直接 zipfile + ElementTree 解析 OOXML。要点：
- sharedStrings 的 si 节点可能含多个 r/t（富文本），必须遍历所有 t 拼接，只取首个会漏
- 日期列是 Excel 序列号（epoch=1899-12-30），需 `date(1899,12,30)+timedelta(days=n)` 转换
- sheet1=问题跟踪表（有效行=E或F非空，2026-11-02 版 111 条），sheet2=34 份原始记录提取方式确认清单
- 子模块→11 主模块映射关系在脚本 MAIN_MAP 里，E 列记的是具体子模块名而非主模块名

输出写 UTF-8 文件（不要 print 到终端，GBK 会乱码）。相关知识卡：`delivery/projects/hw-spring-mes/input/lims_system/knowledge/lims-问题跟踪表-数据模型.md`。