#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成 report-to-pptx 基础模板 hw-report-base.pptx
16:9、6 种版式（封面/目录/指标卡/表格/风险/结论）、深墨蓝配色
"""
from pathlib import Path
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor

DARK_BG = RGBColor(0x0A, 0x16, 0x28)
SIGNAL_GREEN = RGBColor(0x00, 0xD9, 0xA6)
WARN_AMBER = RGBColor(0xFF, 0xB0, 0x20)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

out = Path(__file__).parent.parent / "templates" / "hw-report-base.pptx"
out.parent.mkdir(parents=True, exist_ok=True)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

# 6 张空白版式页作为模板骨架
layout_names = ["封面", "目录", "指标卡页", "明细表格页", "风险/待办页", "结论页"]
for name in layout_names:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = DARK_BG
    # 标记版式名（后续生成时可识别/删除）
    box = slide.shapes.add_textbox(Inches(0.3), Inches(0.2), Inches(3), Inches(0.3))
    p = box.text_frame.paragraphs[0]
    p.text = f"[模板版式: {name}]"
    p.font.size = Pt(8)
    p.font.color.rgb = RGBColor(0x40, 0x50, 0x60)

prs.save(str(out))
print(f"✅ 模板已生成: {out}")
