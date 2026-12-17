#!/usr/bin/env python3
"""
advanced-transitions.py —— 多片段 xfade 转场引擎（真实现）

设计原则（对应 CLAUDE.md「代码/结构优先于文字规则」）：
  1. 参数以 argv 数组交给 ffmpeg，绝不在 shell 里拼 filter 字符串。
     PowerShell 把 "$xd:offset" 解析成作用域限定变量 → 展开成 duration==28。
     本脚本从根上不经过 shell 插值，该类坑不再存在。
  2. 转场名不写死在文档里，运行时从 ffmpeg 二进制 -h filter=xfade 解析。
     文档与实现不可能漂移（实测 SKILL.md 旧写法 wipe-left/zoom-out 均非法）。
  3. offset 由 ffprobe 实测时长反算，不接受手填。
     手填 offset 对短素材必然越界（25.43s 素材填 28 → 非法）。
  4. 参与 xfade 的每一路视频都在分支末端强制 fps/sar/pix_fmt 归一。
     否则报 "input link main timebase (1/30) do not match ... (1/90000)"。
  5. 同一路输入被消费多次时必须显式 split，否则 ffmpeg 静默复用同一份。
"""

import argparse
import os
import re
import subprocess
import sys

# Windows 控制台默认 GBK，直接 print 中文会变乱码（与 bat 的 GBK 坑同源）。
# 注意不要用 "python -X utf8"：该参数必须紧贴解释器名，写在脚本名之后会被
# 当成脚本参数，脚本自己再 reconfigure 才可靠。
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from utils import FFMPEG, FFPROBE, run_ffmpeg, get_duration, get_dimensions, ensure_output_dir

# 竖屏素材放进横屏画布时，背景模糊强度
BLUR_SIGMA = 20
# 宽高比差异超过该阈值才判定为「朝向不一致」，需模糊填充
AR_EPS = 0.02


def list_xfade_transitions():
    """从 ffmpeg 二进制读取合法 xfade 转场名 —— 真源在二进制，不在文档。"""
    result = subprocess.run([FFMPEG, "-hide_banner", "-h", "filter=xfade"],
                            capture_output=True, text=True)
    names = []
    for line in result.stdout.splitlines():
        m = re.match(r"\s+([a-z][a-z0-9]*)\s+-?\d+\s+\.\.FV", line)
        if m:
            names.append(m.group(1))
    return names


def normalize_transition(name, valid):
    """把文档里常见的 hyphen 写法擦平到二进制合法名（wipe-left -> wipeleft）。"""
    key = re.sub(r"[-_\s]", "", name or "").lower()
    if key in valid:
        return key
    raise SystemExit(
        f"非法转场名 '{name}'。该 ffmpeg 版本合法取值：{', '.join(sorted(valid))}"
    )


def has_audio(path):
    result = subprocess.run(
        [FFPROBE, "-v", "error", "-select_streams", "a",
         "-show_entries", "stream=index", "-of", "csv=p=0", path],
        capture_output=True, text=True)
    return bool(result.stdout.strip())


def build_video_pad(index, width, height, fps, blur_fill, label):
    """构造一路视频输入到 xfade-ready 分支。

    归一必须落在分支末端：fps -> setsar -> format。
    朝向不一致时走「模糊背景 + 居中前景」，需要 split 显式分叉。
    """
    if blur_fill:
        return (
            f"[{index}:v]fps={fps},split=2[{label}_bg_src][{label}_fg_src];"
            f"[{label}_bg_src]scale={width}:{height}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height},gblur=sigma={BLUR_SIGMA}[{label}_bg];"
            f"[{label}_fg_src]scale={width}:{height}:force_original_aspect_ratio=decrease[{label}_fg];"
            f"[{label}_bg][{label}_fg]overlay=(W-w)/2:(H-h)/2,"
            f"setsar=1,format=yuv420p,setpts=PTS-STARTPTS[{label}]"
        )
    return (
        f"[{index}:v]fps={fps},"
        f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black,"
        f"setsar=1,format=yuv420p,setpts=PTS-STARTPTS[{label}]"
    )


def compute_offsets(durations, fade):
    """反算每一级 xfade 的 offset。

    xfade 语义：输出 = 前段正常播到 offset，再与后段交叉 fade 秒。
    链式：offset_k = 已累计输出长度 - fade；累计 += 下一段时长 - fade。
    """
    if fade <= 0:
        raise SystemExit("--duration 必须 > 0")
    if fade >= min(durations):
        raise SystemExit(
            f"转场时长 {fade}s 不合法：最短素材只有 {min(durations):.2f}s"
        )
    offsets, acc = [], durations[0]
    for k in range(1, len(durations)):
        off = acc - fade
        if off <= 0:
            raise SystemExit(f"第 {k} 级 offset 计算结果 {off:.2f}s <= 0，素材过短")
        offsets.append(round(off, 3))
        acc = acc + durations[k] - fade
    return offsets, acc


def apply_transitions(clips, output, transition, fade, width, height,
                      fps, blur_fill, audio, crf, preset):
    valid = list_xfade_transitions()
    transition = normalize_transition(transition, valid)

    durations, dims = [], []
    for c in clips:
        if not os.path.exists(c):
            raise SystemExit(f"素材不存在: {c}")
        durations.append(get_duration(c))
        dims.append(get_dimensions(c))

    target_ar = width / height
    needs_blur = []
    for (w, h) in dims:
        src_ar = w / h if h else 1.0
        needs_blur.append(abs(src_ar - target_ar) > AR_EPS)

    offsets, expected = compute_offsets(durations, fade)

    parts = []
    labels = []
    for i, clip in enumerate(clips):
        label = f"v{i}"
        labels.append(label)
        # --no-blur-fill 时统一 pad；否则朝向不一致的那一路走模糊填充
        do_blur = blur_fill and needs_blur[i]
        parts.append(build_video_pad(i, width, height, fps, do_blur, label))

    # 视频转场链：每一级 xfade 之后再归一一次，保证下一级 xfade 的 timebase 一致
    cur = labels[0]
    for k, off in enumerate(offsets):
        nxt = f"xf{k}"
        parts.append(
            f"[{cur}][{labels[k + 1]}]"
            f"xfade=transition={transition}:duration={fade}:offset={off},"
            f"fps={fps},setsar=1,format=yuv420p[{nxt}]"
        )
        cur = nxt

    args = ["-hide_banner", "-loglevel", "error", "-y"]
    for c in clips:
        args += ["-i", c]

    audio_labels = None
    if audio:
        flags = [has_audio(c) for c in clips]
        if not any(flags):
            print("所有素材均无音轨，输出为无声视频。", file=sys.stderr)
            audio = False
        else:
            # 缺音轨的素材补一段等长静音，避免 acrossfade 时间轴错位
            silence_for = [i for i, f in enumerate(flags) if not f]
            for i in silence_for:
                args += ["-f", "lavfi",
                         "-i", f"anullsrc=r=48000:cl=mono"]
            audio_labels = []
            for i, clip in enumerate(clips):
                in_idx = i if i not in silence_for else len(clips) + silence_for.index(i)
                label = f"a{i}"
                audio_labels.append(label)
                if flags[i]:
                    parts.append(
                        f"[{in_idx}:a]aformat=sample_rates=48000:channel_layouts=mono,"
                        f"asetpts=PTS-STARTPTS[{label}]"
                    )
                else:
                    parts.append(
                        f"[{in_idx}:a]atrim=0:{durations[i]},"
                        f"aformat=sample_rates=48000:channel_layouts=mono,"
                        f"asetpts=PTS-STARTPTS[{label}]"
                    )
            a_cur = audio_labels[0]
            for k in range(1, len(audio_labels)):
                a_nxt = f"ax{k}"
                parts.append(
                    f"[{a_cur}][{audio_labels[k]}]"
                    f"acrossfade=d={fade}:c1=tri:c2=tri[{a_nxt}]"
                )
                a_cur = a_nxt

    args += ["-filter_complex", ";".join(parts), "-map", f"[{cur}]"]
    if audio:
        args += ["-map", f"[{a_cur}]"]
    args += [
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(crf),
        "-preset", preset, "-profile:v", "high", "-level", "3.1",
        "-movflags", "+faststart",
    ]
    if audio:
        args += ["-c:a", "aac", "-b:a", "128k"]
    else:
        args += ["-an"]
    args.append(output)

    ensure_output_dir(output)
    print(f"转场: {transition}  交叉时长: {fade}s  片段数: {len(clips)}")
    print("offset(由实测时长反算): " + ", ".join(f"{o}s" for o in offsets))
    print(f"预期成片时长: {expected:.2f}s")
    run_ffmpeg(args)

    actual = get_duration(output)
    if abs(actual - expected) > 0.5:
        print(f"警告：实际 {actual:.2f}s 与预期 {expected:.2f}s 偏差 >0.5s",
              file=sys.stderr)
    size_mb = os.path.getsize(output) / 1048576
    print(f"完成: {output}  ({actual:.2f}s, {size_mb:.1f} MB)")


def main():
    p = argparse.ArgumentParser(
        description="多片段 xfade 转场引擎（offset 自动反算 / fps 自动归一 / 竖屏自动模糊填充）")
    src = p.add_mutually_exclusive_group()
    src.add_argument("--input", nargs="+", help="按播放顺序列出素材路径")
    src.add_argument("--input-dir", help="按文件名顺序使用目录内全部 mp4/mov/mkv")
    p.add_argument("--output", required=True)
    p.add_argument("--transition", default="fade",
                   help="xfade 转场名（用 --list-transitions 查合法值；hyphen 写法自动擦平）")
    p.add_argument("--duration", type=float, default=1.0, help="交叉转场时长（秒）")
    p.add_argument("--width", type=int, default=1280)
    p.add_argument("--height", type=int, default=720)
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--no-blur-fill", action="store_true",
                   help="朝向不一致时改用黑边 pad，不做模糊背景填充")
    p.add_argument("--no-audio", action="store_true", help="丢弃音频，输出无声")
    p.add_argument("--crf", type=int, default=20,
                   help="画质（越小越好；自媒体快速预览可用 28，成片建议 18-23）")
    p.add_argument("--preset", default="medium")
    p.add_argument("--list-transitions", action="store_true",
                   help="打印该 ffmpeg 的合法转场名后退出")
    a = p.parse_args()

    if a.list_transitions:
        print("\n".join(sorted(list_xfade_transitions())))
        return

    if a.input_dir:
        exts = (".mp4", ".mov", ".mkv", ".m4v", ".avi", ".webm")
        clips = sorted(os.path.join(a.input_dir, f)
                       for f in os.listdir(a.input_dir)
                       if f.lower().endswith(exts))
        if not clips:
            raise SystemExit(f"目录内没有视频素材: {a.input_dir}")
    else:
        clips = a.input

    if len(clips) < 2:
        raise SystemExit("转场至少需要 2 段素材")

    apply_transitions(
        clips, a.output, a.transition, a.duration, a.width, a.height,
        a.fps, (not a.no_blur_fill), (not a.no_audio), a.crf, a.preset)


if __name__ == "__main__":
    main()
