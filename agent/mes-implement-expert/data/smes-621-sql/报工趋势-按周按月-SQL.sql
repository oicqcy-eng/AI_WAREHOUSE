-- ============================================================
-- 报工趋势：按周 / 按月（共库多厂区，必须带 prefix）
-- 参数：{{prefix}} 设备编号前缀（三厂小簧 X / 一厂大簧 101-01-DH）
--       {{from}}   起始日期（含），留空则不限
-- 用法：node query-mes.js 报工趋势-按周按月-SQL.sql --profile home \
--         -p prefix=X -p from=2026-10-08 --show 1
-- 口径：报工量=各工序加总，同工单经 N 道工序会重复计入，≠ 产量
-- ============================================================

-- ① 按周（ISO 周）趋势
SELECT 'W' + CAST(DATEPART(ISO_WEEK, E.STARTTIME) AS VARCHAR) AS 周次,
       MIN(CONVERT(CHAR(10), E.STARTTIME, 23)) AS 起,
       MAX(CONVERT(CHAR(10), E.STARTTIME, 23)) AS 止,
       COUNT(*)                                AS 报工笔数,
       COUNT(DISTINCT CONVERT(CHAR(10), E.STARTTIME, 23)) AS 报工天数,
       COUNT(DISTINCT E.EQUIPMENTNO)           AS 设备数,
       ISNULL(SUM(E.InputQty), 0)              AS 投入,
       ISNULL(SUM(E.OutputQty), 0)             AS 产出
FROM TBLWIPCONT_EQUIPMENT E
JOIN TBLWIPLOTLOG_REPORT L ON E.LOGGROUPSERIAL = L.LOGGROUPSERIAL
WHERE E.EQUIPMENTNO LIKE '{{prefix}}%'
  AND ('{{from}}' = '' OR E.STARTTIME >= '{{from}}')
GROUP BY DATEPART(ISO_WEEK, E.STARTTIME)
ORDER BY DATEPART(ISO_WEEK, E.STARTTIME);

-- ② 按月趋势
SELECT CONVERT(CHAR(7), E.STARTTIME, 23)       AS 月份,
       COUNT(*)                                AS 报工笔数,
       COUNT(DISTINCT CONVERT(CHAR(10), E.STARTTIME, 23)) AS 报工天数,
       COUNT(DISTINCT E.EQUIPMENTNO)           AS 设备数,
       ISNULL(SUM(E.InputQty), 0)              AS 投入,
       ISNULL(SUM(E.OutputQty), 0)             AS 产出
FROM TBLWIPCONT_EQUIPMENT E
JOIN TBLWIPLOTLOG_REPORT L ON E.LOGGROUPSERIAL = L.LOGGROUPSERIAL
WHERE E.EQUIPMENTNO LIKE '{{prefix}}%'
  AND ('{{from}}' = '' OR E.STARTTIME >= '{{from}}')
GROUP BY CONVERT(CHAR(7), E.STARTTIME, 23)
ORDER BY 月份;

-- ③ prefix 覆盖的设备清单（核对厂区范围，防止 LIKE 误纳他厂设备）
SELECT E.EQUIPMENTNO                            AS 设备,
       COUNT(*)                                 AS 笔数,
       MIN(CONVERT(CHAR(10), E.STARTTIME, 23))  AS 首次,
       MAX(CONVERT(CHAR(10), E.STARTTIME, 23))  AS 末次,
       ISNULL(SUM(E.OutputQty), 0)              AS 产出
FROM TBLWIPCONT_EQUIPMENT E
JOIN TBLWIPLOTLOG_REPORT L ON E.LOGGROUPSERIAL = L.LOGGROUPSERIAL
WHERE E.EQUIPMENTNO LIKE '{{prefix}}%'
  AND ('{{from}}' = '' OR E.STARTTIME >= '{{from}}')
GROUP BY E.EQUIPMENTNO
ORDER BY 笔数 DESC;
