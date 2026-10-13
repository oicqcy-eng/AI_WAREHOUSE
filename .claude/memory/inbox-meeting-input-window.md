---
name: inbox-meeting-input-window
description: 日常工作数据输入窗口=会议纪要/事项纪要的读取来源，Claude 读取后归类写入本地工作日志 worklog/
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-09T02:05:51.861Z
---

用户除了在对话框口头说工作内容，还会把**会议纪要 / 事项纪要**文件扔到 `delivery/inbox/日常工作数据输入窗口/` 文件夹（已建 README 说明）。Claude 需读取该文件夹里的文件，提取工作内容，整理归纳进**本地工作日志** `agent/mes-report-agent/data/worklog/`（2026-08-09 起本地化，不再写飞书），需进任务池的建到 `task-pool.json`。

**Why:** 用户 2026-08-08 明确指示「我会在这个文件夹下面扔会议纪要或事项纪要，你去读取后整理归纳到原始工作日志」。2026-08-09 用户决定完全本地化，日志只给自己电脑自用。

**How to apply:**
- 触发词：用户说「处理输入窗口」或类似话时，读取该文件夹所有文件
- 提取内容 → 按 [[bitable-missing-default-policy]] 的缺省取最低档规则归类
- 用 `agent/mes-report-agent/tools/worklog-append.js` 写入本地 worklog（log→按月 json，task→task-pool.json）
- 处理完成后汇报：写了几条、归到哪个项目、建了几条任务
- 纪要文件本身不入 git（`.gitignore` 已忽略，仅 README.md 入库），处理完可清空文件夹
- 支持的格式：md/txt/docx/doc/xlsx/xls/图片截图/录音转写稿
- 日期优先级：纪要里写的日期 > 处理当天

**历史沿革（留痕）**：曾写入飞书表——先生产表（用户只读）→ 副本（用户可编辑+应用可写）→ 2026-08-09 完全本地化。详见 [[feishu-active-table-copy]]。

关联：[[bitable-missing-default-policy]]、[[feishu-active-table-copy]]
