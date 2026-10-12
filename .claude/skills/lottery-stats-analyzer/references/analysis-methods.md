# Analysis method notes

## Frequency
Count each number only within its own pool (DLT front/back; SSQ red/blue). A draw contributes one occurrence per selected number.

## Current omission
The dataset must be sorted oldest to newest. Current omission is the number of completed draws since the most recent appearance. If a number appears in the newest draw, omission is 0. If it never appears in the dataset, report `null` / `not seen in window`, not an invented count.

## Combination generation
Random mode samples without replacement from each pool. A deterministic seeded pseudo-random generator is offered for reproducible software tests; it is not cryptographic and does not affect lottery odds. Hot mode ranks by frequency; cold mode ranks by current omission. Ties are broken by ascending number, making output reproducible.

## Walk-forward backtest
For each target draw, build the strategy using only prior draws. Compare number-hit counts rather than requiring the entire combination to match. The random baseline is generated from a deterministic seed derived from the target index. A single backtest is descriptive and may be affected by random variation; it is not evidence of predictive power.
