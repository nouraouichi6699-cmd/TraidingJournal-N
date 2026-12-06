// Grading the news direction calls against real prices: which market ticker an asset maps to, the price at a moment
// from a list of bars, and whether the move after the story went the called way. No imports: tested under Node too.

export type Res = "hit" | "miss" | "flat";

/** Yahoo Finance tickers. `inv`: the ticker quotes USD per unit of the asset upside down (USD/JPY for the yen), so a
 *  rising ticker means a falling asset. `noise`: a smaller move (percent) counts as no move. */
const T: Record<string, { t: string; inv?: boolean; noise: number }> = {
  XAU: { t: "GC=F", noise: 0.1 },
  OIL: { t: "CL=F", noise: 0.2 },
  USD: { t: "DX-Y.NYB", noise: 0.03 },
  EUR: { t: "EURUSD=X", noise: 0.03 },
  GBP: { t: "GBPUSD=X", noise: 0.03 },
  AUD: { t: "AUDUSD=X", noise: 0.03 },
  NZD: { t: "NZDUSD=X", noise: 0.03 },
  JPY: { t: "JPY=X", inv: true, noise: 0.03 },
  CAD: { t: "CAD=X", inv: true, noise: 0.03 },
  CHF: { t: "CHF=X", inv: true, noise: 0.03 },
  BTC: { t: "BTC-USD", noise: 0.3 },
  ETH: { t: "ETH-USD", noise: 0.4 },
};
const ISO = new Set(["USD", "EUR", "GBP", "JPY", "AUD", "NZD", "CAD", "CHF"]);

/** The ticker for a news asset ("XAU", "JPY", "EUR/USD"), or null when it cannot be priced (e.g. "Crypto"). */
export function tickerOf(sym: string): { t: string; inv: boolean; noise: number } | null {
  const pair = sym.match(/^([A-Z]{3})\/([A-Z]{3})$/);
  if (pair && ISO.has(pair[1]) && ISO.has(pair[2])) return { t: `${pair[1]}${pair[2]}=X`, inv: false, noise: 0.03 };
  const x = T[sym];
  return x ? { t: x.t, inv: !!x.inv, noise: x.noise } : null;
}

export interface Bar { t: number; c: number }
/** Yahoo chart JSON → bars (ms, close), skipping empty ones. */
export function barsOf(json: unknown): Bar[] {
  const r = (json as { chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] } })?.chart?.result?.[0];
  const ts = r?.timestamp ?? [], cl = r?.indicators?.quote?.[0]?.close ?? [];
  const out: Bar[] = [];
  ts.forEach((s, k) => { const c = cl[k]; if (typeof c === "number" && Number.isFinite(c)) out.push({ t: s * 1000, c }); });
  return out;
}

/** The last close at or before `at`, if that bar is no more than `maxGap` old (markets closed → undefined). */
export function priceAt(bars: Bar[], at: number, maxGap = 45 * 60_000): number | undefined {
  let best: Bar | undefined;
  for (const b of bars) { if (b.t <= at) best = b; else break; }
  return best && at - best.t <= maxGap ? best.c : undefined;
}

/** Did the price go the called way? Inverted tickers flip the move; a move under the noise level is "flat". */
export function grade(dir: "up" | "down", p0: number, p1: number, inv: boolean, noise: number): { res: Res; move: number } {
  let move = ((p1 - p0) / p0) * 100;
  if (inv) move = -move;
  const res: Res = Math.abs(move) < noise ? "flat" : (move > 0) === (dir === "up") ? "hit" : "miss";
  return { res, move: Math.round(move * 1000) / 1000 };
}

export interface Score { n: number; hit: number }
/** Hit rate counts only calls where the price really moved (hits and misses; flats left out). */
export function tally(rows: { sym: string; res: Res | null }[]): { all: Score; bySym: Record<string, Score> } {
  const all: Score = { n: 0, hit: 0 }, bySym: Record<string, Score> = {};
  for (const r of rows) {
    if (r.res !== "hit" && r.res !== "miss") continue;
    const s = (bySym[r.sym] ??= { n: 0, hit: 0 });
    s.n++; all.n++;
    if (r.res === "hit") { s.hit++; all.hit++; }
  }
  return { all, bySym };
}
