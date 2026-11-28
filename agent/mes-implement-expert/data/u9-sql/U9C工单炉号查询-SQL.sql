-- =============================================
-- U9C 工单炉号查询（ESB同步链路）
-- 用途：排查标签上「炉号」位置空白
-- 关联MES：sMES标签打印时透传显示，MES侧不维护此字段
-- 来源：esb_mes_wo_create ESB同步队列 + MO_MO主表
-- =============================================

SELECT
    -- 工艺路线（仅 HW03 仓库映射为短码）
    CASE
        WHEN J.Code = '1011103' THEN
            CASE A.DescFlexField_PrivateDescSeg5
                WHEN 'HW03_CL01' THEN 'CL01'
                WHEN 'HW03_CL02' THEN 'CL02'
                WHEN 'HW03_CL03' THEN 'CL03'
                WHEN 'HW03_CL04' THEN 'CL04'
                WHEN 'HW03_CL05' THEN 'CL05'
                ELSE A.DescFlexField_PrivateDescSeg5
            END
        ELSE ''
    END AS 工艺路线,

    -- ★ 炉号来源
    A.DescFlexField_PrivateDescSeg1 AS 炉号,

    A.ProductLotNo AS 批次号,
    A.ID AS mo_id,
    A.DocNo AS wo_no,
    E.wo_state AS ES同步状态,
    E.create_code AS ES创建编码,
    E.create_message AS ES创建消息,
    E.esbmodifytime AS ES修改时间,

    B.Code AS item_no,
    B.Name AS item_name,
    B1.Version AS item_version,

    CASE
        WHEN A.MOSourceDocType = 2 THEN 0
        ELSE 2
    END AS wo_source,

    C.DocNo AS mother_wo_no,
    C.DocNo AS previous_wo_no,
    A.SrcDoc_SrcDocNo AS so_no,
    A.SrcDoc_SrcDocLineNo AS so_seq,
    A.OldStartDate AS plan_date_s,
    A.OldCompleteDate AS plan_date_e,
    B.DescFlexField_PrivateDescSeg13 AS customer_no,

    D.Code AS unit_no,
    A.ProductQty AS wo_qty,
    G.Code AS factory_no,
    I.Description AS remark,
    J.Code AS warehouse_no,
    L.Code AS storage_spaces_no,
    A.DescFlexField_PubDescSeg50

FROM HWAWAYU9CDB.dbo.esb_mes_wo_create E

OUTER APPLY (
    SELECT TOP 1 *
    FROM HWAWAYU9CDB.dbo.MO_MO
    WHERE ID = E.ID OR DocNo = E.wo_no
    ORDER BY
        CASE
            WHEN ID = E.ID THEN 0
            ELSE 1
        END
) A

LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster B
    ON A.ItemMaster = B.ID

LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMasterVersion B1
    ON A.ItemVersion = B1.ID

LEFT JOIN HWAWAYU9CDB.dbo.MO_MO C
    ON A.ParentMO = C.ID

LEFT JOIN HWAWAYU9CDB.dbo.Base_UOM D
    ON A.ProductUOM = D.ID

LEFT JOIN HWAWAYU9CDB.dbo.Base_Organization G
    ON A.Org = G.ID

LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo H
    ON A.ID = H.MO

LEFT JOIN HWAWAYU9CDB.dbo.MO_MOMemo_Trl I
    ON H.ID = I.ID AND I.SysMLFlag = 'zh-CN'

LEFT JOIN HWAWAYU9CDB.dbo.CBO_Wh J
    ON A.CompleteWh = J.ID

LEFT JOIN HWAWAYU9CDB.dbo.CBO_Bin L
    ON A.SCVBin = L.ID

-- 示例过滤条件（按需启用）：
-- WHERE A.DocNo = 'WO2026xxxxxxxx'
--   AND A.DescFlexField_PrivateDescSeg1 IS NULL  -- 专门查炉号为空的工单
