---
name: media-pipeline
description: >
  自媒体视频生成 Skill — 五条路径：全自动化流水线(auto-pipeline)、图文转短视频(image-seq-to-vid)、AI数字人口播(talking-head)、竖版生成层(gen, v0.2)、批量生成(batch-gen, v0.2)。
  Use when: 用户说"帮我做一个视频""生成视频""把图片做成视频""做个口播视频""自媒体视频""自动出片""把主题做成竖版短视频""批量出片"。
  边界：已有素材的剪/转/加特效 → ffmpeg-skill；单条视频精修 → codex-video-editor；本 Skill = 从主题/素材到成片的生成与批量。
version: 0.2.0
lastUpdated: 2026-12-13
---

# Media Pipeline — 自媒体视频生成

为 Claude Code 用户提供一键式自媒体视频生成能力，无需离开对话即可产出 MP4 视频。

## Skill 边界（触发词不重叠）

| 用户意图 | 归属 Skill |
|---------|-----------|
| 剪/切/加字幕/转场/调色/响度/导出**已有素材** | `ffmpeg-skill` |
| 单条已有视频的**精修特效**（多轨合成/高级转场） | `codex-video-editor` |
| **从主题/brief 到成片**的生成、批量出片、竖版短视频 | 本 Skill |

## 五种模式

### A. 全自动化流水线（auto-pipeline）— 横版 1280×720
输入主题 → 自动扩写分镜 → 生成配音+画面 → 拼接成片。

**触发词**："帮我做个关于XX的视频"、"自动出片"、"/video-auto <主题>"

**用法**：
```powershell
.\scripts\auto-pipeline.ps1 -Topic "量子计算入门" -Voice zh-CN-YunxiNeural
.\scripts\auto-pipeline.ps1 -Topic "MES系统报工流程" -Style education -OutputDir .\output
```
注意：输出为横版 1280×720。需要竖版请用 gen 模式（D）。

### B. 图文转短视频（image-seq-to-vid）— 横版 1280×720
投喂图片目录 → Ken Burns 动效 + crossfade 过渡 → 幻灯片视频。

**触发词**："把图做成视频"、"图片转视频"、"/video-img <目录>"

**用法**：
```powershell
.\scripts\image-seq-to-vid.ps1 -ImageDir ".\photos\trip"
.\scripts\image-seq-to-vid.ps1 -ImageDir ".\product_images" -DurationPerSlide 5
```

### C. AI 数字人口播（talking-head）— 骨架，范围外
输入脚本 + 选择虚拟形象 → 调用外部 API 生成口播视频（骨架实现，需外接 D-ID/HeyGen）。

**触发词**："虚拟主持人"、"口播视频"、"/video-talking-head"

### D. 生成层（gen）— v0.2，双形态输出（竖 1080×1920 / 横 1920×1080，按投放平台选）
brief → storyboard.json（契约校验）→ 双形态渲染（模板按形态选：portrait-template / landscape-template）→ QC 门禁 → MP4 + manifest。
**全能单入口，瀑布式降级**，不是菜单。形态不限死：同一 storyboard 换 `--resolution` 出不同形态，对应不同投放平台。

**触发词**："把XX做成短视频"、"出个 TikTok/Shorts/YouTube 片"、"9:16 / 16:9 视频"、"批量出片"

**用法**（真实入口是 Node 脚本，无 ps1 包装层——此前文档引用的 gen-video.ps1/batch-gen.ps1 从未创建，已作废）：
```powershell
# 单条：preset 直带（零配置）+ 形态
node .\gen\scripts\gen-video.mjs --mode preset --preset cleanup-satisfaction --resolution portrait --output .\output

# 单条：Claude 撰写 storyboard（默认免费路径，无 Key）
node .\gen\scripts\gen-video.mjs --mode llm --theme "3个清洁小技巧" --resolution landscape --output .\output

# 批量：rows.json 每行一条 brief → N 个成片
node .\gen\scripts\gen-video.mjs --batch --rows-file .\gen\rows.json --resolution portrait --output .\output

# 形态：--resolution portrait|landscape|square（缺省读 storyboard.format，再缺省 portrait）。
# 竖版素材关键词自动追加 "vertical" 提高命中率；横版素材天然命中率高。
```

**瀑布顺序（缺上游自动降级，绝不硬失败）**：
1. 脚本来源：`T0 preset`（presets/ 零配置）→ `T1 会话内 Claude 撰写`（默认，免费）→ `T2 外部 LLM`（config 驱动，可选）
2. 素材来源：自带 footage → Coverr（**免 Key 已失效：2026-12 实测返回 401 Invalid API_KEY**，待申请 Key 或摘除）→ Pexels（**仅存量 Key，新发已暂停**）→ Pixabay（免费 Key，**视频走 /api/videos/ 端点**）→ 纯图形合成。竖版需求在关键词后追加 "vertical" 提命中率（Pixabay orientation 参数实测无效）
3. TTS：edge-tts（默认，**pin ≥7.4.2**）；可选层 Kokoro/Azure 仅 config 驱动，不影响主干
4. Worker：`clamp(min(cores-2, floor((RAM_GB-3.5)/0.30)), 1, 8)`（13.8GB/16核机实测上限 8）

**QC 门禁（每次渲染必过）**：
- `hyperframes check --json`（lint+运行时+布局重叠+WCAG 对比度）
- 响度 -16 LUFS（±1 LU）
- ffprobe 出口复核 width/height 等于所选形态真值表（portrait=1080×1920 / landscape=1920×1080，见 gen/validate-storyboard.mjs 的 RESOLUTIONS）/ 帧率偏差 <1 / AAC 音轨
- 任一 FAIL → manifest 该行标 `qc_failed`，文件保留供排查，不进可发布清单

**产出契约**：`manifest.json` 每行：
```json
{"row":1,"status":"qc_passed|qc_failed","video_path":"...","resolution":"portrait","orientation":"portrait","width":1080,"height":1920,"fps_expected":30,"fps_actual":30,"template":"portrait-template","qc_reason":"","render_time_sec":12.3}
```
批量断点续跑：重跑跳过 `status=qc_passed` 行。

### E. 批量生成（batch-gen）— v0.2 新增
`node .\gen\scripts\gen-video.mjs --batch --rows-file .\gen\rows.json`：一行 brief 一个成片，走 hyperframes 原生 `--batch <rows.json> --json`，
`--batch-fail-fast` 可控，manifest 逐行落盘，断点续跑。`--resolution` 同 D 节，可出双形态。

## 前置依赖

| 组件 | 版本要求 | 检查命令 |
|------|---------|---------|
| FFmpeg | ≥ 5.0（本机 9.0.2-full） | `ffmpeg -version` |
| Python | 3.11+（**本机无 python3 命令，用 `py -3` 或绝对路径**） | `py -3 --version` |
| edge-tts | **≥ 7.4.2**（旧版 Sec-MS-GEC token 断连） | `pip show edge-tts` |
| Pillow | ≥ 9.0（A/B 模式） | `py -3 -c "import PIL; print(PIL.__version__)"` |
| Node | 22+（D/E 模式） | `node -v` |
| hyperframes | npm pin 0.10.36（labs/ 内，Apache-2.0） | `npx hyperframes --version` |
| npm 网络 | **必须走代理 127.0.0.1:7897，一次性 env，不落盘** | `export HTTP_PROXY/HTTPS_PROXY` |

## 输出规范（默认）

- 生成层（D/E）双形态，按 `--resolution` 选（缺省 portrait）：
  - portrait：1080×1920，30fps（ASMR 类 24fps），H.264 + AAC，-16 LUFS，yuv420p
  - landscape：1920×1080，同上编码口径
  - 其余档（square / 4k / 1440p / 720p / 480p）hyperframes 均支持，720p/480p 低于 G1 目标规格，QC 会告警提醒
  - 形态由 composition 模板画幅决定（竖→portrait-template，横→landscape-template），**不能**靠 --resolution 把竖版模板渲成横版（hyperframes 实测直接拒）
- 横版旧模式（A/B）：1280×720，2Mbps，AAC 192kbps（保持既有口径，勿混用）
- 字幕烧录（TikTok 逐词）：ASS `PlayResX:1080 PlayResY:1920`、`wrap_unicode=0`、UTF-8 无 BOM、
  `ass=` filter 只吃 .ass（喂 .srt 直接失败）；详见 `references/caption-gotchas.md`

## 故障排查

| 症状 | 原因 | 处置 |
|------|------|------|
| edge-tts 403/连接断 | token 轮换（Sec-MS-GEC） | 升级 `edge-tts>=7.4.2`；长期 fallback Azure Speech |
| 批量中途 OOM | worker × 行数超限 | 降 `--batch-concurrency`（默认 1）；查 manifest 断点续跑 |
| check 报布局重叠 | 组件超框/负 margin | 看 `check --json` 定位组件，调 PlayRes 尺寸 |
| 中文字幕乱码 | GBK 未转码 | 转 UTF-8 无 BOM；或 `subtitles=...:charenc=GBK`（仅 subtitles filter） |
| npm 装包超时 | 没走代理 | `export HTTP_PROXY=http://127.0.0.1:7897 HTTPS_PROXY=...` 后重试 |
| 竖版出成横版 | 组合作用 `data-width/height` 仍 1280×720 | `--resolution portrait` 必须与组合作宽高比匹配（1080:1920） |

## 文件结构

```
media-pipeline/
├── SKILL.md
├── scripts/            # A/B 模式旧脚本（横版，保留）
├── gen/                # D/E 模式 v0.2 新脚本（双形态生成层）
│   ├── scripts/gen-video.mjs   # 单一入口（--mode preset|llm|manual|batch，--resolution 双形态）
│   ├── lib/batch-gen.mjs      # 批量（gen-video 的 batch 模式调用）
│   ├── lib/fetch-media.mjs    # 素材瀑布（Coverr→Pexels→Pixabay；无 key 自动降级纯图形）
│   ├── lib/storyboard.mjs     # 故事板来源瀑布 + readJson/GEN_DIR 等
│   ├── validate-storyboard.mjs# 契约真源（含 RESOLUTIONS 形态真值表）
│   └── config.json            # 素材源 Key（pixabay_api_key 已授权入仓，用户 2026-12-14）
├── presets/            # T0 preset 库（数据；目前为空，preset 模式需先建文件）
├── labs/hyperframes/   # npm pin 0.10.36（Runtime Deps 锁定，勿删）
│   ├── portrait-template/     # 9:16 模板（1080×1920）
│   ├── landscape-template/    # 16:9 模板（1920×1080）
│   └── ...
└── references/         # 参考卡（API notes / 字幕 gotchas / TTS 阶梯）
```
