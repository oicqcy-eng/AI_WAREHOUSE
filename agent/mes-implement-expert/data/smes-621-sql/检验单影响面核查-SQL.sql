-- ============================================================
-- SMES 检验单影响面核查查询模板（删除/作废/重传控制计划前必跑）
-- 来源：2026-12-01 三厂小簧品号 21106-001331 检验单删除脚本审查（连库实测归纳）
-- 关联知识卡：../smes-621/knowledge-cards.md K-621-10
-- 关联案例：delivery/projects/hw-spring-mes/knowledge/2026-12-01_检验单删除前置核查_操作说明.md
--
-- 用法：
--   node ../../tools/query-mes.js 检验单影响面核查-SQL.sql --profile home -p itemno=21106-001331 --show N
--   N = 结果集序号（本文件含 10 个查询，用 --show 1~10 选择显示；一次只显示一个）
-- 参数语法为 {{itemno}}（非 @itemno）；全部只读 SELECT，账号仅 db_datareader。
--
-- ⚠️ 本模板只做「核查」，不含任何 DELETE/UPDATE。
--    真要删/改：先跑完 ①②③⑤⑥⑦⑧ 七项，逐项有数再决定，且必须先向鼎捷确认有无「作废」路径。
-- ============================================================


-- ------------------------------------------------------------
-- 查询 1：命中量总览（三张主表 + 六张子表，一次看全影响面）
-- 判读：主表行数 = 你要删的量；子表行数 = 删完会遗留的孤儿量
-- ------------------------------------------------------------
WITH forms AS (
    SELECT QCFORMNO FROM dbo.tblSPCQCForm WHERE ITEMNO = N'{{itemno}}'
),
fcs AS (
    SELECT f.QCFORMNO FROM dbo.TBLWIPFIRSTCHECK f
    INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO
    WHERE b.PRODUCTNO = N'{{itemno}}'
),
logs AS (
    SELECT QCFORMNO FROM dbo.TBLWIPLOTSPCLOG WHERE PRODUCTNO = N'{{itemno}}'
),
allforms AS (
    SELECT QCFORMNO FROM forms UNION SELECT QCFORMNO FROM fcs UNION SELECT QCFORMNO FROM logs
)
SELECT 'tblSPCQCForm 检验单主表(按ITEMNO)' AS 对象, COUNT(*) AS 行数 FROM forms
UNION ALL SELECT 'TBLWIPFIRSTCHECK 自首巡末检(按批关联品号)', COUNT(*) FROM fcs
UNION ALL SELECT 'TBLWIPLOTSPCLOG 检验记录(自带PRODUCTNO)', COUNT(*) FROM logs
UNION ALL SELECT '涉及检验单号去重数', COUNT(*) FROM allforms
UNION ALL SELECT '→子表 TBLSPCQCFORMQCITEMMAP 检验项目', COUNT(*) FROM dbo.TBLSPCQCFORMQCITEMMAP m WHERE m.QCFORMNO IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '→子表 TBLSPCQCFORMQCITEMMAP_ATT 项目附件', COUNT(*) FROM dbo.TBLSPCQCFORMQCITEMMAP_ATT a WHERE a.QCFORMNO IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '→子表 TBLSPCVARDETAILTEMP 变量实测值', COUNT(*) FROM dbo.TBLSPCVARDETAILTEMP v WHERE v.QCFORMNO IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '→子表 TBLWIPFIRSTCHECKDETAIL 首检明细', COUNT(*) FROM dbo.TBLWIPFIRSTCHECKDETAIL d WHERE d.QCFormNo IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '→子表 TBLWIPFIRSTCHECKFILES 首检照片(含二进制)', COUNT(*) FROM dbo.TBLWIPFIRSTCHECKFILES s WHERE s.QCFORMNO IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '→子表 TBLWIPFIRSTCHECK_PCSNO 首检序号', COUNT(*) FROM dbo.TBLWIPFIRSTCHECK_PCSNO p WHERE p.QCFormNo IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '→子表 TBLWIPLOTSPCLOG_INPUTERROR 录入异常', COUNT(*) FROM dbo.TBLWIPLOTSPCLOG_INPUTERROR e WHERE e.QCFORMNO IN (SELECT QCFORMNO FROM allforms);


-- ------------------------------------------------------------
-- 查询 2：检验单主表明细（含状态/抛转/签核，决定「能不能删」「删了丢什么」）
-- STATUS：-1未确认 0待验 1暂不判定 2合格 3不良 4特采 5检验中 6已检验(H5) 9作废
-- EXPORTSTATUS：0未抛转 1已验未抛转 2已抛转 ERP   QCING：1=检验数据填写进行中
-- QCformTYPE：1=IQC 2=PQC 3=FQC 4=OQC    INSPTYPE：1出站检验 2首检 3巡检 4工位检 5成品检 6在库检
-- ------------------------------------------------------------
SELECT QCFORMNO AS 检验单号, SITENO AS 公司别, QCformTYPE AS 检验类别, INSPTYPE AS 检验类型,
       CAST(STATUS AS varchar(5)) AS 状态, CAST(ISSUESTATE AS varchar(5)) AS 签核状态,
       CAST(EXPORTSTATUS AS varchar(5)) AS ERP抛转, CAST(QCING AS varchar(3)) AS 填写进行中,
       AREANO AS 区域, OPNO AS 工序, MONO AS 工单, PLOTNO AS 生产批,
       CAST(QTY AS varchar(14)) AS 检验数量, CAST(ACCEPTQTY AS varchar(14)) AS 验收, CAST(REJECTQTY AS varchar(14)) AS 验退,
       ERFNO AS 异常单号, INSPTIME AS 检验时间, CreateDate AS 建单时间
FROM dbo.tblSPCQCForm
WHERE ITEMNO = N'{{itemno}}'
ORDER BY INSPTIME;


-- ------------------------------------------------------------
-- 查询 3：自首巡末检明细（经批主档关联品号）
-- ⚠️ TBLWIPFIRSTCHECK 无品号字段，只能靠 LOTNO→TBLWIPLOTBASIS.BASELOTNO 找品号
--    全库约 19,630 行首检中仅 ~385 行能在检验单主表找到单号 → 首检记录基本独立运转
--    另有 ~282 行 LOTNO 在批主档里根本找不到（永久查不到品号，勿断言"该品号无首检"）
-- ------------------------------------------------------------
SELECT f.QCFORMNO AS 检验单号, f.LOTNO AS 生产批, f.OPNO AS 工序, f.QCTYPE, f.ApplyQcType AS 申请检验型别,
       f.QCRESULT AS 结果, CAST(f.CHECKQTY AS varchar(12)) AS 检验数量, CAST(f.DEFECTQTY AS varchar(12)) AS 不良数量,
       f.AREANO AS 区域, f.EquipmentNo AS 设备, f.USERNO AS 人员,
       f.CHECKTIME AS 检验时间, f.CheckOutTime AS 出站时间, f.CreateDate AS 建单时间
FROM dbo.TBLWIPFIRSTCHECK f
INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO
WHERE b.PRODUCTNO = N'{{itemno}}'
ORDER BY f.CHECKTIME;


-- ------------------------------------------------------------
-- 查询 4：检验记录明细（TBLWIPLOTSPCLOG 自带 PRODUCTNO，可直接按品号过滤）
-- RESULTDATE 空 = 检验结果未回；INV_DoFlag=1 = 已触发库存动作（删前必查）
-- ------------------------------------------------------------
SELECT QCFORMNO AS 检验单号, LOTNO AS 生产批, MONO AS 工单, OPNO AS 工序, AREANO AS 区域,
       QCFormType AS 检验单类别, CAST(QCQTY AS varchar(12)) AS 检验数量, CAST(OKQTY AS varchar(12)) AS 合格数量,
       CAST(RETURNQTY AS varchar(12)) AS 退量, CAST(SCRAPQTY AS varchar(12)) AS 报废量,
       CAST(QCACTION AS varchar(5)) AS 检验处置, CAST(QCRESULTTYPE AS varchar(5)) AS 结果型别,
       CAST(INV_DoFlag AS varchar(3)) AS 库存动作标志, QCDATE AS 检验日期, RECORDDATE AS 记录时间, RESULTDATE AS 结果回传时间
FROM dbo.TBLWIPLOTSPCLOG
WHERE PRODUCTNO = N'{{itemno}}'
ORDER BY RECORDDATE;


-- ------------------------------------------------------------
-- 查询 5：跨品号污染检测（**删除前必跑**，防止单号被别的品号复用而误删）
-- 判读：全为 0 → 这批检验单号只属于本品号，删除范围安全
--       任一 > 0 → 单号跨品号共享，禁止按单号批删，必须改成逐单号指定
-- ------------------------------------------------------------
WITH allforms AS (
    SELECT QCFORMNO FROM dbo.tblSPCQCForm WHERE ITEMNO = N'{{itemno}}'
    UNION SELECT f.QCFORMNO FROM dbo.TBLWIPFIRSTCHECK f INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO WHERE b.PRODUCTNO = N'{{itemno}}'
    UNION SELECT QCFORMNO FROM dbo.TBLWIPLOTSPCLOG WHERE PRODUCTNO = N'{{itemno}}'
)
SELECT '检验单主表: 同单号但品号不同' AS 检查项, COUNT(*) AS 行数 FROM dbo.tblSPCQCForm q WHERE q.QCFORMNO IN (SELECT QCFORMNO FROM allforms) AND (q.ITEMNO <> N'{{itemno}}' OR q.ITEMNO IS NULL)
UNION ALL SELECT '自首巡末检: 同单号但批属其他品号', COUNT(*) FROM dbo.TBLWIPFIRSTCHECK f INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO WHERE f.QCFORMNO IN (SELECT QCFORMNO FROM allforms) AND b.PRODUCTNO <> N'{{itemno}}'
UNION ALL SELECT '检验记录: 同单号但品号不同', COUNT(*) FROM dbo.TBLWIPLOTSPCLOG l WHERE l.QCFORMNO IN (SELECT QCFORMNO FROM allforms) AND l.PRODUCTNO <> N'{{itemno}}'
UNION ALL SELECT '检验单: 品号为空但批/工单属本品号(按品号过滤会漏)', COUNT(*) FROM dbo.tblSPCQCForm q2 WHERE (q2.ITEMNO IS NULL OR q2.ITEMNO = '') AND (q2.PLOTNO IN (SELECT BASELOTNO FROM dbo.TBLWIPLOTBASIS WHERE PRODUCTNO = N'{{itemno}}') OR q2.MONO IN (SELECT MONO FROM dbo.TBLWIPLOTBASIS WHERE PRODUCTNO = N'{{itemno}}'))
UNION ALL SELECT '检验单: ERPItemNo=本品号但ITEMNO不同(品号双轨)', COUNT(*) FROM dbo.tblSPCQCForm q3 WHERE q3.ERPItemNo = N'{{itemno}}' AND q3.ITEMNO <> N'{{itemno}}'
UNION ALL SELECT '首检: LOTNO 是本品号批的子批(LIKE 匹配不到)', COUNT(*) FROM dbo.TBLWIPFIRSTCHECK f2 WHERE EXISTS (SELECT 1 FROM dbo.TBLWIPLOTBASIS b3 WHERE b3.PRODUCTNO = N'{{itemno}}' AND f2.LOTNO LIKE b3.BASELOTNO + '-%');


-- ------------------------------------------------------------
-- 查询 6：厂别/区域命中分布（确认没有跨厂区同名品号被一起删）
-- SITENO 出现 >1 个值 = 该品号在多公司别都有检验单，删除脚本必须加 SITENO 条件
-- ------------------------------------------------------------
WITH allforms AS (
    SELECT QCFORMNO FROM dbo.tblSPCQCForm WHERE ITEMNO = N'{{itemno}}'
    UNION SELECT f.QCFORMNO FROM dbo.TBLWIPFIRSTCHECK f INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO WHERE b.PRODUCTNO = N'{{itemno}}'
    UNION SELECT QCFORMNO FROM dbo.TBLWIPLOTSPCLOG WHERE PRODUCTNO = N'{{itemno}}'
)
SELECT '检验单主表' AS 对象, SITENO AS 公司别, AREANO AS 区域, QCformTYPE AS 检验类别, COUNT(*) AS 行数
FROM dbo.tblSPCQCForm WHERE ITEMNO = N'{{itemno}}' GROUP BY SITENO, AREANO, QCformTYPE
UNION ALL
SELECT '自首巡末检', '1', f.AREANO, f.QCTYPE, COUNT(*) FROM dbo.TBLWIPFIRSTCHECK f
INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO WHERE b.PRODUCTNO = N'{{itemno}}' GROUP BY f.AREANO, f.QCTYPE
UNION ALL
SELECT '检验记录', '1', l.AreaNo, l.QCFormType, COUNT(*) FROM dbo.TBLWIPLOTSPCLOG l
WHERE l.PRODUCTNO = N'{{itemno}}' GROUP BY l.AreaNo, l.QCFormType
ORDER BY 对象, 行数 DESC;


-- ------------------------------------------------------------
-- 查询 7：数据价值评估（删掉会永久消失的「已填结果」有多少）
-- RESULT/TESTVALUE 非空 = 检验员已填写并签核过的实测结论，删除后不可恢复
-- ------------------------------------------------------------
WITH allforms AS (
    SELECT QCFORMNO FROM dbo.tblSPCQCForm WHERE ITEMNO = N'{{itemno}}'
    UNION SELECT f.QCFORMNO FROM dbo.TBLWIPFIRSTCHECK f INNER JOIN dbo.TBLWIPLOTBASIS b ON b.BASELOTNO = f.LOTNO WHERE b.PRODUCTNO = N'{{itemno}}'
    UNION SELECT QCFORMNO FROM dbo.TBLWIPLOTSPCLOG WHERE PRODUCTNO = N'{{itemno}}'
)
SELECT '检验项目行合计' AS 项目, COUNT(*) AS 行数 FROM dbo.TBLSPCQCFORMQCITEMMAP m WHERE m.QCFORMNO IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '其中已填检验结果(RESULT 非空)', COUNT(*) FROM dbo.TBLSPCQCFORMQCITEMMAP m WHERE m.QCFORMNO IN (SELECT QCFORMNO FROM allforms) AND m.RESULT IS NOT NULL
UNION ALL SELECT '其中已填实测值(QCTEMPVALUE 非空)', COUNT(*) FROM dbo.TBLSPCQCFORMQCITEMMAP m WHERE m.QCFORMNO IN (SELECT QCFORMNO FROM allforms) AND m.QCTEMPVALUE IS NOT NULL
UNION ALL SELECT '其中已指定检验人员', COUNT(*) FROM dbo.TBLSPCQCFORMQCITEMMAP m WHERE m.QCFORMNO IN (SELECT QCFORMNO FROM allforms) AND m.INSPECTOR IS NOT NULL
UNION ALL SELECT '变量实测值行(TESTVALUE)', COUNT(*) FROM dbo.TBLSPCVARDETAILTEMP v WHERE v.QCFORMNO IN (SELECT QCFORMNO FROM allforms)
UNION ALL SELECT '首检照片行(二进制 FILEBODY,删后照片即丢)', COUNT(*) FROM dbo.TBLWIPFIRSTCHECKFILES s WHERE s.QCFORMNO IN (SELECT QCFORMNO FROM allforms);


-- ------------------------------------------------------------
-- 查询 8：该品号生产批是否还在制（删除时是否会打断现场作业）
-- 判据：TBLWIPLOTLOG_REPORT.ENDTIME 空 = 该工序报工进行中（见 sMES核心链路 手册）
-- ------------------------------------------------------------
WITH lots AS (SELECT BASELOTNO, MONO, PRODUCTVERSION, CAST(LOTSTATE AS varchar(5)) AS LOTSTATE, CAST(CURLOTSTATUS AS varchar(5)) AS 批状态, INPUTQTY, WIPDATE FROM dbo.TBLWIPLOTBASIS WHERE PRODUCTNO = N'{{itemno}}')
SELECT l.BASELOTNO AS 生产批, l.MONO AS 工单, l.LOTSTATE AS 批状态, CAST(l.INPUTQTY AS varchar(14)) AS 投入量, l.WIPDATE AS 开立日期,
       (SELECT COUNT(*) FROM dbo.TBLWIPLOTLOG_REPORT g WHERE g.LOTNO = l.BASELOTNO) AS 报工日志数,
       (SELECT COUNT(*) FROM dbo.TBLWIPLOTLOG_REPORT g WHERE g.LOTNO = l.BASELOTNO AND g.ENDTIME IS NULL) AS 未出站工序数,
       (SELECT COUNT(*) FROM dbo.TBLWIPFIRSTCHECK f WHERE f.LOTNO = l.BASELOTNO) AS 首检记录数,
       (SELECT COUNT(*) FROM dbo.TBLWIPLOTSPCLOG s WHERE s.LOTNO = l.BASELOTNO) AS 检验记录数
FROM lots l ORDER BY l.WIPDATE;


-- ------------------------------------------------------------
-- 查询 9：CP 检验项目基线分布（确认删检验单不会动到 CP 基线；重传是累积不是替换）
-- 基线表 PK = QCITEMNO；华纬重传多次 CP → 同一品号存在 3 种 QCITEMNO 命名：
--   {品号}-{工序}-{序号} / CP{品号}-… / CP-{品号}-…   三种并存属正常，勿误判为"没清干净"
-- 判读：本查询有行数 = CP 基线仍在（删除检验单后新检验单会引用新导入的那一套）
-- ------------------------------------------------------------
SELECT 'TBLQCITEMFORATTRIBUTES 属性型检验项目' AS 基线表, LEFT(QCITEMNO, 15) AS QCITEMNO前缀, COUNT(*) AS 行数,
       MIN(CreateDate) AS 最早建立, MAX(CreateDate) AS 最近建立
FROM dbo.TBLQCITEMFORATTRIBUTES WHERE QCITEMNO LIKE N'%{{itemno}}%' GROUP BY LEFT(QCITEMNO, 15)
UNION ALL
SELECT 'TBLQCITEMFORVARIABLES 变量型检验项目', LEFT(QCITEMNO, 15), COUNT(*), MIN(CreateDate), MAX(CreateDate)
FROM dbo.TBLQCITEMFORVARIABLES WHERE QCITEMNO LIKE N'%{{itemno}}%' GROUP BY LEFT(QCITEMNO, 15)
UNION ALL
SELECT 'TBLQCITEMFACTOR 检验项目因子', LEFT(QCITEMNO, 15), COUNT(*), MIN(CreateDate), MAX(CreateDate)
FROM dbo.TBLQCITEMFACTOR WHERE QCITEMNO LIKE N'%{{itemno}}%' GROUP BY LEFT(QCITEMNO, 15)
UNION ALL
SELECT 'TBLSPCQCCHARTATTBASIS 管制图(属性)', LEFT(QCITEMNO, 15), COUNT(*), MIN(CreateDate), MAX(CreateDate)
FROM dbo.TBLSPCQCCHARTATTBASIS WHERE QCITEMNO LIKE N'%{{itemno}}%' GROUP BY LEFT(QCITEMNO, 15)
UNION ALL
SELECT 'TBLPRDQCITEM 产品检验项目绑定(0=未绑定)', '-', COUNT(*), MIN(GETDATE()), MAX(GETDATE())
FROM dbo.TBLPRDQCITEM WHERE PRODUCTNO = N'{{itemno}}'
ORDER BY 基线表, 行数 DESC;


-- ------------------------------------------------------------
-- 查询 10：全库判读基准（本品号数据在全库中的位置 + 作废功能是否真被用过）
-- STATUS=9 全库 0 单 → 华纬从未用「作废」处理检验单（2026-12-01 实测），
--   标准功能存在但厂区未用过，物理删除前应先向鼎捷确认有无 UI 入口
-- ------------------------------------------------------------
SELECT '检验单主表全库行数' AS 基准项, CAST(COUNT(*) AS varchar(12)) AS 值 FROM dbo.tblSPCQCForm
UNION ALL SELECT '检验单 STATUS=9(作废) 全库单数', CAST(COUNT(*) AS varchar(12)) FROM dbo.tblSPCQCForm WHERE STATUS = 9
UNION ALL SELECT '本品号检验单已抛转ERP(EXPORTSTATUS=2)', CAST(COUNT(*) AS varchar(12)) FROM dbo.tblSPCQCForm WHERE ITEMNO = N'{{itemno}}' AND EXPORTSTATUS = '2'
UNION ALL SELECT '自首巡末检全库行数', CAST(COUNT(*) AS varchar(12)) FROM dbo.TBLWIPFIRSTCHECK
UNION ALL SELECT '  其中单号能在检验单主表找到', CAST(COUNT(*) AS varchar(12)) FROM dbo.TBLWIPFIRSTCHECK f WHERE EXISTS (SELECT 1 FROM dbo.tblSPCQCForm q WHERE q.QCFORMNO = f.QCFORMNO)
UNION ALL SELECT '  其中LOTNO在批主档找不到(永久无品号)', CAST(COUNT(*) AS varchar(12)) FROM dbo.TBLWIPFIRSTCHECK f WHERE NOT EXISTS (SELECT 1 FROM dbo.TBLWIPLOTBASIS b WHERE b.BASELOTNO = f.LOTNO)
UNION ALL SELECT '检验记录全库行数', CAST(COUNT(*) AS varchar(12)) FROM dbo.TBLWIPLOTSPCLOG
UNION ALL SELECT '  其中结果未回传(RESULTDATE 空)', CAST(COUNT(*) AS varchar(12)) FROM dbo.TBLWIPLOTSPCLOG WHERE RESULTDATE IS NULL;
