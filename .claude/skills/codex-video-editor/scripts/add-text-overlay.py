"""
文本叠加功能：将文本叠加到视频上，支持位置、字体、颜色、背景等参数。
"""
import subprocess
import sys
import os


def ensure_output_dir(path):
    d = os.path.dirname(path)
    if d:
        os.makedirs(d, exist_ok=True)


def run_ffmpeg(args):
    """执行 ffmpeg 命令，返回结果"""
    result = subprocess.run(
        args,
        capture_output=True,
        text=True
    )
    if result.returncode != 0:
        print(f"ERROR: ffmpeg failed with: {result.stderr}", file=sys.stderr)
        sys.exit(1)
    return result


def add_text_to_video(
    input_path: str,
    output_path: str,
    text: str,
    position: str = "bottom-center",
    font_size: int = 48,
    font_color: str = "#FFFFFF",
    bg_color: str = "#000000",
    bg_opacity: float = 0.6,
    duration: float = 0.0
):
    """
    将文本叠加到视频上
    position: top-left, top-center, top-right, bottom-left, bottom-center, bottom-right, center
    """
    # 确保输出目录存在
    ensure_output_dir(output_path)

    # 计算字体大小（根据文本长度自适应）
    font_size = max(36, min(120, int(1280 / max(len(text), 1))))

    # 将位置转换为 ffmpeg 参数
    position_map = {
        "top-left": "x=20:y=20",
        "top-center": "x=620:y=20",
        "top-right": "x=1240:y=20",
        "bottom-left": "x=20:y=700",
        "bottom-center": "x=620:y=700",
        "bottom-right": "x=1240:y=700",
        "center": "x=620:y=350"
    }
    pos_param = position_map.get(position, "x=620:y=350")

    # 创建滤镜字符串
    filter_complex = f"""
        drawtext=
            text='{text}':
            fontcolor={font_color}:
            fontsize={font_size}:
            fontfile='Arial':
            x={pos_param.split(':')[0]}:
            y={pos_param.split(':')[1]}:
            box=1:
            boxcolor={bg_color}@{(bg_opacity * 255):.0f}:
            boxborderw=5
    """

    if duration > 0:
        # 只显示指定时长，使用 fade-in/fade-out
        filter_complex += f"""
            fade=t=in:st={duration*0.5}:d={duration*0.2}:
            fade=t=out:st={duration*0.8}:d={duration*0.2}
        """
        filter_complex = f"[0:v]{filter_complex} [v][v2];[v][v2]overlay={pos_param}"
    else:
        # 全程显示
        filter_complex = f"[0:v]{filter_complex} [v][v2];[v][v2]overlay={pos_param}"

    # 执行 ffmpeg
    args = [
        "-y",
        "-i", input_path,
        "-vf", filter_complex,
        "-c:a", "copy",
        output_path
    ]

    run_ffmpeg(args)
    print(f"文本叠加完成: {text} -> {output_path}")