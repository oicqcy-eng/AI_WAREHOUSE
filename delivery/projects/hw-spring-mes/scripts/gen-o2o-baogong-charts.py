# -*- coding: utf-8 -*-
"""图1-1 小簧每周报工 / 图3-1 大簧每月报工

数据源（连库 SQL：agent/mes-implement-expert/data/smes-621-sql/报工趋势-按周按月-SQL.sql）：
  tmp/xh_week.csv  ← --show 1  -p prefix=X         -p from=2026-10-08
  tmp/dh_month.csv ← --show 2  -p prefix=101-01-DH -p from=
"""
import csv, os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager

for f in ['C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
    if os.path.exists(f):
        font_manager.fontManager.addfont(f)
        plt.rcParams['font.family'] = font_manager.FontProperties(fname=f).get_name()
        break
plt.rcParams['axes.unicode_minus'] = False

INK, TEAL, CYAN, AMBER, SLATE = '#16283C', '#2E9C8E', '#4A90B8', '#D99A3C', '#8B9AAC'
GRID, TXT, MUT = '#DDE3E9', '#2A3542', '#7A8794'
OUT = 'delivery/projects/hw-spring-mes/output/o2o_20261104'
os.makedirs(OUT, exist_ok=True)
BBOX = dict(boxstyle='round,pad=.16', fc='white', ec='none', alpha=.88)


def load(path):
    with open(path, encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def wan(v):
    """万件·工序。不足 1 万写实数件数，不写 0.0万 糊弄人。"""
    return f'{v/10000:.1f}万' if v >= 10000 else f'{int(v):,}'


def paint(fname, title, note, sub, sub_color, labels, recs, days, eqs, outs,
          colors, legend, tail_note):
    fig, ax = plt.subplots(figsize=(12.4, 6.3))
    fig.patch.set_facecolor('white')
    fig.suptitle(title, fontsize=15.5, color=INK, fontweight='bold', x=.075, ha='left', y=.955)
    fig.text(.075, .897, note, fontsize=9, color=MUT)

    ax.set_facecolor('white')
    for s in ['top', 'right']:
        ax.spines[s].set_visible(False)
    ax.spines['left'].set_color(GRID)
    ax.spines['bottom'].set_color(GRID)
    ax.tick_params(colors=TXT, labelsize=10.5, length=0)
    ax.yaxis.grid(True, color=GRID, lw=.8, alpha=.75)
    ax.set_axisbelow(True)

    bars = ax.bar(labels, recs, color=colors, width=.5, zorder=3)
    y1 = max(recs) * 1.28
    ax.set_ylim(0, y1)
    ax.set_ylabel('报工笔数（笔）', fontsize=10, color=TXT)

    ax2 = ax.twinx()
    ax2.set_ylim(0, max(outs) * 1.30)
    ax2.set_ylabel('产出（件·工序）', fontsize=10, color=CYAN)
    ax2.tick_params(colors=CYAN, labelsize=9.5, length=0)
    for s in ['top', 'right', 'left']:
        ax2.spines[s].set_visible(False)
    ax2.plot(labels, outs, color=CYAN, lw=2.2, marker='o', ms=6, zorder=4)

    for b, r in zip(bars, recs):
        ax.text(b.get_x() + b.get_width()/2, r + y1*.02, f'{r} 笔', ha='center',
                fontsize=11.5, fontweight='bold', color=TXT)
    for k, o in zip(labels, outs):
        ax2.annotate(wan(o), (k, o), textcoords='offset points', xytext=(0, 12),
                     ha='center', fontsize=9.8, color=CYAN, fontweight='bold', bbox=BBOX)

    ax.set_title(sub, fontsize=11.5, color=sub_color, loc='left', pad=10)
    for t, d, e in zip(ax.get_xticklabels(), days, eqs):
        t.set_text(f'{t.get_text()}\n{d} 天报工 · {e} 台')
        t.set_fontsize(8.8)
        t.set_color(MUT)
    fig.text(.075, .026, legend, fontsize=9, color=MUT)
    if tail_note:
        fig.text(.965, .026, tail_note, fontsize=8.5, color=MUT, ha='right')
    plt.tight_layout(rect=[0, .055, 1, .885])
    p = os.path.join(OUT, fname)
    plt.savefig(p, dpi=170, facecolor='white')
    plt.close()
    print('OK', p)


# ══════════ 图1-1：三厂小簧 每周（10-08 上线起） ══════════
rows = load('tmp/xh_week.csv')
paint(
    '图1-1_三厂小簧每周报工.png',
    '议题一 · 三厂小簧 MES 上线后每周报工（10-08 切换起）',
    '数据源：sMES_Home_Prod 连库 2026-11-04 取数｜prefix=X｜报工量=各工序加总，同工单多工序重复计入，≠产量',
    '报工笔数 7 → 46 笔/周（确在用）｜但 5 周仅 2 周做到 5 天满报，10/30 单日占当周 59%——量靠补录',
    AMBER,
    [f"{r['周次']} {r['起'][5:].replace('-', '/')}" for r in rows],
    [int(r['报工笔数']) for r in rows],
    [int(r['报工天数']) for r in rows],
    [int(r['设备数']) for r in rows],
    [int(r['产出']) for r in rows],
    [TEAL if int(r['报工天数']) >= 5 else AMBER for r in rows],
    '■ 绿=当周 5 天均有报工    ■ 琥珀=不足 5 天（有漏报日）    ● 蓝线=产出（件·工序）',
    'W45 为 11/02-11/03 两天，当周未结束',
)

# ══════════ 图3-1：一厂大簧 每月（4 月启用起） ══════════
rows = load('tmp/dh_month.csv')
paint(
    '图3-1_一厂大簧每月报工.png',
    '议题三 · 一厂大簧 MES 每月报工（2026-04 启用起）',
    '数据源：sMES_Home_Prod 连库 2026-11-04 取数｜prefix=101-01-DH｜口径同图 1-1',
    '7 月起进入稳态：每月 29 天以上有报工、月产出 86~197 万件·工序——与三厂小簧的补录节奏完全不同',
    INK,
    [f"{int(r['月份'][5:])}月" for r in rows],
    [int(r['报工笔数']) for r in rows],
    [int(r['报工天数']) for r in rows],
    [int(r['设备数']) for r in rows],
    [int(r['产出']) for r in rows],
    [SLATE if int(r['报工笔数']) < 100 else TEAL for r in rows],
    '■ 灰=系统建设期（零星测试）    ■ 绿=正式运行    ● 蓝线=产出（件·工序）',
    '11 月为 11/01-11/04 四天，当月未结束',
)
