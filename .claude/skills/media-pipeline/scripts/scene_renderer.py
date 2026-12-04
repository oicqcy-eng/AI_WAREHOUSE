"""
scene-renderer.py — 画面渲染引擎
提供两种能力：
  1. render_slide() : 文字幻灯片（渐变背景 + 居中文字 + 阴影）
  2. render_ken_burns_start() : 生成 Ken Burns 效果的起始帧 PNG
"""
import argparse
import os
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

# 目标分辨率
DEFAULT_WIDTH = 1280
DEFAULT_HEIGHT = 720

# 配色
BG_COLOR_TOP = (26, 26, 46)      # #1a1a2e 深墨蓝
BG_COLOR_BOT = (22, 33, 62)     # #16213e
TEXT_COLOR = (255, 255, 255)
SHADOW_COLOR = (0, 0, 0, 128)


def _load_font(size: int) -> ImageFont.FreeTypeFont:
    """加载中文字体，回退到系统可用字体"""
    candidates = [
        ("C:/Windows/Fonts/msyh.ttc", 0),       # 微软雅黑
        ("C:/Windows/Fonts/simhei.ttf", 0),     # 黑体
        ("C:/Windows/Fonts/arial.ttf", 0),      # Arial
    ]
    for path, idx in candidates:
        try:
            return ImageFont.truetype(path, size)
        except Exception:
            continue
    # 最后兜底：默认字体
    return ImageFont.load_default()


def render_slide(
    text: str,
    output_path: str,
    width: int = DEFAULT_WIDTH,
    height: int = DEFAULT_HEIGHT,
) -> None:
    """
    生成文字幻灯片 PNG：
    - 深色线性渐变背景
    - 白色粗体文字居中，带投影效果
    """
    img = Image.new("RGBA", (width, height), BG_COLOR_TOP)
    draw = ImageDraw.Draw(img)

    # 简单底部渐变叠加
    for y in range(height):
        ratio = y / height
        r = int(BG_COLOR_TOP[0] + (BG_COLOR_BOT[0] - BG_COLOR_TOP[0]) * ratio)
        g = int(BG_COLOR_TOP[1] + (BG_COLOR_BOT[1] - BG_COLOR_TOP[1]) * ratio)
        b = int(BG_COLOR_TOP[2] + (BG_COLOR_BOT[2] - BG_COLOR_TOP[2]) * ratio)
        draw.line([(0, y), (width, y)], fill=(r, g, b, 255))

    # 计算字体大小（根据文本长度自适应）
    font_size = max(36, min(120, int(width / max(len(text), 1))))
    font = _load_font(font_size)

    # 计算居中位置
    bbox = draw.textbbox((0, 0), text, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    x = (width - text_w) // 2
    y = (height - text_h) // 2

    # 绘制阴影（右下方偏移 4px）
    draw.text((x + 4, y + 4), text, font=font, fill=SHADOW_COLOR)
    # 绘制主体文字
    draw.text((x, y), text, font=font, fill=TEXT_COLOR)

    # 转为 RGB 保存为 PNG（显式关闭中间 RGBA 图像释放句柄）
    rgb_img = Image.new("RGB", (width, height), BG_COLOR_TOP)
    rgb_img.paste(img.split()[0], mask=img.split()[3])
    img.close()  # 释放源图句柄，避免 Windows 文件锁
    rgb_img.save(output_path, "PNG")


def render_ken_burns_frame(
    image_path: str,
    output_path: str,
    zoom_level: float = 1.1,
    width: int = DEFAULT_WIDTH,
    height: int = DEFAULT_HEIGHT,
) -> None:
    """
    生成 Ken Burns 效果的单帧（用于 ffmpeg zoompan 的输入）。
    zoom_level=1.1 表示放大到 110%（边缘会裁切，产生推近效果）。
    """
    try:
        src = Image.open(image_path).convert("RGB")
        sw, sh = src.size
        # 缩放使图片覆盖 1280x720，保持宽高比（letterbox 或 crop）
        scale = max(width / sw, height / sh)
        new_w = int(sw * scale * zoom_level)
        new_h = int(sh * scale * zoom_level)
        resized = src.resize((new_w, new_h), Image.LANCZOS)
        # 居中裁剪到目标尺寸
        left = (new_w - width) // 2
        top = (new_h - height) // 2
        cropped = resized.crop((left, top, left + width, top + height))
        cropped.save(output_path, "PNG")
    except Exception as e:
        print(f"WARN: Ken Burns 帧生成失败 ({image_path}): {e}", file=sys.stderr)
        # 降级：纯色占位图
        render_slide("⚠ 图片加载失败", output_path, width, height)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="画面渲染")
    sub = parser.add_subparsers(dest="command", required=True)

    # render-slide
    p_slide = sub.add_parser("slide", help="生成文字幻灯片")
    p_slide.add_argument("--text", required=True)
    p_slide.add_argument("--output", required=True)
    p_slide.add_argument("--width", type=int, default=DEFAULT_WIDTH)
    p_slide.add_argument("--height", type=int, default=DEFAULT_HEIGHT)

    # ken-burns-frame
    p_kb = sub.add_parser("ken-burns", help="生成 Ken Burns 起始帧")
    p_kb.add_argument("--input", required=True, help="源图片路径")
    p_kb.add_argument("--output", required=True)
    p_kb.add_argument("--zoom", type=float, default=1.1)
    p_kb.add_argument("--width", type=int, default=DEFAULT_WIDTH)
    p_kb.add_argument("--height", type=int, default=DEFAULT_HEIGHT)

    args = parser.parse_args()

    if args.command == "slide":
        render_slide(args.text, args.output, args.width, args.height)
    elif args.command == "ken-burns":
        render_ken_burns_frame(args.input, args.output, args.zoom, args.width, args.height)
