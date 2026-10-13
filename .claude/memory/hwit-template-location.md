---
name: hwit-template-location
description: HWIT表格模板位置及生成规则
metadata: 
  node_type: memory
  type: reference
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-11T11:10:54.471Z
---

**模板文件位置**: `agent/mes-report-agent/config/IT事项.xlsx`

**生成规则**:
1. 数据源: `agent/mes-report-agent/data/worklog/logs/2026-XX.json`
2. 过滤: 只取`是否形成任务`='是'且不含金晟的记录
3. 输出位置: `delivery/projects/hw-spring-mes/output/IT事项_XX月新增.xlsx`
4. 起始行: 接续现有数据末尾（第66行）
5. 日期格式: YYYY/MM/DD (斜杠)
6. 下拉选框: 从模板继承7个数据验证范围 (B/O/C/D/E/F/J列)
7. 紧急度默认: 30-低
8. 分类映射: 风险暴露→02-Incident, 其余→01-Task

**文件位置对照**:
- Inbox (输入窗口): 原始投喂文件，用完即处理
- config/ (配置区): 模板文件基准
- output/ (产出区): 生成的HWIT表格

**HWIT 生成规则总结**:
1. 数据源: worklog/logs/2026-XX.json，只取"是否形成任务"='是'的记录
2. 排除: 金晟项目记录不入表
3. 日期格式: YYYY/MM/DD（斜杠，与模板一致）
4. 分类映射: 风险暴露→02-Incident，其余→01-Task
5. 紧急度: 默认 30-低
6. 输出: delivery/projects/hw-spring-mes/output/IT事项_XX月新增.xlsx
7. 位置: 接续现有数据末尾写入，保留所有下拉选框

**日期格式修正 (2026-09-11)**:
- 模板使用 datetime 对象，number_format = 'yyyy-mm-dd'
- 生成时必须设置 cell.number_format = 'yyyy-mm-dd'
- Excel 显示为 2026-09-01（短横线），不是 2026/09/01

**备注列处理**:
- T列(备注)应保持为空，不写入任务号
- 日志中的关联任务字段不要映射到HWIT表格

**2026-09-11 生成规则更新**:
- 按用户指定时间段生成新文件，不保留历史数据
- T列(备注)保持为空字符串，不写入任务号
- 日期格式: datetime 对象 + number_format='yyyy-mm-dd'
