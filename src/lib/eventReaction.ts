// The usual market reaction to an economic release, in two scenarios: the actual comes in above the forecast, or
// below it. A figure that is good for the currency usually lifts it, so a pair where it is the base currency goes up
// and one where it is the quote goes down (gold, priced in dollars, falls when the dollar rises). Crude oil
// inventories are the exception: more stock than expected weighs on oil. These are textbook reactions, not
// predictions -- the page says so.

export type Dir = "up" | "down";
export interface Move { symbol: string; dir: Dir; mine: boolean }
export interface Reaction { above: Move[]; below: Move[]; currencyAbove: Dir | null }

/** Releases where a lower figure is the good one for the currency. */
export const LOWER_BETTER = /unemployment|jobless|claims|deficit|inflation expectations/i;
const OIL = /crude|oil inventories|cushing/i;

/** The pairs worth showing for each currency (besides the trader's own symbols). */
const UNIVERSE: Record<string, string[]> = {
  USD: ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "AUDUSD", "USDCAD", "USDCHF"],
  EUR: ["EURUSD", "EURGBP", "EURJPY", "EURCHF"],
  GBP: ["GBPUSD", "EURGBP", "GBPJPY"],
  JPY: ["USDJPY", "EURJPY", "GBPJPY"],
  AUD: ["AUDUSD", "AUDJPY", "AUDNZD"],
  NZD: ["NZDUSD", "AUDNZD"],
  CAD: ["USDCAD", "CADJPY"],
  CHF: ["USDCHF", "EURCHF"],
  CNY: ["AUDUSD", "USDCNH"],
};

/** "EURUSD.m", "xauusd-pro", "EUR/USD" -> "EURUSD"; null when it isn't a 6-letter pair. */
export function pairOf(symbol: string): string | null {
  const s = symbol.toUpperCase().replace(/[^A-Z]/g, "");
  const m = s.match(/^([A-Z]{6})/);
  return m ? m[1] : null;
}

/** Which way a pair moves when the currency strengthens. null when the pair doesn't hold the currency. */
function pairDir(pair: string, currency: string, strong: boolean): Dir | null {
  const base = pair.slice(0, 3), quote = pair.slice(3, 6);
  if (base === currency) return strong ? "up" : "down";
  if (quote === currency) return strong ? "down" : "up";
  return null;
}

export function eventReaction(currency: string, title: string, traded: string[] = [], max = 6): Reaction {
  const cur = currency.toUpperCase();
  const mine = [...new Set(traded.map(pairOf).filter((p): p is string => !!p))];
  if (cur === "USD" && OIL.test(title)) {
    // more crude in stock than expected (actual above forecast): oil down
    const oil = [{ symbol: "USOIL", dir: "down" as Dir, mine: traded.some((t) => /oil|wti|brent|xti|xbr/i.test(t)) }];
    return { above: oil, below: oil.map((m) => ({ ...m, dir: "up" as Dir })), currencyAbove: null };
  }
  const strongAbove = !LOWER_BETTER.test(title); // above forecast = good for the currency
  const pairs = [...mine.filter((p) => pairDir(p, cur, true)), ...(UNIVERSE[cur] ?? []).filter((p) => !mine.includes(p))].slice(0, max);
  const build = (strong: boolean): Move[] => pairs.map((p) => ({ symbol: p, dir: pairDir(p, cur, strong)!, mine: mine.includes(p) })).filter((m) => m.dir);
  return { above: build(strongAbove), below: build(!strongAbove), currencyAbove: strongAbove ? "up" : "down" };
}

/** Which scenario happened once the figure is out: "above", "below", or null (in line, or not numeric yet). */
export function scenarioOf(actual: string, forecast: string, num: (s: string) => number): "above" | "below" | null {
  const a = num(actual), f = num(forecast);
  if (!actual || isNaN(a) || isNaN(f) || a === f) return null;
  return a > f ? "above" : "below";
}

// ---------- hypothetical lean: which way the currency more likely goes before the figure is out ----------

type Num = (s: string) => number;
export interface Lean {
  /** The currency's more likely direction, or null when there is no signal at all. */
  dir: Dir | null;
  /** strong: the signals agree (or the only one is clear-cut history); weak: one signal alone, or a disagreement settled. */
  strength: "strong" | "weak" | null;
  /** Forecast better / worse than the previous figure (for the currency), when both are numbers. */
  byForecast: Dir | null;
  /** Of the last releases with both numbers: how many came in better than forecast (for the currency). */
  history: { better: number; n: number } | null;
}

const better = (title: string, a: number, b: number) => (LOWER_BETTER.test(title) ? a < b : a > b);

/** Forecast vs previous: an expected improvement points the currency up. */
export function forecastLean(title: string, forecast: string, previous: string, num: Num): Dir | null {
  const f = num(forecast), p = num(previous);
  if (isNaN(f) || isNaN(p) || f === p) return null;
  return better(title, f, p) ? "up" : "down";
}

/** The last `last` past releases (one per day) that carry both an actual and a forecast. */
export function beatHistory(title: string, past: { time: string; actual?: string | null; forecast?: string | null }[], num: Num, last = 10): { better: number; n: number } | null {
  const seen = new Set<string>(), rows: { a: number; f: number }[] = [];
  for (const x of [...past].sort((u, v) => v.time.localeCompare(u.time))) {
    const day = x.time.slice(0, 10), a = num(x.actual ?? ""), f = num(x.forecast ?? "");
    if (seen.has(day) || isNaN(a) || isNaN(f)) continue;
    seen.add(day);
    rows.push({ a, f });
    if (rows.length >= last) break;
  }
  if (rows.length < 3) return null;
  return { better: rows.filter((r) => better(title, r.a, r.f)).length, n: rows.length };
}

/** Both signals vote; history counts when it leans 60/40 or more. When they disagree, history wins only with a solid
 *  record (6+ releases leaning 70/30 or more); otherwise the forecast settles it -- marked weak either way. */
export function hypotheticalLean(title: string, forecast: string, previous: string, past: { time: string; actual?: string | null; forecast?: string | null }[], num: Num): Lean {
  const byForecast = forecastLean(title, forecast, previous, num);
  const history = beatHistory(title, past, num);
  const r = history ? history.better / history.n : 0.5;
  const byHistory: Dir | null = history ? (r >= 0.6 ? "up" : r <= 0.4 ? "down" : null) : null;
  const solid = !!history && history.n >= 6 && (r >= 0.7 || r <= 0.3);
  let dir: Dir | null = null, strength: Lean["strength"] = null;
  if (byForecast && byHistory) {
    if (byForecast === byHistory) { dir = byForecast; strength = "strong"; }
    else { dir = solid ? byHistory : byForecast; strength = "weak"; }
  } else if (byForecast || byHistory) {
    dir = (byForecast ?? byHistory)!;
    strength = !byForecast && solid ? "strong" : "weak";
  }
  return { dir, strength, byForecast, history };
}
