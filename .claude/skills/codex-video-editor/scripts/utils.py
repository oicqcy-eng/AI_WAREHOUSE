"""
utils.py — Codex 视频编辑公共工具函数
提供 FFmpeg/ffprobe 定位、命令执行、时长读取等基础能力。
"""
import json
import os
import shutil
import subprocess
import sys


def find_exe(name: str) -> str:
    """查找可执行文件，优先 PATH，其次常见安装路径（Windows 兜底）"""
    exe = shutil.which(name)
    if exe:
        return exe
    candidates = [
        rf"C:\Program Files\ffmpeg\bin\{name}.exe",
        rf"C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\{name}.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise RuntimeError(f"{name} not found. Install FFmpeg: winget install Gyan.FFmpeg")


FFMPEG = find_exe("ffmpeg")
FFPROBE = find_exe("ffprobe")


def run_ffmpeg(args: list, check: bool = True) -> subprocess.CompletedProcess:
    """执行 ffmpeg 命令（自动前置 -y 由调用方决定）"""
    result = subprocess.run(
        [FFMPEG] + args,
        capture_output=True,
        text=True,
    )
    if check and result.returncode != 0:
        print(result.stderr, file=sys.stderr)
        raise RuntimeError(f"ffmpeg 命令失败 (code {result.returncode})")
    return result


def get_duration(path: str) -> float:
    """读取媒体文件时长（秒），失败返回 0.0"""
    result = subprocess.run(
        [FFPROBE, "-v", "error",
         "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", path],
        capture_output=True, text=True,
    )
    if result.returncode == 0 and result.stdout.strip():
        try:
            return float(result.stdout.strip())
        except ValueError:
            return 0.0
    return 0.0


def get_dimensions(path: str) -> tuple:
    """读取视频宽高，失败返回 (1280, 720)"""
    result = subprocess.run(
        [FFPROBE, "-v", "error",
         "-select_streams", "v:0",
         "-show_entries", "stream=width,height",
         "-of", "json", path],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        return (1280, 720)
    try:
        data = json.loads(result.stdout)
        stream = data.get("streams", [{}])[0]
        return int(stream.get("width", 1280)), int(stream.get("height", 720))
    except Exception:
        return (1280, 720)


def hex_to_rgba(color: str, opacity: float = 1.0) -> tuple:
    """#RRGGBB + opacity -> ffmpeg 可用的 'R/G/B/A' 字符串"""
    c = color.lstrip("#")
    r, g, b = int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)
    return f"{r}/{g}/{b}/{round(opacity, 3)}"


def ensure_output_dir(path: str) -> None:
    d = os.path.dirname(path)
    if d:
        os.makedirs(d, exist_ok=True)
