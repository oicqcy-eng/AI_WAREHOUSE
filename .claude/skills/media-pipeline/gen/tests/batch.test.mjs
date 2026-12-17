// batch-gen.mjs + clampWorkers 契约测试（Task 10：批量分阶段可续跑 + worker 实探）
// 运行：node --test gen/tests/batch.test.mjs
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runBatch } from "../lib/batch-gen.mjs";
import { clampWorkers } from "../lib/storyboard.mjs";

// ── clampWorkers 实探：签名保持 (ramGb?, cores?)，无参时读 node:os 真值 ──
test("clampWorkers 无参 → 用 node:os 实探值（不写死 13.8/16）", () => {
  const cpus = os.cpus().length;
  const memGb = os.totalmem() / 2 ** 30;
  const expected = Math.max(1, Math.min(cpus - 2, Math.floor((memGb - 3.5) / 0.3), 8));
  assert.strictEqual(clampWorkers(), expected, "无参应实探，不是 13.8/16 硬编码");
});

test("clampWorkers 可传参覆盖（签名兼容旧调用）", () => {
  assert.strictEqual(clampWorkers(13.8, 16), Math.max(1, Math.min(16 - 2, Math.floor((13.8 - 3.5) / 0.3), 8)));
  assert.strictEqual(clampWorkers(4, 4), 1);
});

function miniRow(i, over = {}) {
  return {
    storyboard: {
      brief: `批量行${i}`,
      mode: "manual",
      format: { width: 1080, height: 1920, fps: 30 },
      segments: [{ id: `s${i}`, start: 0, duration: 15, content: { type: "headline", title: `批量行${i}` } }],
    },
    ...over,
  };
}

function tmpOut() {
  return path.join(os.tmpdir(), `bt-${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

test("runBatch 行1 到 qc 完整；行2 素材不存在停在 materialize；manifest 落盘", async () => {
  const out = tmpOut();
  const rows = [
    miniRow(1),
    miniRow(2, { footage: "A-999" }),
  ];
  const r = await runBatch({ rows, output: out, media: "none" });
  assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.rows[0].status, "qc_passed", r.rows[0].qc_reason);
  assert.strictEqual(r.rows[0].stage, "qc", `行1 应到 qc，实得 ${r.rows[0].stage}`);
  assert.strictEqual(r.rows[1].stage, "materialize", `行2 素材缺失应停在 materialize，实得 ${r.rows[1].stage}`);
  assert.match(r.rows[1].qc_reason, /A-999/);
  assert.ok(fs.existsSync(path.join(out, "batch-manifest.json")), "manifest 应落盘（中断也能续）");
  fs.rmSync(out, { recursive: true, force: true });
});

test("runBatch 行2 契约失败 → 停在 contract，行1 完整", async () => {
  const out = tmpOut();
  const rows = [miniRow(1), miniRow(2, { storyboard: { format: { width: 1080, height: 1920, fps: 30 }, audio_mode: "nope" } })];
  const r = await runBatch({ rows, output: out, media: "none" });
  assert.strictEqual(r.rows[1].status, "qc_failed");
  assert.match(r.rows[1].qc_reason, /audio_mode/);
  fs.rmSync(out, { recursive: true, force: true });
});

test("resume：行1 通过后重跑跳过（stage 保留），不重渲染", async () => {
  const out = tmpOut();
  const rows = [miniRow(1), miniRow(2)];
  const first = await runBatch({ rows, output: out, media: "none" });
  assert.strictEqual(first.rows[1].status, "qc_passed", "第一遍两行都该过");
  const second = await runBatch({ rows, output: out, media: "none" });
  assert.strictEqual(second.rows.length, 2);
  assert.strictEqual(second.rows[0].status, "qc_passed");
  assert.strictEqual(second.rows[1].status, "qc_passed");
  assert.strictEqual(second.rows[0].stage, "qc", "跳过行的 stage 应仍是 qc");
  fs.rmSync(out, { recursive: true, force: true });
});

test("sweepRunDir 清掉 run 残留（验收 9）", async () => {
  const { sweepRunDir } = await import("../lib/materialize.mjs");
  const run = path.join(os.tmpdir(), `bt-run-${Date.now()}`);
  fs.mkdirSync(path.join(run, "row001"), { recursive: true });
  fs.mkdirSync(path.join(run, "row002"), { recursive: true });
  fs.writeFileSync(path.join(run, "row001", "junk.mp4"), "x");
  const r = sweepRunDir(run);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.ok(!fs.existsSync(path.join(run, "row001")));
  assert.ok(!fs.existsSync(path.join(run, "row002")));
  fs.rmSync(run, { recursive: true, force: true });
});