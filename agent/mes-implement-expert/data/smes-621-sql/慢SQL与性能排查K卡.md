# sMES 慢 SQL 与性能排查 K 卡（鼎捷设备产量统计 SQL 模式）

> **来源厂区**：重庆 sMES（独立实例 `HWCQ-SMESDB` / 172.16.64.11，库名 `sMES_Home_Prod` 系复制实施沿用，**非总部共库**）
> **模式通用性**：本卡记录的「设备产量统计 SQL 无时间范围过滤、每分钟全表扫 shucailog」是**鼎捷标准客开 SQL 模式**，`shucailog`/`shucaibasis` 为数采二次开发表，各上数采的厂区均可能存在同类慢查询。**具体数值为重庆实测，其他厂区需自行连库核实。**
> **建立日期**：2026-11-09
> **来源**：`delivery/projects/hw-spring-mes/input/c_q_mes/raw/2026-11-09_鼎捷MES查询性能异常排查报告_V1.0.docx`

---

## K-1 — 设备产量统计 SQL 高频慢查询

- **表**：`shucailog`（数采历史日志，约 **1.22 亿条**）+ `shucaibasis`
- **性能指标**（2026-11-09 实测）：
  - 平均执行耗时：**49.16 秒**
  - 累计 CPU 时间：**104.71 秒**（并行计算）
  - 平均逻辑读取：**701,657 页 ≈ 5.35 GiB**
  - 执行频率：**约每分钟一次**
  - 最大耗时：**57.63 秒**
- **SQL 逻辑**：
  ```sql
  WITH RankedData AS (
    SELECT a.time, a.TagName, a.pv,
           b.Description, b.equipmentno,
           ROW_NUMBER() OVER (
             PARTITION BY b.Description, b.equipmentno
             ORDER BY a.time DESC
           ) AS row_num
    FROM shucailog a
    LEFT JOIN shucaibasis b ON a.TagName = b.TagName
    WHERE b.Description LIKE '%产量%'
  )
  SELECT CONVERT(VARCHAR(10), time, 111) + ' ' +
         RIGHT('0' + CONVERT(VARCHAR(2), DATEPART(HOUR, time)), 2) + ':00'
         AS formatted_time,
         TagName, pv, Description, equipmentno
  FROM RankedData
  WHERE row_num = 1
  ORDER BY equipmentno;
  ```
- **根因**：无时间范围过滤 → 每次全量扫描 1.22 亿条；ROW_NUMBER() 分区排序在大数据量下 CPU/内存开销大
- **优化方向**：
  1. 增加时间范围过滤（如最近 24 小时）
  2. 新建「最新值表」或缓存机制，避免重复处理历史数据
  3. 审查 shucailog / shucaibasis 索引配置
  4. 保留业务正确性，不能仅缩短时间范围造成有效数据遗漏

---

## K-2 — 事务日志 I/O 延迟异常

- **指标**：
  - 最近 30 秒均值：**147.53 ms**
  - 历史平均值：**773.17 ms**
- **关联现象**：WRITELOG 等待、事务提交等待
- **排查方向**：
  1. DBA 检查 Windows 磁盘写入延迟
  2. 检查虚拟化/存储阵列配置
  3. 排查备份/安全软件 I/O 干扰
  4. 核实事务提交行为

---

## K-3 — ModelQuery 接口性能影响诊断

- **症状**：产品基础资料接口 ModelQuery（PD110）响应 **12-22 秒**
- **已确认**：DBeaver 直接查询 `dbo.TBLPRDPRODUCTBASIS` 响应快（几十毫秒）
- **诊断**：高频慢 SQL 占用数据库 CPU/内存资源，**具备影响其他查询的条件**；但**尚未证明直接因果**
- **验证方法**：相同产品编号/分页条件下，对比慢 SQL 执行期间与不执行期间的 ModelQuery 响应时间

---

## K-4 — 数据库文件配置

| 项目 | MDF 数据文件 | LDF 事务日志 |
|------|-------------|-------------|
| 大小 | 约 51.25 GiB | 约 16.78 GiB |
| 自动增长 | 1 MB | 10% |
| 所在磁盘 | D: | D: |
| 剩余空间 | 约 3,063.64 GB | — |
| 日志内部空间使用率 | — | 仅 0.36% |

> ⚠️ MDF/LDF 自动增长配置（1 MB / 10%）应单独评估

---

## 整改验收基准

| 指标 | 优化前 | 优化后 |
|------|--------|--------|
| 产量统计 SQL 平均耗时 | 49.16 秒 | 待实测 |
| 平均 CPU 时间 | 104.71 秒 | 待实测 |
| 平均逻辑读取 | 701,657 页 | 待实测 |
| SQL 触发频率 | 约 1 次/分钟 | 待确认 |
| ModelQuery 接口耗时 | 12-22 秒 | 待实测 |
| 产量统计结果准确性 | 原业务结果 | **必须保持一致** |

> 验收应同时验证执行效率、业务结果准确性及并发情况下的系统表现，不能仅以 SQL 执行成功作为依据。

---

*来源：`input/c_q_mes/raw/2026-11-09_鼎捷MES查询性能异常排查报告_V1.0.docx`*