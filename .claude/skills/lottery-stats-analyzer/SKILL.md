---
name: lottery-stats-analyzer
description: >-
  Analyze verified historical data for China Sports Lottery Super Lotto (大乐透)
  and China Welfare Lottery Double Color Ball (双色球). Calculates frequencies,
  current omissions, distributions, generates entertainment-only combinations,
  validates datasets, and runs leakage-aware historical backtests. Use when users
  ask for lottery statistics, probability learning, or entertainment combinations.
---

# Lottery Stats Analyzer

## Principles
- This skill describes past data; it does not predict draws or improve theoretical odds.
- Never invent draw results. Mark data source, retrieval time, and dataset coverage.
- Keep number pools separate: DLT front 1–35, back 1–12; SSQ red 1–33, blue 1–16.
- Historical data must be normalized and validated before analysis.
- Backtests must only use draws that occurred before the target draw.
- Explain that observed backtest differences may be random noise and are not proof of future advantage.

## Data format
Store draws in chronological order, oldest first, in `data/dlt.json` or `data/ssq.json`.

DLT record:
`{"issue":"24001","date":"2024-01-01","frontNumbers":[1,2,3,4,5],"backNumbers":[1,2]}`

SSQ record:
`{"issue":"2024001","date":"2024-01-01","redNumbers":[1,2,3,4,5,6],"blueNumber":7}`

Dates and issues above are format examples only, not real results.

## Commands
- `node scripts/validate_data.js dlt data/dlt.json`
- `node scripts/analyze.js dlt data/dlt.json`
- `node scripts/generate_combinations.js dlt 5 20261012`
- `node scripts/generate_combinations.js ssq 5 20261012`
- `node scripts/backtest.js dlt data/dlt.json 100`

The third argument to combination generation is an optional deterministic seed. Same seed and settings reproduce the same output.

## Data updates
`fetch-lottery.js` intentionally does not hard-code an unverified official API endpoint. Set `LOTTERY_DATA_URL` to a trusted endpoint that returns the documented normalized JSON format, or import and verify data manually. The script preserves the response only after schema validation.
