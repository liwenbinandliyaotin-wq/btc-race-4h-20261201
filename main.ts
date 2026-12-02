// btc-race-4h-20261201-1000 entry: 1-minute cbBTC scalp bot (v2).
// Strategy: "core + scalp slices", long only, one position at a time.
//   - Core: buy 70% of equity once the first 15 closes are in, hold it to the
//     end so the position rides the market drift (the dev window rose ~3%,
//     and 1-minute momentum / mean-reversion round trips alone lose to the
//     ~26 bps round-trip cost, as the kit baselines confirm).
//   - Scalp: when price stretches above its 15-bar mean (z-score > 1.2, then
//     > 2.0 for a second slice), sell a $110 slice; buy it back when price
//     falls back below the mean (z < -0.5), after 20 bars, or if price runs
//     80 bps above the sell price (stop). Small slices keep each round trip
//     cheap (~$0.15 of fees/slippage/impact) while still clearing the
//     $100 minimum notional and the 20-trade guardrail.
//   - Slice bookkeeping follows the fills the harness reports, never the
//     orders sent, so a rejected order cannot desync the book.
// Deterministic: no clock, no environment, no randomness. All state comes from
// the bars the harness sends. Speaks agent-fun/bars-replay/v1 via the kit SDK.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const WINDOW = 15; // bars in the mean / z-score window
const SELL_Z = [1.2, 2.0]; // z thresholds for slice 1 and slice 2
const REBUY_Z = -0.5; // buy a slice back once z falls under this
const SLICE_USD = 110_000_000n; // $110 in micro-USDC
const CORE_BPS = 7000n; // 70% of equity for the core position
const SLICE_TIMEOUT_BARS = 20;
const SLICE_STOP_BPS = 80; // rebuy if price runs 80 bps above the sell price
const SLIPPAGE_BPS = 50;
const MIN_SELL_VALUE = 130_000_000n; // keep > $110 of position value before slicing

const closes: number[] = [];
const openSlices: { price: number; seq: number }[] = [];
let coreBought = false;
let pendingSell = false;
let pendingBuy = false;
let idCounter = 1;

function nextId(prefix: string): string {
  return `${prefix}${idCounter++}`;
}

function zScore(): number {
  if (closes.length < WINDOW) return 0;
  const w = closes.slice(closes.length - WINDOW);
  const mean = w.reduce((a, b) => a + b, 0) / WINDOW;
  const variance = w.reduce((a, b) => a + (b - mean) * (b - mean), 0) / WINDOW;
  const sd = Math.sqrt(variance);
  if (sd === 0) return 0;
  return (closes[closes.length - 1] - mean) / sd;
}

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  // Fold fills first: slice bookkeeping follows fills, never orders sent.
  for (const f of batch.fills) {
    if (f.status !== 'filled') {
      if (f.client_id.startsWith('s')) pendingSell = false;
      if (f.client_id.startsWith('r')) pendingBuy = false;
      continue;
    }
    if (f.client_id === 'core') {
      coreBought = true;
      pendingBuy = false;
    } else if (f.client_id.startsWith('s')) {
      pendingSell = false;
      const scale = state.symbols.get(SYMBOL)?.price_scale ?? 5;
      openSlices.push({ price: Number(f.price) / 10 ** scale, seq: state.seq });
    } else if (f.client_id.startsWith('r')) {
      pendingBuy = false;
      openSlices.shift();
    }
  }

  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar === undefined) return [];
  const scale = state.symbols.get(SYMBOL)?.price_scale ?? 5;
  closes.push(Number(bar.c) / 10 ** scale);

  if (state.warmingUp) return [];
  if (closes.length < WINDOW) return [];
  const orders: OrderInput[] = [];
  const z = zScore();
  const heldQty = state.positions.get(SYMBOL)?.qty ?? 0n;

  // Core: one 70% buy at the start, then hold it to the end.
  if (!coreBought && heldQty === 0n && !pendingBuy) {
    const notional = (state.equity * CORE_BPS) / 10000n;
    orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: SLIPPAGE_BPS, client_id: 'core' });
    pendingBuy = true;
    return orders;
  }
  if (heldQty === 0n) return [];

  // Rebuy sold slices: reverted to/below the mean, timed out, or ran away up.
  if (openSlices.length > 0 && !pendingBuy) {
    const s = openSlices[0];
    const runBps = ((closes[closes.length - 1] - s.price) / s.price) * 10000;
    const timedOut = state.seq - s.seq >= SLICE_TIMEOUT_BARS;
    if (z < REBUY_Z || timedOut || runBps > SLICE_STOP_BPS) {
      let spend = SLICE_USD + SLICE_USD / 20n; // $115.50, covers fees on the way back
      if (spend > state.cash) spend = state.cash;
      if (spend >= 100_000_000n) {
        orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: SLIPPAGE_BPS, client_id: nextId('r') });
        pendingBuy = true;
        return orders;
      }
    }
  }

  // Sell a new slice on overextension (ladder: z > 1.2, then z > 2.0).
  if (!pendingSell && openSlices.length < SELL_Z.length) {
    const threshold = SELL_Z[openSlices.length];
    if (z > threshold) {
      const price = closes[closes.length - 1];
      const positionValue = state.value(SYMBOL, heldQty);
      if (positionValue > MIN_SELL_VALUE) {
        // Quantity of the asset worth ~$110 at the latest close.
        const qtyScale = state.symbols.get(SYMBOL)?.qty_scale ?? 8;
        const quoteScale = state.hello.capital.quote_scale;
        const qty = (SLICE_USD * 10n ** BigInt(qtyScale + scale)) / (BigInt(Math.round(price * 10 ** scale)) * 10n ** BigInt(quoteScale));
        if (qty > 0n) {
          orders.push({ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SLIPPAGE_BPS, client_id: nextId('s') });
          pendingSell = true;
        }
      }
    }
  }
  return orders;
}

await runBars({ onBatch });
