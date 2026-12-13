"""
多轨合成功能：将多个视频和音频轨道组合成最终视频
"""
import subprocess
import sys
import os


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


def compose_tracks(
    video_tracks: list,
    audio_tracks: list,
    audio_volumes: list = None,
    output_path: str = "output.mp4"
):
    """
    合成多轨视频和音频

    video_tracks: 列表，如 ["video1.mp4", "overlay.mp4"]
    audio_tracks: 列表，如 ["voiceover.mp3", "background.mp3"]
    audio_volumes: 列表，如 [1.0, 0.3]，对应 audio_tracks 的音量
    output_path: 输出文件路径
    """
    # 确保输出目录存在
    ensure_output_dir(output_path)

    # 创建 concat list 文件
    concat_list = output_path + ".list"
    lines = []

    # 视频轨道
    for v in video_tracks:
        safe_path = v.replace("'", "'\\''")
        lines.append(f"file '{safe_path}'")

    # 音频轨道
    for i, a in enumerate(audio_tracks):
        safe_path = a.replace("'", "'\\''")
        volume = 1.0
        if audio_volumes and i < len(audio_volumes):
            volume = float(audio_volumes[i])
        lines.append(f"[{i}] file '{safe_path}' volume {volume}")

    # 写入文件
    with open(concat_list, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    # 执行 ffmpeg 合成
    args = [
        "-y",
        "-f", "concat",
        "-safe", "0",
        "-i", concat_list,
        "-c", "copy",
        output_path
    ]

    run_ffmpeg(args)

    # 清理临时文件
    os.remove(concat_list)
    print(f"多轨合成完成: {output_path}")


# 辅助函数
def ensure_output_dir(path):
    d = os.path.dirname(path)
    if d:
        os.makedirs(d, exist_ok=True)


def get_duration(path):
    """读取媒体文件时长（秒），失败返回 0.0"""
    result = subprocess.run(
        ["ffprobe", "-v", "error",
         "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", path],
        capture_output=True, text=True
    )
    if result.returncode == 0 and result.stdout.strip():
        try:
            return float(result.stdout.strip())
        except ValueError:
            return 0.0
    return 0.0


if __name__ == "__main__":
    # 解析命令行参数
    import argparse
    parser = argparse.ArgumentParser(description="多轨合成视频")
    parser.add_argument("--video-tracks", nargs="+", required=True, help="视频轨道路径列表")
    parser.add_argument("--audio-tracks", nargs="+", required=True, help="音频轨道路径列表")
    parser.add_argument("--audio-volumes", nargs="+", help="音频轨道音量，逗号分隔")
    parser.add_argument("--output", required=True, help="输出路径")

    args = parser.parse_args()

    # 处理音频音量
    audio_volumes = None
    if args.audio_volumes:
        audio_volumes = [float(v) for v in args.audio_volumes]

    compose_tracks(
        video_tracks=args.video_tracks,
        audio_tracks=args.audio_tracks,
        audio_volumes=audio_volumes,
        output_path=args.output
    )