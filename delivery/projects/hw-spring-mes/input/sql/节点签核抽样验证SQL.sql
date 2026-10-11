-- ============================================================
-- 节点签核抽样验证 SQL（只读）
-- 日期: 2026-10-10
-- 目的: 验证"未签核节点(ISSUESTATE=0)"与"打印失败"的因果关系
-- 服务器: home (192.168.200.18 / sMES_Home_Prod，只读账号)
-- 关联方案: ops-knowledge/2026-10-10_节点签核抽样验证方案.md
-- 用法: node agent/mes-implement-expert/tools/query-mes.js \
--         delivery/projects/hw-spring-mes/input/sql/节点签核抽样验证SQL.sql \
--         --profile home --show N
-- ============================================================

-- Q0: 三张表结构摸底（确认字段名，修正原方案中猜测的字段）
SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME IN ('TBLPRSNODEBASISRUNCARD','TBLPRDPRODUCTPROCESS','TBLPRDPRODUCTBASIS','TBLWIPPRINTLOG')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- Q1: 未签核基线复核
SELECT COUNT(*) AS unsigned_nodes, COUNT(DISTINCT PROCESSNO) AS processes
FROM TBLPRSNODEBASISRUNCARD
WHERE ISSUESTATE = 0;

-- Q2: 抽样 10 个含未签核节点的产品（按创建日期倒序，取最新产品）
SELECT TOP 10
    p.PRODUCTNO,
    pr.PROCESSNO,
    (SELECT COUNT(*) FROM TBLPRSNODEBASISRUNCARD n
      WHERE n.PROCESSNO = pr.PROCESSNO AND n.ISSUESTATE = 0) AS unsigned_nodes,
    (SELECT COUNT(*) FROM TBLPRSNODEBASISRUNCARD n
      WHERE n.PROCESSNO = pr.PROCESSNO AND n.ISSUESTATE = 2) AS signed_nodes
FROM TBLPRDPRODUCTBASIS p
JOIN TBLPRDPRODUCTPROCESS pr ON p.PRODUCTNO = pr.PRODUCTNO
WHERE EXISTS (
    SELECT 1 FROM TBLPRSNODEBASISRUNCARD n
    WHERE n.PROCESSNO = pr.PROCESSNO AND n.ISSUESTATE = 0
);

-- Q3: 对照案例：工序节点全部已签核（无 ISSUESTATE=0）的产品，随机 10 个
SELECT TOP 10
    p.PRODUCTNO,
    pr.PROCESSNO
FROM TBLPRDPRODUCTBASIS p
JOIN TBLPRDPRODUCTPROCESS pr ON p.PRODUCTNO = pr.PRODUCTNO
WHERE NOT EXISTS (
    SELECT 1 FROM TBLPRSNODEBASISRUNCARD n
    WHERE n.PROCESSNO = pr.PROCESSNO AND n.ISSUESTATE = 0
)
AND EXISTS (
    SELECT 1 FROM TBLPRSNODEBASISRUNCARD n
    WHERE n.PROCESSNO = pr.PROCESSNO
)
ORDER BY NEWID();
