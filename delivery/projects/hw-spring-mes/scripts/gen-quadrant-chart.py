# -*- coding: utf-8 -*-
"""三厂小簧数采 IO 采集 47 台四象限散点图
横轴 = 业务价值 (1-10)   纵轴 = 实施成本/难度 (1-10)
点大小 = 台数            颜色 = 象限归属 (P0/P1/P2/P3)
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
TEAL  = '#2E9C8E'   # P0 推荐
CYAN  = '#4A90B8'   # P1 评估
AMBER = '#D99A3C'   # P2 观望
SLATE = '#8B9AAC'   # P3 规避
TXT   = '#2A3542'
GRID  = '#DDE3E9'
MUT   = '#7A8794'

OUT = 'delivery/projects/hw-spring-mes/output/o2o_20261104'
os.makedirs(OUT, exist_ok=True)

# 11 家厂商散点数据（业务价值, 实施成本, 台数, 名称）
vendors = [
    ('精业机械', 9, 2, 16, TEAL),
    ('创宇科技', 8, 2, 10, TEAL),
    ('麦斯max', 7, 3,  5, TEAL),
    ('光虹机械', 6, 6,  2, CYAN),
    ('凯镭迪',   5, 7,  3, CYAN),
    ('杭州卓易特', 5, 6, 2, CYAN),
    ('自如行自动化', 4, 5, 2, AMBER),
    ('浙江万能', 3, 5,  3, AMBER),
    ('湖北江一特', 3, 6, 1, AMBER),
    ('SIMCO',    2, 8,  2, SLATE),
    ('华纬自研', 3, 7,  1, SLATE),
]

fig, ax = plt.subplots(figsize=(13.6, 8.2))
fig.patch.set_facecolor('white')
ax.set_facecolor('white')

# 四象限背景色（半透明）
ax.axvspan(4.5, 10.5, ymin=0.5, ymax=1.0, color=CYAN, alpha=.07)      # P1 高价值高成本
ax.axvspan(0,   4.5, ymin=0.5, ymax=1.0, color=AMBER, alpha=.05)      # P2 低价值高成本
ax.axvspan(0,   4.5, ymin=0,    ymax=0.5, color=SLATE, alpha=.04)      # P3 低价值低成本
ax.axvspan(4.5, 10.5, ymin=0,    ymax=0.5, color=TEAL,  alpha=.08)      # P0 高价值低成本

# 分隔虚线
ax.axhline(4.5, color=GRID, lw=1.2, ls='--', alpha=.8)
ax.axvline(4.5, color=GRID, lw=1.2, ls='--', alpha=.8)

# 象限标签（大字，放角上）
quad_labels = [
    (6.5, 7.5, '象限 II\n战略投资\nP1', CYAN),
    (2.0, 7.5, '象限 IV\n规避\nP3', SLATE),
    (2.0, 1.8, '象限 III\n观望\nP2', AMBER),
    (6.5, 1.8, '象限 I\n速赢\nP0', TEAL),
]
for x, y, label, color in quad_labels:
    ax.text(x, y, label, fontsize=13, color=color, ha='center', va='center',
            fontweight='bold', alpha=.85)

# 散点：半径按台数比例缩放
scale = 550 / 16  # 16 台 → 半径 ~550 pts^2
for name, val, cost, n, color in vendors:
    r = (n / 16) ** 0.5 * 14
    ax.scatter(val, cost, s=r, c=color, alpha=.82, edgecolors='white',
               linewidths=1.6, zorder=5, label=f'{name}({n})' if n >= 5 else None)
    # 标签：大台数放点上，小台数放旁边
    off_x = 0.38 if name not in ('SIMCO', '华纬自研', '湖北江一特') else -0.55
    off_y = 0.35
    ax.annotate(f'{name}\n{n}台', (val, cost),
                textcoords='offset points', xytext=(off_x, off_y),
                ha='center', va='bottom', fontsize=9, color=color,
                fontweight='bold' if n >= 5 else 'normal',
                bbox=dict(boxstyle='round,pad=.12', fc='white', ec='none', alpha=.82))

# 坐标轴
ax.set_xlim(0, 11)
ax.set_ylim(0, 11)
ax.set_xlabel('业务价值评分（1-10）', fontsize=12, color=TXT)
ax.set_ylabel('实施成本/难度评分（1-10）', fontsize=12, color=TXT)
ax.set_title('三厂小簧数采 IO 采集 47 台 · 四象限优先级分布', fontsize=15,
             color=INK, fontweight='bold', pad=14)
ax.grid(True, color=GRID, lw=.6, alpha=.5)
ax.set_axisbelow(True)

# 图例（简化：只显示象限色块 + 合计）
from matplotlib.patches import Patch
legend_elements = [
    Patch(facecolor=TEAL,  alpha=.82, label=f'P0 速赢（31 台）'),
    Patch(facecolor=CYAN,  alpha=.82, label=f'P1 评估（7 台 · 战略投资）'),
    Patch(facecolor=AMBER, alpha=.82, label=f'P2 观望（6 台 · 暂缓）'),
    Patch(facecolor=SLATE, alpha=.82, label=f'P3 规避（3 台 · 不推）'),
]
ax.legend(handles=legend_elements, loc='lower right', fontsize=9.5,
          framealpha=.95, facecolor='white', edgecolor=GRID,
          handlelength=1.6, scatterpoints=1)

# 底部说明
fig.text(.5, .018,
         'IT 建议：优先推进 P0（精业16+创宇10+麦斯5=31台），选1-2台P1试点，P2/P3本轮搁置；\n'
         '24 台未安装控制器的前置任务与 47 台相同（确定IO采集方案 / 确认是否升级设备），并入同批决策，不单独拍板',
         ha='center', fontsize=9, color=MUT)

plt.tight_layout(rect=[0, .045, 1, .955])
p = os.path.join(OUT, '图5-1_三厂小簧IO采集四象限47台.png')
plt.savefig(p, dpi=170, facecolor='white')
plt.close()
print('OK', p)
