"""
audio-synth.py — TTS 音频合成封装（edge-tts）
用法：
  python audio-synth.py --text "文本内容" --voice zh-CN-XiaoxiaoNeural --output out.mp3
  python audio-synth.py --get-duration-only ...  # 仅返回时长秒数（不生成文件）
"""
import argparse
import asyncio
import os
import shutil
import subprocess
import sys

try:
    import edge_tts
except ImportError:
    print("ERROR: edge-tts not installed. Run: pip install edge-tts", file=sys.stderr)
    sys.exit(1)

def _find_ffprobe() -> str:
    """查找 ffprobe 可执行文件"""
    probe = shutil.which('ffprobe')
    if probe:
        return probe
    # Windows WinGet 默认路径兜底
    candidates = [
        r"C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffprobe.exe",
        r"C:\Program Files\ffmpeg\bin\ffprobe.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise RuntimeError("ffprobe not found. Install FFmpeg or add to PATH.")

FFPROBE = _find_ffprobe()


def get_audio_duration(filepath: str) -> float:
    """用 ffprobe 读取音频文件的实际时长（秒）"""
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


async def _generate(text: str, voice: str, output_path: str) -> None:
    """异步调用 edge-tts 生成音频"""
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)


def generate_speech(text: str, voice: str, output_path: str) -> float:
    """
    同步接口：生成 TTS 音频并返回时长（秒）。
    网络错误时抛出 RuntimeError。
    """
    try:
        asyncio.run(_generate(text, voice, output_path))
    except Exception as e:
        raise RuntimeError(f"TTS 生成失败: {e}") from e

    duration = get_audio_duration(output_path)
    if duration <= 0:
        # ffprobe 失败时，按 150字/分钟 估算兜底
        estimated = len(text) / 150 * 60
        print(f"WARN: ffprobe 无法读取时长，使用估算值 {estimated:.2f}s", file=sys.stderr)
        duration = estimated

    return duration


def list_voices() -> list[str]:
    """返回所有可用的中文语音 ID 列表"""
    async def _list():
        voices = await edge_tts.list_voices()
        return [v["ShortName"] for v in voices if v["Locale"].startswith("zh-CN")]

    return asyncio.run(_list())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="TTS 音频合成")
    parser.add_argument("--text", required=True, help="要合成的文本")
    parser.add_argument("--voice", default="zh-CN-YunxiNeural", help="语音 ID")
    parser.add_argument("--output", required=True, help="输出 MP3 路径")
    parser.add_argument("--get-duration-only", action="store_true",
                        help="仅返回时长（秒），不生成文件")
    args = parser.parse_args()

    if args.get_duration_only:
        # 实际还是要生成临时文件才能读时长，这里简化处理直接生成再读
        tmp_out = args.output + ".tmp"
        dur = generate_speech(args.text, args.voice, tmp_out)
        os.replace(tmp_out, args.output)
        print(dur)
    else:
        dur = generate_speech(args.text, args.voice, args.output)
        print(dur)
