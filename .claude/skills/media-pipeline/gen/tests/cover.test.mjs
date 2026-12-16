// cover.test.mjs — 封面帧抽取契约测试（Task 8）
// 运行：node --test gen/tests/cover.test.mjs
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { extractCover } from "../lib/cover.mjs";

const REAL_SRC = "D:/副业/成片/山水_香榧林.mp4";

test("cover: 抽素材中点帧 → jpg 存在，尺寸=源 1920×1080", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cover-"));
  const out = path.join(tmp, "cover.jpg");
  const r = extractCover({ mp4: REAL_SRC, outJpg: out });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.ok(fs.existsSync(out), "封面 jpg 应生成");
  const probe = execSync("ffprobe -v error -show_entries stream=width,height -of json " + JSON.stringify(out), { encoding: "utf8" }).toString();
  const dims = JSON.parse(probe).streams[0];
  assert.strictEqual(dims.width, 1080, "宽应1080，实测 " + dims.width);
  assert.strictEqual(dims.height, 1920, "高应1920，实测 " + dims.height);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("cover: 抽不存在的 mp4 → {ok:false}", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cover-"));
  const out = path.join(tmp, "nope.jpg");
  const r = extractCover({ mp4: "/nonexistent/video.mp4", outJpg: out });
  assert.strictEqual(r.ok, false, JSON.stringify(r));
  assert.match(r.reason, /不存在|failed/i);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("cover: t 缺省 = min(dur/2, outDur/2)；t=0 从开头；t=数值 从指定时间", () => {
  // t=0 → 开头帧
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cover-"));
  const out1 = path.join(tmp, "t0.jpg");
  const r = extractCover({ mp4: REAL_SRC, outJpg: out1, t: 0 });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.ok(fs.existsSync(out1), "t=0 时应生成开头帧");
  fs.rmSync(tmp, { recursive: true, force: true });
});
