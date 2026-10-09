/*查询MES中工单物料信息*/

SELECT * FROM
tbloemomateriallist
WHERE MONO = 'MO1012609300078'

/*删除工单用料清单中的工单记录*/

DELETE FROM tbloemomateriallist
WHERE MONO = 'MO1012609300078';