-- 现库 10 月逐日（E 单表，无 JOIN 膨胀风险）：笔数/设备/投入/产出
SELECT CONVERT(CHAR(10), STARTTIME, 23) AS 日期,
       COUNT(*)                          AS 笔数,
       COUNT(DISTINCT EQUIPMENTNO)       AS 设备数,
       ISNULL(SUM(InputQty),0)           AS 投入,
       ISNULL(SUM(OutputQty),0)          AS 产出
FROM TBLWIPCONT_EQUIPMENT
WHERE EQUIPMENTNO LIKE 'X%' AND STARTTIME >= '2026-10-01' AND STARTTIME < '2026-11-01'
GROUP BY CONVERT(CHAR(10), STARTTIME, 23)
ORDER BY 日期;