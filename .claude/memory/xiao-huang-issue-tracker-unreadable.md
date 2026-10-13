---
name: xiao-huang-issue-tracker-unreadable
description: 三厂小簧问题管制表是钉钉文档在线表格，无法导出且 Claude 无法读取，只能记录维护活动本身
metadata: 
  node_type: memory
  type: reference
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-08T08:52:36.548Z
---

三厂小簧的「问题管制表」是**钉钉文档(alldocs)在线表格**，链接在 `delivery/projects/hw-spring-mes/input/meeting-minutes/2026-08/2026_08_小簧问题管制表_腾讯文档链接.txt`（2026-08-08 归档）。

**无法读取**：页面是 JS 渲染 SPA，内容靠登录态 API 加载；无公开接口，curl/WebFetch 只能拿到空壳。用户自己也导不出来（只能在线编辑）。

**How to apply:** 涉及该管制表的输入，不尝试抓取链接，也不要凭空编造具体问题项。只记录「持续跟进维护」这一真实活动；若用户提供了截图/粘贴文本/口头描述的具体问题，再按内容归类。
