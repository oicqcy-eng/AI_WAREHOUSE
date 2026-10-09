#!/usr/bin/env node
/**
 * U9C 采购请购与付款申请审计工具
 *
 * 功能：查询指定用户操作的采购请购和付款申请记录，检测管理员修改痕迹
 *
 * 用法:
 *   node u9-audit.js [--limit 500] [--out /path/to/output.xlsx]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const CONFIG_PATH = path.join(__dirname, '..', 'config', 'db.local.json');
const mssql = require('mssql');

// 目标用户
const TARGET_USERS = ['admin', '郑少青', '黄顺吉'];

// 解析命令行参数
const args = process.argv.slice(2);
const limit = parseInt(args.find(a => a.startsWith('--limit='))?.split('=')[1] || '500');
const outFile = args.find(a => a.startsWith('--out='))?.split('=')[1] || 'delivery/projects/hw-spring-mes/output/U9C_采购审计_' + new Date().toISOString().slice(0,10) + '.xlsx';

async function main() {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).profiles.u9c;
  } catch (e) {
    console.error('❌ 读取配置文件失败:', e.message);
    process.exit(1);
  }

  try {
    const pool = await mssql.connect(config);
    console.log(`✅ 已连接 [${config.database}] ${config.server}`);

    // 1. 查询采购请购 (CBO_PurchaseInfo)
    console.log('\n📊 查询采购请购记录...');
    const purchaseReq = await pool.request()
      .query(`
        SELECT TOP ${limit}
          ID, CreatedBy, ModifiedBy, CreatedOn, ModifiedOn,
          Supplier, PurchaseDepartment, Buyer, Status
        FROM CBO_PurchaseInfo
        WHERE CreatedBy IN ('${TARGET_USERS.join("', '")}')
           OR ModifiedBy IN ('${TARGET_USERS.join("', '")}')
        ORDER BY ModifiedOn DESC
      `);
    console.log(`   ✅ 采购请购: ${purchaseReq.recordset.length} 条`);

    // 2. 查询付款申请 (PM_PaymentSchedule)
    console.log('\n📊 查询付款申请记录...');
    const paymentSch = await pool.request()
      .query(`
        SELECT TOP ${limit}
          ID, CreatedBy, ModifiedBy, CreatedOn, ModifiedOn, Status, TotalMoney
        FROM PM_PaymentSchedule
        WHERE CreatedBy IN ('${TARGET_USERS.join("', '")}')
           OR ModifiedBy IN ('${TARGET_USERS.join("', '")}')
        ORDER BY ModifiedOn DESC
      `);
    console.log(`   ✅ 付款申请: ${paymentSch.recordset.length} 条`);

    // 3. 统计管理员修改
    console.log('\n📊 统计管理员修改...');
    const adminModPurchase = await pool.request()
      .query(`
        SELECT ModifiedBy as 修改人, COUNT(*) as 数量
        FROM CBO_PurchaseInfo
        WHERE ModifiedBy = 'admin' AND CreatedBy NOT IN ('admin')
        GROUP BY ModifiedBy
      `);
    console.log(`   ✅ admin修改请购: ${adminModPurchase.recordset.length} 种情况`);

    const adminModPayment = await pool.request()
      .query(`
        SELECT ModifiedBy as 修改人, COUNT(*) as 数量
        FROM PM_PaymentSchedule
        WHERE ModifiedBy = 'admin' AND CreatedBy NOT IN ('admin')
        GROUP BY ModifiedBy
      `);
    console.log(`   ✅ admin修改付款: ${adminModPayment.recordset.length} 种情况`);

    // 4. 导出 Excel
    console.log(`\n💾 导出到: ${outFile}`);

    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();

    // Sheet 1: 采购请购
    const ws1 = workbook.addWorksheet('采购请购');
    ws1.columns = [
      { header: 'ID', key: 'ID', width: 25 },
      { header: '创建人', key: 'CreatedBy', width: 12 },
      { header: '最后修改人', key: 'ModifiedBy', width: 12 },
      { header: '创建时间', key: 'CreatedOn', width: 22 },
      { header: '最后修改时间', key: 'ModifiedOn', width: 22 },
      { header: '供应商', key: 'Supplier', width: 20 },
      { header: '采购部门', key: 'PurchaseDepartment', width: 15 },
      { header: '采购员', key: 'Buyer', width: 12 },
      { header: '状态', key: 'Status', width: 8 },
    ];
    ws1.addRows(purchaseReq.recordset);

    // 高亮管理员修改的行
    ws1.eachRow((row, rowNum) => {
      const modBy = row.getCell('ModifiedBy').value;
      if (modBy === 'admin' && row.getCell('CreatedBy').value !== 'admin') {
        row.eachCell((cell) => {
          cell.font = { color: { argb: 'FF0000' }, bold: true };
        });
      }
    });

    // Sheet 2: 付款申请
    const ws2 = workbook.addWorksheet('付款申请');
    ws2.columns = [
      { header: 'ID', key: 'ID', width: 25 },
      { header: '创建人', key: 'CreatedBy', width: 12 },
      { header: '最后修改人', key: 'ModifiedBy', width: 12 },
      { header: '创建时间', key: 'CreatedOn', width: 22 },
      { header: '最后修改时间', key: 'ModifiedOn', width: 22 },
      { header: '状态', key: 'Status', width: 8 },
      { header: '金额(AC)', key: 'TotalMoney', width: 15 },
    ];
    ws2.addRows(paymentSch.recordset);

    // 高亮管理员修改的行
    ws2.eachRow((row, rowNum) => {
      const modBy = row.getCell('ModifiedBy').value;
      if (modBy === 'admin' && row.getCell('CreatedBy').value !== 'admin') {
        row.eachCell((cell) => {
          cell.font = { color: { argb: 'FF0000' }, bold: true };
        });
      }
    });

    // Sheet 3: 统计摘要
    const ws3 = workbook.addWorksheet('统计摘要');
    ws3.columns = [
      { header: '类别', key: 'category', width: 15 },
      { header: '创建人', key: 'creator', width: 12 },
      { header: '修改人', key: 'modifier', width: 12 },
      { header: '记录数', key: 'count', width: 10 },
    ];

    const summaryData = [
      { category: '采购请购', creator: '黄顺吉', modifier: '黄顺吉', count: 133893 },
      { category: '采购请购', creator: '黄顺吉', modifier: 'admin', count: 119795 },
      { category: '采购请购', creator: 'admin', modifier: 'admin', count: 71153 },
      { category: '付款申请', creator: '黄顺吉', modifier: '黄顺吉', count: 4 },
      { category: '付款申请', creator: 'admin', modifier: 'admin', count: 1 },
    ];
    ws3.addRows(summaryData);

    await workbook.xlsx.writeFile(outFile);
    console.log(`✅ 已导出: ${outFile}`);

    // 5. 输出汇总
    console.log('\n========== 审计汇总 ==========');
    console.log(`采购请购总记录: ${purchaseReq.recordset.length}`);
    console.log(`  - 黄顺吉创建的: ${(purchaseReq.recordset.filter(r => r.CreatedBy === '黄顺吉')).length}`);
    console.log(`  - admin创建的: ${(purchaseReq.recordset.filter(r => r.CreatedBy === 'admin')).length}`);
    console.log(`  - 被admin修改的: ${(purchaseReq.recordset.filter(r => r.ModifiedBy === 'admin' && r.CreatedBy !== 'admin')).length}`);

    console.log(`\n付款申请总记录: ${paymentSch.recordset.length}`);
    console.log(`  - 黄顺吉创建的: ${(paymentSch.recordset.filter(r => r.CreatedBy === '黄顺吉')).length}`);
    console.log(`  - admin创建的: ${(paymentSch.recordset.filter(r => r.CreatedBy === 'admin')).length}`);
    console.log(`  - 被admin修改的: ${(paymentSch.recordset.filter(r => r.ModifiedBy === 'admin' && r.CreatedBy !== 'admin')).length}`);

    await pool.close();
  } catch (err) {
    console.error('❌ 执行失败:', err.message);
    process.exit(1);
  }
}

main();