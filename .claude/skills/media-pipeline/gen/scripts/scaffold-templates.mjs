// scaffold-templates.mjs — 生成六个生产模板变体（Task 4，A1 手写档位的落地方式）
// 用法：node gen/scripts/scaffold-templates.mjs
//
// 为什么是脚手架而不是六份手写（ledger Task 4 Ruling）：六份的 CSS 与契约完全同源，
// 手写会把同一套样式复制 6 遍，改一处要改六处。生成出来的目录各自独立可改，
// 且时长仍写死在每份 index.html 的根 data-duration 里 —— 运行时不做动态生成（那是 A2）。
//
// 版式常量取自 hyperframes 自身的安全区表（dist/chunk-3E5LAVRL.js SOCIAL_SAFE_AREAS），不是凭感觉：
//   tiktok  720×1280，安全带 [160,560,80,640] 与 [560,840,80,520] → 换算 1080×1920：y 240–1260、x 120–960（下段右界 780）
//   reels   band [14,65,6,94]（比例）→ 顶部 ≥14% ≈ 269
//   shorts  1080×1920，安全带 [288,1248,48,888] → 内容带 y 288–1248
//   TITLE_SAFE_PERCENT = 80 → 通用 10% 内缩
//   captions.md：竖版字幕底边距底 ≥672px；横版距底 80–120px
// 竖版因此取 padX 130（>120）、safeTop 290（>288 与 >269）、capBottom 690（>672）、
// contentW 640（右缘 130+640=770 < 下段右界 780）。

import fs from 'node:fs';
import path from 'node:path';
import { LAB_HF } from '../lib/storyboard.mjs';

const FONTS_SRC = path.join(LAB_HF, 'tea-rain', 'local-fonts'); // 已验证的 .ttc 来源

const ASPECTS = {
  portrait: { w: 1080, h: 1920, padX: 130, safeTop: 290, capBottom: 690, headline: 92, contentW: 640, align: 'flex-start' },
  landscape: { w: 1920, h: 1080, padX: 200, safeTop: 150, capBottom: 140, headline: 84, contentW: 1300, align: 'center' },
  square: { w: 1080, h: 1080, padX: 140, safeTop: 140, capBottom: 150, headline: 84, contentW: 760, align: 'center' },
};

// 场景骨架（plan Task 4 Interfaces）
const SCENES = {
  30: [
    { id: 'hook', start: 0, dur: 5, kind: 'hook' },
    { id: 'proc1', start: 5, dur: 10, kind: 'steps', pick: [1, 2] },
    { id: 'proc2', start: 15, dur: 8, kind: 'steps', pick: [3] },
    { id: 'cta', start: 23, dur: 7, kind: 'cta' },
  ],
  60: [
    { id: 'hook', start: 0, dur: 6, kind: 'hook' },
    { id: 'proc1', start: 6, dur: 9, kind: 'steps', pick: [1] },
    { id: 'proc2', start: 15, dur: 9, kind: 'steps', pick: [2] },
    { id: 'proc3', start: 24, dur: 9, kind: 'steps', pick: [3] },
    { id: 'proc4', start: 33, dur: 12, kind: 'blank' }, // 无文案过渡段：实拍在这里说话
    { id: 'reveal', start: 45, dur: 8, kind: 'reveal' },
    { id: 'cta', start: 53, dur: 7, kind: 'cta' },
  ],
};

const stampLabel = (aspect, grade) => `${aspect.toUpperCase()} ${grade}S`;

function progress(id) {
  return `        <div class="progress"><i id="p-${id}"></i></div>`;
}

function sceneMarkup(s) {
  const common = `class="clip scene" id="${s.id}" data-start="${s.start}" data-duration="${s.dur}" data-track-index="0"`;
  if (s.kind === 'hook') {
    return `      <section ${common}>
        <div class="kicker" id="k-${s.id}" data-var-text="kicker"></div>
        <div class="headline" id="h-${s.id}" data-var-text="headline"></div>
        <div class="subline" id="u-${s.id}" data-var-text="sub"></div>
${progress(s.id)}
      </section>`;
  }
  if (s.kind === 'steps') {
    const cards = s.pick
      .map((n) => `        <div class="step" id="c-${s.id}-${n}"><div class="step-no">0${n}</div><div class="step-name" data-var-text="step${n}"></div></div>`)
      .join('\n');
    return `      <section ${common}>
        <div class="kicker" id="k-${s.id}">做法</div>
        <div class="steps">
${cards}
        </div>
${progress(s.id)}
      </section>`;
  }
  if (s.kind === 'reveal') {
    return `      <section ${common}>
        <div class="kicker" id="k-${s.id}">成品</div>
        <div class="headline" id="h-${s.id}" data-var-text="headline"></div>
        <div class="subline" id="u-${s.id}" data-var-text="sub"></div>
${progress(s.id)}
      </section>`;
  }
  if (s.kind === 'cta') {
    return `      <section ${common}>
        <div class="cta" id="cta-${s.id}" data-var-text="cta"></div>
        <div class="cta-badge" id="badge-${s.id}">FOLLOW FOR MORE</div>
      </section>`;
  }
  // blank：只有角标与进度条，画面交给实拍层
  return `      <section ${common}>
        <div class="kicker" id="k-${s.id}">继续看</div>
${progress(s.id)}
      </section>`;
}

/** 节拍规则：任意相邻画面变化 <3s（craft.dead_stretch 判据）；
 *  只用 transform/opacity（lint gsap_non_transform_motion：letterSpacing 等布局属性会整像素跳变）。
 *  每幕进度条 scaleX 贯穿整幕，是 dead_stretch 的主解法。 */
function timelineMarkup(grade) {
  const L = [];
  for (const s of SCENES[grade]) {
    const end = s.start + s.dur;
    const outAt = end - 0.5;

    if (s.kind === 'hook' || s.kind === 'reveal') {
      L.push(`      tl.fromTo("#k-${s.id}", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.4, ease: "power2.out" }, ${s.start + 0.2});`);
      L.push(`      tl.fromTo("#h-${s.id}", { opacity: 0, y: 44, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.7, ease: "power4.out" }, ${s.start + 1.0});`);
      L.push(`      tl.fromTo("#u-${s.id}", { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" }, ${s.start + 1.9});`);
      L.push(`      tl.to("#u-${s.id}", { y: -12, duration: 1.6, ease: "sine.inOut" }, ${s.start + 2.6});`);
      L.push(`      tl.to(["#k-${s.id}", "#h-${s.id}", "#u-${s.id}"], { opacity: 0, y: -26, duration: 0.45, ease: "power2.in" }, ${outAt});`);
    } else if (s.kind === 'steps') {
      L.push(`      tl.fromTo("#k-${s.id}", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35 }, ${s.start + 0.2});`);
      s.pick.forEach((n, i) => {
        const at = s.start + 0.6 + i * 1.6;
        L.push(`      tl.fromTo("#c-${s.id}-${n}", { opacity: 0, x: -54 }, { opacity: 1, x: 0, duration: 0.5, ease: "power3.out" }, ${at});`);
      });
      // 卡内二次呼吸（transform-only），保证卡片进场后画面仍在变
      L.push(`      tl.to("#c-${s.id}-${s.pick[0]} .step-name", { y: -10, duration: 1.4, ease: "sine.inOut" }, ${s.start + Math.min(3.4, s.dur - 2.2)});`);
      L.push(`      tl.to("#c-${s.id}-${s.pick[0]} .step-name", { y: 0, duration: 1.2, ease: "sine.inOut" }, ${s.start + Math.min(5.0, s.dur - 1.0)});`);
      L.push(`      tl.to(["#k-${s.id}", "#${s.id} .step"], { opacity: 0, y: -28, duration: 0.4, ease: "power2.in" }, ${outAt});`);
    } else if (s.kind === 'blank') {
      L.push(`      tl.fromTo("#k-${s.id}", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.4 }, ${s.start + 0.3});`);
      L.push(`      tl.to("#k-${s.id}", { y: -14, scale: 1.06, duration: 2.2, ease: "sine.inOut" }, ${s.start + 1.2});`);
      L.push(`      tl.to("#k-${s.id}", { y: 0, scale: 1, duration: 2.2, ease: "sine.inOut" }, ${s.start + 3.6});`);
      L.push(`      tl.to("#k-${s.id}", { opacity: 0, y: -20, duration: 0.4 }, ${outAt});`);
    } else if (s.kind === 'cta') {
      L.push(`      tl.fromTo("#cta-${s.id}", { opacity: 0, scale: 0.72 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.6)" }, ${s.start + 0.3});`);
      L.push(`      tl.fromTo("#badge-${s.id}", { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, ${s.start + 1.1});`);
      L.push(`      tl.to("#badge-${s.id}", { y: -12, duration: 1.4, ease: "sine.inOut" }, ${s.start + 2.4});`);
      L.push(`      tl.to("#badge-${s.id}", { y: 0, duration: 1.4, ease: "sine.inOut" }, ${s.start + 4.0});`);
    }

    if (s.kind !== 'cta') {
      L.push(`      tl.fromTo("#p-${s.id}", { scaleX: 0 }, { scaleX: 1, duration: ${s.dur - 0.6}, ease: "none" }, ${s.start + 0.3});`);
    }
  }
  return L.join('\n');
}

function htmlFor(aspect, grade) {
  const a = ASPECTS[aspect];
  const scenes = SCENES[grade].map((s) => sceneMarkup(s)).join('\n\n');
  return `<!doctype html>
<html lang="zh-CN" data-composition-variables='[
  {"id":"kicker","type":"string","label":"角标","default":"解压 · 满足感"},
  {"id":"headline","type":"string","label":"主标题","default":"三个清洁技巧"},
  {"id":"sub","type":"string","label":"副文案","default":"看完直接上手"},
  {"id":"step1","type":"string","label":"步骤1","default":"缝隙一擦就净"},
  {"id":"step2","type":"string","label":"步骤2","default":"水渍一刮即干"},
  {"id":"step3","type":"string","label":"步骤3","default":"油污一喷即化"},
  {"id":"cta","type":"string","label":"结尾引导","default":"关注看更多"},
  {"id":"accent","type":"color","label":"强调色","default":"#2ed3c7"}
]'>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${a.w}, height=${a.h}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      /* 本地字体嵌入：hyperframes 无 "Microsoft YaHei" 自动映射（spike S2 警告）。
         只声明 LocalYahei —— 它就是 msyh.ttc 本身；再挂系统字体名会被 lint 判
         font_family_without_font_face（tea-rain/landscape 栽过的同一个错，曾是这批模板唯一 error）。 */
      @font-face {
        font-family: "LocalYahei";
        src: url("local-fonts/msyh.ttc") format("truetype-collection");
        font-weight: 400;
        font-display: swap;
      }
      @font-face {
        font-family: "LocalYahei";
        src: url("local-fonts/msyhbd.ttc") format("truetype-collection");
        font-weight: 700;
        font-display: swap;
      }
      :root {
        --ground: #0a1420;
        --panel: #122236;
        --ink: #f2f7fb;
        --muted: #9fb4c7;
        --signal: #2ed3c7;
        --warn: #f5a623;
        --font-display: "LocalYahei", sans-serif;
        --font-mono: Consolas, "Courier New", monospace;
        --stage-w: ${a.w}px;
        --stage-h: ${a.h}px;
        --pad-x: ${a.padX}px;
        --safe-top: ${a.safeTop}px;
        --cap-bottom: ${a.capBottom}px;
        --content-w: ${a.contentW}px;
        --headline-size: ${a.headline}px;
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body {
        margin: 0; width: var(--stage-w); height: var(--stage-h);
        overflow: hidden; background: var(--ground); color: var(--ink);
        font-family: var(--font-display);
      }
      #root { position: relative; width: 100%; height: 100%; }

      /* 实拍层（v0.2 缺口：生产模板没有 video 落点，实拍素材无处挂）。
         materialize.mjs 往 #footage-lane 注入 <video class="footage">，crop/pad 由注入方按 row.fit 决定。
         无素材时该层为空，不影响纯图形片。 */
      #footage-lane { z-index: 0; }
      .footage { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
      /* 文字压在实际画面上的可读底衬（contrast 门禁需要它；无实拍时它就是背景渐变，无害） */
      #scrim { z-index: 1; pointer-events: none;
        background: linear-gradient(180deg, rgba(10,20,32,0.88) 0%, rgba(10,20,32,0.30) 42%, rgba(10,20,32,0.92) 100%); }

      .clip { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center;
        align-items: ${a.align}; padding: var(--safe-top) var(--pad-x) var(--cap-bottom); z-index: 2; }
      /* 文字块统一收在安全宽度内（超宽会被 layout.outside_safe_zone 点名） */
      .kicker, .headline, .subline, .steps, .cta, .cta-badge, .progress { max-width: var(--content-w); }

      /* 常驻元素：整片可见，故不参与时间轴（不写 data-start，也就没有 timed 元素契约负担） */
      #stamp { position: absolute; left: var(--pad-x); top: 300px; font-family: var(--font-mono);
        font-size: 28px; letter-spacing: 0.22em; color: var(--muted); z-index: 2; }
      #rule { position: absolute; left: var(--pad-x); width: var(--content-w); top: 356px; height: 2px; z-index: 2;
        background: linear-gradient(90deg, var(--signal), rgba(46,211,199,0)); }

      /* 字号地板：craft.text_below_floor 门槛 = 短边 2.6%（1080 → 28px），阅读文字一律 ≥28px */
      .kicker { font-family: var(--font-mono); font-size: 30px; letter-spacing: 0.34em; color: var(--signal); }
      .headline { margin-top: 26px; font-size: var(--headline-size); font-weight: 700; line-height: 1.15; letter-spacing: -0.01em; }
      .subline { margin-top: 28px; font-size: 38px; color: var(--muted); }
      .steps { display: flex; flex-direction: column; gap: 28px; }
      .step { background: var(--panel); border-left: 5px solid var(--signal); border-radius: 14px; padding: 30px 40px; }
      .step-no { font-family: var(--font-mono); font-size: 28px; color: var(--signal); letter-spacing: 0.18em; }
      .step-name { margin-top: 12px; font-size: 52px; font-weight: 700; }
      .cta { font-size: 84px; font-weight: 700; color: var(--ink); text-align: center; }
      .cta-badge { margin-top: 40px; font-family: var(--font-mono); font-size: 30px; letter-spacing: 0.3em; color: var(--signal);
        border: 2px solid var(--signal); border-radius: 999px; padding: 18px 54px; }

      /* 每幕进度条：贯穿整幕持续生长（transform scaleX），兼作 dead_stretch 的解法 */
      .progress { position: absolute; left: var(--pad-x); width: var(--content-w); bottom: calc(var(--cap-bottom) - 40px);
        height: 6px; background: rgba(159,180,199,0.22); border-radius: 3px; overflow: hidden; }
      .progress i { display: block; height: 100%; width: 100%; background: var(--signal); transform-origin: left center; transform: scaleX(0); }

      /* 字幕槽：captions.mjs 注入 .cap 条（composition 内渲染，不做渲染后二次烧录）。
         竖版按 hyperframes references/captions.md：字幕底边距底 ≥672px（此处 690）。 */
      #caption-lane { position: absolute; left: var(--pad-x); width: var(--content-w); bottom: var(--cap-bottom); z-index: 3;
        display: flex; flex-direction: column; gap: 10px; align-items: center; }
      #caption-lane .cap { font-size: 46px; font-weight: 700; color: #ffffff;
        background: rgba(10,20,32,0.74); border-radius: 10px; padding: 10px 24px; }
    </style>
  </head>
  <body>
    <div
      id="root"
      data-composition-id="main"
      data-start="0"
      data-duration="${grade}"
      data-width="${a.w}"
      data-height="${a.h}"
      data-fps="30"
    >
      <!-- 实拍层 + 底衬（纯图形片两者皆空，不影响） -->
      <div class="clip" id="footage-lane" data-start="0" data-duration="${grade}" data-track-index="6"></div>
      <div class="clip" id="scrim" data-start="0" data-duration="${grade}" data-track-index="5"></div>

      <div id="stamp">${stampLabel(aspect, grade)}</div>
      <div id="rule"></div>

${scenes}

      <div class="clip" id="caption-lane" data-start="0" data-duration="${grade}" data-track-index="2"></div>

      <!-- 模板里不放 <audio>：静音占位会让每个模板都吃 audio_clip_silent 与 clip_media_fit
           （v0.2 的 -70 LUFS 占位却标 qc_passed 就是这条链上的事）。
           配音由 audio 层在物化时注入 <audio id="vo" data-start data-duration=实际长度 src=... data-volume>。 -->
    </div>

    <script>
      // 8 个模板变量由 hyperframes 注入（duration 已从契约删除 —— 无模板消费它，spec §6.2）
      const V = window.__hyperframes.getVariables();
      const setAll = (sel, val) => document.querySelectorAll(sel).forEach((el) => { el.textContent = val; });
      setAll('[data-var-text="kicker"]', V.kicker);
      setAll('[data-var-text="headline"]', V.headline);
      setAll('[data-var-text="sub"]', V.sub);
      setAll('[data-var-text="step1"]', V.step1);
      setAll('[data-var-text="step2"]', V.step2);
      setAll('[data-var-text="step3"]', V.step3);
      setAll('[data-var-text="cta"]', V.cta);
      document.documentElement.style.setProperty("--signal", V.accent || "#2ed3c7");

      // 一个 paused 根时间轴（渲染契约：不注册会被报「Composition has zero duration」，spike S2）
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
${timelineMarkup(grade)}
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
`;
}

function linkOrCopy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (fs.existsSync(dst)) return;
  try {
    fs.linkSync(src, dst); // 硬链接：36MB 字体不 ×6 复制
  } catch (e) {
    fs.copyFileSync(src, dst); // 跨卷等情况降级复制
  }
}

export function scaffold() {
  const made = [];
  for (const aspect of Object.keys(ASPECTS)) {
    for (const grade of [30, 60]) {
      const name = `${aspect}-${grade}`;
      const dir = path.join(LAB_HF, name);
      fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'index.html'), htmlFor(aspect, grade));
      fs.writeFileSync(
        path.join(dir, 'package.json'),
        JSON.stringify(
          {
            name,
            private: true,
            type: 'module',
            scripts: {
              dev: 'npx --yes hyperframes@0.10.36 preview',
              check: 'npx --yes hyperframes@0.10.36 check',
              render: 'npx --yes hyperframes@0.10.36 render',
            },
          },
          null,
          2
        )
      );
      fs.writeFileSync(
        path.join(dir, 'hyperframes.json'),
        JSON.stringify(
          {
            $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json',
            paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' },
            media: { autoProxy: true },
          },
          null,
          2
        )
      );
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: name, name, createdAt: new Date().toISOString() }, null, 2));
      linkOrCopy(path.join(FONTS_SRC, 'msyh.ttc'), path.join(dir, 'local-fonts', 'msyh.ttc'));
      linkOrCopy(path.join(FONTS_SRC, 'msyhbd.ttc'), path.join(dir, 'local-fonts', 'msyhbd.ttc'));
      made.push(name);
    }
  }
  return made;
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  console.log('生成模板目录：', scaffold().join(', '));
}
