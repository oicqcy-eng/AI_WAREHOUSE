#!/usr/bin/env python
"""把 iteration-N 下的 grading.json 汇总成 benchmark.json（适配本仓库布局）。

布局假设：
  <iter>/<eval-name>/eval_metadata.json
  <iter>/<eval-name>/<config>/grading.json      config = with_skill | without_skill
  <iter>/<eval-name>/<config>/timing.json

用法： py .claude/skills/knowledge-extractor/scripts/aggregate.py <iteration-dir> --skill-name knowledge-extractor
产出： <iteration-dir>/benchmark.json
"""
import argparse
import json
import statistics
from datetime import datetime, timezone
from pathlib import Path


def stats(vals):
    if not vals:
        return {"mean": 0.0, "stddev": 0.0, "min": 0.0, "max": 0.0}
    # pass_rate may come in as string from grading.json
    fvals = [float(v) if isinstance(v, str) else v for v in vals]
    return {
        "mean": round(statistics.fmean(fvals), 4),
        "stddev": round(statistics.stdev(fvals), 4) if len(fvals) > 1 else 0.0,
        "min": round(min(fvals), 4),
        "max": round(max(fvals), 4),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("iter_dir")
    ap.add_argument("--skill-name", default="knowledge-extractor")
    a = ap.parse_args()

    root = Path(a.iter_dir)
    runs = []
    for eval_dir in sorted(p for p in root.iterdir() if p.is_dir()):
        meta = {}
        mp = eval_dir / "eval_metadata.json"
        if mp.exists():
            meta = json.loads(mp.read_text(encoding="utf-8"))
        eval_id = meta.get("eval_id", 0)
        for cfg in sorted(p for p in eval_dir.iterdir() if p.is_dir()):
            gp = cfg / "grading.json"
            if not gp.exists():
                print(f"skip (no grading.json): {eval_dir.name}/{cfg.name}")
                continue
            g = json.loads(gp.read_text(encoding="utf-8"))
            s = g.get("summary", {})
            time_s, tokens = 0.0, 0
            tp = cfg / "timing.json"
            if tp.exists():
                t = json.loads(tp.read_text(encoding="utf-8"))
                time_s = t.get("total_duration_seconds", 0.0)
                tokens = t.get("total_tokens", 0)
            runs.append({
                "eval_id": eval_id,
                "eval_name": meta.get("eval_name", eval_dir.name),
                "configuration": cfg.name,
                "run_number": 1,
                "result": {
                    "pass_rate": s.get("pass_rate", 0.0),
                    "passed": s.get("passed", 0),
                    "failed": s.get("failed", 0),
                    "total": s.get("total", 0),
                    "time_seconds": time_s,
                    "tokens": tokens,
                },
                "expectations": g.get("expectations", []),
                "notes": g.get("notes", []),
            })

    configs = sorted({r["configuration"] for r in runs})
    run_summary = {}
    for c in configs:
        rs = [r for r in runs if r["configuration"] == c]
        run_summary[c] = {
            "pass_rate": stats([r["result"]["pass_rate"] for r in rs]),
            "time_seconds": stats([r["result"]["time_seconds"] for r in rs]),
            "tokens": stats([r["result"]["tokens"] for r in rs]),
        }

    delta = {}
    if "with_skill" in run_summary and "without_skill" in run_summary:
        w, o = run_summary["with_skill"], run_summary["without_skill"]
        delta = {
            "pass_rate": f"{w['pass_rate']['mean'] - o['pass_rate']['mean']:+.2f}",
            "time_seconds": f"{w['time_seconds']['mean'] - o['time_seconds']['mean']:+.1f}",
            "tokens": f"{w['tokens']['mean'] - o['tokens']['mean']:+.0f}",
        }

    out = {
        "metadata": {
            "skill_name": a.skill_name,
            "skill_path": ".claude/skills/" + a.skill_name,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "evals_run": sorted({r["eval_name"] for r in runs}),
            "runs_per_configuration": 1,
        },
        "runs": runs,
        "run_summary": run_summary,
        "delta": delta,
        "notes": [],
    }
    (root / "benchmark.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {root/'benchmark.json'}  runs={len(runs)} configs={configs}")
    for c in configs:
        s = run_summary[c]
        print(f"  {c}: pass {s['pass_rate']['mean']:.2f}  time {s['time_seconds']['mean']:.0f}s  tokens {s['tokens']['mean']:.0f}")
    if delta:
        print(f"  delta: {delta}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
