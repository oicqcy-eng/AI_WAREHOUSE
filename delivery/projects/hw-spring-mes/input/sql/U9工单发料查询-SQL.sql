/*输入物料条码查询对应物料工单*/
select
    q.doc_type_no,
    q.doc_no,
    convert(varchar(19), q.create_date, 120) as create_date,
    q.biz_status,
    q.header_remark,
    q.applicant_no,
    q.workstation_no,
    q.seq,
    q.wo_no,
    q.item_no,
    q.qpa_molecular,
    q.qpa_denominator,
    isnull(pl.std_qty, q.std_qty) as std_qty,
    q.qty,
    case
        when ltrim(rtrim(q.unit_no)) = N'公斤' then 'W013'
        when ltrim(rtrim(q.unit_no)) = N'公斤(5位)' then 'W016'
        else q.unit_no
    end as unit_no,
    q.item_type,
    convert(varchar(19), q.input_datetime, 120) as input_datetime,
    q.warehouse_no,
    q.location_no,
    q.lot_no,
    convert(varchar(19), q.expiry_date, 120) as expiry_date,
    q.item_feature_no,
    q.detail_remark,
    q.positive_negative,
    q.replaced_item_no,
    q.replaced_qty,
    q.replaced_type,
    q.issue_to_type,
    q.sub_type,
    q.replaced_item_feature_no,
    q.op_no,
    q.sync_status
from dbo.ESB_IssueWoItem_Queue q
left join
(
    select
        aa.wo_no,
        aa.item_no,
        aa.replaced_item_no,
        aa.sub_type,
        aa.std_qty
    from
    (
        select
            A.ID,
            C.ID as woitemid,
            A.DocNo as wo_no,
            D.Code as item_no,
            D.Name as item_name,
            round(STDReqQty / A.ProductQty, 8) as std_qty,
            STDReqQty as qty,
            E.Code as unit_no,
            WasteRate as shrinkage_rate,
            B1.Version as item_version,
            D.Code as replaced_item_no,
            round(STDReqQty / A.ProductQty, 8) as replaced_qty,
            0 as sub_type
        from MO_MO A
        left join MO_MOPickList C
            on A.ID = C.MO
        left join CBO_ItemMaster D
            on C.ItemMaster = D.ID
        inner join Base_UOM E
            on C.IssueUOM = E.ID
        left join CBO_ItemMasterVersion B1
            on C.ItemVersion = B1.ID
        where IsSubstitute = 0

        union all

        select
            A.ID,
            C.ID as woitemid,
            A.DocNo as wo_no,
            D.Code as item_no,
            D.Name as item_name,
            round(STDReqQty / A.ProductQty, 8) as std_qty,
            STDReqQty as qty,
            E.Code as unit_no,
            WasteRate as shrinkage_rate,
            B1.Version as item_version,
            B.Code as replaced_item_no,
            round(STDReqQty / A.ProductQty, 8) as replaced_qty,
            0 as sub_type
        from MO_MO A
        left join MO_MOPickList C
            on A.ID = C.MO
        left join CBO_ItemMaster D
            on C.ItemMaster = D.ID
        left join CBO_ItemMaster B
            on C.SubstitutedItem = B.ID
        inner join Base_UOM E
            on C.IssueUOM = E.ID
        left join CBO_ItemMasterVersion B1
            on C.ItemVersion = B1.ID
        where IsSubstitute = 1
    ) aa
) pl
    on ltrim(rtrim(pl.wo_no)) = ltrim(rtrim(q.wo_no))
   and ltrim(rtrim(pl.item_no)) = ltrim(rtrim(q.item_no))
   WHERE doc_no = 'Y1012608250257'       --物料条码可替换

   /*输入工单编号查询发料记录*/

   select
    q.doc_type_no,
    q.doc_no,
    convert(varchar(19), q.create_date, 120) as create_date,
    q.biz_status,
    q.header_remark,
    q.applicant_no,
    q.workstation_no,
    q.seq,
    q.wo_no,
    q.item_no,
    q.qpa_molecular,
    q.qpa_denominator,
    isnull(pl.std_qty, q.std_qty) as std_qty,
    q.qty,
    case
        when ltrim(rtrim(q.unit_no)) = N'公斤' then 'W013'
        when ltrim(rtrim(q.unit_no)) = N'公斤(5位)' then 'W016'
        else q.unit_no
    end as unit_no,
    q.item_type,
    convert(varchar(19), q.input_datetime, 120) as input_datetime,
    q.warehouse_no,
    q.location_no,
    q.lot_no,
    convert(varchar(19), q.expiry_date, 120) as expiry_date,
    q.item_feature_no,
    q.detail_remark,
    q.positive_negative,
    q.replaced_item_no,
    q.replaced_qty,
    q.replaced_type,
    q.issue_to_type,
    q.sub_type,
    q.replaced_item_feature_no,
    q.op_no,
    q.sync_status
from dbo.ESB_IssueWoItem_Queue q
left join
(
    select
        aa.wo_no,
        aa.item_no,
        aa.replaced_item_no,
        aa.sub_type,
        aa.std_qty
    from
    (
        select
            A.ID,
            C.ID as woitemid,
            A.DocNo as wo_no,
            D.Code as item_no,
            D.Name as item_name,
            round(STDReqQty / A.ProductQty, 8) as std_qty,
            STDReqQty as qty,
            E.Code as unit_no,
            WasteRate as shrinkage_rate,
            B1.Version as item_version,
            D.Code as replaced_item_no,
            round(STDReqQty / A.ProductQty, 8) as replaced_qty,
            0 as sub_type
        from MO_MO A
        left join MO_MOPickList C
            on A.ID = C.MO
        left join CBO_ItemMaster D
            on C.ItemMaster = D.ID
        inner join Base_UOM E
            on C.IssueUOM = E.ID
        left join CBO_ItemMasterVersion B1
            on C.ItemVersion = B1.ID
        where IsSubstitute = 0

        union all

        select
            A.ID,
            C.ID as woitemid,
            A.DocNo as wo_no,
            D.Code as item_no,
            D.Name as item_name,
            round(STDReqQty / A.ProductQty, 8) as std_qty,
            STDReqQty as qty,
            E.Code as unit_no,
            WasteRate as shrinkage_rate,
            B1.Version as item_version,
            B.Code as replaced_item_no,
            round(STDReqQty / A.ProductQty, 8) as replaced_qty,
            0 as sub_type
        from MO_MO A
        left join MO_MOPickList C
            on A.ID = C.MO
        left join CBO_ItemMaster D
            on C.ItemMaster = D.ID
        left join CBO_ItemMaster B
            on C.SubstitutedItem = B.ID
        inner join Base_UOM E
            on C.IssueUOM = E.ID
        left join CBO_ItemMasterVersion B1
            on C.ItemVersion = B1.ID
        where IsSubstitute = 1
    ) aa
) pl
    on ltrim(rtrim(pl.wo_no)) = ltrim(rtrim(q.wo_no))
   and ltrim(rtrim(pl.item_no)) = ltrim(rtrim(q.item_no))
where ltrim(rtrim(q.wo_no)) = 'MO1012608240080'     -----条码号可替换