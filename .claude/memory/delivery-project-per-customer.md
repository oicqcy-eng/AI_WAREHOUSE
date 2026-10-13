---
name: delivery-project-per-customer
description: 客户交付项目目录规则：一个客户一个项目目录(delivery/projects/<客户>/)，厂区作为子域用input/子目录区分，跨厂区产出统一放output/
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-12T01:45:58.225Z
---

华纬科技 MES 项目目录组织规则（2026-08-12 定版）。

**Why:** 曾有「一个厂区一个项目目录」的误解（san-chang-xiao-huang 与 hw-spring-mes 并存，三厂小簧内容被拆两处）。实际华纬 MES 是**一个客户一个项目**，各厂区（三厂小簧/一厂大簧/重庆/LIMS）是项目内的子域，靠 worklog 的「所属项目」字段区分，周报/月报/dashboard 均为跨厂区单份产出。

**How to apply:**
- `delivery/projects/<客户>/` = 一个客户一个总目录，如 hw-spring-mes = 华纬 MES
- 厂区专属**输入资料**（客户提供：知识卡/SQL/基础资料/纪要）→ `input/<厂区>/` 子目录
- 跨厂区**产出**（周报/月报/整体汇报/dashboard）→ `output/` 统一放总目录根级
- 未来新厂区（一厂大簧/重庆）加专属资料时，在 `input/` 下按厂区建子目录，不另建项目目录
- 旧厂区独立项目目录（如 san-chang-xiao-huang）并入后删除或留空壳 README 指向新位置，避免双来源
- 命名规范：厂区子目录统一**全小写下划线**（如 `yi_chang_da_huang`、`c_q_mes`、`lims_system`）；`san-chang-xiao-huang/` 为早期 kebab-case 历史遗留，暂不改名（2026-08-12 定版，见 CLAUDE.md）

相关见 [[module-onboarding-log]]。
