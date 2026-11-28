-- E / L 表主键与索引（回答"LOGGROUPSERIAL 是否主键"）
SELECT t.name AS 表名, i.name AS 索引名, i.type_desc AS 类型, i.is_primary_key AS 是否主键,
       c.name AS 字段名, ic.key_ordinal AS 序号
FROM sys.tables t
JOIN sys.indexes i ON i.object_id = t.object_id
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
WHERE t.name IN ('TBLWIPCONT_EQUIPMENT','TBLWIPLOTLOG_REPORT')
ORDER BY t.name, i.is_primary_key DESC, i.name, ic.key_ordinal;