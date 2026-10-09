/*查询工单是否同步至ESB中，详细查询版*/

SELECT
    CASE A.DescFlexField_PrivateDescSeg5
        WHEN 'HW03_CL01' THEN 'CL01'
        WHEN 'HW03_CL02' THEN 'CL02'
        WHEN 'HW03_CL03' THEN 'CL03'
        WHEN 'HW03_CL04' THEN 'CL04'
        WHEN 'HW03_CL05' THEN 'CL05'
        ELSE A.DescFlexField_PrivateDescSeg5
    END AS 工艺路线,
    A.DescFlexField_PrivateDescSeg1 炉号,
    A.ProductLotNo,
    A.ID,
    A.DocNo wo_no,
    E.wo_state,
    E.create_code,
    E.create_message,
    E.esbmodifytime,
    B.Code item_no,
    B.Name item_name,
    B1.Version item_version,
    A.CreatedBy,
    A.CreatedOn,
    A.ModifiedBy,
    A.ModifiedOn,
    CASE WHEN A.MOSourceDocType = 2 THEN 0 ELSE 2 END wo_source,
    C.DocNo mother_wo_no,
    C.DocNo previous_wo_no,
    A.SrcDoc_SrcDocNo so_no,
    A.SrcDoc_SrcDocLineNo so_seq,
    A.OldStartDate plan_date_s,
    A.OldCompleteDate plan_date_e,
    (
        SELECT TOP 1 F.Code
        FROM HWAWAYU9CDB.dbo.MO_MOSourceDocRelation R
        INNER JOIN HWAWAYU9CDB.dbo.CBO_Customer F ON R.SrcCustomer = F.ID
        WHERE A.ID = R.MO
    ) customer_no,
    D.Code unit_no,
    A.ProductQty wo_qty,
    G.Code factory_no,
    I.Description remark,
    J.Code warehouse_no,
    L.Code storage_spaces_no,
    A.ProductLotNo plot_no,
    A.DescFlexField_PubDescSeg50
FROM HWAWAYU9CDB.dbo.esb_mes_wo_create E
OUTER APPLY (
    SELECT TOP 1 *
    FROM HWAWAYU9CDB.dbo.MO_MO
    WHERE ID = E.ID OR DocNo = E.wo_no
    ORDER BY CASE WHEN ID = E.ID THEN 0 ELSE 1 END
) A
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster B ON A.ItemMaster = B.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMasterVersion B1 ON A.ItemVersion = B1.ID
LEFT JOIN HWAWAYU9CDB.dbo.MO_MO C ON A.ParentMO = C.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_UOM D ON A.ProductUOM = D.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_Organization G ON A.Org = G.ID
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo H ON A.ID = H.MO
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo_Trl I ON H.ID = I.ID AND I.SysMLFlag = 'zh-CN'
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Wh J ON A.CompleteWh = J.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Bin L ON A.SCVBin = L.ID
WHERE E.wo_no = 'MO1012511260068';         ------工单号可替换




/*查询工单是否同步至ESB中，粗略查询版*/

SELECT *
FROM HWAWAYU9CDB.dbo.esb_mes_wo_create E
WHERE E. wo_no = 'MO1012511260068'

/*查询品号*/
SELECT
    CASE A.DescFlexField_PrivateDescSeg5
        WHEN 'HW03_CL01' THEN 'CL01'
        WHEN 'HW03_CL02' THEN 'CL02'
        WHEN 'HW03_CL03' THEN 'CL03'
        WHEN 'HW03_CL04' THEN 'CL04'
        WHEN 'HW03_CL05' THEN 'CL05'
        ELSE A.DescFlexField_PrivateDescSeg5
    END AS 工艺路线,
    A.DescFlexField_PrivateDescSeg1 炉号,
    A.ProductLotNo,
    A.ID,
    A.DocNo wo_no,
    E.wo_state,
    E.create_code,
    E.create_message,
    E.esbmodifytime,
    B.Code item_no,
    B.Name item_name,
    B1.Version item_version,
    A.CreatedBy,
    A.CreatedOn,
    A.ModifiedBy,
    A.ModifiedOn,
    CASE WHEN A.MOSourceDocType = 2 THEN 0 ELSE 2 END wo_source,
    C.DocNo mother_wo_no,
    C.DocNo previous_wo_no,
    A.SrcDoc_SrcDocNo so_no,
    A.SrcDoc_SrcDocLineNo so_seq,
    A.OldStartDate plan_date_s,
    A.OldCompleteDate plan_date_e,
    (
        SELECT TOP 1 F.Code
        FROM HWAWAYU9CDB.dbo.MO_MOSourceDocRelation R
        INNER JOIN HWAWAYU9CDB.dbo.CBO_Customer F ON R.SrcCustomer = F.ID
        WHERE A.ID = R.MO
    ) customer_no,
    D.Code unit_no,
    A.ProductQty wo_qty,
    G.Code factory_no,
    I.Description remark,
    J.Code warehouse_no,
    L.Code storage_spaces_no,
    A.ProductLotNo plot_no,
    A.DescFlexField_PubDescSeg50
FROM HWAWAYU9CDB.dbo.esb_mes_wo_create E
OUTER APPLY (
    SELECT TOP 1 *
    FROM HWAWAYU9CDB.dbo.MO_MO
    WHERE ID = E.ID OR DocNo = E.wo_no
    ORDER BY CASE WHEN ID = E.ID THEN 0 ELSE 1 END
) A
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster B ON A.ItemMaster = B.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMasterVersion B1 ON A.ItemVersion = B1.ID
LEFT JOIN HWAWAYU9CDB.dbo.MO_MO C ON A.ParentMO = C.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_UOM D ON A.ProductUOM = D.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_Organization G ON A.Org = G.ID
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo H ON A.ID = H.MO
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo_Trl I ON H.ID = I.ID AND I.SysMLFlag = 'zh-CN'
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Wh J ON A.CompleteWh = J.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Bin L ON A.SCVBin = L.ID
WHERE B.Code = '21106-000633';     -----产品编号可替换


/*工单信息查询＋转换条件筛选查询，逐步增加筛选条件，确定是哪一条件使工单无法同步*/
SELECT
    CASE A.DescFlexField_PrivateDescSeg5
        WHEN 'HW03_CL01' THEN 'CL01'
        WHEN 'HW03_CL02' THEN 'CL02'
        WHEN 'HW03_CL03' THEN 'CL03'
        WHEN 'HW03_CL04' THEN 'CL04'
        WHEN 'HW03_CL05' THEN 'CL05'
        ELSE A.DescFlexField_PrivateDescSeg5
    END AS 工艺路线,
    A.DescFlexField_PrivateDescSeg1 炉号,
    A.ProductLotNo,
    A.ID,
    A.DocNo wo_no,
    E.wo_state,
    E.create_code,
    E.create_message,
    E.esbmodifytime,
    B.Code item_no,
    B.Name item_name,
    B1.Version item_version,
    A.CreatedBy,
    A.CreatedOn,
    A.ModifiedBy,
    A.ModifiedOn,
    CASE WHEN A.MOSourceDocType = 2 THEN 0 ELSE 2 END wo_source,
    C.DocNo mother_wo_no,
    C.DocNo previous_wo_no,
    A.SrcDoc_SrcDocNo so_no,
    A.SrcDoc_SrcDocLineNo so_seq,
    A.OldStartDate plan_date_s,
    A.OldCompleteDate plan_date_e,
    (
        SELECT TOP 1 F.Code
        FROM HWAWAYU9CDB.dbo.MO_MOSourceDocRelation R
        INNER JOIN HWAWAYU9CDB.dbo.CBO_Customer F ON R.SrcCustomer = F.ID
        WHERE A.ID = R.MO
    ) customer_no,
    D.Code unit_no,
    A.ProductQty wo_qty,
    G.Code factory_no,
    I.Description remark,
    J.Code warehouse_no,
    L.Code storage_spaces_no,
    A.ProductLotNo plot_no,
    A.DescFlexField_PubDescSeg50
FROM HWAWAYU9CDB.dbo.esb_mes_wo_create E
OUTER APPLY (
    SELECT TOP 1 *
    FROM HWAWAYU9CDB.dbo.MO_MO
    WHERE ID = E.ID OR DocNo = E.wo_no
    ORDER BY CASE WHEN ID = E.ID THEN 0 ELSE 1 END
) A
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster B ON A.ItemMaster = B.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMasterVersion B1 ON A.ItemVersion = B1.ID
LEFT JOIN HWAWAYU9CDB.dbo.MO_MO C ON A.ParentMO = C.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_UOM D ON A.ProductUOM = D.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_Organization G ON A.Org = G.ID
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo H ON A.ID = H.MO
LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo_Trl I ON H.ID = I.ID AND I.SysMLFlag = 'zh-CN'
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Wh J ON A.CompleteWh = J.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Bin L ON A.SCVBin = L.ID
WHERE E.wo_no = 'MO1012511260068'                       -- 只查这一个工单（工单号可替换，其余不可替换）；若要查全部可删此行
  AND (G.Code = '101' OR G.Code = '102')                -- 工厂 101 / 102
  AND (A.MOdoctype = '1002411050370566'
       OR A.MOdoctype = '1002411050590126')             -- 指定 MO 单据类型
  AND A.DocState IN ('1', '2')                          -- 单据状态
  AND E.create_code IS NULL                             -- create_code 为空
  AND A.CreatedOn >= DATEADD(DAY, -30, GETDATE())       -- 近 30 天创建
  AND NOT EXISTS (                                      -- 尚未在 tbloemobasis 中存在
        SELECT 1
        FROM MES.sMES_Home_Prod.dbo.tbloemobasis
        WHERE MONO = E.wo_no
  );

  /*----------------查询U9工单状态-----------------*/
SELECT
    A.DocNo        AS wo_no,
    A.DocState     AS doc_state,        -- MO_MO.DocState
    A.MOdoctype,
    E.wo_state,                         -- esb_mes_wo_create.wo_state
    E.create_code,
    E.create_message,
    E.esbmodifytime,
    A.CreatedOn,
    A.ModifiedOn
FROM HWAWAYU9CDB.dbo.esb_mes_wo_create E
OUTER APPLY (
    SELECT TOP 1 *
    FROM HWAWAYU9CDB.dbo.MO_MO
    WHERE ID = E.ID OR DocNo = E.wo_no
    ORDER BY CASE WHEN ID = E.ID THEN 0 ELSE 1 END
) A
WHERE E.wo_no = 'MO1012609290065';    --工单号可替换