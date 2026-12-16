# v0.3 前置 spike 记录（2026-12-16）

## S1 edge-tts 词边界

- **edge-tts 7.4.2 不产出 `WordBoundary` chunk**（实测 chunk 类型普查：`{"SentenceBoundary": 1, "audio": N}`）。
- **`SentenceBoundary` 可用**：字段 `offset/duration`（单位 100ns ticks，÷10_000_000 得秒）+ `text`，按句顺序返回，实测 3 句连续无间隙。
- **Ruling：spec 的 `captions.mode=word` 在 v0.3 实现为「句级」**（edge-tts 只有句级时序；中文逐单字烧录本就是 spec §6.6 判定的过碎粒度）。manifest 字段名保持 `caption_grain: "sentence"`，不叫 word，避免撒谎。
- 代价：若用户期待逐词弹字幕，视觉上是逐句换行（中文短视频通行做法，风险低）。

## S2 hyperframes 素材音轨行为

- 最小 composition（`data-has-audio="true"` 的 `<video>`）draft 渲染 6s → 成片 **含 aac 音轨，且是素材真实音轨**（非静音占位）。
- 素材为 **HEVC**，hyperframes 渲染时**转码成 h264**（成片 ffprobe = h264+aac 1080×1920 30fps）。
- 音轨实测 **-21.1 LUFS**（自然音）→ 印证 `keep_normalized` 必须走 loudnorm 到目标 -16/-14，QC 第 3 关按 `audio_mode` 判定。
- 音轨保留写法锁定：`<video ... playsinline data-has-audio="true">`（保留原声）/ `<video ... muted playsinline>`（strip 模式）。
- 渲染警告可忽略：`No deterministic font mapping for Microsoft YaHei` → 生产模板按 spec §6.2 走本地 @font-face（.ttc），不靠系统字体映射。
- **根元素契约**（零时长报错排查所得）：根 div 必须带 `data-composition-id` + `data-start` + `data-duration` + `data-width` + `data-height` + `data-fps`；子元素 `class="clip"` 自带时间轴即可，无需 GSAP。

## S3 项目目录外绝对素材路径

- **绝对路径（`D:/副业/...`）直接可用**：渲染成功（602KB 成片，无警告）。
- 加 `--refuse-outside-files` 则素材加载失败（`media_load_failed`，成片仅 10KB 黑帧）——该 flag 是显式安全开关，默认关闭。
- **Ruling：维持 spec §6.3 的物化策略**（素材复制到 `tmp/gen/<run>/<row>/assets/`），理由：①`hyperframes.json` 的 `media.autoProxy` 会为每个项目目录建 `.hyperframes/video-state.json` 缓存，共享目录会跨行污染（v0.2 已踩过 vo.mp3 串台）；②物化后每行可独立清理。绝对路径能力保留为逃生口（单条调试可跳过物化）。

## S4 whisper CPU 转写（31.6s 素材 + 6s 裁剪）

- `py -m whisper --model base --language zh`：6s 素材（含自然音/音乐，无人声）墙钟 **15.1s**（首跑含模型加载；base.pt 已缓存，CPU FP32）。
- **幻听确认**：输出「只能一封去年寂寞 / 站一的心」——对无人声素材编造文本，与上游警告一致。
- **Ruling：v0.3 不启用「源自带口播 → whisper 转写 → 字幕」分支**。理由：①无人声素材必幻听（而解压类素材大多无人声）；②6s→15s 的墙钟（>2.5×素材时长，含加载）会显著拉长批量。该分支列为 A2 后的 follow-up（需先做 has_speech 预筛，如 ffmpeg volumedetect/静音检测）。
- 字幕时序唯一来源 = edge-tts `SentenceBoundary`（S1）+ 手工 segment。

## S4 hold-last-frame（Task 4 补验）

- 3s `<video>`（muted）放进 6s 槽：渲染成功（8.0MB 成片），t=4s 抽帧实测 = **素材末帧保持**（不是黑屏，不是循环）。
- 与上游 format.md 口径一致（"a slot shorter than the video goes blank；反向 = hold 末帧"）。
- 结论：footage_holds 行在 manifest 里如实记 hold 秒数即可，模板侧无需特殊处理；素材 < 档位时长时尾部画面静止是**可接受行为**（解压类短片常短于档位），QC 不因 hold 判失败，但必须在 manifest 让调用者知情。
