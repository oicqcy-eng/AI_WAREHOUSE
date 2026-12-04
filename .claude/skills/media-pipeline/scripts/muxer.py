"""
muxer.py — 视频混流封装（ffmpeg）
功能：
  1. slide_to_video() : 单张幻灯片 + 音频 → MP4
  2. concat_scenes()  : 多段 MP4 拼接成最终视频
"""
import os
import shutil
import subprocess
import sys

def _find_ffmpeg() -> str:
    """查找 ffmpeg 可执行文件"""
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    candidates = [
        r"C:\Program Files\ffmpeg\bin\ffmpeg.exe",
        r"C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise RuntimeError("ffmpeg not found. Install FFmpeg or add to PATH.")

def _find_ffprobe() -> str:
    probe = shutil.which('ffprobe')
    if probe:
        return probe
    candidates = [
        r"C:\Program Files\ffmpeg\bin\ffprobe.exe",
        r"C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffprobe.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise RuntimeError("ffprobe not found.")

FFMPEG = _find_ffmpeg()
FFPROBE = _find_ffprobe()


def _run_ffmpeg(args: list, check: bool = True) -> subprocess.CompletedProcess:
    """执行 ffmpeg 命令，返回 CompletedProcess"""
    return subprocess.run(
        [FFMPEG] + args,
        capture_output=True,
        text=True,
        check=False,
    )


def slide_to_video(
    slide_image: str,
    audio_path: str,
    output_path: str,
    width: int = 1280,
    height: int = 720,
) -> None:
    """
    将单张静态图片和一段音频合成为 MP4。
    使用 -loop 1 让图片循环播放至音频结束。
    """
    # 读取音频实际时长
    dur = _get_audio_duration(audio_path)
    if dur <= 0:
        dur = 5.0  # 兜底

    result = _run_ffmpeg([
        "-y",
        "-loop", "1",
        "-i", slide_image,
        "-i", audio_path,
        "-c:v", "libx264",
        "-t", str(dur),
        "-pix_fmt", "yuv420p",
        "-vf", f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
               f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2",
        "-c:a", "aac",
        "-b:a", "192k",
        "-shortest",
        output_path,
    ])

    if result.returncode != 0:
        raise RuntimeError(f"slide_to_video 失败:\n{result.stderr}")

    if not os.path.exists(output_path):
        raise RuntimeError(f"输出文件未生成: {output_path}")


def concat_scenes(
    scene_videos: list,
    output_path: str,
) -> None:
    """
    使用 concat demuxer 拼接多个 MP4 片段。
    scene_videos: 完整路径列表，按顺序拼接。
    """
    if not scene_videos:
        raise ValueError("scene_videos 不能为空")

    # 写 concat list 文件（路径含空格时用单引号包裹）
    list_path = output_path + ".list"
    lines = []
    for v in scene_videos:
        safe = v.replace("'", "'\\''")
        lines.append(f"file '{safe}'")
    with open(list_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    result = _run_ffmpeg([
        "-y",
        "-f", "concat",
        "-safe", "0",
        "-i", list_path,
        "-c", "copy",
        output_path,
    ])

    os.remove(list_path)  # 清理 list 文件

    if result.returncode != 0:
        raise RuntimeError(f"concat 失败:\n{result.stderr}")

    if not os.path.exists(output_path):
        raise RuntimeError(f"输出文件未生成: {output_path}")


def _get_audio_duration(filepath: str) -> float:
    """用 ffprobe 读取音频时长（秒）"""
    try:
        result = subprocess.run(
            [
                FFPROBE,
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                filepath,
            ],
            capture_output=True,
            text=True,
            timeout=10,
        )
        if result.returncode == 0 and result.stdout.strip():
            return float(result.stdout.strip())
    except Exception:
        pass
    return 0.0


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--cmd", choices=["slide-to-video", "concat"], required=True)
    parser.add_argument("--input-image", help="幻灯片 PNG 路径（slide-to-video 用）")
    parser.add_argument("--input-audio", help="音频 MP3 路径（slide-to-video 用）")
    parser.add_argument("--input-files", nargs="+", help="待拼接的 MP4 路径列表（concat 用）")
    parser.add_argument("--output", required=True, help="输出 MP4 路径")
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=720)
    args = parser.parse_args()

    if args.cmd == "slide-to-video":
        slide_to_video(args.input_image, args.input_audio, args.output, args.width, args.height)
    elif args.cmd == "concat":
        concat_scenes(args.input_files, args.output)
