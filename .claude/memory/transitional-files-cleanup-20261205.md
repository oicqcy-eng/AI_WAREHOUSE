---
name: transitional-files-cleanup-20261205
description: 2026-12-05 一次性清理仓库数月过渡性产出：只留定版+模板+口径，旧成品一并清走；先 git 快照再物理删除；个人/副业类原位保留
metadata:
  node_type: memory
  type: project
  originSessionId: 06afe2cc-6974-47e4-bb5e-29ab9ba74274
  modified: 2026-12-05T02:07:02.201Z
---

2026-12-05 用户发起对 `delivery/projects/hw-spring-mes/output/` 及散落过渡文件的一次性清理。数月生成的周报/月报/日报/仪表盘/管控卡旧版多为过渡格式，非最终需求版本。

**用户决策**（AskUserQuestion 确认）：
1. 删除方式 = 先 git 快照（含未跟踪二进制），再物理删除。
2. 保留范围 = 只留定版 + 模板 + 口径；历次周报/月报/日报/仪表盘/管控卡旧版一并清走。
3. 个人与副业类（简历/副业蓝图/视频脚本）＝ 保留原位不动，不算清理范围。

**遗留待决**：`input/er_chang_huang/`（3 张 raw 图）vs `input/er_chang_da_huang/`（11973 文件）疑似误建目录，未定合并/删除；`archive/` 56.9MB 保留本地；登记表 10-18 后 162 个产出未登记需补。关联 [[capability-catalog-lookup]]、[[report-deliverables-default-md]]。
