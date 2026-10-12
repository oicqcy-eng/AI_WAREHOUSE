# lottery-stats-analyzer

A dependency-free Node.js starter project for descriptive lottery statistics, entertainment-only combinations, data validation, and walk-forward backtesting.

## Requirements
- Node.js 18+ recommended
- No npm packages required

## Quick start
```bash
node scripts/validate_data.js dlt data/dlt.json
node scripts/analyze.js dlt data/dlt.json
node scripts/generate_combinations.js dlt 5 20261012
node scripts/generate_combinations.js ssq 5 20261012
node scripts/backtest.js dlt data/dlt.json 100
node tests/run.js
```

The included data files are empty arrays. No sample records are presented as real draw results.

## Normalized schema
DLT (oldest to newest):
```json
{"issue":"24001","date":"2024-01-01","frontNumbers":[1,2,3,4,5],"backNumbers":[1,2]}
```
SSQ:
```json
{"issue":"2024001","date":"2024-01-01","redNumbers":[1,2,3,4,5,6],"blueNumber":7}
```
The dates/issues are illustrative schema examples, not asserted historical results.

## Commands
- `validate_data.js <dlt|ssq> <json-path>`: schema, range, uniqueness, ordering checks.
- `analyze.js <dlt|ssq> <json-path>`: frequency, current omission, odd/even, low/high summaries.
- `generate_combinations.js <dlt|ssq> <count> [seed]`: random, hot-frequency, and longest-current-omission reference sets.
- `backtest.js <dlt|ssq> <json-path> [training-window=100]`: walk-forward comparison against random selections. Requires at least `training-window + 1` records.

## Important limitations
- Hot/cold labels are descriptive, not predictive.
- Backtest outcomes do not establish future advantage. Avoid selecting strategies based on a single historical window.
- Official source URLs and schemas can change. The fetch script requires an explicitly configured endpoint and validates normalized records; it does not guess an API URL.
