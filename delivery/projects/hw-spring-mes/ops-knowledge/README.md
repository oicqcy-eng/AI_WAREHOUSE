# ops-knowledge — 华纬 MES 运维排障知识库

> 面向生产系统（sMES/LIMS/U9/玖坤 等）日常运维排障。**每类报错一张排障卡**：症状 → 根因 → 排查步骤 → 已排除项。来源：`delivery/inbox/日常运维报错截图/` 投喂的报错截图，排查后沉淀。
> 建立：2026-08-15。

## 排障卡模板（复制此结构建新卡）

```markdown
# 排障卡：<报错简述/错误码>

> **系统**：<sMES/LIMS/U9/玖坤> ｜ **厂区**：<一厂大簧/重庆/…> ｜ **首次记录**：YYYY-MM-DD
> **来源截图**：<delivery/inbox/日常运维报错截图/文件名>（本地，不入 git）

## 症状
<报错现场：错误码/弹窗文字/出错功能/时间>

## 根因
<结论：系统 bug / 配置问题 / 数据异常 / 操作问题；依据（连库验证/字典/历史）>

## 排查步骤
<1. … 2. … 复现/验证方法>

## 已排除项
<排除过的方向，避免后人重复排查>

## 后续跟进
<worklog 任务号 / 是否已提报厂商 / 监控建议>
```

## 卡片索引

| 🚀 **[快速判定规则](快速判定规则.md)** — 5 分钟定位根因方向

| # | 日期 | 系统 | 厂区 | 报错简述 | 涉及表 | 状态 |
|---|------|------|------|---------|------|------|
| 1 | 2026-08-15 | sMES | 一厂大簧 | digiwin.kmi.smes 报错（截图待补全内容） | TBD | ⏳ 待补全 |
| 2 | 2026-08-15 | sMES | 一厂大簧 | 首站扫码上料「条码不存在MES中」 | ✅ 根因已定：U9 未发料/未同步（详见卡内证据链） |
| 3 | 2026-08-16 | sMES | 一厂大簧 | 扫码上料数量核对 | Tbloemomateriallist | ✅ |
| 4 | 2026-08-21 | sMES | 三厂小簧 | 派工调度中心无权限按钮 | TBLOPGROUPPERMISSION | ✅ |
| 5 | 2026-09-24 | sMES | 二厂大簧 | 车间 MES 上不了料（工单未同步） | TBLOEMOBASIS, esb_iqc_receipt_outbox | ✅ |
| 6 | 2026-09-24 | sMES | 一厂大簧 | 工单二维码打印失败_无产品流程 | TBLPRSPROCESSBASIS | ✅ |
| 7 | 2026-09-24 | sMES | 一厂大簧 | U9到MES同步失败_多工单缺失 | TBLOEMOBASIS | ✅ |
| 8 | 2026-09-25 | sMES | 一厂大簧 | 前置作业打印流程卡失败_全量未同步 | — | ✅ |
| 9 | 2026-09-25 | sMES | 一厂大簧 | 前置作业打印流程卡失败_数据已同步 | — | ✅ |
| 10 | 2026-10-04 | sMES | 一厂大簧 | 扫码上料「条码不存在ESB」（MATERIALLOTNO异常） | ESB_IssueWoItem_Queue, TBLOEMOMATERIALINBASIS_ERP | ✅ |
| 11 | 2026-10-04 | sMES | 一厂大簧 | 子作业报工倒角「报不了」（已报过工） | TBLWIPSUBOPCONT_PARTIALOUT | ✅ |
| 12 | 2026-10-04 | sMES | 一厂大簧 | 扫码上料「有发料清单但无发料现况」 | TBLWIPEQPMATERIALSTATE, Tbloemomateriallist | ✅ |
| 13 | 2026-10-08 | sMES | 一厂大簧 | 子作业报工「出站数量不可大于0」 | TBLWIPSUBOPCONT_PARTIALOUT, TBLPRDSUBOPBASIS | ✅ |
| 14 | 2026-10-08 | sMES | 二厂大簧 | 流程卡无炉号 | MO_MO.DescFlexField_PrivateDescSeg1 | ✅ |
| 15 | 2026-10-22 | U9C | 跨厂区 | **生产领料单表名纠正**（误查 MO_IssueDoc） | 生产领料单、MO_IssueDoc | ✅ 含防复发措施；🔧 已升级为工具级强制（`query-mes.js --profile u9c` 自动扫描本卡） |
| 16 | 2026-10-08 | sMES | 一厂大簧 | 子作业报工「出站数量不可大于0」— 中间工序漏报 | TBLWIPSUBOPCONT_PARTIALOUT, TBLPRDSUBOPBASIS | ✅ |
| 17 | 2026-10-24 | sMES | 一厂大簧 | 子作业报工「出站数量不可大于0」— 首道工序未报工（批次流程节点排查法） | TBLOEMOPROCESS, TBLWIPSUBOPCONT_PARTIALOUT | ✅ |
| 16 | 2026-10-10 | sMES | 二厂大簧 | 二维码打印失败 — 流程未签核 | TBLPRDPRODUCTPROCESS | ✅ |
| 17 | 2026-10-22 | sMES | 二厂大簧 | **流程卡打印失败 — 工单未同步**（MO1012610160096） | TBLOEMOBASIS, TBLWIPLOTBASIS, esb_mes_wo_create | ✅ 根因：ESB入队成功但同步从未执行（esbmodifytime=NULL）；U9C U9端工单已审核（DocState=2） |
| 18 | 2026-11-05 | sMES | 一厂大簧 | 扫码上料「条码不存在ESB」— **配置限制：仅首张条码可上料**（Y1012611040039/40） | ESB_IssueWoItem_Queue, TBLSYSERPDOCUMENTLOG, TBLWIPEQPMATERIALSTATE | ✅ 根因：系统配置限制仅首张条码可上料；已修复为「已发料条码均可扫码上料」 |
| 19 | 2026-11-19 | sMES+U9C | 二厂大簧 | 稳定杆标签炉号空白 | MO_MO.DescFlexField_PrivateDescSeg1, esb_mes_wo_create, TBLOEMOBASIS.USER_DEFINED10 | ✅ 根因：U9C源头未维护炉号，非MES代码问题；详见[022](2026-11-19_稳定杆标签炉号空白_根因确认.md) |
| 23 | 2026-11-26 | sMES+U9C | 一厂大簧（DB 实测 FACTORYNO=101，口述二厂待确认） | 发料扫码失败「物料 11321-000043 有发料清单但无发料现况」— 发料料号与 BOM 不一致（实发 11314-000051，批次 U2611120） | Tbloemomateriallist, TBLOEMOMATERIALINBASIS_ERP, ESB_IssueWoItem_Queue, TBLWIPEQPMATERIALSTATE | ✅ 根因：实发料号 11314-000051 ≠ 清单期望 11321-000043，非发料未同步；详见[023](2026-11-26_一厂大簧_sMES_发料扫码失败_发料料号与BOM不一致.md) |
| 24 | 2026-12-01（12-02 复核补录） | sMES+U9C | 一厂大簧 | 扫码上料「当前条码不存在MES中」— U9C已发料但清单料号与实发料号不一致（同工单二次报错复测） | Tbloemomateriallist, TBLOEMOMATERIALLIST_ERP, TBLOEMOMATERIALINBASIS_ERP, **CUS_ESBIssueV2Event, CUS_ESBIssueBarcodeLink**, TBLWIPEQPMATERIALSTATE, MO_IssueDoc/MO_IssueDocLine, CBO_BOMMaster/CBO_BOMComponent | ✅ 根因：清单料号 ≠ 实发料号 → 条码停在「待匹配」未绑定工单，上料 0 行。**12-02 纠正：tblWIPBarCode 不含原材料发料条码（全库0行），不可用于验证**；跟踪任务 T-e046531c42；详见[024](2026-12-01_一厂大簧_sMES_扫码上料条码不存在MES_BOM料号与实发料号不一致.md) |
| 26 | 2026-12-08（12-09 复核 V3.1） | sMES+U9C | 三厂小簧 | 进站报工「工单用料状态(MO1012611180090)物料 11314-000767 数量不足」— 实发料号 11399-000319 ≠ 清单料号，替代料未维护 | TBLOEMOMATERIALLIST, TBLOEMOMATERIALLIST_ERP, CUS_ESBIssueV2Event, CUS_ESBIssueBarcodeLink, TBLOEMOMATERIALSTATE, ESB_IssueWoItem_Queue(U9C), MO_MOPickList(U9C) | ✅ 根因钉死。**12-09 复核：本案非孤例——同一「11314-000767↔11399-000319」已见于 3 张工单（MO1012610160053/1180090/1180149）→ 属料号对系统性错配，报障层级改指工艺/BOM**；另纠正「勿用 CUS_ESBIssueV2Event 两料号列比对判不一致」（全库 3,019 行两列 100% 相同）；已并入通用模板 发料查询-SQL.sql 五视角 |
| **27** | 2026-12-11 | **LIMS** | 品质中心实验室 | **PageOffice 原始数据录入「提示保存成功」但重新打开内容未变**（方金辉）— 实际未落库、前端零报错的「假成功」类故障 | 不涉及 sMES/U9C 库（LIMS 独立系统，根因在终端层） | 🟡 该台已恢复、根因待机制取证。12-09 正式纪要：服务器侧未复现、仅用户电脑复现 → 12-11 IT 徐海东处置，定位为**绿盾加密软件**干扰保存链路。⚠️ 判定原则：**别信保存提示，重开复核 + 换机对照**，不要在应用侧查表；其余 PageOffice 录入机未验证 → 跟踪 T-d20fb54762；详见[027](2026-12-11_实验室LIMS_PageOffice录入保存成功但内容未变_绿盾加密软件干扰.md) |

## 参考文档

| 文档 | 用途 | 更新日期 |
|------|------|---------|
| **[快速判定规则](快速判定规则.md)** | 5分钟定位报错根因方向 | 2026-10-09 |
| **[sMES ERRORNO字典](sMES_ERRORNO字典.md)** | 199条错误码→中文描述映射（来源：TBLQCREASONBASIS） | 2026-10-09 |

## 规则

1. **只沉淀提炼后的排障卡 MD**；原始截图留本地 `inbox/日常运维报错截图/`，不入 git
2. **跨厂区共库的报错**（如 Home 共库各厂都有）→ 放本项目根级一张卡，标注涉及厂区；**厂区专属** → 卡内标注，可拆子目录
3. **同类报错复发** → 在对应卡上追加「复发记录」，不另建卡
4. 每次排查在 worklog 建任务（所属项目=`华纬MES项目`，类型=系统维护），卡上回填任务号
5. **定期复核**：每 30 天复核一次所有排障卡的表名/字段/结论有效性，过期结论标注失效并指向正确版本（详见 [trcard-stale-detection](memory/trcard-stale-detection.md)）
