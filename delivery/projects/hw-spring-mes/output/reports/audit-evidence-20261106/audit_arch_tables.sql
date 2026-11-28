-- 是否存在归档/历史/临时表
SELECT name AS 表名, create_date, modify_date
FROM sys.tables
WHERE name LIKE 'TBLWIPCONT_EQUIPMENT%' OR name LIKE '%EQUIPMENT%BAK%' OR name LIKE '%HISTORY%'
   OR name LIKE 'TBLWIPLOTLOG%'
ORDER BY name;