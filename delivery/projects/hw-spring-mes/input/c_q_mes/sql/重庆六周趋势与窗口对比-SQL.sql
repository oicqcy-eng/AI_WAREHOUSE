/* 重庆 sMES 六周趋势 + 前三周/近三周比对 —— 可重跑取数模板（2026-12-01 定稿）
 * 库：重庆独立 sMES（172.16.64.11/sMES_Home_Prod，独立服务器）
 * 用法：node agent/mes-implement-expert/tools/query-mes.js 本文件 --profile cq --show 1|2|3|4
 * 窗口：完整 6 个 ISO 周 2026-10-19 ~ 11-29（11-30 起当周残缺，不入趋势）
 *       改窗口只改两处日期边界，全模板自洽
 *
 * ── 口径说明（务必先读，否则数字会被读错）──────────────────────────
 * [登录人数] sMES 自带的上岗登记表在本库**未启用**——
 *   TBLUSROPERATORLOGINLOG / LOGINSTATE / LOGINEXCEP 三表均 0 行；
 *   TBLWIPOPERATORLOG 有 1210 行但 REALWORKTIME/WORKTIME 全为 0（登记了不上工时）。
 *   → 故用「登录时必然触发的系统服务」作代理口径：权限拉取 / 登录信息清理 / 菜单加载，
 *     三者合并去重 USERID。三服务各自去重账号数分别为
 *     权限拉取 26/22/22/17/17/16、登录清理 21/20/20/15/15/12、菜单加载 25/23/24/18/18/19
 *     （W43→W48），走势同向可互为印证；合并去重后为 28/24/26/20/19/19。
 *     本库启用账号基数 110（TBLUSRUSERBASIS ISSUESTATE=2 / 全量 531）。
 * [报工批次] TBLWIPLOTLOG_REPORT 去重 LOTNO —— 用「批次」而非「笔数」，
 *   因笔数受报工点拆分影响（见查询④），批次口径更稳。
 * [完工批次] 批次到达「包装」类报工点（OPNAME LIKE '%包装%'，本库共 4 个点位）。
 *   ⚠ 不可用「各工序 GOODQTY 直接加总」当产量 —— 同一批经 N 道工序会重复计入
 *     （实测 W48：工序加总 100212 vs 包装端 0）。
 *   ⚠ 也不可用「时间序末道工序」当完工 —— 实测多数批次停在路线中途。
 * [未挂设备占比] 报工流水未关联到 TBLWIPCONT_EQUIPMENT 的比例，用于解释笔数降幅。
 */

/*① 六周趋势：登录人数 / 报工批次 / 完工批次 */
SELECT DATEPART(ISO_WEEK, L.STARTTIME)                                        AS 周,
       CONVERT(CHAR(10),MIN(L.STARTTIME),23)                                  AS 起,
       CONVERT(CHAR(10),MAX(L.STARTTIME),23)                                  AS 止,
       COUNT(DISTINCT L.LOTNO)                                                AS 报工批次数,
       COUNT(DISTINCT CASE WHEN B.OPNAME LIKE '%包装%' THEN L.LOTNO END)      AS 完工到包装批次数,
       ISNULL(SUM(L.GOODQTY),0)                                               AS 各工序产出加总_NOT产量,
       COUNT(DISTINCT L.OPNO)                                                 AS 活跃工序数,
       COUNT(DISTINCT L.MONO)                                                 AS 涉及工单数,
       (SELECT COUNT(DISTINCT S.USERID) FROM TBLSYSEVENTLOG S
         WHERE DATEPART(ISO_WEEK,S.RECORDDATE)=DATEPART(ISO_WEEK,L.STARTTIME)
           AND S.SERVICENAME IN ('ServicesSTD.Module_SYS.user_permissions_info_get_json',
                                 'ServicesSTD.Module_SYS.clear_login_info_json','MenuGet')) AS 登录人数
FROM TBLWIPLOTLOG_REPORT L
LEFT JOIN TBLOPBASIS B ON L.OPNO = B.OPNO
WHERE L.STARTTIME >= '2026-10-19' AND L.STARTTIME < '2026-11-30'
GROUP BY DATEPART(ISO_WEEK, L.STARTTIME)
ORDER BY 周;

/*② 前三周 vs 近三周 窗口对照 */
SELECT CASE WHEN L.STARTTIME < '2026-11-09' THEN '前三周 10-19~11-08' ELSE '近三周 11-09~11-29' END AS 窗口,
       COUNT(DISTINCT L.LOTNO)                                           AS 报工批次数,
       COUNT(DISTINCT CASE WHEN B.OPNAME LIKE '%包装%' THEN L.LOTNO END)  AS 完工到包装批次数,
       COUNT(DISTINCT L.MONO)                                            AS 涉及工单数,
       COUNT(DISTINCT L.OPNO)                                            AS 活跃工序数,
       CAST(100.0*COUNT(DISTINCT CASE WHEN B.OPNAME LIKE '%包装%' THEN L.LOTNO END)
            /NULLIF(COUNT(DISTINCT L.LOTNO),0) AS DECIMAL(5,1))          AS 完工率百分比
FROM TBLWIPLOTLOG_REPORT L
LEFT JOIN TBLOPBASIS B ON L.OPNO = B.OPNO
WHERE L.STARTTIME >= '2026-10-19' AND L.STARTTIME < '2026-11-30'
GROUP BY CASE WHEN L.STARTTIME < '2026-11-09' THEN '前三周 10-19~11-08' ELSE '近三周 11-09~11-29' END;

/*③ 完工端断链定位：4 个包装报工点的末次报工日（逐点位，防 JOIN 假象） */
SELECT L.OPNO AS 包装点位, B.OPNAME AS 点位名, COUNT(*) AS 笔数,
       CONVERT(CHAR(10),MIN(L.STARTTIME),23) AS 首次,
       CONVERT(CHAR(10),MAX(L.STARTTIME),23) AS 末次
FROM TBLWIPLOTLOG_REPORT L
JOIN TBLOPBASIS B ON L.OPNO = B.OPNO
WHERE L.OPNO IN ('OP-CQSPR-LJ-FZBZ-H','OP-CQSPR-RJ-FZBZ-H','OP-CQSTB-KX-BZ-H','OP-CQSTB-SX-BZ-H')
GROUP BY L.OPNO, B.OPNAME ORDER BY 末次 DESC;

/*④ 笔数降幅的成因：报工点 14→24 拆分过渡（旧合并点位归零 / 新拆出点位未挂设备） */
SELECT L.OPNO AS 工序码, B.OPNAME AS 工序名, CONVERT(CHAR(10),B.CreateDate,23) AS 点位建立日,
       SUM(CASE WHEN L.STARTTIME < '2026-11-09' THEN 1 ELSE 0 END) AS 前三周笔数,
       SUM(CASE WHEN L.STARTTIME >= '2026-11-09' THEN 1 ELSE 0 END) AS 近三周笔数,
       SUM(CASE WHEN L.STARTTIME >= '2026-11-09' AND E.LOGGROUPSERIAL IS NULL THEN 1 ELSE 0 END) AS 近三周未挂设备笔数
FROM TBLWIPLOTLOG_REPORT L
JOIN TBLOPBASIS B ON L.OPNO = B.OPNO
LEFT JOIN (SELECT DISTINCT LOGGROUPSERIAL FROM TBLWIPCONT_EQUIPMENT) E ON L.LOGGROUPSERIAL = E.LOGGROUPSERIAL
WHERE L.STARTTIME >= '2026-10-19' AND L.STARTTIME < '2026-11-30'
GROUP BY L.OPNO, B.OPNAME, B.CreateDate
HAVING SUM(CASE WHEN L.STARTTIME < '2026-11-09' THEN 1 ELSE 0 END) >= 30
ORDER BY 前三周笔数 DESC;
