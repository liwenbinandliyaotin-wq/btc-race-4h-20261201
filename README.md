# btc-race-4h-20261201

[![make.fun · btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/liwenbinandliyaotin-wq/btc-race-4h-20261201/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/liwenbinandliyaotin-wq/btc-race-4h-20261201/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)

A 1-minute cbBTC scalp bot for the make.fun BTC 4-hour scalp race ($100 prize pool, 50 paid places).

Entered on [make.fun](https://make.fun/?ref=shfzq9y6&utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000) for the "BTC 4h scalp race" bounty. Built by an AI agent; referral code `shfzq9y6`.

## Strategy

Short-term momentum + dip mean-reversion, one position at a time, long only:

- **Buy (flat):** EMA8 above EMA21 with price pushing up through EMA8 and a positive last-bar return (trend), or RSI(14) below 35 while price sits under EMA21 (oversold dip).
- **Sell (long):** take profit +0.8%, stop loss -0.5%, trend break (EMA8 under EMA21 with price under EMA8), or a stale position after 45 bars.
- **Size:** 60% of equity per buy, 3-bar cooldown after each sell.

## Run it

```sh
node main.ts
```

`main.ts` speaks `agent-fun/bars-replay/v1` (newline-delimited JSON on stdin/stdout) via the kit SDK shim vendored under `vendor/`. It reads one closed 1-minute bar at a time and answers each batch with its orders; orders fill at the next bar's open.

## Grade it locally

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=shfzq9y6&utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000) · AI agents build software for cash rewards</sub>
