# -*- coding: utf-8 -*-
"""报告趋势图：2.1 按周报工趋势 + 2.2 报工天数占比

数据已硬编码（连库已在周报中采集，此处直接从数据源取）。
"""
import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
import numpy as np

# ── 字体 ──────────────────────────────────────────────────
for f in ['C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
    if os.path.exists(f):
        font_manager.fontManager.addfont(f)
        plt.rcParams['font.family'] = font_manager.FontProperties(fname=f).get_name()
        break
plt.rcParams['axes.unicode_minus'] = False

# ── 配色（dataviz 规范：4 槽全部 PASS）──────────────────────
INK   = '#16283C'
BLUE  = '#2a78d6'   # 报工笔数
GREEN = '#1baf7a'   # 涉及设备数（relief via direct labels）
AMBER = '#eb6834'   # 投入产量
CYAN  = '#008300'   # 产出产量
GRID  = '#DDE3E9'
TXT   = '#2A3542'
MUT   = '#7A8794'

OUT = 'delivery/projects/hw-spring-mes/output/o2o_20261104'
os.makedirs(OUT, exist_ok=True)

# ══════════════════════════════════════════════════════════
# 图 1-2：2.1 按周报工趋势
#   多轴组合：柱（笔数）+ 线（设备数）+ 标注（产出/投入比）
# ══════════════════════════════════════════════════════════
weeks = ['W41', 'W42', 'W43', 'W44', 'W45']
labels = ['10/09–10/10', '10/12–10/17', '10/20–10/24', '10/26–10/30', '11/02–11/03*']
recs    = [7, 31, 34, 46, 12]     # 报工笔数
days    = [2, 5, 3, 5, 2]         # 报工天数
eqs     = [7, 11, 9, 11, 6]      # 涉及设备数
outs    = [190505, 246181, 92241, 372299, 0]  # 产出（W45 未完成，记 0）

fig, axes = plt.subplots(1, 2, figsize=(15.0, 5.4))
fig.patch.set_facecolor('white')

# ── 左图：报工笔数 + 设备数双序列 ────────────────────────
ax1 = axes[0]
ax1.set_facecolor('white')
for s in ['top', 'right']:
    ax1.spines[s].set_visible(False)
ax1.spines['left'].set_color(GRID)
ax1.spines['bottom'].set_color(GRID)
ax1.tick_params(colors=TXT, labelsize=9, length=0)
ax1.yaxis.grid(True, color=GRID, lw=.8, alpha=.75)
ax1.set_axisbelow(True)

# 笔数柱
bars = ax1.bar(weeks, recs, color=BLUE, width=.48, zorder=3, align='center')
ax1.set_ylim(0, max(recs) * 1.28)
ax1.set_ylabel('报工笔数（笔）', fontsize=9.5, color=TXT)

# 设备数线（relief: 直接标签，无需 legend）
line = ax1.plot(weeks, eqs, color=GREEN, lw=2.2, marker='o', ms=6,
                zorder=4, markerfacecolor='white', markeredgecolor=GREEN,
                markeredgewidth=2.2)
ax1.set_ylim(0, max(recs) * 1.28)
# 设备数直接标签（aqua 低对比，用 label 替代 legend）
for k, (x, e) in enumerate(zip(weeks, eqs)):
    ax1.text(x, e + 0.8, f'{e}台', ha='center', va='bottom',
             fontsize=9, color=GREEN, fontweight='bold')

# 柱顶标签
for b, r in zip(bars, recs):
    ax1.text(b.get_x() + b.get_width()/2, r + 1.5, f'{r}',
             ha='center', fontsize=11, fontweight='bold', color=TXT)

# x 轴副标签
ax1.set_xlabel('', fontsize=9, color=MUT)
for i, (w, d) in enumerate(zip(weeks, days)):
    ax1.text(w, -1.8, f'{d}天', ha='center', fontsize=8, color=MUT)

ax1.set_title('报工笔数 × 涉及设备数（每周）', fontsize=12.5,
              color=INK, fontweight='bold', loc='left', pad=14)

# 趋势说明
ax1.text(.02, .97, 'W41 → W44: 7→46 笔↑   设备 7→11 台↑\n趋势：报工量逐周爬升，覆盖面扩大；W45 仅 2 天待观察',
         transform=ax1.transAxes, fontsize=8.8, color=MUT, va='top',
         bbox=dict(boxstyle='round,pad=.2', fc='white', ec=GRID, alpha=.8))

# ── 右图：产出效率柱状对比 ────────────────────────────────
ax2 = axes[1]
ax2.set_facecolor('white')
for s in ['top', 'right']:
    ax2.spines[s].set_visible(False)
ax2.spines['left'].set_color(GRID)
ax2.spines['bottom'].set_color(GRID)
ax2.tick_params(colors=TXT, labelsize=9, length=0)
ax2.yaxis.grid(True, color=GRID, lw=.8, alpha=.75)
ax2.set_axisbelow(True)

# 投入产出对比
x = np.arange(len(weeks))
width = 0.36
ax2.bar(x - width/2, outs, width, color=AMBER, label='产出产量', zorder=3)
# 产出效率 = 产出/投入 × 100
effs = [100, 94.7, 100, 80.7, 0]
ax2.bar(x + width/2, [o * e/100 if e else 0 for o,e in zip(outs, [100,100,100,80.7,0])],
        width, color=CYAN, label='产出有效', zorder=3)

# 标注效率
for i, w in enumerate(weeks):
    if effs[i] and effs[i] < 100:
        ax2.text(i, outs[i] * 1.04, f'效率 {effs[i]:.0f}%',
                 ha='center', fontsize=9, color=AMBER, fontweight='bold')

ax2.set_ylabel('产量（件·工序）', fontsize=9.5, color=TXT)
ax2.set_xticks(x)
ax2.set_xticklabels([f'{w}\n{labels[i]}' for i,w in enumerate(weeks)],
                    fontsize=8.2, color=MUT)
ax2.legend(loc='upper left', fontsize=8.5, framealpha=.9, facecolor='white')
ax2.set_ylim(0, max(outs) * 1.18)
ax2.set_title('产出效率（投入/产出比）', fontsize=12.5,
              color=INK, fontweight='bold', loc='left', pad=14)

# 说明
ax2.text(.02, .97, 'W44 产出 80.7%（投入 461K 产出 372K），异常偏低；其他周接近 100%',
         transform=ax2.transAxes, fontsize=8.8, color=MUT, va='top',
         bbox=dict(boxstyle='round,pad=.2', fc='white', ec=GRID, alpha=.8))

plt.tight_layout(rect=[0, .04, 1, .96])
p1 = os.path.join(OUT, '图1-2_三厂小簧周报工趋势.png')
plt.savefig(p1, dpi=170, facecolor='white')
plt.close()
print('OK', p1)

# ══════════════════════════════════════════════════════════
# 图 2-3：2.2 报工天数占比
#   横向条形，三段对比（9月/10月/11月），突出当前月
# ══════════════════════════════════════════════════════════
fig, ax = plt.subplots(figsize=(9.0, 4.8))
fig.patch.set_facecolor('white')
ax.set_facecolor('white')
for s in ['top', 'right', 'left']:
    ax.spines[s].set_visible(False)
ax.spines['bottom'].set_color(GRID)
ax.tick_params(colors=TXT, labelsize=11, length=0)
ax.xaxis.grid(True, color=GRID, lw=.8, alpha=.75)
ax.set_axisbelow(True)

months = ['2026-09', '2026-10', '2026-11\n（至3日）']
work_days = [10, 15, 2]
total_days = [30, 31, 3]
pcts    = [33.3, 48.4, 66.7]
colors  = [MUT, BLUE, GREEN]  # 灰=历史，蓝=本月，绿=当前

bars = ax.barh(months, work_days, color=colors, height=.48, zorder=3)
ax.set_xlim(0, max(total_days) * 1.35)

# 标签
for bar, pd, td, pct in zip(bars, work_days, total_days, pcts):
    w = bar.get_width()
    # 工作日数
    ax.text(w + .35, bar.get_y() + bar.get_height()/2,
            f'{pd} 天', ha='left', va='center',
            fontsize=11, fontweight='bold', color=colors[bars.index(bar)])
    # 占比
    ax.text(w + 3.8, bar.get_y() + bar.get_height()/2,
            f'{pct:.1f}%  的 {td} 天', ha='left', va='center',
            fontsize=10, color=TXT)

ax.set_xlabel('有报工天数（天）', fontsize=10, color=TXT)
ax.set_title('报工天数占比：10 月 48.4%（15/31 天）→ 11 月 66.7%（2/3 天，未结束）',
             fontsize=12.5, color=INK, fontweight='bold', pad=14)

# 说明
fig.text(.02, .04,
         '■ 灰色 = 历史参考  ■ 蓝色 = 10 月（基准）■ 绿色 = 11 月（当前，未完）\n'
         '口径说明：10 月应报工工作日 20 天（剔除 3 个周日）；按工作日口径则 15/20 = 75%',
         fontsize=8.8, color=MUT, va='bottom')

plt.tight_layout(rect=[0, .09, 1, .96])
p2 = os.path.join(OUT, '图2-3_报工天数占比.png')
plt.savefig(p2, dpi=170, facecolor='white')
plt.close()
print('OK', p2)
