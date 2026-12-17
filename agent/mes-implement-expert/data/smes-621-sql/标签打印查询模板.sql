-- ============================================================
-- SMES 标签打印查询模板（标签打印模式盘点配套）
-- 来源：PL108_标签列印操作简报（鼎捷官方 V6.1）+ sMES_Home_Prod 只读实测
-- 建立日期：2026-11-30   关联知识卡：../smes-621/knowledge-cards.md K-621-09
--
-- 用法：
--   node ../../tools/query-mes.js 标签打印查询模板.sql --profile home --show N
--   N = 结果集序号（本文件含 10 个查询，用 --show 1~10 选择显示）
-- 全部为只读 SELECT，账号仅 db_datareader。
-- ============================================================


-- ------------------------------------------------------------
-- 查询 1：标签打印总量总览（各打印型别在用情况）
-- PRINTTYPE 真源表 = TBLWIPPRINTLOG（注意：字典 01-wip-workorder.md 把该字段
--   摊在 tblWIPPositionCollectMTLSet 标题下，实测该字段只存在于 TBLWIPPRINTLOG）
-- 官方枚举：1=批次流程卡 2=暂时作废 3=标签打印 4=字典标"外包单列印" 5=模治具维修单 6=包装序号
-- ------------------------------------------------------------
SELECT
    PRINTTYPE                                        AS 打印型别,
    CASE PRINTTYPE
        WHEN '1' THEN '批次流程卡'
        WHEN '2' THEN '暂时作废'
        WHEN '3' THEN '标签打印(入库/出站BARCODE)'
        WHEN '4' THEN '字典标"外包单列印"(华纬实际写入BARCODE,见K-621-09待确认①)'
        WHEN '5' THEN '模治具维修单列印'
        WHEN '6' THEN '包装序号'
        ELSE '未知型别'
    END                                              AS 型别含义,
    COUNT(*)                                         AS 打印次数,
    COUNT(DISTINCT PRINTNO)                          AS 去重打印对象数,
    MIN(CREATEDATE)                                  AS 首次打印,
    MAX(CREATEDATE)                                  AS 最近打印
FROM TBLWIPPRINTLOG
GROUP BY PRINTTYPE
ORDER BY PRINTTYPE;


-- ------------------------------------------------------------
-- 查询 2：标签模板清单（TBLPRDLABELBASIS）
-- 官方约束：FORMATFILENAME 开头必须为 BARCODE-；V6.1 实际仅支持 PDF
-- 华纬实测：25 张（24 BARCODE + 1 OTHER），全 PDF，DefaultPrinter 多数留空
-- ------------------------------------------------------------
SELECT
    LABELTYPE            AS 标签类别,
    LABELNO              AS 标签编号,
    FORMATFILENAME       AS 格式档名,
    FORMATFILETYPE       AS 格式类别,
    DefaultPrinter       AS 默认打印机,
    CASE WHEN UDSQL IS NULL OR UDSQL = '' THEN '否' ELSE '是' END AS 有自定义SQL,
    CREATEDATE           AS 建立日期,
    EDITDATE             AS 最后修改
FROM TBLPRDLABELBASIS
ORDER BY LABELTYPE, LABELNO;


-- ------------------------------------------------------------
-- 查询 3：标签类别分布 + 增值模块实装判定
-- 官方 5 类：BARCODE(出站/入库,推荐) / PCSTYPE(成品序号,增值) / REBACK(余料) / PACK(包装,增值) / OTHER(出站)
-- 判读：出现 0 张的类别 = 该厂区未实装
-- ------------------------------------------------------------
SELECT
    LABELTYPE                                            AS 标签类别,
    CASE LABELTYPE
        WHEN 'BARCODE' THEN '半成品/成品产出物流标签(出站自动/入库)'
        WHEN 'PCSTYPE' THEN '成品序列号(增值模块,单件追溯)'
        WHEN 'REBACK'  THEN '工单耗料剩余(余料退库)'
        WHEN 'PACK'    THEN '包装标签(增值模块)'
        WHEN 'OTHER'   THEN '出站标签(自定义)'
        ELSE '其他'
    END                                                  AS 类别说明,
    COUNT(*)                                             AS 模板张数,
    CASE WHEN COUNT(*) = 0 THEN '未实装' ELSE '已实装' END AS 实装判定
FROM TBLPRDLABELBASIS
GROUP BY LABELTYPE
ORDER BY 模板张数 DESC;


-- ------------------------------------------------------------
-- 查询 4：标签片段字段来源分布（TBLPRDLABELDETAIL）
-- 官方 17 种 PIECESOURCE；华纬实测 483 片段全部 UD(使用者自定义)
-- UD 必须填写自定义 SQL
-- ------------------------------------------------------------
SELECT
    PIECESOURCE                                          AS 片段来源,
    CASE PIECESOURCE
        WHEN 'LP' THEN '生产批属性'    WHEN 'LS' THEN '生产批现况'
        WHEN 'LB' THEN '生产批主档'    WHEN 'MP' THEN '工单属性'
        WHEN 'MB' THEN '工单主档'      WHEN 'PP' THEN '产品属性'
        WHEN 'PB' THEN '产品基本数据'  WHEN 'MM' THEN '工单用料'
        WHEN 'ML' THEN '物料批号'      WHEN 'CP' THEN '元件属性'
        WHEN 'CS' THEN '元件状态'      WHEN 'WK' THEN '周码'
        WHEN 'UD' THEN '使用者定义(须配自定义SQL)'
        WHEN 'SC' THEN '描述语言函数'  WHEN 'PS' THEN '产品序号'
        WHEN 'PL' THEN 'Panel序号(SMT)' WHEN 'BP' THEN '包装档'
        ELSE '未知来源'
    END                                                  AS 来源说明,
    COUNT(*)                                             AS 片段数,
    COUNT(DISTINCT LABELNO)                              AS 涉及标签数
FROM TBLPRDLABELDETAIL
GROUP BY PIECESOURCE
ORDER BY 片段数 DESC;


-- ------------------------------------------------------------
-- 查询 5：某张标签的完整字段构成（参数：-p labelno=BARCODE-007）
-- 用于核对一张标签打了哪些字段、取自哪里、位置顺序
-- 参数写法为 {{labelno}}（query-mes.js 的 -p 替换机制，见工具 applyParams）
-- 华纬可选标签编号见查询 4 末列 / 本文件查询 2
-- ------------------------------------------------------------
SELECT
    LABELNO                       AS 标签编号,
    POSITION                      AS 位置序号,
    PIECE                         AS 片段,
    PIECESOURCE                   AS 片段来源,
    PIECEDATA                     AS 片段数据_字段名,
    DIRECTION                     AS 方向_0全1左2右,
    STARTINDEX                    AS 起始位置,
    PIECELENGTH                   AS 片段长度,
    MEMO                          AS 备注
FROM TBLPRDLABELDETAIL
WHERE LABELNO = '{{labelno}}'
ORDER BY POSITION, PIECE;


-- ------------------------------------------------------------
-- 查询 6：标签绑定关系总览（三粒度合一）
-- 作业站级 tblPRDLabel_OP > 产品级 tblPRDLabel_PRD > 产品+作业站级 tblPRDLabel_PRDOP
-- 官方优先级(出站自动打印,高→低)：
--   产品+作业站+工单类别 > 产品+作业站 > 产品+作业站+客户+工单类别 > 产品+作业站+客户
--   > 作业站+客户+工单类别 > 作业站+客户 > 作业站+工单类别 > 作业站
-- ------------------------------------------------------------
SELECT '1-作业站级' AS 绑定粒度, OpNo AS 作业站, '*' AS 产品, CustomerNo AS 客户,
       MoTypeNo AS 工单类别, LabelNO AS 标签编号, IsGroup, GroupType, Copies AS 预设份数
FROM tblPRDLabel_OP
UNION ALL
SELECT '2-产品级', '(不限)', ProductNo + ' v' + ProductVersion, CustomerNo,
       MoTypeNo, LabelNO, IsGroup, NULL, Copies
FROM tblPRDLabel_PRD
UNION ALL
SELECT '3-产品+作业站级', OpNo, ProductNo + ' v' + ProductVersion, CustomerNo,
       MoTypeNo, LabelNO, IsGroup, GroupType, Copies
FROM tblPRDLabel_PRDOP
ORDER BY 绑定粒度, 作业站, 产品;


-- ------------------------------------------------------------
-- 查询 7：出站自动打印 vs 入库标签打印 区分（核心口诀）
-- tblWIPBarCode.OPNO 有值 = 出站自动打印；OPNO 为空 = 入库标签打印
-- 官方 PL108 §三.4 明示；华纬实测 223,481 出站 / 10 入库
-- ------------------------------------------------------------
SELECT
    CASE WHEN OPNO IS NULL OR OPNO = ''
         THEN '入库标签打印(作业站为空)'
         ELSE '出站自动打印(作业站有值)'
    END                       AS 打印模式,
    COUNT(*)                  AS 标签张数,
    COUNT(DISTINCT ProductNo) AS 涉及产品数,
    MIN(LotDate)              AS 首次,
    MAX(LotDate)              AS 最近
FROM tblWIPBarCode
GROUP BY CASE WHEN OPNO IS NULL OR OPNO = ''
              THEN '入库标签打印(作业站为空)'
              ELSE '出站自动打印(作业站有值)' END;


-- ------------------------------------------------------------
-- 查询 8：单个 BARCODE 的打印履历（参数：-p barcode=B2026112100247）
-- 串起：标签主档 → 生产批明细 → 打印日志(哪一型别/谁打的/打几次)
-- 补印判别：同一 BARCODE 多次打印日志 = 补印；补印不重新生成 BARCODE
-- ------------------------------------------------------------
SELECT
    b.BarCode                AS 条码,
    b.BarcodeQty             AS 标签数量,
    b.MoNo                   AS 工单,
    b.ProductNo              AS 产品,
    b.OPNo                   AS 作业站_空则入库型,
    b.InState                AS 是否已标签入库,
    b.LotDate                AS 条码打印日期,
    b.ProductDate            AS 生产日期_出站日期,
    d.LotNo                  AS 生产批,
    d.LotQty                 AS 批数量,
    d.EQUIPMENTNO            AS 设备,
    p.PRINTTYPE              AS 打印型别,
    p.CREATOR                AS 打印人,
    p.CREATEDATE             AS 打印时间
FROM tblWIPBarCode b
LEFT JOIN tblWIPBarCodeDetail d ON d.BarCode = b.BarCode
LEFT JOIN TBLWIPPRINTLOG p      ON p.PRINTNO = b.BarCode
WHERE b.BarCode = '{{barcode}}'
ORDER BY p.CREATEDATE DESC;


-- ------------------------------------------------------------
-- 查询 9：类型二配置检查（自定义报表：流程卡/外包单/模治具维修单）
-- 官方编号(拼写必须一致)：RUNCARDMASTER / RUNCARDDETAIL / OS_Master / OS_Detail / MOLDREPAIRCARD
-- 判读：查不到 = 走系统默认 SQL，若需自定义栏位须先补配此报表
-- ------------------------------------------------------------
SELECT
    REPORTID                                            AS 报表编号,
    REPORTNAME                                          AS 报表名称,
    CASE WHEN REPORTSCRIPT IS NULL OR REPORTSCRIPT = '' THEN '无(走系统默认)' ELSE '有自定义SQL' END AS 数据源,
    LEN(ISNULL(REPORTSCRIPT, ''))                       AS SQL字符数,
    ISSUESTATE                                          AS 数据状态,
    CREATEDATE                                          AS 建立日期,
    EDITDATE                                            AS 最后修改
FROM TBLRPTREPORTBASIS
WHERE REPORTID LIKE 'RUNCARD%' OR REPORTID LIKE 'OS\_%' ESCAPE '\' OR REPORTID LIKE 'MOLDREPAIR%'
ORDER BY REPORTID;


-- ------------------------------------------------------------
-- 查询 10：标签打印功能整体实装状态体检（含增值模块）
-- 判读：行数 0 = 功能存在但厂区未实装，勿当作"鼎捷没有这个功能"
-- ------------------------------------------------------------
SELECT '标签模板 TBLPRDLABELBASIS'                AS 功能对象, COUNT(*) AS 行数 FROM TBLPRDLABELBASIS
UNION ALL SELECT '标签片段 TBLPRDLABELDETAIL',            COUNT(*) FROM TBLPRDLABELDETAIL
UNION ALL SELECT '作业站绑定 tblPRDLabel_OP',             COUNT(*) FROM tblPRDLabel_OP
UNION ALL SELECT '产品绑定 tblPRDLabel_PRD',              COUNT(*) FROM tblPRDLabel_PRD
UNION ALL SELECT '产品+作业站绑定 tblPRDLabel_PRDOP',     COUNT(*) FROM tblPRDLabel_PRDOP
UNION ALL SELECT '组合标签 tblPRDGroupLabelBasis',        COUNT(*) FROM tblPRDGroupLabelBasis
UNION ALL SELECT '组合标签明细 tblPRDGroupLabelMAP',      COUNT(*) FROM tblPRDGroupLabelMAP
UNION ALL SELECT '包装标签规则 TBLPRDPACKINGLABELRULEBASIS', COUNT(*) FROM TBLPRDPACKINGLABELRULEBASIS
UNION ALL SELECT '产品标签规则 TBLPRDPRODUCTLABELRULEBASIS', COUNT(*) FROM TBLPRDPRODUCTLABELRULEBASIS
UNION ALL SELECT '包装序号 tblWIPBoxPacking',             COUNT(*) FROM tblWIPBoxPacking
UNION ALL SELECT '条码标签主档 tblWIPBarCode',            COUNT(*) FROM tblWIPBarCode
UNION ALL SELECT '成品序号 tblWIPCont_PCSNo',             COUNT(*) FROM tblWIPCont_PCSNo
UNION ALL SELECT '打印日志 TBLWIPPRINTLOG',               COUNT(*) FROM TBLWIPPRINTLOG
UNION ALL SELECT '外包单主档 TBLWIPOSBASIS',              COUNT(*) FROM TBLWIPOSBASIS;
