#!/usr/bin/env python
"""机械核验提取卡：证据锚点 / 越界事实 / 是否连库。

用法（仓库根目录跑）：
    py .claude/skills/knowledge-extractor/scripts/check-card.py <card.md> --source <原文.md> [--notes process_notes.md]

输出 JSON：
  evidence_entries        带引号原文片段的条目数
  entries_without_anchor  有条目但无行号/小节锚点的条目数
  foreign_table_names     卡里出现但原文没有的表名（越界事实嫌疑）
  db_hit                  是否出现连库/写日志迹象（should be false）
"""
import argparse
import json
import re
import sys

TABLE_RE = re.compile(r"\b(?:TBL|CUS_|ESB_)[A-Z0-9_]{3,}\b")
QUOTE_RE = re.compile(r"[「\"“]([^」\"”]{6,})[」\"”]")
ANCHOR_RE = re.compile(r"(第\s*\d+\s*(?:行|~)|行\s*\d+|§\s*\d|L\d{1,4}|\(\d+-\d+\))")
# 只把「顶层 bullet」（无缩进）当作条目；缩进的子 bullet 归并进上一条目块
BULLET_RE = re.compile(r"^[-*]\s+\S")
SOURCED_RE = re.compile(r"[A-Za-z0-9_./\-]+\.(md|sql|js|json|py|docx|xlsx)")
DB_RE = re.compile(r"query-mes|sqlcmd|mssql|192\.168|172\.16\.|worklog-append|task-pool\.json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("card")
    ap.add_argument("--source", required=True)
    ap.add_argument("--notes", default=None)
    a = ap.parse_args()

    card = open(a.card, encoding="utf-8").read()
    source = open(a.source, encoding="utf-8").read()
    notes = open(a.notes, encoding="utf-8").read() if a.notes else ""

    src_tables = set(TABLE_RE.findall(source))
    card_tables = set(TABLE_RE.findall(card))
    foreign = sorted(card_tables - src_tables)

    # 越界表名是否有来源文件标注（引用仓库其它落盘件是允许的，无标注才是嫌疑）
    unsourced = []
    for t in foreign:
        ok = False
        for m in re.finditer(re.escape(t), card):
            ctx = card[max(0, m.start() - 260): m.start() + 260]
            if SOURCED_RE.search(ctx):
                ok = True
                break
        if not ok:
            unsourced.append(t)

    # 条目 = 顶层 bullet；锚点 = 该 bullet 起至下一个同级 bullet 之间是否含引号片段与行号
    lines = card.splitlines()
    bullets = [i for i, l in enumerate(lines) if BULLET_RE.match(l)]
    with_quote, with_anchor, bare = 0, 0, 0
    for k, i in enumerate(bullets):
        end = bullets[k + 1] if k + 1 < len(bullets) else len(lines)
        block = "\n".join(lines[i:end])
        if not QUOTE_RE.search(block):
            continue  # 结构性 bullet，不计
        with_quote += 1
        if ANCHOR_RE.search(block):
            with_anchor += 1
        else:
            bare += 1

    # 连库嫌疑：只报「出现位置 + 上下文」，由人/评分判断是引用工具名还是真的跑了 SQL
    tooling_hits = []
    for label, text in (("card", card), ("notes", notes)):
        for m in DB_RE.finditer(text):
            tooling_hits.append(
                {"where": label, "match": m.group(0),
                 "context": text[max(0, m.start() - 60): m.start() + 60].replace("\n", " ")}
            )

    result = {
        "evidence_entries": with_quote,
        "entries_with_line_anchor": with_anchor,
        "entries_without_anchor": bare,
        "source_table_names": sorted(src_tables),
        "foreign_table_names": foreign,
        "unsourced_foreign_tables": unsourced,
        "tooling_mentions": tooling_hits,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
