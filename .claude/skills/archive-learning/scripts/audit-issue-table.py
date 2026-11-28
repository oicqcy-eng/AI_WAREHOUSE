# -*- coding: utf-8 -*-

with open('tmp/wb_dump.txt', 'r', encoding='utf-8') as f:
    content = f.read()

sheets = {}
order = []
current_sheet = None

for line in content.split('\n'):
    if line.startswith('==== ') and line.endswith(' ===='):
        current_sheet = line[5:-5].strip()
        sheets[current_sheet] = []
        order.append(current_sheet)
    elif current_sheet and line.strip() and '|' in line and not line.startswith('序号'):
        parts = [p.strip() for p in line.split('|')]
        sheets[current_sheet].append(parts)

STD_FACT = ['金晟', '三厂材料', '一厂大簧', '二厂大簧', '三厂小簧']
STATUSES = ['已解决', '处理中', '待处理', '已关闭']
STD_CATS = ['系统BUG', '基础资料', '业务流程', '操作问题', '功能需求', '硬件环境', '数据口径', '接口集成']
CAT_MAP = {
    '系统问题': '系统BUG', '数据问题': '基础资料', '风险': '功能需求',
    '环境问题': '硬件环境', '权限问题': '基础资料', '培训问题': '功能需求',
    '计划问题': '业务流程', '系统配置': '基础资料', '操作培训': '功能需求',
    '接口问题': '接口集成',
}
PRIOS = ['紧急', '高', '中', '低', '极低']
MODULES = ['报工模块', '质量模块', '设备模块', '看板模块', '数采模块', '报表模块',
           '基础环境', '模具模块', '派工模块', '打印模块', '培训文档', '项目管理',
           '品质模块', '系统管理']

out = []
grand = {'total': 0}
g_status = {}
g_cat = {}
g_prio = {}
g_mod = {}
no_status = []
no_cat = []
no_prio = []
open_high = []

def inc(d, k):
    d[k] = d.get(k, 0) + 1

for sheet in order:
    recs = sheets[sheet]
    s_status, s_cat, s_prio, s_mod, s_fact = {}, {}, {}, {}, {}
    for i, rec in enumerate(recs, 1):
        grand['total'] += 1
        tag = f'{sheet} 第{i}行'

        fact = next((p for p in rec if p in STD_FACT), None)
        if fact:
            inc(s_fact, fact)

        st = next((p for p in rec if p in STATUSES), None)
        if st:
            inc(s_status, st); inc(g_status, st)
        else:
            no_status.append(tag)

        cat = next((p for p in rec if p in STD_CATS), None)
        if not cat:
            raw = next((p for p in rec if p in CAT_MAP), None)
            cat = CAT_MAP.get(raw) if raw else None
        if cat:
            inc(s_cat, cat); inc(g_cat, cat)
        else:
            no_cat.append(tag)

        pr = next((p for p in rec if p in PRIOS), None)
        if pr:
            inc(s_prio, pr); inc(g_prio, pr)
        else:
            no_prio.append(tag)

        md = next((p for p in rec if p in MODULES), None)
        if md:
            inc(s_mod, md); inc(g_mod, md)

        if st in ('处理中', '待处理') and pr in ('紧急', '高'):
            detail = rec[3] if len(rec) > 3 else ''
            open_high.append(f'{tag} [{pr}/{st}] {detail[:60]}')

    out.append(f'### {sheet} — 有效记录 {len(recs)} 条')
    out.append(f'- 状态: ' + ', '.join(f'{k}={v}' for k, v in sorted(s_status.items(), key=lambda x: -x[1])))
    out.append(f'- 分类: ' + ', '.join(f'{k}={v}' for k, v in sorted(s_cat.items(), key=lambda x: -x[1])))
    out.append(f'- 优先级: ' + ', '.join(f'{k}={v}' for k, v in sorted(s_prio.items(), key=lambda x: -x[1])))
    out.append(f'- 模块: ' + ', '.join(f'{k}={v}' for k, v in sorted(s_mod.items(), key=lambda x: -x[1])))
    out.append(f'- 厂区字段实填: ' + (', '.join(f'{k}={v}' for k, v in sorted(s_fact.items(), key=lambda x: -x[1])) or '（该表无厂区列/全空）'))
    out.append('')

out.append('======= 全量合计 =======')
out.append(f"总有效记录: {grand['total']}")
out.append('')
out.append('【状态分布】')
for k, v in sorted(g_status.items(), key=lambda x: -x[1]):
    out.append(f'  {k}: {v}  ({v/grand["total"]*100:.1f}%)')
out.append(f'  未标状态: {len(no_status)}')
out.append('')
out.append('【分类分布（归一到 8 大类）】')
for k in STD_CATS:
    v = g_cat.get(k, 0)
    out.append(f'  {k}: {v}  ({v/grand["total"]*100:.1f}%)')
out.append(f'  未标分类: {len(no_cat)}')
out.append('')
out.append('【优先级分布】')
for k in PRIOS:
    v = g_prio.get(k, 0)
    out.append(f'  {k}: {v}  ({v/grand["total"]*100:.1f}%)')
out.append(f'  未填优先级: {len(no_prio)}  ({len(no_prio)/grand["total"]*100:.1f}%)')
out.append('')
out.append('【模块分布】')
for k, v in sorted(g_mod.items(), key=lambda x: -x[1]):
    out.append(f'  {k}: {v}  ({v/grand["total"]*100:.1f}%)')
out.append(f'  未标模块: {grand["total"] - sum(g_mod.values())}')
out.append('')
out.append(f'【开放中的紧急/高优先级】共 {len(open_high)} 条')
for x in open_high:
    out.append('  ' + x)
out.append('')
out.append(f'【未标状态的行】共 {len(no_status)}')
for x in no_status:
    out.append('  ' + x)
out.append('')
out.append(f'【未标分类的行】共 {len(no_cat)}')
for x in no_cat:
    out.append('  ' + x)

with open('d:/tmp/audit_v3.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(out))
print('OK')