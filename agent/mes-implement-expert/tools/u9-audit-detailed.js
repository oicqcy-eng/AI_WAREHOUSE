#!/usr/bin/env node
/**
 * U9C 采购请购与付款申请交叉审计工具
 *
 * 功能：
 * 1. 查询指定用户操作的采购请购和付款申请
 * 2. 交叉比对请购与付款的对应关系
 * 3. 特别标注有管理员修改痕迹的记录
 * 4. 导出详细审计报告
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const CONFIG_PATH = path.join(__dirname, '..', 'config', 'db.local.json');
const TARGET_USERS = ['admin', '郑少青', '黄顺吉'];
const OUTPUT_DIR = 'delivery/projects/hw-spring-mes/output';
const DATE = new Date().toISOString().slice(0, 10).replace(/-/g, '');

async function main() {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).profiles.u9c;
  } catch (e) {
    console.error('❌ 读取配置文件失败:', e.message);
    process.exit(1);
  }

  try {
    const pool = await sql.connect(config);
    console.log(`✅ 已连接 [${config.database}] ${config.server}`);

    // ===== 1. 查询采购请购 =====
    console.log('\n📊 查询采购请购记录...');
    const purchaseReq = await pool.request()
      .query(`
        SELECT
          ID, CreatedBy, ModifiedBy, CreatedOn, ModifiedOn,
          ISNULL(Supplier, '') as Supplier,
          ISNULL(PurchaseDepartment, '') as PurchaseDepartment,
          ISNULL(Buyer, '') as Buyer,
          CASE WHEN CreatedBy != ModifiedBy THEN 1 ELSE 0 END as HasModification
        FROM CBO_PurchaseInfo
        WHERE CreatedBy IN ('${TARGET_USERS.join("', '")}')
           OR ModifiedBy IN ('${TARGET_USERS.join("', '")}')
        ORDER BY ModifiedOn DESC
      `);
    console.log(`   ✅ 采购请购: ${purchaseReq.recordset.length} 条`);

    // ===== 2. 查询付款申请 =====
    console.log('\n📊 查询付款申请记录...');
    const paymentSch = await pool.request()
      .query(`
        SELECT
          ID, CreatedBy, ModifiedBy, CreatedOn, ModifiedOn,
          ISNULL(SrcDocNo, '') as SrcDocNo,
          ISNULL(Supplier, '') as Supplier,
          ISNULL(TotalMoney, 0) as TotalMoney,
          CASE WHEN CreatedBy != ModifiedBy THEN 1 ELSE 0 END as HasModification
        FROM PM_PaymentSchedule
        WHERE CreatedBy IN ('${TARGET_USERS.join("', '")}')
           OR ModifiedBy IN ('${TARGET_USERS.join("', '")}')
        ORDER BY ModifiedOn DESC
      `);
    console.log(`   ✅ 付款申请: ${paymentSch.recordset.length} 条`);

    // ===== 3. 统计分析 =====
    console.log('\n📊 统计分析...');

    // 请购统计
    const purchaseStats = await pool.request().query(`
      SELECT
        CreatedBy as 创建人, ModifiedBy as 修改人,
        COUNT(*) as 记录数,
        SUM(CASE WHEN CreatedBy != ModifiedBy THEN 1 ELSE 0 END) as 被修改数
      FROM CBO_PurchaseInfo
      WHERE CreatedBy IN ('${TARGET_USERS.join("', '")}')
         OR ModifiedBy IN ('${TARGET_USERS.join("', '")}')
      GROUP BY CreatedBy, ModifiedBy
      ORDER BY 记录数 DESC
    `);
    console.log('\n=== 采购请购统计 ===');
    purchaseStats.recordset.forEach(r => {
      console.log(`  ${r.创建人 || 'null'} → ${r.修改人 || 'null'}: ${r.记录数} 条 (被修改: ${r.被修改数} 条)`);
    });

    // 付款统计
    const paymentStats = await pool.request().query(`
      SELECT
        CreatedBy as 创建人, ModifiedBy as 修改人,
        COUNT(*) as 记录数,
        SUM(CASE WHEN CreatedBy != ModifiedBy THEN 1 ELSE 0 END) as 被修改数
      FROM PM_PaymentSchedule
      WHERE CreatedBy IN ('${TARGET_USERS.join("', '")}')
         OR ModifiedBy IN ('${TARGET_USERS.join("', '")}')
      GROUP BY CreatedBy, ModifiedBy
      ORDER BY 记录数 DESC
    `);
    console.log('\n=== 付款申请统计 ===');
    paymentStats.recordset.forEach(r => {
      console.log(`  ${r.创建人 || 'null'} → ${r.修改人 || 'null'}: ${r.记录数} 条 (被修改: ${r.被修改数} 条)`);
    });

    // ===== 4. 请购与付款交叉比对 =====
    console.log('\n📊 请购与付款交叉比对...');

    // 找出有 SrcDocNo 关联的付款申请
    const paymentWithSrc = paymentSch.recordset.filter(r => r.SrcDocNo && r.SrcDocNo !== '');
    console.log(`   付款申请中含 SrcDocNo 的: ${paymentWithSrc.length} 条`);

    // 统计被 admin 修改的记录
    const purchaseModified = purchaseReq.recordset.filter(r => r.HasModification === 1);
    const paymentModified = paymentSch.recordset.filter(r => r.HasModification === 1);
    console.log(`   请购被修改的: ${purchaseModified.length} 条`);
    console.log(`   付款被修改的: ${paymentModified.length} 条`);

    // ===== 5. 导出 Excel =====
    console.log(`\n💾 导出审计报告...`);

    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();

    // Sheet 1: 请购汇总统计
    const ws1 = workbook.addWorksheet('请购汇总统计');
    ws1.columns = [
      { header: '创建人', key: 'creator', width: 12 },
      { header: '修改人', key: 'modifier', width: 12 },
      { header: '记录数', key: 'count', width: 10 },
      { header: '被修改数', key: 'modified_count', width: 10 },
      { header: '被修改率', key: 'modify_rate', width: 10 },
    ];
    ws1.addRows(purchaseStats.recordset.map(r => ({
      creator: r.创建人 || '',
      modifier: r.修改人 || '',
      count: r.记录数,
      modified_count: r.被修改数,
      modify_rate: r.记录数 > 0 ? (r.被修改数 / r.记录数 * 100).toFixed(1) + '%' : '0%'
    })));

    // Sheet 2: 付款汇总统计
    const ws2 = workbook.addWorksheet('付款汇总统计');
    ws2.columns = [
      { header: '创建人', key: 'creator', width: 12 },
      { header: '修改人', key: 'modifier', width: 12 },
      { header: '记录数', key: 'count', width: 10 },
      { header: '被修改数', key: 'modified_count', width: 10 },
      { header: '被修改率', key: 'modify_rate', width: 10 },
    ];
    ws2.addRows(paymentStats.recordset.map(r => ({
      creator: r.创建人 || '',
      modifier: r.修改人 || '',
      count: r.记录数,
      modified_count: r.被修改数,
      modify_rate: r.记录数 > 0 ? (r.被修改数 / r.记录数 * 100).toFixed(1) + '%' : '0%'
    })));

    // Sheet 3: 请购明细（含修改标记）
    const ws3 = workbook.addWorksheet('请购明细');
    ws3.columns = [
      { header: 'ID', key: 'ID', width: 25 },
      { header: '创建人', key: 'CreatedBy', width: 12 },
      { header: '最后修改人', key: 'ModifiedBy', width: 12 },
      { header: '创建时间', key: 'CreatedOn', width: 22 },
      { header: '最后修改时间', key: 'ModifiedOn', width: 22 },
      { header: '供应商', key: 'Supplier', width: 20 },
      { header: '采购部门', key: 'PurchaseDepartment', width: 15 },
      { header: '采购员', key: 'Buyer', width: 12 },
      { header: '是否有修改', key: 'HasModification', width: 10 },
    ];
    ws3.addRows(purchaseReq.recordset.map(r => ({
      ID: r.ID,
      CreatedBy: r.CreatedBy || '',
      ModifiedBy: r.ModifiedBy || '',
      CreatedOn: r.CreatedOn?.toISOString() || '',
      ModifiedOn: r.ModifiedOn?.toISOString() || '',
      Supplier: r.Supplier || '',
      PurchaseDepartment: r.PurchaseDepartment || '',
      Buyer: r.Buyer || '',
      HasModification: r.HasModification === 1 ? '是' : '否'
    })));
    // 高亮被修改的行
    ws3.eachRow((row, rowNum) => {
      if (row.getCell('HasModification').value === '是') {
        row.eachCell((cell) => {
          cell.font = { color: { argb: 'FF0000' }, bold: true };
        });
      }
    });

    // Sheet 4: 付款明细（含修改标记）
    const ws4 = workbook.addWorksheet('付款明细');
    ws4.columns = [
      { header: 'ID', key: 'ID', width: 25 },
      { header: '创建人', key: 'CreatedBy', width: 12 },
      { header: '最后修改人', key: 'ModifiedBy', width: 12 },
      { header: '创建时间', key: 'CreatedOn', width: 22 },
      { header: '最后修改时间', key: 'ModifiedOn', width: 22 },
      { header: '关联请购', key: 'SrcDocNo', width: 25 },
      { header: '供应商', key: 'Supplier', width: 20 },
      { header: '金额(AC)', key: 'TotalMoney', width: 15 },
      { header: '是否有修改', key: 'HasModification', width: 10 },
    ];
    ws4.addRows(paymentSch.recordset.map(r => ({
      ID: r.ID,
      CreatedBy: r.CreatedBy || '',
      ModifiedBy: r.ModifiedBy || '',
      CreatedOn: r.CreatedOn?.toISOString() || '',
      ModifiedOn: r.ModifiedOn?.toISOString() || '',
      SrcDocNo: r.SrcDocNo || '',
      Supplier: r.Supplier || '',
      TotalMoney: r.TotalMoney || 0,
      HasModification: r.HasModification === 1 ? '是' : '否'
    })));
    // 高亮被修改的行
    ws4.eachRow((row, rowNum) => {
      if (row.getCell('HasModification').value === '是') {
        row.eachCell((cell) => {
          cell.font = { color: { argb: 'FF0000' }, bold: true };
        });
      }
    });

    // Sheet 5: 交叉比对结果
    const ws5 = workbook.addWorksheet('交叉比对');
    ws5.columns = [
      { header: '请购ID', key: 'purchaseId', width: 25 },
      { header: '请购创建人', key: 'purchaseCreator', width: 12 },
      { header: '请购修改人', key: 'purchaseModifier', width: 12 },
      { header: '付款ID', key: 'paymentId', width: 25 },
      { header: '付款创建人', key: 'paymentCreator', width: 12 },
      { header: '付款修改人', key: 'paymentModifier', width: 12 },
      { header: '金额', key: 'amount', width: 15 },
      { header: '状态说明', key: 'status', width: 30 },
    ];

    // 关联付款请购
    const purchaseMap = new Map();
    purchaseReq.recordset.forEach(r => {
      // 尝试从ID推断请购单号
      purchaseMap.set(r.ID, r);
    });

    paymentWithSrc.forEach(r => {
      const status = [];
      if (r.CreatedBy === 'admin' || r.ModifiedBy === 'admin') status.push('admin参与');
      if (r.CreatedBy !== r.ModifiedBy) status.push('存在修改');
      if (r.CreatedBy === '黄顺吉' && r.ModifiedBy === 'admin') status.push('黄顺吉创建→admin修改');
      if (r.CreatedBy === 'admin' && r.ModifiedBy === '黄顺吉') status.push('admin创建→黄顺吉修改');

      ws5.addRow({
        purchaseId: r.SrcDocNo || '',
        purchaseCreator: '',
        purchaseModifier: '',
        paymentId: r.ID,
        paymentCreator: r.CreatedBy || '',
        paymentModifier: r.ModifiedBy || '',
        amount: r.TotalMoney || 0,
        status: status.join('; ') || '正常'
      });
    });

    // Sheet 6: 异常记录（管理员修改他人创建的）
    const ws6 = workbook.addWorksheet('异常记录');
    ws6.columns = [
      { header: '类别', key: 'category', width: 12 },
      { header: 'ID', key: 'id', width: 25 },
      { header: '创建人', key: 'creator', width: 12 },
      { header: '修改人', key: 'modifier', width: 12 },
      { header: '创建时间', key: 'createdOn', width: 22 },
      { header: '修改时间', key: 'modifiedOn', width: 22 },
      { header: '说明', key: 'note', width: 40 },
    ];

    // 请购异常
    purchaseModified.forEach(r => {
      const note = [];
      if (r.CreatedBy === 'admin' && r.ModifiedBy === '黄顺吉') note.push('admin创建→黄顺吉修改');
      if (r.CreatedBy === '黄顺吉' && r.ModifiedBy === 'admin') note.push('黄顺吉创建→admin修改');
      if (r.CreatedBy === 'admin' && r.ModifiedBy === 'admin') note.push('admin创建且修改');
      if (r.CreatedBy === '黄顺吉' && r.ModifiedBy === '黄顺吉') note.push('黄顺吉创建且修改');
      if (r.CreatedBy === '郑少青' && r.ModifiedBy === 'admin') note.push('郑少青创建→admin修改');

      ws6.addRow({
        category: '请购',
        id: r.ID,
        creator: r.CreatedBy || '',
        modifier: r.ModifiedBy || '',
        createdOn: r.CreatedOn?.toISOString() || '',
        modifiedOn: r.ModifiedOn?.toISOString() || '',
        note: note.join('; ')
      });
    });

    // 付款异常
    paymentModified.forEach(r => {
      const note = [];
      if (r.CreatedBy === 'admin' && r.ModifiedBy === '黄顺吉') note.push('admin创建→黄顺吉修改');
      if (r.CreatedBy === '黄顺吉' && r.ModifiedBy === 'admin') note.push('黄顺吉创建→admin修改');

      ws6.addRow({
        category: '付款',
        id: r.ID,
        creator: r.CreatedBy || '',
        modifier: r.ModifiedBy || '',
        createdOn: r.CreatedOn?.toISOString() || '',
        modifiedOn: r.ModifiedOn?.toISOString() || '',
        note: note.join('; ')
      });
    });

    // 保存文件
    const outFile = path.join(OUTPUT_DIR, `U9C_审计详细报告_${DATE}.xlsx`);
    await workbook.xlsx.writeFile(outFile);
    console.log(`✅ 已导出: ${outFile}`);

    // ===== 6. 输出汇总 =====
    console.log('\n========== 审计汇总 ==========');
    console.log(`采购请购总记录: ${purchaseReq.recordset.length}`);
    console.log(`  - 黄顺吉创建: ${(purchaseReq.recordset.filter(r => r.CreatedBy === '黄顺吉')).length}`);
    console.log(`  - admin创建: ${(purchaseReq.recordset.filter(r => r.CreatedBy === 'admin')).length}`);
    console.log(`  - 郑少青创建: ${(purchaseReq.recordset.filter(r => r.CreatedBy === '郑少青')).length}`);
    console.log(`  - 被修改: ${purchaseModified.length}`);
    console.log(`    - admin修改: ${(purchaseReq.recordset.filter(r => r.ModifiedBy === 'admin' && r.CreatedBy !== 'admin')).length}`);

    console.log(`\n付款申请总记录: ${paymentSch.recordset.length}`);
    console.log(`  - 黄顺吉创建: ${(paymentSch.recordset.filter(r => r.CreatedBy === '黄顺吉')).length}`);
    console.log(`  - admin创建: ${(paymentSch.recordset.filter(r => r.CreatedBy === 'admin')).length}`);
    console.log(`  - 被修改: ${paymentModified.length}`);

    console.log(`\n交叉比对:`);
    console.log(`  - 付款关联请购: ${paymentWithSrc.length} 条`);

    await pool.close();
  } catch (err) {
    console.error('❌ 执行失败:', err.message);
    process.exit(1);
  }
}

main();
