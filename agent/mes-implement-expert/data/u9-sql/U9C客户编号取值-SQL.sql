-- U9C 客户编号取值 SQL（2026-10-16 连库实测确认版）
-- 用途：按工单/料品查正确的客户编码与客户名称
-- 连接：--profile u9c（192.168.200.16/HWAWAYU9CDB）
--
-- ⚠️ 口径纠正：真正记录「料品 ↔ 客户」绑定关系的是 CBO_ItemMaster，
--    不是 MO_MOSourceDocRelation。旧口径（SrcCustomer → CBO_Customer.ID）
--    已验证与实际 U9 页面不一致，一律废弃。

-- ============================================================
-- 视角 1：按工单号查客户（推荐，一步到位）
-- ============================================================
SELECT
    A.DocNo AS wo_no,
    A.ID AS wo_id,
    M.Code AS ItemCode,
    M.DescFlexField_PrivateDescSeg13 AS CustomerCode,
    M.DescFlexField_PrivateDescSeg2 AS CustomerName
FROM HWAWAYU9CDB.dbo.MO_MO A
JOIN HWAWAYU9CDB.dbo.MO_MOPickList P
    ON P.MO = A.ID
JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster M
    ON M.ID = P.ItemMaster
WHERE A.DocNo = 'MO1012609280117'
ORDER BY M.Code;

-- ============================================================
-- 视角 2：按料品号直接查客户（最简单，料品即绑定关系源头）
-- ============================================================
SELECT
    Code AS ItemCode,
    Org AS OrgID,
    DescFlexField_PrivateDescSeg13 AS CustomerCode,
    DescFlexField_PrivateDescSeg2 AS CustomerName,
    SysVersion,
    CONVERT(varchar(23), ModifiedOn, 121) AS ModifiedOn
FROM HWAWAYU9CDB.dbo.CBO_ItemMaster
WHERE Code = N'61102.000032'
ORDER BY Org, ID;

-- ============================================================
-- 视角 3：新旧口径对比（诊断用，验证绑定是否一致）
-- ============================================================
SELECT
    M.Code AS ItemCode,
    M.DescFlexField_PrivateDescSeg13 AS NewCustomerCode,
    M.DescFlexField_PrivateDescSeg2 AS NewCustomerName,
    R.SrcCustomer AS OldSrcCustomer,
    F.Code AS OldCustomerNo
FROM HWAWAYU9CDB.dbo.CBO_ItemMaster M
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOPickList P ON M.ID = P.ItemMaster
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOSourceDocRelation R ON P.MO = R.MO
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Customer F ON R.SrcCustomer = F.ID
WHERE M.Code = N'11321-000034'
ORDER BY M.Code;

-- ============================================================
-- 视角 4：批量核查——查所有工单的客户绑定是否与旧口径一致
-- ============================================================
SELECT
    A.DocNo AS wo_no,
    M.Code AS ItemCode,
    M.DescFlexField_PrivateDescSeg13 AS NewCustomerCode,
    F.Code AS OldCustomerNo,
    CASE WHEN M.DescFlexField_PrivateDescSeg13 = F.Code THEN '一致' ELSE '不一致' END AS 比对结果
FROM HWAWAYU9CDB.dbo.MO_MO A
JOIN HWAWAYU9CDB.dbo.MO_MOPickList P ON P.MO = A.ID
JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster M ON M.ID = P.ItemMaster
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOSourceDocRelation R ON P.MO = R.MO
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Customer F ON R.SrcCustomer = F.ID
WHERE A.DocNo IN ('MO1012604160112','MO1012605250095','MO1012606080116',
                  'MO1012606290116','MO1012607160107','MO1012608060070',
                  'MO1012608240088','MO1012609040106')
ORDER BY A.DocNo, M.Code;