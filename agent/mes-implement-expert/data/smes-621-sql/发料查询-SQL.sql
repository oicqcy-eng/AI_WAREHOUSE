/*发料/扫码上料/进站核对 + 推送历史/三态分离 —— 工单材料领料排查五视角（通用模板，2026-08-16 v2 → 2026-12-09 v3）
 * 库: sMES 共库（192.168.200.18/sMES_Home_Prod，--profile home；重庆独立库 --profile cq 表同名）
 * 用法: node query-mes.js 本文件 --profile home -p mono=MO1012608050056
 *   mono=工单号（必填）。查厂区限定也可叠加设备前缀/产品等条件
 * 来源: 华纬用户提供（8-15 发料查询SQL-28.sql + 8-16 投喂 4 张截图）；表结构/口径 8-16 连库实测
 *       v3 的 ④⑤ 为 2026-12-09 连库实测沉淀，出处排障卡 026（2026-12-08 三厂小簧「工单用料状态…数量不足」）
 * 用途: 工单用料/发料/上料报错排查五视角（--show 1/2/3/4/5）——
 *   ① 发料核对（TBLOEMOMATERIALLIST）           → MES 侧需求/已领/缺口，「条码不存在MES」「数量不足」主查
 *   ② 扫码上料状态（TBLWIPEQPMATERIALSTATE）     → 上料动作/批次/数量对不上时查（已上料 vs 需求）
 *   ③ 报工进站核对（TBLWIPCONT_MATERIAL）        → 实际已进站消耗 vs 理论需求/已领，闭环判断
 *   ④ 清单推送历史（TBLOEMOMATERIALLIST_ERP）    → 用料清单被推了几次/值有没有变（必须按值去重，见 [④]）
 *   ⑤ 三态分离（CUS_ESBIssueV2Event 等）         → 已发料 / 已匹配 / 已上料，判定卡在哪一态
 *
 * ── 口径说明（务必先读）────────────────────────────────
 * [①] 表: TBLOEMOMATERIALLIST a（工单材料清单/发料核对主表） JOIN TBLOEMOBASIS b（工单主档）
 *   a.stdqty=标准用量(KG/PCS)   b.MOQTY=工单数量   a.REQUIREQTY=U9材料需求(含损耗)
 *   a.ORGMATERIALQTY=已领料数量(=0 即未领料/未同步)
 *   a.SUBSTITUTEMATERIALNO=替代料编号（⚠️ 不是原料条码，v3 已纠正旧别名：12-09 实测主表 13,779 行中 13,776 行
 *     该字段等于 MATERIALNO 本身，条码在 CUS_ESBIssueV2Event.Barcode（⑤）与 TBLWIPEQPMATERIALSTATE.InputMaterialNo（②））
 *   判读: REQUIREQTY>0 且 ORGMATERIALQTY=0 → U9 需求已到、领料动作未发生/未同步
 *   ⚠️ 主键=(MONO,MATERIALNO,OPNO,SUBSTITUTEMATERIALNO,PositionNo) → 同工单同料号可有多行，且数值可完全不同。
 *     12-09 实测 3 个工单存在此形态（例 MO1012603180078/11316-000019：一行 STDQTY1.23+REQUIREQTY378.84+已领0，
 *     另一行 STDQTY1872+REQUIREQTY1872+已领29848）→ 投影必须带 OPNO/PositionNo/SUBSTITUTEMATERIALNO，
 *     否则把不同行当重复数据、把需求/已领读错；汇总前先确认是不是同料号多行。
 *   ⚠️ 主表 0 行 ≠ 工单没同步：12-09 实测 11–12 月 915 个工单中 18 个主表 0 行但 ④ 镜像有行
 *     （含卡 026 的 MO1012611180090）→ 这类要走 ④ 确认「推过但主表被删/未落地」，别直接判同步失败
 *   ⚠️ 别用 TBLOEMOMATERIALINBASIS_ERP 查发料（另一链路表，会误导「0条=没同步」）
 * [②] 表: TBLWIPEQPMATERIALSTATE（设备物料状态，17列，两库均有）
 *   MONo=工单号   EquipmentNo=设备   OPNo=作业站（LOTCREATE=生产批开立/首站）
 *   InputMaterialNo=扫码原料条码   MaterialLotNo=原料批次   Seq=序号
 *   InputQty=已上料数量   Qty=需求/应上料数量   → (InputQty-Qty)≠0 即上料数量有差异
 *   ⚠️ 时间字段实测 CreateDate 多为 NULL，看时间线用 ReviseDate
 *   ⚠️ 一条原料批次按设备各一行（同批分配给多台设备），勿用 COUNT 当批次数
 * [③] 表: TBLWIPCONT_MATERIAL（报工消耗物料）
 *   ⚠️ LOTSERIAL=原料批次序列号（非生产批！）；生产批号在 LOGGROUPSERIAL 前缀
 *   LOGGROUPSERIAL LIKE (该工单生产批 BASELOTNO)+'%' → 按物料汇总 SUM(USEQTY)=实际进站消耗
 *   生产批: TBLWIPLOTBASIS.BASELOTNO = MONO+'-NNN'（工单→生产批可多批，取任一即可前缀过滤）
 *   进站消耗 vs ①的需求/已领 → 缺料已领但报工消耗为 0 / 消耗量低于需求 = 上料未执行或绑定异常
 * [④] 表: TBLOEMOMATERIALLIST_ERP（U9→MES 工单用料清单推送流水；2026-12-09 连库实测）
 *   ⚠️  HEAP 表、零索引（sys.indexes 仅 index_id=0），当前 639 万+ 行且持续增长 → 按 MONO 查=全表扫
 *     （实测单发 ~1.4s，可接受）；但严禁不带 MONO 条件做全库 GROUP BY/统计（实测 60s 超时）
 *   ⚠️ 追加式流水，重复推送为主：全库 639 万行按(工单+料号+单件用量+需求+替代料+作业站)去重后仅约 1.56 万组。
 *     极端例 MO1022611010001 = 526,518 行 → 只有 3 个料号、数值与 GUID 完全相同、11 月每天追加 1.2万~5万行。
 *     → 直接 ORDER BY ReceiveDate 会打回海量一模一样记录；把 COUNT(*) 当「重推次数/版本数」必然误判。
 *     判「有无版本变化」看本视角输出的组数（同料号几组值），「推送节奏」看 追加行数/推送批次次数。
 *   ⚠️ 本表两列没有信息量，勿据此下结论（12-09 全库实测）：
 *     ORGMATERIALQTY >0 的行 = 0（已领数量只能读 ① 主表）；SUBSTITUTEMATERIALNO=MATERIALNO 占比 = 100%（替代关系只能读 ①）
 *   ⚠️ 镜像不保存「替代关系」，而是把替代料当独立 MATERIALNO 行推过来
 *     （例 MO1012605270073：主表 11321-000042→替代 11318-000034，镜像只有 MATERIALNO=11318-000034 一行）
 *   ⚠️ 本表 MONO 列混有非工单键（U2…批次/C2…/S2…/TEST… 及至少 1 条脏数据）→ 统计口径先加 MONO LIKE 'MO%' 过滤
 *   ⚠️ 单件用量别跨表混用（12-09 实测，MO10126% 范围 7,766 个「工单+料号」组合）：镜像 STDQTY 与主表 STDQTY 相同的仅 3,191，
 *     而**等于主表 SUBSTITUTESTDQTY 的有 4,444**，另 131 两者都不等（疑为旧版本快照）。
 *     → 判"单件用量/理论领料"以 ① 主表 STDQTY / SUBSTITUTESTDQTY 为准；本视角的 STDQTY 只用于判断「推送值有没有变」。
 *     实例：MO1012611300060 主表 STDQTY=1.755 / SUBSTITUTESTDQTY=1.95，镜像 STDQTY=1.95。
 * [⑤] 三态必须分开读（2026-12-02 定口径，2026-12-09 复核）：已发料(U9C 领料单过账) ≠ 已匹配(条码绑定工单清单) ≠ 已上料
 *   CUS_ESBIssueV2Event = 发料条码匹配卡控真值表（17列，有 PK+IX_Match）：
 *     MatchState 实测取值 = 待匹配(2,117 行/337 工单) / 已匹配(762/135) / 已保留(140/123)
 *     MATERIALNO=清单期望料号，SUBSTITUTE_MATERIALNO=实发料号 → 两者不等即「发料料号≠BOM料号」模式（卡 023/024/026）
 *   CUS_ESBIssueBarcodeLink=条码落链表（有行=条码已绑定工单清单）；TBLOEMOMATERIALSTATE=工单物料状态/存量（有行=已上料）
 *   ⛔ 勿用 tblWIPBarCode 验证发料条码（不含原材料 Y 开头条码，卡 024 §5.4 已作废）
 *   判读: 待匹配+落链0行+物料状态0行 = 发了料但清单料号对不上，现场无法上料；已匹配+物料状态0行 = 匹配了但没上料
 * 判读闭环: ①需求>0 已领=0 → 未发料或料号不一致；④看清单推没推/值变没变；⑤看卡在发料/匹配/上料哪一态；②③看现场动作有无执行
 * 排障卡: delivery/projects/hw-spring-mes/ops-knowledge/（8-15 条码不存在 / 8-16 上料量核对 / 11-26、12-01 料号不一致 / 12-08 数量不足=026）
 */

/*① 发料核对 —— MES 主表：理论领料 / 需求 / 已领 / 缺口 / 可生产 PCS（v3 补主键维度列） */
SELECT a.stdqty                                  AS 标准用量KG每PCS
      ,b.MOQTY                                   AS 工单数量
      ,(b.MOQTY * a.stdqty)                      AS 理论领料用量
      ,a.REQUIREQTY                              AS U9材料需求数量
      ,a.REQUIREQTY_Used                         AS 倒扣料已使用量
      ,a.ORGMATERIALQTY                          AS 已领料数量
      ,(a.REQUIREQTY - a.ORGMATERIALQTY)         AS 缺料数量
      ,a.MATERIALNO                              AS 清单料号
      ,a.SUBSTITUTEMATERIALNO                    AS 替代料编号
      ,a.SUBSTITUTESTDQTY                        AS 替代料单件用量
      ,a.OPNO                                    AS 作业站
      ,a.PositionNo                              AS 工位
      ,a.SPECIFIED                               AS 指定用料0否1是
      ,a.PUTINPLACETYPE                          AS 投料点类别
      ,a.COUNTWAY                                AS 计量方法
      ,CASE WHEN a.stdqty = 0 THEN 0
            ELSE FLOOR(a.REQUIREQTY / a.stdqty)   END AS 理论需生产PCS
      ,CASE WHEN a.stdqty = 0 THEN 0
            ELSE FLOOR(a.ORGMATERIALQTY / a.stdqty) END AS 领料可生产PCS
      ,CASE WHEN a.stdqty = 0 THEN 0
            WHEN a.REQUIREQTY <= a.ORGMATERIALQTY THEN 0
            ELSE FLOOR((a.REQUIREQTY - a.ORGMATERIALQTY) / a.stdqty) END AS 缺料不可生产PCS
FROM TBLOEMOMATERIALLIST a
LEFT JOIN TBLOEMOBASIS b ON a.MONO = b.MONO
WHERE a.MONO = '{{mono}}'
ORDER BY a.MATERIALNO, a.OPNO;

/*② 扫码上料状态 —— TBLWIPEQPMATERIALSTATE：按设备看已上料 vs 需求/上料差异 */
SELECT MONo                                      AS 工单号
      ,EquipmentNo                                AS 设备
      ,InputMaterialNo                            AS 扫码原料
      ,MaterialLotNo                              AS 原料批次
      ,Seq                                        AS 序号
      ,OPNo                                       AS 作业站
      ,InputQty                                   AS 已上料数量
      ,Qty                                        AS 需求数量
      ,(InputQty - Qty)                           AS 上料差异
      ,ISNULL(ReviseDate,'')                      AS 最近时间
FROM TBLWIPEQPMATERIALSTATE
WHERE MONo = '{{mono}}'
ORDER BY EquipmentNo, Seq;

/*③ 报工进站核对 —— TBLWIPCONT_MATERIAL：实际进站消耗 vs U9 需求/已领 */
SELECT w.MATERIALNO                               AS 物料号
      ,COUNT(DISTINCT w.LOGGROUPSERIAL)           AS 报工组数
      ,SUM(w.USEQTY)                              AS 实际进站消耗量
      ,SUM(w.UNDISTRIBUTEQTY)                     AS 未分配量
      ,(SELECT TOP 1 a.REQUIREQTY
        FROM TBLOEMOMATERIALLIST a
        WHERE a.MONO = '{{mono}}' AND a.MATERIALNO = w.MATERIALNO) AS U9需求数量
      ,(SELECT TOP 1 a.ORGMATERIALQTY
        FROM TBLOEMOMATERIALLIST a
        WHERE a.MONO = '{{mono}}' AND a.MATERIALNO = w.MATERIALNO) AS 已领料数量
FROM TBLWIPCONT_MATERIAL w
WHERE w.LOGGROUPSERIAL LIKE
      (SELECT TOP 1 BASELOTNO FROM TBLWIPLOTBASIS WHERE MONO = '{{mono}}') + '%'
GROUP BY w.MATERIALNO
ORDER BY w.MATERIALNO;

/*④ 清单推送历史 —— TBLOEMOMATERIALLIST_ERP：按值去重看「推了几次 + 值有没有变」
 *   读法：同料号出现多组 = 清单值确实变过（BOM 用量/工单数量改过）；只 1 组但追加行数很大 = 反复重推同样的值，不是版本变化。
 *   ⚠️ 本视角不输出 ORGMATERIALQTY/SUBSTITUTEMATERIALNO 的判读——这两列在镜像表无信息量（见 [④] 口径） */
SELECT MATERIALNO                                 AS 料号
      ,STDQTY                                     AS 单件用量
      ,REQUIREQTY                                 AS 需求数
      ,OPNO                                       AS 作业站
      ,COUNT(*)                                   AS 追加行数
      ,COUNT(DISTINCT CONVERT(varchar(24), ReceiveDate, 121)) AS 推送批次次数
      ,MIN(ReceiveDate)                           AS 首次推送
      ,MAX(ReceiveDate)                           AS 末次推送
FROM TBLOEMOMATERIALLIST_ERP
WHERE MONO = '{{mono}}'
GROUP BY MATERIALNO, STDQTY, REQUIREQTY, OPNO
ORDER BY 料号, 首次推送;

/*⑤ 三态分离 + 料号交叉核对 —— 已发料 / 已匹配 / 已上料 各态有没有发生，两侧料号对不对得上
 *   ⚠️ 别用 e.MATERIALNO vs e.SUBSTITUTE_MATERIALNO 判「料号不一致」：12-09 在卡026工单实测两列都存实发料号
 *     （都是 11399-000319），照此判会输出「一致」，把本案完全掩盖。MES 侧期望只能从 ①/④ 取 → 本视角做两侧对照。
 *   注：条码落链行数 / 工单物料状态行数 / 设备上料行数 三列是「工单级」计数（不随料号拆分），同一工单多料号时会重复出现，
 *       只用来判「这一态有没有发生」，不要当该料号的专属数量。
 *   读法：发料侧「不在MES清单」 或 MES清单侧「无发料记录」 = 料号错配（卡 023/024/026 形态）；两侧互指 = 料号对得上，
 *         再看 条码落链行数(已匹配) 与 工单物料状态/设备上料行数(已上料) 判定卡在哪一态。
 *   双向验证（12-09）：卡026工单 → 清单侧 11314-000767「无发料记录」+ 发料侧 11399-000319「不在MES清单」；
 *                     正常工单 MO1012611300060 → 两侧同为 11313-000004 互指「有发料记录/在MES清单」。 */
SELECT '发料侧'                                   AS 侧
      ,e.MONO                                     AS 工单号
      ,e.MatchState                               AS 状态
      ,e.MATERIALNO                               AS 料号
      ,COUNT(*)                                   AS 发料条码数
      ,SUM(e.IssueQty)                            AS 发料数量合计
      ,CASE WHEN EXISTS(SELECT 1 FROM TBLOEMOMATERIALLIST a
                        WHERE a.MONO = e.MONO AND a.MATERIALNO = e.MATERIALNO)
              OR EXISTS(SELECT 1 FROM TBLOEMOMATERIALLIST_ERP x
                        WHERE x.MONO = e.MONO AND x.MATERIALNO = e.MATERIALNO)
            THEN '在MES清单' ELSE '不在MES清单'  END AS 是否在MES清单
      ,(SELECT COUNT(*) FROM CUS_ESBIssueBarcodeLink l
        WHERE l.MONO = e.MONO)                    AS 条码落链行数
      ,(SELECT COUNT(*) FROM TBLOEMOMATERIALSTATE s
        WHERE s.MONO = e.MONO)                    AS 工单物料状态行数
      ,(SELECT COUNT(*) FROM TBLWIPEQPMATERIALSTATE q
        WHERE q.MONo = e.MONO)                    AS 设备上料行数
FROM CUS_ESBIssueV2Event e
WHERE e.MONO = '{{mono}}'
GROUP BY e.MONO, e.MatchState, e.MATERIALNO
UNION ALL
SELECT 'MES清单侧'                                AS 侧
      ,m.MONO                                     AS 工单号
      ,'清单期望'                                 AS 状态
      ,m.MATERIALNO                               AS 料号
      ,0                                          AS 发料条码数
      ,NULL                                       AS 发料数量合计
      ,CASE WHEN EXISTS(SELECT 1 FROM CUS_ESBIssueV2Event e
                        WHERE e.MONO = m.MONO AND e.MATERIALNO = m.MATERIALNO)
            THEN '有发料记录' ELSE '无发料记录'  END AS 是否在MES清单
      ,(SELECT COUNT(*) FROM CUS_ESBIssueBarcodeLink l
        WHERE l.MONO = m.MONO)                    AS 条码落链行数
      ,(SELECT COUNT(*) FROM TBLOEMOMATERIALSTATE s
        WHERE s.MONO = m.MONO)                    AS 工单物料状态行数
      ,(SELECT COUNT(*) FROM TBLWIPEQPMATERIALSTATE q
        WHERE q.MONo = m.MONO)                    AS 设备上料行数
FROM (SELECT DISTINCT MONO, MATERIALNO
      FROM TBLOEMOMATERIALLIST_ERP WHERE MONO = '{{mono}}') m
ORDER BY 侧, 料号;
