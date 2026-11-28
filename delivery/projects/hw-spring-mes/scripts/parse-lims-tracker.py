# -*- coding: utf-8 -*-
"""parse-lims-tracker.py — 解析《华纬LIMS系统测试&试用问题跟踪表.xlsx》

背景：openpyxl 3.1.5 解析该文件的 styles.xml 会崩（TypeError: Fill() takes no arguments），
markitdown 同错。本脚本绕开 openpyxl，直接 zipfile + ElementTree 解析 OOXML。

要点（踩坑记录）：
- sharedStrings 必须遍历 si 下所有 t 节点拼接（富文本 si 有多个 r/t），只取 si/t 首个会漏；
- 终端 GBK 显示中文乱码属正常，数据本身是 UTF-8；输出一律写 UTF-8 文件再读；
- 日期列存的是 Excel 序列号（epoch=1899-12-30）；
- sheet1=问题跟踪表（有效行=E或F非空），sheet2=34份原始记录结果提取方式确认清单。

用法: py -I -X utf8 parse-lims-tracker.py <xlsx路径>
输出: tmp 同目录 <xlsx名>_analysis.txt（统计）+ <xlsx名>_sheet1/2.json（全量行）
"""
import zipfile, xml.etree.ElementTree as ET, json, sys, os, datetime
from collections import Counter, defaultdict

NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

# 子模块 → 11 主模块映射（依据 2026-11-02 跟踪表实际取值）
MAIN_MAP = {
    '基础数据': ['基础资料模块', '基础数据-检测项目', '基础数据-检测标准-判定依据', '检测项目'],
    '委托管理': ['委托申请', '委托审批', '委托申请-提交', '委托审批-查看', '委托申请/委托审批'],
    '样品管理': ['样品管理-样品拆分', '样品接收', '样品信息', '样品库位'],
    '检测任务管理': ['任务管理-任务分派、我的任务', '任务管理-任务分派', '任务分派', '我的任务', '检测任务台账/原始数据台账'],
    '原始数据管理': ['原始数据录入', '原始数据录入-复核', '原始数据录入-复核驳回', '原始数据录入/审核', '原始数据录入--pageoffice录入', '数据复审-日志', '原始数据管理', 'pageoffice录入', '原始数据审核、报告审核'],
    '报告管理': ['报告内容调整', '报告审核', '报告编制', '报告批准'],
    '质量管理': ['质量管理—质量监控管理—质量监控计划', '评审管理', '内审计划', '内审管理', '内审管理-内部审核计划', '评审管理-管理评审计划', '质量管理-质控文件管理', '质量管理—质量监督管理—质量监督计划', '质控文件管理', '管理评审计划', '管理评审会议记录'],
    '设备管理': ['设备台账', '设备管理-设备保养'],
    '物料管理': ['物料台账'],
    '人员管理': ['人员培训计划', '人员管理', '人员管理-人员档案', '人员资质', '人员监督计划', '人员管理-人员培训-人员培训计划'],
    '组织架构': ['组织架构-用户管理', '用户管理'],
}

def col(cref):
    return ''.join(ch for ch in cref if ch.isalpha())

def serial_to_date(v):
    try:
        return (datetime.date(1899, 12, 30) + datetime.timedelta(days=float(v))).isoformat()
    except Exception:
        return v

def load(f):
    z = zipfile.ZipFile(f)
    ss = ET.fromstring(z.read('xl/sharedStrings.xml'))
    strings = [''.join(t.text or '' for t in si.iter(f'{NS}t')) for si in ss.findall(f'{NS}si')]
    def parse(name):
        root = ET.fromstring(z.read(name))
        rows = []
        for row in root.find(f'{NS}sheetData').findall(f'{NS}row'):
            cells = {}
            for c in row.findall(f'{NS}c'):
                t, v, is_ = c.get('t'), c.find(f'{NS}v'), c.find(f'{NS}is')
                if v is not None:
                    val = v.text or ''
                    if t == 's':
                        i = int(val)
                        val = strings[i] if i < len(strings) else ''
                elif is_ is not None:
                    val = ''.join(tt.text or '' for tt in is_.iter(f'{NS}t'))
                else:
                    val = ''
                cells[col(c.get('r'))] = val
            rows.append(cells)
        return rows
    return parse('xl/worksheets/sheet1.xml'), parse('xl/worksheets/sheet2.xml')

def main_module(sub):
    for m, subs in MAIN_MAP.items():
        if sub in subs:
            return m
    return None

def main():
    f = sys.argv[1] if len(sys.argv) > 1 else 'delivery/inbox/华纬LIMS系统测试&试用问题跟踪表.xlsx'
    base = os.path.splitext(os.path.basename(f))[0]
    outdir = os.path.dirname(f) or '.'
    rows1, rows2 = load(f)
    issues = [r for r in rows1[1:] if (r.get('E') or r.get('F'))]

    out = open(os.path.join(outdir, base + '_analysis.txt'), 'w', encoding='utf-8')
    w = out.write
    w(f'有效问题行: {len(issues)}\n\n=== 处理状态 ===\n')
    for k, v in Counter(r.get('L') or '(未填)' for r in issues).most_common():
        w(f'  {k}: {v}\n')
    w('\n=== 问题类型 ===\n')
    for k, v in Counter(r.get('H') or '(空)' for r in issues).most_common():
        w(f'  {k}: {v}\n')

    st_all = Counter(r.get('L') or '(未填)' for r in issues)
    closed = st_all.get('已完成', 0) + st_all.get('已处理，待验证', 0)
    open_n = st_all.get('处理中', 0) + st_all.get('待处理', 0) + st_all.get('甲方待提供', 0)
    w(f'\n闭环(已完成+待验证): {closed} | 未闭环(处理中+待处理+甲方待提供): {open_n} | 暂不处理: {st_all.get("暂不处理",0)}\n')

    main_status = defaultdict(Counter)
    for r in issues:
        m = main_module(r.get('E', '')) or '(未标注模块)'
        main_status[m][r.get('L') or '(未填)'] += 1
    w('\n=== 各主模块状态汇总 ===\n')
    for m in sorted(main_status, key=lambda x: -sum(main_status[x].values())):
        c, tot = main_status[m], sum(main_status[m].values())
        o = c.get('处理中', 0) + c.get('待处理', 0) + c.get('甲方待提供', 0)
        w(f'{m}: 总{tot} | 未闭环{o} | 暂不{c.get("暂不处理",0)} | 已闭环{c.get("已完成",0)+c.get("已处理，待验证",0)}\n')

    w('\n=== 未闭环明细 ===\n')
    for r in issues:
        if r.get('L') in ('处理中', '待处理', '甲方待提供'):
            w(f"[{r['L']}] {serial_to_date(r.get('A',''))} | {r.get('E','')} | {r.get('F','')[:80]} | 处理人:{r.get('I','')}\n")
    w('\n=== 暂不处理明细 ===\n')
    for r in issues:
        if r.get('L') == '暂不处理':
            w(f"{serial_to_date(r.get('A',''))} | {r.get('E','')} | {r.get('F','')[:80]} | 备注:{r.get('M','')[:60]}\n")

    tpl = [r for r in rows2[2:] if any(v for v in r.values())]
    done = [r for r in tpl if r.get('H') in ('是', '完成')]
    w(f'\n=== 34模板提取方式 ===\n总数{len(tpl)} 已完成{len(done)} 未完成{len(tpl)-len(done)}\n')
    for r in tpl:
        if r.get('H') not in ('是', '完成'):
            w(f"  {r.get('B','')} {r.get('C','')} | {r.get('D','')}\n")
    out.close()

    for name, rows in (('sheet1', rows1), ('sheet2', rows2)):
        with open(os.path.join(outdir, f'{base}_{name}.json'), 'w', encoding='utf-8') as fh:
            json.dump({'rows': rows}, fh, ensure_ascii=False)
    print(f'done: {base}_analysis.txt (issues={len(issues)})')

if __name__ == '__main__':
    main()
