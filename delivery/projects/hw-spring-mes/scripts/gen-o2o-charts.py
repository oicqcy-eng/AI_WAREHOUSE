# -*- coding: utf-8 -*-
"""总监 O2O 议题图示：三厂小簧数采 105 台 + 一厂大簧数采 28 台

设计要点：分组条形图不能在上面画"跨条相加"的阈值线（68/37 是求和结果，
横轴上无对应位置）。表达"可交付 vs 前置未完成"的二分，用单条堆叠图。
"""
import os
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

INK   = '#16283C'
TEAL  = '#2E9C8E'   # 已完成
CYAN  = '#4A90B8'   # 鼎捷侧在办
SKY   = '#6FAEC7'   # 部分数采
AMBER = '#D99A3C'   # 设备侧阻塞 / 卡采购
SLATE = '#8B9AAC'   # 未启动
GRID  = '#DDE3E9'
TXT   = '#2A3542'
MUT   = '#7A8794'

OUT = 'delivery/projects/hw-spring-mes/output/o2o_20261104'
os.makedirs(OUT, exist_ok=True)


def style(ax, grid_axis='x'):
    ax.set_facecolor('white')
    for s in ['top', 'right', 'left']:
        ax.spines[s].set_visible(False)
    ax.spines['bottom'].set_color(GRID)
    ax.tick_params(colors=TXT, labelsize=10, length=0)
    if grid_axis == 'x':
        ax.xaxis.grid(True, color=GRID, lw=.8, alpha=.75)
    else:
        ax.yaxis.grid(True, color=GRID, lw=.8, alpha=.75)
    ax.set_axisbelow(True)


# ══════════════════════════════════════════════════════════════
# 图 2-1：三厂小簧数采 105 台
#   上：单条堆叠 —— 鼎捷可完成 37 vs 前置未完成 68（二分，横轴有意义）
#   下：四分类横向条形 —— 各状态台数
# ══════════════════════════════════════════════════════════════
fig = plt.figure(figsize=(12.4, 6.9))
fig.patch.set_facecolor('white')
gs = fig.add_gridspec(2, 1, height_ratios=[.62, 1.05], hspace=.62,
                      left=.10, right=.965, top=.80, bottom=.075)

fig.suptitle('议题二 · 三厂小簧数采最终结果（105 台）',
             fontsize=16, color=INK, fontweight='bold', x=.10, ha='left', y=.965)
fig.text(.10, .905, '数据口径：客户《2026-11-2 华纬三厂小簧数采推进汇报表》10-26 刷新列（权威版）',
         fontsize=9.5, color=MUT)
fig.text(.10, .868, '较 11-02 上午版：XJ75/XJ76、XM13 改列「鼎捷调试」，「需沟通厂商」类别取消',
         fontsize=9.5, color=MUT)

# —— 上：堆叠条 ——
ax1 = fig.add_subplot(gs[0])
style(ax1, 'x')
seg = [('已完成 30', 30, TEAL), ('鼎捷调试 7', 7, CYAN),
       ('通电未调试 44', 44, AMBER), ('未安装控制器 24', 24, SLATE)]
left = 0
for name, v, c in seg:
    ax1.barh([0], [v], left=left, color=c, height=.50,
             edgecolor='white', linewidth=1.8)
    ax1.text(left + v/2, 0, f'{v}', ha='center', va='center',
             fontsize=14, fontweight='bold',
             color='white' if c != SLATE else '#33414F')
    left += v

# 二分括注（堆叠图上，横轴位置真实对应）
ax1.annotate('', xy=(0, .50), xytext=(37, .50),
             arrowprops=dict(arrowstyle='|-|,widthA=.35,widthB=.35',
                             color=TEAL, lw=1.5))
ax1.text(18.5, .74, '鼎捷可完成 37 台', ha='center', fontsize=10.5,
         color=TEAL, fontweight='bold')
ax1.annotate('', xy=(37, .50), xytext=(105, .50),
             arrowprops=dict(arrowstyle='|-|,widthA=.35,widthB=.35',
                             color=AMBER, lw=1.5))
ax1.text(71, .74, '前置未完成 68 台', ha='center', fontsize=10.5,
         color=AMBER, fontweight='bold')

ax1.set_xlim(0, 105)
ax1.set_ylim(-.62, 1.05)
ax1.set_yticks([])
ax1.set_xlabel('台数', fontsize=10, color=TXT)
ax1.set_title('交付能力二分：37 台可控，68 台卡在设备侧', fontsize=12.5,
              color=INK, fontweight='bold', loc='left', pad=30)

# —— 下：四分类横向条形 ——
ax2 = fig.add_subplot(gs[1])
style(ax2, 'x')
rows = [('已完成', '数采已跑通，数据可用', 30, TEAL),
        ('鼎捷调试', '鼎捷侧在办（含 XJ75/XJ76/XM13）', 7, CYAN),
        ('通电未调试', '设备已通电，等厂商开放通讯/接口', 44, AMBER),
        ('未安装控制器', '等控制器硬件采购安装', 24, SLATE)]
ys = list(range(len(rows)))
for (name, note, v, c), y in zip(rows, ys):
    ax2.barh([y], [v], color=c, height=.56)
    ax2.text(v + 1.4, y, f'{v} 台', va='center', fontsize=11.5,
             fontweight='bold', color=TXT)
    ax2.text(1.4, y, name, va='center', fontsize=11, fontweight='bold',
             color='white')
    ax2.text(1.4, y - .34, note, va='center', fontsize=8.6,
             color='white', alpha=.92)
ax2.set_yticks([])
ax2.set_xlim(0, 56)
ax2.set_ylim(-.62, len(rows) - .42)
ax2.set_xlabel('台数', fontsize=10, color=TXT)
ax2.set_title('四分类明细：前置未完成 68 台 = 通电未调试 44 + 未安装控制器 24',
              fontsize=12.5, color=INK, fontweight='bold', loc='left', pad=12)

p1 = os.path.join(OUT, '图2-1_三厂小簧数采105台.png')
plt.savefig(p1, dpi=170, facecolor='white')
plt.close()
print('OK', p1)


# ══════════════════════════════════════════════════════════════
# 图 4-1：一厂大簧数采 28 台
#   上：单条堆叠 —— 已完成 4 vs 未完工 24
#   下：按阻塞原因横向条形（每条对应真实卡点）
# ══════════════════════════════════════════════════════════════
fig = plt.figure(figsize=(12.4, 6.9))
fig.patch.set_facecolor('white')
gs = fig.add_gridspec(2, 1, height_ratios=[.62, 1.05], hspace=.62,
                      left=.10, right=.965, top=.80, bottom=.075)

fig.suptitle('议题四 · 一厂大簧数采最终结果（28 台）',
             fontsize=16, color=INK, fontweight='bold', x=.10, ha='left', y=.965)
fig.text(.10, .905, '数据口径：客户《2026-10-29 一厂大簧数采整合总表》（现场最新进度）',
         fontsize=9.5, color=MUT)
fig.text(.10, .868, '验收截止 2026-11-14｜涉及 6 条产线｜任务池 36 条已闭环 16 条（44%）',
         fontsize=9.5, color=MUT)

ax1 = fig.add_subplot(gs[0])
style(ax1, 'x')
for name, v, c in [('已完成 4', 4, TEAL), ('未完工 24', 24, AMBER)]:
    pass
segs = [('已完成 4', 4, TEAL),
        ('IO采集待购盒 10', 10, AMBER),
        ('已安装未调试 8', 8, CYAN),
        ('已安装部分数采 4', 4, SKY),
        ('未安装 2', 2, SLATE)]
left = 0
for name, v, c in segs:
    ax1.barh([0], [v], left=left, color=c, height=.50,
             edgecolor='white', linewidth=1.8)
    ax1.text(left + v/2, 0, f'{v}', ha='center', va='center', fontsize=13,
             fontweight='bold', color='white' if c != SLATE else '#33414F')
    left += v
ax1.annotate('', xy=(0, .50), xytext=(4, .50),
             arrowprops=dict(arrowstyle='|-|,widthA=.3,widthB=.3',
                             color=TEAL, lw=1.5))
ax1.text(2, .74, '已完成 4', ha='center', fontsize=10.5, color=TEAL, fontweight='bold')
ax1.annotate('', xy=(4, .50), xytext=(28, .50),
             arrowprops=dict(arrowstyle='|-|,widthA=.3,widthB=.3',
                             color=AMBER, lw=1.5))
ax1.text(16, .74, '未完工 24 台', ha='center', fontsize=10.5,
         color=AMBER, fontweight='bold')
ax1.set_xlim(0, 28)
ax1.set_ylim(-.62, 1.05)
ax1.set_yticks([])
ax1.set_xlabel('台数', fontsize=10, color=TXT)
ax1.set_title('交付缺口：仅 4 台跑通，24 台未完工', fontsize=12.5,
              color=INK, fontweight='bold', loc='left', pad=30)

ax2 = fig.add_subplot(gs[1])
style(ax2, 'x')
rows = [
    ('IO采集待购盒', '卡在 IO 盒采购，逾期 26 天（10 台卷簧机全依赖）', 10, AMBER),
    ('已安装未调试', '卡在厂商未提供通信信息/点位地址、串口模块待换', 8, CYAN),
    ('已安装部分数采', '回火炉仪表多，卡在需加装 8 口交换机', 4, SKY),
    ('已完成', '安装调试完成，数据已校对', 4, TEAL),
    ('未安装', '鼎捷北辰模块更换后方可安装', 2, SLATE),
]
ys = list(range(len(rows)))
for (name, note, v, c), y in zip(rows, ys):
    ax2.barh([y], [v], color=c, height=.56)
    ax2.text(v + .18, y, f'{v} 台', va='center', fontsize=11.5,
             fontweight='bold', color=TXT)
    ax2.text(.22, y, name, va='center', fontsize=10.5, fontweight='bold',
             color='white')
    ax2.text(.22, y - .34, note, va='center', fontsize=8.4,
             color='white', alpha=.93)
ax2.set_yticks([])
ax2.set_xlim(0, 13.2)
ax2.set_ylim(-.62, len(rows) - .42)
ax2.set_xlabel('台数', fontsize=10, color=TXT)
ax2.set_title('按阻塞原因拆分：10 台卡采购、8 台卡点位地址，均为外部依赖',
              fontsize=12.5, color=INK, fontweight='bold', loc='left', pad=12)

p2 = os.path.join(OUT, '图4-1_一厂大簧数采28台.png')
plt.savefig(p2, dpi=170, facecolor='white')
plt.close()
print('OK', p2)
