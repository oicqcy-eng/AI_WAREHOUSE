#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
report-to-pptx 核心脚本（修正版：无模板直出、修复坐标重叠、UTF-8 BOM、参数名安全）
将 MD 报告 / 管控卡 / Excel 进度表 → PPTX
依赖：python-pptx, pandas, openpyxl
"""
import sys
import re
import os
from pathlib import Path
from datetime import datetime
from typing import List, Dict, Any, Optional

try:
    from pptx import Presentation
    from pptx.util import Inches, Pt, Emu
    from pptx.dml.color import RGBColor
    from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
    from pptx.enum.shapes import MSO_SHAPE
except ImportError:
    print("ERROR: python-pptx not installed. Run: pip install python-pptx", file=sys.stderr)
    sys.exit(1)

# 配色（与 report-board 一致）
DARK_BG = RGBColor(0x0A, 0x16, 0x28)      # 深墨蓝
SIGNAL_GREEN = RGBColor(0x00, 0xD9, 0xA6)  # 青绿信号
WARN_AMBER = RGBColor(0xFF, 0xB0, 0x20)    # 琥珀警示
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
LIGHT_GRAY = RGBColor(0xE0, 0xE0, 0xE0)
DARK_GRAY = RGBColor(0x60, 0x60, 0x60)
CARD_BG = RGBColor(0x12, 0x24, 0x40)       # KPI 卡片背景

# 字体
FONT_NAME = "Consolas"
FONT_NAME_CN = "Microsoft YaHei UI"

# 版式常量
SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)
MARGIN_L = Inches(0.5)
MARGIN_R = Inches(0.5)
CONTENT_W = SLIDE_W - MARGIN_L - MARGIN_R
TOP_START = Inches(0.9)
FOOTER_H = Inches(0.35)


def set_slide_bg(slide, color=DARK_BG):
    """设置幻灯片背景色"""
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_textbox(slide, left, top, width, height, text, font_size=14,
                bold=False, color=WHITE, alignment=PP_ALIGN.LEFT,
                font_name=FONT_NAME_CN, line_spacing=1.2):
    """添加文本框"""
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = str(text)
    p.font.size = Pt(font_size)
    p.font.bold = bold
    p.font.color.rgb = color
    p.font.name = font_name
    p.alignment = alignment
    p.space_after = Pt(0)
    p.line_spacing = Pt(int(font_size * line_spacing))
    return txBox


def add_kpi_card(slide, left, top, width, height, label, value, delta=None, delta_good=True):
    """添加 KPI 卡片（色块+数值+环比箭头）"""
    shape = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = CARD_BG
    shape.line.fill.background()

    add_textbox(slide, left + Inches(0.1), top + Inches(0.08), width - Inches(0.2), Inches(0.35),
                label, font_size=11, color=LIGHT_GRAY, bold=False)

    add_textbox(slide, left + Inches(0.1), top + Inches(0.35), width - Inches(0.2), Inches(0.6),
                value, font_size=24, color=WHITE, bold=True, alignment=PP_ALIGN.CENTER)

    if delta:
        delta_color = SIGNAL_GREEN if delta_good else WARN_AMBER
        arrow = "▲" if delta_good else "▼"
        add_textbox(slide, left + Inches(0.1), top + Inches(0.85), width - Inches(0.2), Inches(0.3),
                    f"{arrow} {delta}", font_size=10, color=delta_color, alignment=PP_ALIGN.CENTER)


def md_table_to_ppt_table(slide, md_text, left, top, width, max_rows_per_slide=8):
    """将 MD 表格文本转为 PPT 表格，超行拆页返回剩余文本"""
    lines = [l.strip() for l in md_text.strip().split('\n') if l.strip()]
    if len(lines) < 2 or '|' not in lines[0]:
        return None, md_text

    headers = [c.strip() for c in lines[0].split('|') if c.strip()]
    if len(lines) > 1 and all(c in '-:|' for c in lines[1].replace(' ', '')):
        data_start = 2
    else:
        data_start = 1

    rows_data = []
    for line in lines[data_start:]:
        cells = [c.strip() for c in line.split('|') if c.strip()]
        if len(cells) == len(headers):
            rows_data.append(cells)

    if not rows_data:
        return None, md_text

    n_cols = len(headers)
    col_width = width / n_cols

    row_height = Inches(0.35)
    header_height = Inches(0.4)
    available_h = SLIDE_H - top - FOOTER_H - Inches(0.3)
    max_rows = min(max_rows_per_slide, max(1, int((available_h - header_height) / row_height)))

    page_rows = rows_data[:max_rows]
    remaining_rows = rows_data[max_rows:]

    table_shape = slide.shapes.add_table(
        len(page_rows) + 1, n_cols,
        left, top, width, header_height + len(page_rows) * row_height
    )
    table = table_shape.table

    for i, h in enumerate(headers):
        cell = table.cell(0, i)
        cell.text = h
        for p in cell.text_frame.paragraphs:
            p.font.size = Pt(10)
            p.font.bold = True
            p.font.color.rgb = WHITE
            p.font.name = FONT_NAME_CN
            p.alignment = PP_ALIGN.CENTER
        cell.fill.solid()
        cell.fill.fore_color.rgb = RGBColor(0x1A, 0x2A, 0x4A)

    for r_idx, row in enumerate(page_rows):
        for c_idx, val in enumerate(row):
            cell = table.cell(r_idx + 1, c_idx)
            cell.text = val
            for p in cell.text_frame.paragraphs:
                p.font.size = Pt(9)
                p.font.color.rgb = WHITE
                p.font.name = FONT_NAME_CN
                p.alignment = PP_ALIGN.CENTER
            if r_idx % 2 == 0:
                cell.fill.solid()
                cell.fill.fore_color.rgb = CARD_BG
            else:
                cell.fill.solid()
                cell.fill.fore_color.rgb = DARK_BG

    for i in range(n_cols):
        table.columns[i].width = Emu(int(col_width * 914400))

    if remaining_rows:
        remaining_md = '| ' + ' | '.join(headers) + ' |\n'
        remaining_md += '| ' + ' | '.join(['---'] * n_cols) + ' |\n'
        for row in remaining_rows:
            remaining_md += '| ' + ' | '.join(row) + ' |\n'
        return table_shape, remaining_md

    return table_shape, None


def parse_md_sections(md_content: str) -> List[Dict[str, Any]]:
    """解析 MD 为结构化段落：标题、文本、表格"""
    sections = []
    current = {"type": "text", "content": [], "level": 0}
    in_table = False

    for line in md_content.split('\n'):
        h_match = re.match(r'^(#{1,3})\s+(.+)', line)
        if h_match:
            if current["content"]:
                sections.append(current)
            level = len(h_match.group(1))
            current = {"type": "heading", "level": level, "content": h_match.group(2)}
            sections.append(current)
            current = {"type": "text", "content": [], "level": 0}
            in_table = False
            continue

        if '|' in line and re.search(r'\|[\s\-:]+\|', line):
            if current["type"] != "table":
                if current["content"]:
                    sections.append(current)
                current = {"type": "table", "content": [line]}
                in_table = True
            else:
                current["content"].append(line)
            continue

        if current["type"] == "table" and '|' in line:
            current["content"].append(line)
            continue

        if current["type"] == "table" and '|' not in line:
            sections.append(current)
            current = {"type": "text", "content": [], "level": 0}
            in_table = False

        current["content"].append(line)

    if current["content"]:
        sections.append(current)

    return sections


def build_slide_for_heading(prs, heading_text: str) -> Any:
    """为标题创建新页并写标题，返回 slide 与当前 y 坐标"""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide)
    add_textbox(slide, MARGIN_L, Inches(0.2), CONTENT_W, Inches(0.5),
                heading_text, font_size=20, bold=True, color=SIGNAL_GREEN)
    # 标题下横线
    line_shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, MARGIN_L, Inches(0.68), CONTENT_W, Inches(0.02)
    )
    line_shape.fill.solid()
    line_shape.fill.fore_color.rgb = SIGNAL_GREEN
    line_shape.line.fill.background()
    return slide, Inches(0.9)


def build_ppt_from_md(md_path: str, output_path: str, title: str = "", subtitle: str = ""):
    """主入口：MD → PPTX（无模板直出）"""
    md_text = Path(md_path).read_text(encoding='utf-8')
    sections = parse_md_sections(md_text)

    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H

    # 封面
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide)
    add_textbox(slide, MARGIN_L, Inches(2.0), CONTENT_W, Inches(1.5),
                title or "项目汇报", font_size=36, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)
    add_textbox(slide, MARGIN_L, Inches(3.5), CONTENT_W, Inches(0.8),
                subtitle or f"数据截至 {datetime.now().strftime('%Y-%m-%d %H:%M')}",
                font_size=16, color=SIGNAL_GREEN, alignment=PP_ALIGN.CENTER)
    add_textbox(slide, MARGIN_L, Inches(5.5), CONTENT_W, Inches(0.5),
                "华纬科技 MES 项目", font_size=14, color=LIGHT_GRAY, alignment=PP_ALIGN.CENTER)

    # 目录页
    toc_slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(toc_slide)
    add_textbox(toc_slide, MARGIN_L, Inches(0.3), CONTENT_W, Inches(0.6),
                "目录", font_size=24, bold=True, color=WHITE)
    toc_items = [s["content"] for s in sections if s["type"] == "heading" and s["level"] <= 2]
    for i, item in enumerate(toc_items):
        add_textbox(toc_slide, MARGIN_L, Inches(1.2 + i * 0.45), CONTENT_W, Inches(0.4),
                    f"{i+1}. {item}", font_size=14, color=LIGHT_GRAY)

    # 正文页
    slide = None
    cur_y = None
    for sec in sections:
        if sec["type"] == "heading":
            slide, cur_y = build_slide_for_heading(prs, sec["content"])
            continue

        if sec["type"] == "text":
            text_block = '\n'.join(sec["content"]).strip()
            if text_block and slide:
                # 估算行数，预留空间
                lines = text_block.count('\n') + 1
                est_h = Inches(0.22 * lines + 0.3)
                if cur_y + est_h > SLIDE_H - FOOTER_H - Inches(0.3):
                    slide, cur_y = build_slide_for_heading(prs, "（续）")
                add_textbox(slide, MARGIN_L, cur_y, CONTENT_W, est_h,
                            text_block, font_size=12, color=WHITE, line_spacing=1.4)
                cur_y += est_h

        elif sec["type"] == "table":
            md_tbl = '\n'.join(sec["content"])
            remaining = md_tbl
            while remaining:
                if slide is None or cur_y + Inches(1.0) > SLIDE_H - FOOTER_H - Inches(0.3):
                    slide, cur_y = build_slide_for_heading(prs, "（续）")
                _, remaining = md_table_to_ppt_table(slide, remaining, MARGIN_L, cur_y, CONTENT_W)
                if remaining:
                    slide, cur_y = build_slide_for_heading(prs, "（续）")
                else:
                    # 更新 cur_y 到表格底部（近似）
                    # 表格高度在 md_table_to_ppt_table 内部已算好，这里估算
                    lines_est = remaining.count('\n') + 2 if remaining else 5
                    cur_y += Inches(0.4 + lines_est * 0.35)

    # 页脚
    for i, sl in enumerate(prs.slides):
        if i == 0:  # 封面不加
            continue
        add_textbox(sl, MARGIN_L, SLIDE_H - FOOTER_H, Inches(6), FOOTER_H,
                    f"数据截至 {datetime.now().strftime('%Y-%m-%d %H:%M')}",
                    font_size=8, color=DARK_GRAY)
        add_textbox(sl, SLIDE_W - MARGIN_R - Inches(2), SLIDE_H - FOOTER_H, Inches(2), FOOTER_H,
                    f"{i}/{len(prs.slides)-1}", font_size=8, color=DARK_GRAY, alignment=PP_ALIGN.RIGHT)

    prs.save(output_path)
    print(f"✅ PPTX 生成完成: {output_path}")


def build_ppt_from_excel(xlsx_path: str, output_path: str, sheet_name: Optional[str] = None):
    """Excel 进度轨迹表 → PPTX（仅用 openpyxl，不依赖 pandas to_markdown）"""
    import openpyxl

    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    ws = wb[sheet_name] if sheet_name else wb.active

    # 读取前 30 行、前 12 列
    max_rows = min(30, ws.max_row)
    max_cols = min(12, ws.max_column)

    rows = []
    for r in ws.iter_rows(min_row=1, max_row=max_rows, max_col=max_cols, values_only=True):
        rows.append([str(c) if c is not None else "" for c in r])

    if not rows:
        print("WARN: Excel 无数据", file=sys.stderr)
        return

    # 组装 MD 表格
    headers = rows[0]
    md_tbl = '| ' + ' | '.join(headers) + ' |\n'
    md_tbl += '| ' + ' | '.join(['---'] * len(headers)) + ' |\n'
    for row in rows[1:]:
        md_tbl += '| ' + ' | '.join(row) + ' |\n'

    # 复用 MD 转换
    tmp_md = Path(xlsx_path).with_suffix('.tmp.md')
    tmp_md.write_text(f"# 进度轨迹表\n\n{md_tbl}", encoding='utf-8')
    build_ppt_from_md(str(tmp_md), output_path,
                      "进度轨迹汇报", f"来源: {Path(xlsx_path).name}")
    tmp_md.unlink(missing_ok=True)


def build_ppt_from_control_card(md_path: str, output_path: str):
    """项目管控卡专用：复用通用 MD 转换（六段式结构自动识别标题）"""
    build_ppt_from_md(md_path, output_path,
                      "项目管控卡", "六段式：目标章程/WBS/追踪轨迹/风险登记册/决策请求单/决策落实追踪")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="报告转 PPTX")
    parser.add_argument("input", help="输入文件（.md / .xlsx）")
    parser.add_argument("-o", "--output", help="输出 .pptx 路径")
    parser.add_argument("-t", "--title", default="", help="汇报标题")
    parser.add_argument("-s", "--subtitle", default="", help="副标题")
    parser.add_argument("--type", choices=["md", "excel", "control-card"], default="md", help="输入类型")
    args = parser.parse_args()

    inp = Path(args.input)
    out = Path(args.output) if args.output else inp.with_suffix('_汇报版_' + datetime.now().strftime('%Y-%m-%d') + '.pptx')
    out.parent.mkdir(parents=True, exist_ok=True)

    if args.type == "md":
        build_ppt_from_md(str(inp), str(out), args.title, args.subtitle)
    elif args.type == "excel":
        build_ppt_from_excel(str(inp), str(out))
    elif args.type == "control-card":
        build_ppt_from_control_card(str(inp), str(out))