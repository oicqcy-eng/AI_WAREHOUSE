#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
重庆 sMES 六周趋势小倍数图 —— 三指标，单一坐标轴原则（量纲差异大 -> 分面，绝不做双轴）
配色经 dataviz 校验器验证（dark surface #152238：色带 / 彩度 / CVD分离 / 正常视觉 / 对比度 全 PASS）
  青绿 #2f9e8f  登录人数    琥珀 #c9821f  报工批次    蓝 #5b8fd6  完工到包装批次

取数：agent/mes-implement-expert/tools/query-mes.js --profile cq（重庆独立 sMES 172.16.64.11）
快照日期：2026-12-01　窗口：完整 6 个 ISO 周 2026-10-19 ~ 11-29（11-30 起当周残缺，不入趋势）
完整数据表见同目录 2026-12-01_重庆sMES项目状况.md（table view）
"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm

for f in ("Microsoft YaHei", "SimHei"):
    if any(x.name == f for x in fm.fontManager.ttflist):
        plt.rcParams["font.family"] = f
        break
plt.rcParams["axes.unicode_minus"] = False

weeks = ["W43\n10/19", "W44\n10/26", "W45\n11/02", "W46\n11/09", "W47\n11/16", "W48\n11/23"]

login      = [28, 24, 26, 20, 19, 19]     # 去重活跃账号 / 周
lot_report = [648, 544, 1216, 577, 478, 409]   # 报工批次数 / 周
lot_pack   = [209, 243, 473, 28, 14, 0]   # 到达包装报工点的批次数 / 周

SURFACE  = "#152238"
PANEL    = "#1b2a44"
INK      = "#e8eef6"
INK_2    = "#9fb0c4"
GRID     = "#2c3b56"
BASELINE = "#47586f"
FLAG     = "#ffb454"
COLS     = ["#2f9e8f", "#c9821f", "#5b8fd6"]
DOWN, UP = "▼", "▲"

fig = plt.figure(figsize=(12.6, 9.4), dpi=150)
fig.patch.set_facecolor(SURFACE)
fig.subplots_adjust(left=0.068, right=0.982, top=0.868, bottom=0.115, hspace=0.42)

fig.text(0.068, 0.968, "重庆 sMES 现场使用与报工状况", color=INK, fontsize=19,
         fontweight="bold", va="top")
fig.text(0.068, 0.933, "完整 6 个 ISO 周（2026-10-19 ~ 11-29）　前三周 10/19–11/08  vs  近三周 11/09–11/29",
         color=INK_2, fontsize=10.5, va="top")

specs = [
    ("登录人数", "去重活跃账号 / 周", login,      COLS[0]),
    ("报工批次", "有工序报工的批次数 / 周", lot_report, COLS[1]),
    ("完工批次", "走完到「包装」报工点的批次数 / 周", lot_pack, COLS[2]),
]

x = list(range(6))
for i, (title, unit, data, color) in enumerate(specs):
    ax = fig.add_subplot(3, 1, i + 1)
    ax.set_facecolor(PANEL)

    ax.fill_between(x, data, color=color, alpha=0.13, zorder=1)
    ax.plot(x, data, color=color, lw=2.4, zorder=3, solid_capstyle="round")
    ax.scatter(x, data, s=62, color=color, edgecolor=PANEL, linewidth=1.8, zorder=4)

    # 前三周 / 近三周 分界 —— 实线发丝（规范要求网格与轴线不用虚线）
    ax.axvline(2.5, color=BASELINE, lw=1.0, zorder=2)

    # 选择性直标：首点、极值点、末点（完整数值见 MD 数据表）
    hi, lo = max(data), min(data)
    marked = {0, 5, data.index(hi)}
    if data.index(lo) != data.index(hi):
        marked.add(data.index(lo))
    for xi in sorted(marked):
        ax.annotate(f"{data[xi]}", (xi, data[xi]), textcoords="offset points",
                    xytext=(0, 12), ha="center", color=INK, fontsize=10, fontweight="bold")

    ymin, ymax = lo, hi
    ax.set_ylim(ymin - (ymax - ymin) * 0.32 - 1, ymax + (ymax - ymin) * 0.36 + 1)
    ax.set_xlim(-0.5, 5.5)

    a, b = sum(data[:3]) / 3, sum(data[3:]) / 3
    delta = (b - a) / a * 100 if a else 0
    flag = DOWN if delta < 0 else UP   # 涨跌方向由符号承载，不只靠颜色
    ax.set_title(f"{title}　{unit}", color=INK, fontsize=12.5, fontweight="bold",
                 loc="left", pad=11)
    ax.text(1.0, 1.16, f"前三周均值 {a:,.0f}　→　近三周均值 {b:,.0f}　　{flag} {abs(delta):.0f}%",
            color=INK_2, fontsize=9.6, transform=ax.transAxes, va="bottom", ha="right")
    ax.tick_params(axis="x", colors=INK_2, labelsize=9.5, length=0)
    ax.tick_params(axis="y", colors=INK_2, labelsize=9, length=0)
    ax.set_xticks(x)
    ax.set_xticklabels(weeks if i == 2 else [""] * 6)
    ax.grid(True, axis="y", color=GRID, lw=0.8)
    ax.set_axisbelow(True)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color(BASELINE)

fig.text(0.068, 0.062,
         "口径　登录＝登录期必触发系统服务（权限拉取 / 登录信息清理 / 菜单加载）的去重账号；"
         "报工批次＝TBLWIPLOTLOG_REPORT 去重 LOTNO；完工＝批次到达「包装」类报工点。",
         color=INK_2, fontsize=8.8)
fig.text(0.068, 0.034,
         f"{DOWN} 关键读法　前两条温和回落，第三条断链：4 个包装报工点末次报工分别在 11/07、11/12、11/17、11/19，"
         "W48 全周为 0 —— 中间工序仍在报，成品完工端已停。",
         color=FLAG, fontsize=9.4, fontweight="bold")

out = "delivery/projects/hw-spring-mes/output/c_q_mes/2026-12-01_重庆六周趋势图.png"
fig.savefig(out, facecolor=SURFACE, dpi=150)
print("saved:", out)
