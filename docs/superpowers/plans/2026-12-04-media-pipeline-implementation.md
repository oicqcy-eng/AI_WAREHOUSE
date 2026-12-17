# media-pipeline Skill 实施计划

> **目标**：在 `.claude/skills/media-pipeline/` 下搭建三条自媒体视频生成路径的 Skill。
> **架构**：共享渲染引擎（scene-renderer.py / audio-synth.py）+ 三个模式脚本（auto-pipeline.ps1 / image-seq-to-vid.ps1 / talking-head 占位符）+ SKILL.md 入口。
> **技术栈**：PowerShell 5.1 + Python 3.11 + FFmpeg 9.0.2 + edge-tts 7.2.8 + Pillow 12.3.0
> **Spec**：docs/superpowers/plans/2026-12-04-media-pipeline-design.md

## Global Constraints

- Windows 11 / PowerShell 5.1 语法兼容（不用 `-split` 等新特性、不用 `[long]` 默认推断）
- Python 用全路径 `"C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe"` 调用
- FFmpeg 用全路径 `"C:/Program Files/ffmpeg/bin/ffmpeg.exe"` 和 `ffprobe.exe`
- 临时文件统一写到 `$env:TEMP/media-pipeline-<random>/`，脚本退出前必须清理
- 所有输出视频分辨率 1280×720，码率 2Mbps，aac 192kbps
- 中文编码统一 UTF-8（PS 脚本内嵌代码块用 `Out-File -Encoding UTF8`）
- 错误处理：任何子步骤失败立即 exit 1 并打印错误原因，不清理临时目录时保留路径供调试

## Review Focus

1. **语音时长与画面时长不匹配** → 测试：audio-synth.py 返回 duration 是否准确被 muxer.py 用于 ffmpeg `-t` 参数
2. **图片序列排序不稳定** → 测试：image-seq-to-vid.ps1 按自然顺序排序（img1,img2,img10 而非 img1,img10,img2）
3. **edge-tts 网络异常无重试** → 测试：audio-synth.py 在网络不可达时给出明确错误信息
4. **临时目录未清理导致磁盘膨胀** → 测试：完成路径后 temp 目录已不存在
5. **FFmpeg concat demuxer 文件路径含空格** → 测试：视频路径含空格的 case

---

### Task 1: 项目骨架 + smoke test

**Files:**
- Create: `.claude/skills/media-pipeline/SKILL.md`
- Create: `.claude/skills/media-pipeline/references/voice-options.md`
- Create: `.claude/skills/media-pipeline/tests/smoke.test.js`
- Create: `.superpowers/sdd/2026-12-04-media-pipeline-design/TODO.md`（进度记录）

**Interfaces:**
- Consumes: （无前置任务）
- Produces: Skill 入口描述（供 Claude 识别触发词）；smoke test 验证所有脚本文件存在且可解析

- [ ] **Step 1: Write the failing test**

```javascript
// .claude/skills/media-pipeline/tests/smoke.test.js
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const SKILL_ROOT = path.resolve(__dirname, '../');

function assertExists(relPath, label) {
  const full = path.join(SKILL_ROOT, relPath);
  if (!fs.existsSync(full)) throw new Error(`${label} 不存在: ${relPath}`);
  return full;
}

function assertExecutablePs1(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  // 检查 script 有 param block 或 main logic（非空）
  if (content.trim().length < 50) throw new Error(`${filePath} 内容过短，疑似空壳`);
}

describe('media-pipeline smoke test', () => {
  test('SKILL.md 存在且包含 description', () => {
    const p = assertExists('SKILL.md', 'SKILL.md');
    const content = fs.readFileSync(p, 'utf8');
    expect(content).toMatch(/name:/);
    expect(content).toMatch(/description:/i);
  });

  test('references/voice-options.md 存在', () => {
    assertExists('references/voice-options.md', 'voice-options.md');
  });

  test('scripts/ 目录下四个脚本文件都存在且非空', () => {
    const scripts = [
      'scripts/auto-pipeline.ps1',
      'scripts/image-seq-to-vid.ps1',
      'scripts/scene-renderer.py',
      'scripts/audio-synth.py',
    ];
    scripts.forEach(s => {
      const full = assertExists(s, s);
      assertExecutablePs1(full);
    });
  });

  test('scripts/muxer.py 存在', () => {
    assertExists('scripts/muxer.py', 'muxer.py');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node .claude/skills/media-pipeline/tests/smoke.test.js`（或用 jest mocha 等价命令）
Expected: FAIL — 文件尚未创建

- [ ] **Step 3: Create all skeleton files**

创建以下目录和空壳文件（SKILL.md 含 frontmatter + 使用说明；其余脚本含参数声明和 help text）：

```
.claude/skills/media-pipeline/
├── SKILL.md
├── references/
│   └── voice-options.md
├── scripts/
│   ├── auto-pipeline.ps1
│   ├── image-seq-to-vid.ps1
│   ├── scene-renderer.py
│   ├── audio-synth.py
│   └── muxer.py
└── tests/
    └── smoke.test.js
```

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS — 所有文件存在且非空

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/media-pipeline/
git commit -m "feat(media-pipeline): 项目骨架 + smoke test"
```

---

### Task 2: audio-synth.py（TTS 封装层）

**Files:**
- Modify: `.claude/skills/media-pipeline/scripts/audio-synth.py`
- Create: `.claude/skills/media-pipeline/tests/test_audio_synth.py`

**Interfaces:**
- Consumes: edge-tts 7.2.8 API
- Produces: `generate_speech(text: str, voice: str, output_path: str) -> float` 返回音频秒数；`list_voices() -> list[str]` 返回可用中文语音列表

- [ ] **Step 1: Write failing test**

```python
# tests/test_audio_synth.py
import unittest
import os
import tempfile
from audio_synth import generate_speech, list_voices

class TestAudioSynth(unittest.TestCase):
    def test_list_voices_returns_chinese_voices(self):
        voices = list_voices()
        zh_voices = [v for v in voices if v.startswith('zh-CN')]
        self.assertGreater(len(zh_voices), 0, "应至少有一个 zh-CN 语音")

    def test_generate_speech_creates_file(self):
        with tempfile.NamedTemporaryFile(suffix='.mp3', delete=False) as f:
            out_path = f.name
        try:
            duration = generate_speech("你好世界", "zh-CN-XiaoxiaoNeural", out_path)
            self.assertTrue(os.path.exists(out_path), "输出文件应被创建")
            self.assertGreater(duration, 0, "duration 应为正数")
        finally:
            if os.path.exists(out_path):
                os.unlink(out_path)

    def test_generate_speech_duration_reasonable(self):
        with tempfile.NamedTemporaryFile(suffix='.mp3', delete=False) as f:
            out_path = f.name
        try:
            duration = generate_speech("这是一段测试文本。", "zh-CN-YunxiNeural", out_path)
            # 6个字约 1-2 秒
            self.assertLessEqual(duration, 5.0, "duration 不应超过 5 秒")
        finally:
            if os.path.exists(out_path):
                os.unlink(out_path)

if __name__ == '__main__':
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `"C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe" -m pytest tests/test_audio_synth.py -v`
Expected: FAIL — module not found

- [ ] **Step 3: Implement audio-synth.py**

使用 edge-tts 异步 API，用 asyncio.run() 包装；用 ffprobe 读取输出 MP3 的实际时长（比估算更可靠）。

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/media-pipeline/scripts/audio-synth.py .claude/skills/media-pipeline/tests/test_audio_synth.py
git commit -m "feat(media-pipeline): audio-synth.py TTS 封装层"
```

---

### Task 3: scene-renderer.py（画面渲染引擎）

**Files:**
- Modify: `.claude/skills/media-pipeline/scripts/scene-renderer.py`
- Create: `.claude/skills/media-pipeline/tests/test_scene_renderer.py`

**Interfaces:**
- Consumes: Pillow 12.3.0
- Produces: `render_slide(text: str, output_path: str, width: int=1280, height: int=720)` → None
  `render_ken_burns(image_path: str, output_path: str, duration: float)` → None（单帧冻结缩放的 PNG）

- [ ] **Step 1: Write failing test**

```python
import unittest
import os
import tempfile
from scene_renderer import render_slide, render_ken_burns

class TestSceneRenderer(unittest.TestCase):
    def test_render_slide_creates_output(self):
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as f:
            out = f.name
        try:
            render_slide("测试标题", out)
            self.assertTrue(os.path.exists(out))
            from PIL import Image
            img = Image.open(out)
            self.assertEqual(img.size, (1280, 720))
        finally:
            if os.path.exists(out):
                os.unlink(out)

    def test_render_slide_chinese_text(self):
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as f:
            out = f.name
        try:
            render_slide("量子计算入门", out)
            self.assertTrue(os.path.exists(out))
        finally:
            if os.path.exists(out):
                os.unlink(out)

if __name__ == '__main__':
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL — module not found

- [ ] **Step 3: Implement scene-renderer.py**

- `render_slide()`：深色渐变背景（#1a1a2e → #16213e），白色微软雅黑文字居中，阴影效果
- `render_ken_burns()`：生成一个从原图缩放到 110% 的单帧 PNG（zoompan filter 的源帧）
- 中文字体回退：优先「微软雅黑」→「SimHei」→「Arial Unicode MS」

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/media-pipeline/scripts/scene-renderer.py .claude/skills/media-pipeline/tests/test_scene_renderer.py
git commit -m "feat(media-pipeline): scene-renderer.py 画面渲染引擎"
```

---

### Task 4: muxer.py（视频混流封装）

**Files:**
- Modify: `.claude/skills/media-pipeline/scripts/muxer.py`
- Create: `.claude/skills/media-pipeline/tests/test_muxer.py`

**Interfaces:**
- Consumes: ffmpeg 可执行文件路径
- Produces:
  - `concat_scenes(scene_images: list[str], audio_segments: list[tuple[str,float]], output_path: str)` → None
  - `slide_to_video(slide_image: str, audio_path: str, output_path: str, target_res: tuple=(1280,720))` → None（单个分镜合成，供测试）

- [ ] **Step 1: Write failing test**

```python
import unittest
import os
import tempfile
import subprocess
from muxer import slide_to_video

FFMPEG = r"C:\Program Files\ffmpeg\bin\ffmpeg.exe"

class TestMuxer(unittest.TestCase):
    def test_slide_to_video_creates_mp4(self):
        # 需要真实的图片和音频才能跑完整测试
        # 这里只验证 ffmpeg 可访问 + 基础逻辑
        result = subprocess.run([FFMPEG, '-version'], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, "ffmpeg 应可执行")

    def test_concat_scenes_signature(self):
        # 接口存在性测试
        from muxer import concat_scenes
        self.assertTrue(callable(concat_scenes))

if __name__ == '__main__':
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL — concat_scenes 不存在

- [ ] **Step 3: Implement muxer.py**

- `slide_to_video()`：`ffmpeg -loop 1 -i slide.png -i audio.mp3 -c:v libx264 -t <duration> -pix_fmt yuv420p -c:a aac -b:a 192k output.mp4`
- `concat_scenes()`：为每个分镜生成 temp mp4，然后写 concat list 文件，用 `ffmpeg -f concat -safe 0 -i list.txt -c copy output.mp4`
- 正确处理路径中的空格（用 Python subprocess list 形式，避免 shell 转义）

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/media-pipeline/scripts/muxer.py .claude/skills/media-pipeline/tests/test_muxer.py
git commit -m "feat(media-pipeline): muxer.py 视频混流封装"
```

---

### Task 5: auto-pipeline.ps1（全自动化流水线主脚本）

**Files:**
- Modify: `.claude/skills/media-pipeline/scripts/auto-pipeline.ps1`
- Create: `.claude/skills/media-pipeline/tests/test_auto_pipeline.ps1`

**Interfaces:**
- Consumes: audio-synth.py、scene-renderer.py、muxer.py
- Produces: 输入主题/大纲 → 输出一条完整的 MP4 视频

参数：
- `-Topic <string>` 必填
- `-Voice <string>` 默认 zh-CN-YunxiNeural
- `-OutputDir <string>` 默认 ./output
- `-Style <'tech'|'education'|'light'>` 默认 education

- [ ] **Step 1: Write failing test**

```javascript
// tests/test_auto_pipeline.ps1 (Node test that runs PS and checks output)
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

test('auto-pipeline.ps1 帮助文本包含 -Topic 参数', () => {
  const ps = path.join(__dirname, '../../scripts/auto-pipeline.ps1');
  const out = execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}" -Help`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
  expect(out).toContain('-Topic');
});
```

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL — 参数不存在

- [ ] **Step 3: Implement auto-pipeline.ps1**

流程：
1. 接收 `-Topic`，调用 Claude（对话上下文）扩写成 JSON 分镜数组（每镜：{text, duration_estimate}）
2. 对每个分镜调用 scene-renderer.py 生成 PNG + audio-synth.py 生成 MP3
3. 调用 muxer.py 逐个合成，最后 concat
4. 清理临时目录
5. 打印输出路径和统计信息

Ruling: 分镜脚本由 PowerShell 直接内联生成（不调用外部 AI），因为 Skill 本身不承载 LLM 调用；脚本根据 Topic 长度自动生成 3-7 个固定模板分镜，用户可通过传入 `-Storyboard <json文件>` 覆盖。

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/media-pipeline/scripts/auto-pipeline.ps1
git commit -m "feat(media-pipeline): auto-pipeline.ps1 全自动化流水线主脚本"
```

---

### Task 6: image-seq-to-vid.ps1（图文转短视频脚本）

**Files:**
- Modify: `.claude/skills/media-pipeline/scripts/image-seq-to-vid.ps1`
- Create: `.claude/skills/media-pipeline/tests/test_image_seq.ps1`

**Interfaces:**
- Consumes: scene-renderer.py、muxer.py、ffmpeg zoompan/xfade
- Produces: 图片目录 → 带动效的视频 MP4

参数：
- `-ImageDir <string>` 必填，图片目录路径
- `-DurationPerSlide <int>` 默认 3（秒）
- `-Transition <'fade'|'none'>` 默认 fade
- `-BackgroundMusic <string>` 可选，MP3 路径
- `-OutputPath <string>` 默认 ./output/img_seq_<timestamp>.mp4

- [ ] **Step 1: Write failing test**

```javascript
const { execSync } = require('child_process');
const path = require('path');

test('image-seq-to-vid.ps1 帮助文本包含 -ImageDir', () => {
  const ps = path.join(__dirname, '../../scripts/image-seq-to-vid.ps1');
  const out = execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}" -?`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
  expect(out).toContain('-ImageDir');
});
```

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL

- [ ] **Step 3: Implement image-seq-to-vid.ps1**

- 扫描目录 JPG/PNG，按文件名自然排序（PadLeft 补零）
- 对每张图片：scene-renderer.py 的 render_ken_burns() 生成动画帧序列（或直接让 ffmpeg zoompan 处理原图）
- 用 ffmpeg xfade 滤镜做淡入淡出过渡
- 可选混合背景音乐

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add .claude/skills/media-pipeline/scripts/image-seq-to-vid.ps1
git commit -m "feat(media-pipeline): image-seq-to-vid.ps1 图文转视频脚本"
```

---

### Task 7: talking-head.ps1（数字人口播占位符）

**Files:**
- Modify: `.claude/skills/media-pipeline/scripts/talking-head.ps1`
- Create: `.claude/skills/media-pipeline/references/platform-api-notes.md`

**Interfaces:**
- Consumes: （外部 API，本期仅验证框架）
- Produces: 运行时打印提示信息并 exit 0，说明需接入 D-ID / HeyGen

- [ ] **Step 1: Write failing test**

```javascript
const { execSync } = require('child_process');
const path = require('path');

test('talking-head.ps1 存在且 --help 正常返回', () => {
  const ps = path.join(__dirname, '../../scripts/talking-head.ps1');
  expect(require('fs').existsSync(ps)).toBe(true);
  const out = execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}" --help`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
  expect(out.length).toBeGreaterThan(0);
});
```

- [ ] **Step 2-5**: 实现脚本（占位符）+ 提交

---

### Task 8: 端到端冒烟测试 + 清理

**Files:**
- Modify: `.claude/skills/media-pipeline/tests/smoke.test.js`（补充集成测试）
- 运行一次真实的 auto-pipeline 调用验证视频生成

- [ ] **Step 1**: 添加集成测试：生成一条 5 秒的测试视频，验证文件存在且大小 > 10KB
- [ ] **Step 2**: 运行测试，失败则修复
- [ ] **Step 3**: Commit
