# transitional_20261205 — 过渡性产出归档

> 2026-12-05 一次性清理 `delivery/projects/hw-spring-mes/output/` 时迁出的**过渡性产出**。
> 迁出原因：这些是数月磨合期生成的历史成品（历次周报/月报/日报实例、旧版本号、副本、草稿、已被取代的渲染版），
> 不是最终要留的格式，也不再被能力目录/定版登记指向。**不是删除**——文件完整保留，可随时取回。

## 保留口径（本次定版）

`output/` 只留三类：

1. **索引**：`能力总目录.md` / `定版登记表.md` / `版本演进记录.md`
2. **模板与口径**：通用模板、SOP、验收框架、报工/数采/MOSTATE 等口径定版与审计报告
3. **活数据与资产**：脚本要读的数采 xlsx、SQL 运行版脚本、U9C 原始审计 csv、二维码清单、V7.3 驾驶舱

个人与副业类（简历、副业蓝图、视频脚本、考核表）按用户指示留在原位，不算过渡文件。

## 本归档里有什么

| 子区 | 内容 |
|------|------|
| `reports/` `c_q_mes/` `san-chang-xiao-huang/` `yi_chang_da_huang/` `lims/` 等 | 历次周报/月报/简报/日报实例、主持稿、旧版驾驶舱 V2/V3/V7、管控卡草稿、各期汇报卡旧版 |
| `_root_staging/` | 仓库根目录散落的媒体测试产物 + 未被引用的 OCR traineddata + 一个畸形文件名文件（脚本写错路径产物） |
| `_tmp_staging/` | `tmp/` 里的分析转储（问题表全量 dump、截图解码、LIMS 提取、pca 审计）与本轮 SQL 取数脚本 |
| `_MANIFEST.tsv` | 201 个迁出文件逐条清单（路径 / 体积 / 原修改日期） |

被硬删（未归档）的只有**可再生的媒体中间产物**：视频抽帧、office 解包目录、ffmpeg 中间片段。
其原始素材仍在 `delivery/inbox/自媒体文件/原基础信息/`，重跑 media-pipeline 即可复现。

## 可回滚性

- **MD/SQL/HTML/CSV**：git 有完整历史，`git log -- <路径>` 可取回。
- **DOCX/XLSX/PNG/PDF/PPTX**：本仓库 `.gitignore` 故意排除这些二进制，git 里**从来没有**它们——只有本归档目录是它们的副本。取回请从这里复制，勿依赖 git。

## 如何取回单个文件

```powershell
# 1) 在清单里找路径
Select-String -Path 'archive\transitional_20261205\_MANIFEST.tsv' -Pattern '关键词'
# 2) 复制回原位
Copy-Item 'archive\transitional_20261205\<相对路径>' 'delivery\projects\hw-spring-mes\output\<相对路径>'
```

## 保留期限

建议保留至下一次口径复核后再决定是否彻底删除。删除前请确认对应定版/口径文件已在 `output/` 就位。
