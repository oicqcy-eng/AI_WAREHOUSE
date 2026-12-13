---
name: docx-sorting-standard
description: AI 生成 DOCX 专业排版规范（通用优化指令集），含硬约束、建议约束、交付前自检门及校验脚本
metadata:
  type: project
---

AI 生成 DOCX 的通用排版规范，于 2026-12-05 沉淀。

**核心决策**：
- 规范文件：`docs/industry-knowledge/docx-sorting-standard.md`
- 校验脚本：`scripts/docx-validate.js`（基于 jszip，可自动校验 ZIP 结构、真 Heading 样式、表格 cantSplit/tblHeader、页码动态域、Markdown 残留、emoji）
- 适用对象：**以后新生成的 DOCX**，不重做库里已有 DOCX
- 审计样本：`delivery/inbox/AI生成DOCX_专业排版审计与通用优化规范.docx`

**关键约束（可脚本校验）**：
1. 标题必须用真 Word Heading 样式（H1/H2/H3），禁止普通段落+加粗伪装
2. 标题层级不得跳级，每个标题设置 keep_with_next
3. 表格数据行设 cantSplit，首行设 tblHeader（续页重复表头）
4. 数字/金额列右对齐，区间用 --，千分位加逗号，单位统一
5. 页码用动态域 PAGE/NUMPAGES，多页文档必须带页码
6. 清除全部 Markdown 残留，无 emoji 进入正文
7. docx ZIP 结构完整可打开

**使用方式**：在生成 DOCX 的提示词开头固定粘贴硬约束；生成后运行 `node scripts/docx-validate.js <文件.docx>` 自检，人工保留「逐页看图」作为最后一道视觉门。

**关联**：[[memory]]（记忆索引），[[docs/industry-knowledge/docx-sorting-standard.md]]

**Why**: 千问提供的《AI 生成 DOCX 专业排版审计与通用优化规范》质量高，但写的是提示词指令集而非可机器验证的规范；将其工程化为可脚本校验的硬约束，可稳定提升后续 DOCX 质量，避免重复踩“标题伪装、表格跨页拆分、无页码、Markdown 残留”等低级坑。

**How to apply**: 新建 DOCX 时把规范 A-J 硬约束粘进提示词开头；生成后跑校验脚本；不通过则修复并复验，不得带病交付。
