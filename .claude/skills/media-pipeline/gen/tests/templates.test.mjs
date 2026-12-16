// 生产模板族 v0.3 契约测试（Task 4：3 画幅 × {30s,60s}）
// 运行：node --test gen/tests/templates.test.mjs
// 钉的是「模板声明的规格」，不是渲染结果（渲染/尺寸实测在 Task 9 QC）。
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { LAB_HF } from '../lib/storyboard.mjs';

const DIRS = ['portrait-30', 'portrait-60', 'landscape-30', 'landscape-60', 'square-30', 'square-60'];
const DIMS = { portrait: [1080, 1920], landscape: [1920, 1080], square: [1080, 1080] };

const read = (dir) => {
  const p = path.join(LAB_HF, dir, 'index.html');
  if (!fs.existsSync(p)) throw new Error(`模板缺失：${p}`);
  return fs.readFileSync(p, 'utf8');
};

test('六个模板目录都在', () => {
  for (const d of DIRS) assert.ok(fs.existsSync(path.join(LAB_HF, d, 'index.html')), `缺 ${d}/index.html`);
});

test('根 data-duration 与目录名档位一致（hyperframes 不能靠变量改根时长，spec §6.2）', () => {
  for (const d of DIRS) {
    const grade = Number(d.split('-')[1]);
    const html = read(d);
    // 只查根元素那条：data-duration 在根 div 上必须等于档位
    const root = html.match(/<div[^>]*id="root"[\s\S]*?>/);
    assert.ok(root, `${d}: 找不到根元素`);
    const m = root[0].match(/data-duration="(\d+)"/);
    assert.ok(m, `${d}: 根元素缺 data-duration`);
    assert.strictEqual(Number(m[1]), grade, `${d}: 根时长应为 ${grade}`);
  }
});

test('data-width/data-height 与画幅一致（验收 11 的前提：声明==实测 才有可比性）', () => {
  for (const d of DIRS) {
    const aspect = d.split('-')[0];
    const [w, h] = DIMS[aspect];
    const root = read(d).match(/<div[^>]*id="root"[\s\S]*?>/)[0];
    assert.ok(new RegExp(`data-width="${w}"`).test(root), `${d}: data-width 应为 ${w}`);
    assert.ok(new RegExp(`data-height="${h}"`).test(root), `${d}: data-height 应为 ${h}`);
  }
});

test('每个模板声明 8 个变量键，且与 schema 白名单一致（不含 duration 死旋钮）', () => {
  const WANT = ['kicker', 'headline', 'sub', 'step1', 'step2', 'step3', 'cta', 'accent'];
  for (const d of DIRS) {
    const html = read(d);
    const declared = [...html.matchAll(/"id":"(\w+)"/g)].map((m) => m[1]);
    for (const k of WANT) assert.ok(declared.includes(k), `${d}: 缺变量 ${k}`);
    assert.ok(!declared.includes('duration'), `${d}: 不该声明 duration 变量（已删的死旋钮）`);
  }
});

test('每个模板有字幕槽 #caption-lane（Task 6 注入点，空槽也要声明）', () => {
  for (const d of DIRS) {
    const html = read(d);
    assert.ok(/id="caption-lane"/.test(html), `${d}: 缺字幕槽`);
  }
});

test('每个模板有实拍宿主 CSS .footage（v0.2 教训：生产模板没有 video 宿主，实拍无处挂）', () => {
  for (const d of DIRS) {
    const html = read(d);
    assert.ok(/\.footage\s*\{/.test(html), `${d}: 缺 .footage 样式`);
    assert.ok(/object-fit/.test(html), `${d}: .footage 需 object-fit`);
  }
});

test('生产族不含 WebGPU shader（本机无 GPU，spec §6.2：只留 labs）', () => {
  for (const d of DIRS) {
    const html = read(d);
    assert.ok(!/data-requires-webgpu/.test(html), `${d}: 不该含 WebGPU 层`);
    assert.ok(!/falling-lines/.test(html), `${d}: 不该引用 falling-lines`);
  }
});

test('每个模板用本地 @font-face（Microsoft YaHei 无系统映射，spike S2 警告）', () => {
  for (const d of DIRS) {
    const html = read(d);
    assert.ok(/@font-face/.test(html), `${d}: 缺 @font-face`);
    assert.ok(/local-fonts\/msyh.*\.ttc/.test(html), `${d}: @font-face 应指向 local-fonts/*.ttc`);
  }
});

test('模板不含静音占位 <audio>（v0.2 的 -70 LUFS 占位却标 qc_passed 就出在这条链上）', () => {
  for (const d of DIRS) {
    // 注释里会提到 audio，判定时先剥掉注释
    const html = read(d).replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(!/<audio/.test(html), `${d}: 模板不该自带 <audio>，配音由物化层注入`);
    assert.ok(!/assets\/vo\.mp3/.test(html), `${d}: 不该引用占位 vo.mp3`);
  }
});

test('每个模板注册 window.__timelines["main"]（hyperframes 渲染契约，spike S2 零时长报错教训）', () => {
  for (const d of DIRS) {
    const html = read(d);
    assert.ok(/window\.__timelines\["main"\]/.test(html), `${d}: 缺 root timeline 注册`);
    assert.ok(/gsap\.timeline\(\{[^}]*paused:\s*true/.test(html), `${d}: root timeline 必须 paused`);
  }
});

test('场景时间轴不越界：每个 timed 元素 start+duration ≤ 根时长', () => {
  for (const d of DIRS) {
    const grade = Number(d.split('-')[1]);
    const html = read(d);
    const els = [...html.matchAll(/data-start="([\d.]+)"[^>]*data-duration="([\d.]+)"/g)];
    assert.ok(els.length >= 3, `${d}: timed 元素太少`);
    for (const [, s, dur] of els) {
      const end = Number(s) + Number(dur);
      assert.ok(end <= grade + 0.001, `${d}: 元素 start=${s} duration=${dur} 越界（根 ${grade}s）`);
    }
  }
});
