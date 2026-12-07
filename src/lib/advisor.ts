// Advisor: plain-language advice from the journal. Each piece names a habit seen in the closed trades, the evidence,
// what to do, and what it would have changed on the same history: through the What-if simulator for rules it can replay
// (so rules interact as they would have), by resizing or removing the trades concerned otherwise. A rule chosen on the
// past fits the past, so each piece is also checked on both halves of the history (by entry time).
import type { Trade } from "../types";
import { metrics } from "./dashStats";
import { NO_RULES, simulate, type Level, type Rules, type SimInput } from "./whatif";
import { tradeOutcomeOf } from "./outcome";

export type Topic = "discipline" | "timing" | "symbols" | "direction" | "exits" | "behaviour" | "risk";
export type Kind = "fix" | "strength" | "watch";
export type Proof = "strong" | "medium" | "weak";
export interface Advice {
  id: string; kind: Kind; topic: Topic;
  n: number; // trades behind the finding
  impact: number | null; // money gained on this history by following it
  halves: [number, number] | null; // the same gain (or result, for a strength) on each half of the history
  proof: Proof;
  rules: Partial<Rules> | null; // What-if preset that replays it
  data: Record<string, number | string>; // numbers for the text
}
/** The honest check of the plan: rules picked on the first half of the history only, replayed on the second half they
 *  never saw (what following them would really have done next). */
export interface PlanTest { found: number; tested: number; gain: number; ids: string[] }
export interface Plan { advice: Advice[]; plan: { rules: Partial<Rules>; impact: number; ids: string[] } | null; trades: number; exitsCovered: number; test: PlanTest | null }

export const MIN_TRADES = 10; // below this the advisor says nothing
const MIN_GROUP = 5; // trades in a weekday / hours / symbol group
const isClosed = (t: Trade) => t.status === "closed" && t.pnl != null && Number.isFinite(t.pnl);
const ms = (w: string | null) => (w ? Date.parse(`${w.slice(0, 16)}Z`) : NaN);
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** Two significant digits: 137 -> 140, 1,234 -> 1,200, 8.7 -> 9. */
export const nice = (v: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(v) || 1)) - 1); return Math.max(p, Math.round(v / p) * p); };
const weekday = (w: string) => (new Date(`${w.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
const hourOf = (t: Trade) => Number((t.entryTime ?? t.exitTime ?? "").slice(11, 13));
const proofOf = (n: number, h: [number, number] | null): Proof => { const both = !!h && h[0] > 0 && h[1] > 0; return both && n >= 20 ? "strong" : both || n >= 20 ? "medium" : "weak"; };
const stat = (ts: Trade[]) => { const p = ts.map((t) => t.pnl as number); return { n: ts.length, net: sum(p), wr: ts.length ? (p.filter((x) => x > 0).length / ts.length) * 100 : 0 }; };

/** A market with more than this share of the trades is the trader's main one: never advised away, looked into instead. */
export const MAIN_SHARE = 0.5;

/** Advice for the closed trades of `inputs` (with their price paths), most valuable first. `outOfSample`: also pick a
 *  plan on the first half and test it on the second (off inside that check itself). */
const NEAR_NEWS = new Set(["before", "atRelease", "held"]);
/** Risk per trade above this share of the balance is flagged. */
export const MAX_RISK = 2;
export function advise(inputs: SimInput[], outOfSample = true, newsZone?: (t: Trade) => string | null, startOf?: (accountId: string) => number | null): Plan {
  // with the calendar, each trade knows whether it sat near a high-impact release (the What-if news rule reads it)
  if (newsZone) inputs = inputs.map((x) => ({ ...x, news: NEAR_NEWS.has(newsZone(x.trade) ?? "") }));
  const all = inputs.filter((x) => isClosed(x.trade)).sort((a, b) => (a.trade.entryTime ?? a.trade.exitTime ?? "").localeCompare(b.trade.entryTime ?? b.trade.exitTime ?? "") || a.trade.no - b.trade.no);
  const trades = all.map((x) => x.trade);
  const withPath = all.filter((x) => x.path && x.k != null && x.k > 0);
  if (all.length < MIN_TRADES) return { advice: [], plan: null, trades: all.length, exitsCovered: withPath.length, test: null };
  const half = all.length >> 1, parts: [SimInput[], SimInput[]] = [all.slice(0, half), all.slice(half)];
  const wins = trades.filter((t) => tradeOutcomeOf(t) === "win"), losses = trades.filter((t) => tradeOutcomeOf(t) === "loss");
  const avgWin = wins.length ? sum(wins.map((t) => t.pnl as number)) / wins.length : 0, avgLoss = losses.length ? -sum(losses.map((t) => t.pnl as number)) / losses.length : 0;
  const minGain = Math.max(avgLoss, 1); // worth at least one average losing trade
  const out: Advice[] = [];
  const replay = (xs: SimInput[], r: Partial<Rules>) => { const s = simulate(xs, { ...NO_RULES, ...r }); return { gain: s.sim.net - s.actual.net, rows: s.rows, changed: s.exits.changed }; };
  const ruleAdvice = (id: string, topic: Topic, r: Partial<Rules>, data: Advice["data"], minAffected = 3) => {
    const s = replay(all, r), skipped = s.rows.filter((x) => x.skip), n = skipped.length + s.changed;
    if (n < minAffected || s.gain < minGain - 1e-9) return null;
    const halves = parts.map((p) => replay(p, r).gain) as [number, number];
    const avg = skipped.length ? sum(skipped.map((x) => x.trade.pnl as number)) / skipped.length : 0;
    return { id, kind: "fix" as const, topic, n, impact: s.gain, halves, proof: proofOf(n, halves), rules: r, data: { ...data, k: n, avg } };
  };
  const best = (xs: (Advice | null)[]) => xs.filter((x): x is Advice => !!x).sort((a, b) => (b.impact ?? 0) - (a.impact ?? 0))[0] ?? null;

  // ----- discipline (daily rules, replayed with their causal order)
  out.push(best([2, 3, 4].map((n) => ruleAdvice("streak", "discipline", { streak: n }, { n }))) as Advice);
  out.push(best([1, 2, 3, 4, 5].map((n) => ruleAdvice("maxDay", "discipline", { maxDay: n }, { n }))) as Advice);
  if (avgLoss > 0) out.push(best([1, 1.5, 2, 3].map((m) => { const v = nice(avgLoss * m); return ruleAdvice("dayLoss", "discipline", { dayLoss: v }, { v }); })) as Advice);
  if (avgWin > 0) out.push(best([1, 2, 3].map((m) => { const v = nice(avgWin * m); return ruleAdvice("dayGain", "discipline", { dayGain: v }, { v }); })) as Advice);

  // ----- groups that lose money: weekday, entry hours, symbol, direction
  const group = (id: string, topic: Topic, pick: (t: Trade) => boolean, r: Partial<Rules>, data: Advice["data"]) => {
    const g = stat(trades.filter(pick));
    if (g.n < MIN_GROUP || g.net >= 0) return null;
    const a = ruleAdvice(id, topic, r, { ...data, n: g.n, net: g.net, wr: g.wr }, MIN_GROUP);
    return a && { ...a, n: g.n };
  };
  out.push(best(Array.from({ length: 7 }, (_, d) => group("weekday", "timing", (t) => weekday(t.entryTime ?? t.exitTime ?? "") === d, { skipDays: [d] }, { d }))) as Advice);
  const windows: (Advice | null)[] = [];
  for (let w = 1; w <= 4; w++) for (let h = 0; h < 24; h++) {
    const end = (h + w) % 24, inside = (t: Trade) => { const x = hourOf(t); return h < end ? x >= h && x < end : x >= h || x < end; };
    const g = stat(trades.filter(inside));
    if (g.n >= MIN_GROUP && g.net < 0 && -g.net >= minGain) windows.push({ id: "hours", kind: "fix", topic: "timing", n: g.n, impact: -g.net, halves: null, proof: "weak", rules: { hours: [end, h] }, data: { a: h, b: end, n: g.n, net: g.net, wr: g.wr } });
  }
  const win = best(windows); // the costliest window; then its own replay and halves
  if (win) { const r = ruleAdvice("hours", "timing", win.rules as Partial<Rules>, win.data, MIN_GROUP); if (r) out.push({ ...r, n: win.n }); }
  const symbols = [...new Set(trades.map((t) => t.symbol))];
  // leaving a market aside is advice only for a side market: the main one (over half the trades) is looked into
  const share = (s: string) => trades.filter((t) => t.symbol === s).length / trades.length;
  if (symbols.length > 1) out.push(best(symbols.filter((s) => share(s) <= MAIN_SHARE).map((s) => group("symbol", "symbols", (t) => t.symbol === s, { skipSymbols: [s] }, { s }))) as Advice);
  const main = symbols.find((s) => share(s) > MAIN_SHARE);
  if (main) {
    const g = stat(trades.filter((t) => t.symbol === main));
    if (g.n >= MIN_GROUP && g.net < 0) {
      // where it does work: its best 2–4 hour entry window
      let bw: { h: number; end: number; net: number; n: number } | null = null;
      for (let w = 2; w <= 4; w++) for (let h = 0; h < 24; h++) {
        const end = (h + w) % 24, x = stat(trades.filter((t) => { if (t.symbol !== main) return false; const q = hourOf(t); return h < end ? q >= h && q < end : q >= h || q < end; }));
        if (x.n >= MIN_GROUP && x.net > 0 && (!bw || x.net > bw.net)) bw = { h, end, net: x.net, n: x.n };
      }
      out.push({ id: bw ? "mainSymbol" : "mainSymbol0", kind: "watch", topic: "symbols", n: g.n, impact: null, halves: null, proof: proofOf(g.n, null), rules: null,
        data: { s: main, p: share(main) * 100, n: g.n, net: g.net, wr: g.wr, ...(bw ? { a: bw.h, b: bw.end, bnet: bw.net, bn: bw.n } : {}) } });
    }
  }
  for (const side of ["long", "short"] as const) {
    const other = side === "long" ? "short" : "long", o = stat(trades.filter((t) => t.side === other));
    if (o.n >= MIN_GROUP && o.net > 0) { const a = group("side", "direction", (t) => t.side === side, { side: other }, { side, other }); if (a && a.n >= 8) out.push(a); }
  }

  // ----- trading around high-impact releases (zones from the economic calendar, the same rules as Reports):
  // entries just before a release, at it, or trades held through it
  if (newsZone) {
    const g = stat(all.filter((x) => x.news).map((x) => x.trade)), calm = stat(trades.filter((t) => newsZone(t) === "normal"));
    if (g.n >= MIN_GROUP && g.net < 0) {
      const a = ruleAdvice("news", "timing", { skipNews: true }, { n: g.n, net: g.net, wr: g.wr, ...(calm.n >= MIN_GROUP ? { cwr: calm.wr, cn: calm.n } : {}) }, MIN_GROUP);
      if (a) out.push({ ...a, n: g.n });
    }
  }

  // ----- exits, from the price paths (stops and targets can only close a trade earlier)
  if (withPath.length >= MIN_TRADES) {
    const r = withPath.filter((x) => x.trade.sl != null && (x.trade.sl as number) > 0).length >= withPath.length / 2;
    const lv = (v: number): Level => ({ v, unit: r ? "R" : "money" });
    if (avgLoss > 0 || r) out.push(best((r ? [0.5, 0.75, 1, 1.5] : [0.5, 0.75, 1, 1.5].map((m) => nice(avgLoss * m))).map((v) => ruleAdvice("stop", "exits", { sl: lv(v) }, { v, unit: lv(v).unit }))) as Advice);
    if (avgWin > 0 || r) out.push(best((r ? [1, 1.5, 2, 3] : [0.5, 1, 1.5, 2].map((m) => nice(avgWin * m))).map((v) => ruleAdvice("target", "exits", { tp: lv(v) }, { v, unit: lv(v).unit }))) as Advice);
  }

  // ----- behaviour after a loss: bigger size, quick re-entry
  const prevLoss = new Map<string, { loss: boolean; gap: number }>(); // trade key -> was the last trade closed before its entry (same account) a loss
  const byAcc = new Map<string, Trade[]>();
  for (const t of trades) byAcc.set(t.accountId, [...(byAcc.get(t.accountId) ?? []), t]);
  for (const list of byAcc.values()) {
    const closedOrder = [...list].filter((t) => t.exitTime).sort((a, b) => (a.exitTime as string).localeCompare(b.exitTime as string));
    for (const t of list) {
      const at = ms(t.entryTime);
      let last: Trade | null = null;
      for (const c of closedOrder) { if (c === t) continue; if (ms(c.exitTime) <= at) last = c; else break; }
      if (last) prevLoss.set(t.key, { loss: (last.pnl as number) < 0, gap: (at - ms(last.exitTime)) / 6e4 });
    }
  }
  const usual = new Map<string, number>();
  for (const [k, ts] of byKeyGroups(trades)) usual.set(k, median(ts.map((t) => t.qty)));
  const flagged = (ts: Trade[]) => ts.filter((t) => prevLoss.get(t.key)?.loss && t.qty / (usual.get(`${t.accountId}|${t.symbol}`) || t.qty) >= 1.25);
  const resize = (ts: Trade[]) => sum(flagged(ts).map((t) => (t.pnl as number) * ((usual.get(`${t.accountId}|${t.symbol}`) as number) / t.qty - 1)));
  const big = flagged(trades);
  if (big.length >= MIN_GROUP) {
    const impact = resize(trades);
    if (impact >= minGain) {
      const halves = parts.map((p) => resize(p.map((x) => x.trade))) as [number, number];
      out.push({ id: "revenge", kind: "fix", topic: "behaviour", n: big.length, impact, halves, proof: proofOf(big.length, halves), rules: null, data: { x: sum(big.map((t) => t.qty / (usual.get(`${t.accountId}|${t.symbol}`) as number))) / big.length, n: big.length, net: stat(big).net } });
    }
  }
  const RUSH = 10, quick = (ts: Trade[]) => ts.filter((t) => { const p = prevLoss.get(t.key); return !!p && p.loss && p.gap >= 0 && p.gap <= RUSH; });
  const fast = stat(quick(trades));
  if (fast.n >= MIN_GROUP && -fast.net >= minGain) {
    const halves = parts.map((p) => -stat(quick(p.map((x) => x.trade))).net) as [number, number];
    out.push({ id: "rush", kind: "fix", topic: "behaviour", n: fast.n, impact: -fast.net, halves, proof: proofOf(fast.n, halves), rules: null, data: { m: RUSH, n: fast.n, net: fast.net, wr: fast.wr } });
  }

  // ----- to watch: holding losers, trading without a stop
  const held = (ts: Trade[]) => ts.map((t) => (ms(t.exitTime) - ms(t.entryTime)) / 6e4).filter((m) => Number.isFinite(m) && m >= 0);
  const hw = held(wins), hl = held(losses);
  if (hw.length >= MIN_GROUP && hl.length >= MIN_GROUP) {
    const aw = sum(hw) / hw.length, al = sum(hl) / hl.length;
    if (aw > 0 && al / aw >= 1.5) out.push({ id: "holdLosers", kind: "watch", topic: "risk", n: hw.length + hl.length, impact: null, halves: null, proof: proofOf(hw.length + hl.length, null), rules: null, data: { x: al / aw, lw: aw, ll: al } });
  }
  const noSl = trades.filter((t) => !(t.sl != null && t.sl > 0)), lostNo = noSl.filter((t) => tradeOutcomeOf(t) === "loss"), lostSl = losses.filter((t) => t.sl != null && t.sl > 0);
  if (noSl.length / trades.length >= 0.5 && lostNo.length >= 3) {
    const a = -stat(lostNo).net / lostNo.length, b = lostSl.length ? -stat(lostSl).net / lostSl.length : null;
    if (b == null || a > 1.2 * b) out.push({ id: "noStop", kind: "watch", topic: "risk", n: noSl.length, impact: null, halves: null, proof: proofOf(noSl.length, null), rules: null, data: { p: (noSl.length / trades.length) * 100, a, ...(b != null ? { b } : {}) } });
  }

  // ----- risk per trade: the money between the entry and the stop, against the balance at the entry (starting
  // balance plus the closed results before it; deposits and withdrawals are not counted)
  if (startOf) {
    const risks: { t: Trade; pct: number }[] = [];
    for (const x of all) { // entry order
      const t = x.trade, b0 = startOf(t.accountId);
      if (b0 == null || !(b0 > 0)) continue;
      const before = trades.filter((y) => y.accountId === t.accountId && (y.exitTime ?? "") < (t.entryTime ?? "")).reduce((s, y) => s + (y.pnl as number), 0);
      const b = b0 + before;
      if (t.sl != null && t.sl > 0 && x.k != null && x.k > 0 && b > 0) risks.push({ t, pct: (Math.abs(t.entryPrice - t.sl) * x.k / b) * 100 });
    }
    if (risks.length >= MIN_GROUP) {
      const ps = risks.map((r) => r.pct).sort((a, b) => a - b), q = (f: number) => ps[Math.min(ps.length - 1, Math.floor(f * (ps.length - 1)))];
      const big = risks.filter((r) => r.pct > MAX_RISK);
      if (big.length >= 3 && big.length / risks.length >= 0.2)
        out.push({ id: "bigRisk", kind: "watch", topic: "risk", n: risks.length, impact: null, halves: null, proof: proofOf(big.length, null), rules: null,
          data: { k: big.length, n: risks.length, med: q(0.5), mx: ps[ps.length - 1], net: stat(big.map((r) => r.t)).net, lim: MAX_RISK } });
      const lo = q(0.1), hi = q(0.9);
      if (lo > 0 && hi / lo >= 4)
        out.push({ id: "riskSwing", kind: "watch", topic: "risk", n: risks.length, impact: null, halves: null, proof: proofOf(risks.length, null), rules: null, data: { lo, hi, x: hi / lo, n: risks.length } });
    }
  }

  // ----- strengths: the groups that carry the results
  const strong: Advice[] = [];
  const halvesOf = (pick: (t: Trade) => boolean) => parts.map((p) => stat(p.map((x) => x.trade).filter(pick)).net) as [number, number];
  const strength = (id: string, topic: Topic, pick: (t: Trade) => boolean, data: Advice["data"]) => {
    const g = stat(trades.filter(pick));
    if (g.n < MIN_GROUP || g.net <= 0) return;
    const halves = halvesOf(pick);
    strong.push({ id, kind: "strength", topic, n: g.n, impact: null, halves, proof: proofOf(g.n, halves), rules: null, data: { ...data, n: g.n, net: g.net, wr: g.wr } });
  };
  const top = <T,>(xs: T[], f: (x: T) => number) => [...xs].sort((a, b) => f(b) - f(a))[0];
  if (symbols.length > 1) { const s = top(symbols, (x) => stat(trades.filter((t) => t.symbol === x)).net); strength("bestSymbol", "symbols", (t) => t.symbol === s, { s }); }
  const d = top([0, 1, 2, 3, 4, 5, 6], (x) => { const g = stat(trades.filter((t) => weekday(t.entryTime ?? t.exitTime ?? "") === x)); return g.n >= MIN_GROUP ? g.net : -Infinity; });
  strength("bestDay", "timing", (t) => weekday(t.entryTime ?? t.exitTime ?? "") === d, { d });
  let bw: { h: number; w: number; net: number } | null = null;
  for (let w = 2; w <= 4; w++) for (let h = 0; h < 24; h++) {
    const end = (h + w) % 24, g = stat(trades.filter((t) => { const x = hourOf(t); return h < end ? x >= h && x < end : x >= h || x < end; }));
    if (g.n >= MIN_GROUP && g.net > 0 && (!bw || g.net > bw.net)) bw = { h, w, net: g.net };
  }
  if (bw) { const { h, w } = bw, end = (h + w) % 24; strength("bestHours", "timing", (t) => { const x = hourOf(t); return h < end ? x >= h && x < end : x >= h || x < end; }, { a: h, b: end }); }
  const sides = (["long", "short"] as const).map((s) => ({ s, g: stat(trades.filter((t) => t.side === s)) }));
  if (sides.every((x) => x.g.n >= MIN_GROUP)) { const s = top(sides, (x) => x.g.net).s; strength("bestSide", "direction", (t) => t.side === s, { side: s }); }

  // a fix that helped in one half of the history only is not proven: it goes to "to watch", out of the plan
  const found = out.filter((x): x is Advice => !!x).map((x) => (x.kind === "fix" && x.halves && !(x.halves[0] > 0 && x.halves[1] > 0) ? { ...x, kind: "watch" as const } : x));
  const fixes = found.filter((x) => x.kind === "fix").sort((a, b) => (b.impact ?? 0) - (a.impact ?? 0));
  const watch = found.filter((x) => x.kind === "watch").sort((a, b) => (b.impact ?? -Infinity) - (a.impact ?? -Infinity));
  const strengths = strong.sort((a, b) => Number(b.data.net) - Number(a.data.net)).slice(0, 3);

  // ----- the plan: replayable fixes that are not weak, added one by one (best first) while each still adds at least
  // one average loss on top of the others; rules overlap, so the plan is replayed whole, not summed
  const merge = (r: Partial<Rules>, a: Partial<Rules>): Partial<Rules> => ({ ...r, ...a, ...(r.skipNews || a.skipNews ? { skipNews: true } : {}), skipDays: [...new Set([...(r.skipDays ?? []), ...(a.skipDays ?? [])])], skipSymbols: [...new Set([...(r.skipSymbols ?? []), ...(a.skipSymbols ?? [])])] });
  let plan = null as Plan["plan"];
  for (const a of fixes) {
    if (!a.rules || a.proof === "weak") continue;
    const rules = merge(plan?.rules ?? {}, a.rules), gain = replay(all, rules).gain;
    if (gain >= (plan?.impact ?? 0) + minGain - 1e-9) plan = { rules, impact: gain, ids: [...(plan?.ids ?? []), a.id] };
  }
  // the honest check: a plan picked on the first half alone, replayed on the second half
  let test: PlanTest | null = null;
  if (outOfSample && half >= MIN_TRADES) {
    const early = advise(parts[0], false, newsZone, startOf).plan;
    if (early) test = { found: half, tested: all.length - half, gain: replay(parts[1], early.rules).gain, ids: early.ids };
  }
  return { advice: [...fixes, ...watch, ...strengths], plan, trades: all.length, exitsCovered: withPath.length, test };
}

function byKeyGroups(trades: Trade[]): Map<string, Trade[]> {
  const m = new Map<string, Trade[]>();
  for (const t of trades) { const k = `${t.accountId}|${t.symbol}`; m.set(k, [...(m.get(k) ?? []), t]); }
  return m;
}

// ---------- summary for the chat ----------

const r2 = (x: number) => Math.round(x * 100) / 100;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const minutes = (t: Trade) => { const a = Date.parse(`${t.entryTime}Z`), b = Date.parse(`${t.exitTime}Z`); return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 6e4) : null; };
function groups(trades: Trade[], key: (t: Trade) => string) {
  const m = new Map<string, Trade[]>();
  for (const t of trades) { const k = key(t); m.set(k, [...(m.get(k) ?? []), t]); }
  return [...m].map(([k, ts]) => { const p = ts.map((t) => t.pnl as number); return { k, n: ts.length, net: r2(p.reduce((a, b) => a + b, 0)), wr: r2((p.filter((x) => x > 0).length / ts.length) * 100) }; });
}

const sumUp = (ts: Trade[]) => { const p = ts.map((t) => t.pnl as number); return { n: ts.length, net: r2(sum(p)), wr: ts.length ? r2((p.filter((x) => x > 0).length / ts.length) * 100) : null }; };
const msOf = (w: string | null) => (w ? Date.parse(`${w.slice(0, 19)}Z`) : NaN);
/** How the trader behaves, beyond the totals (what a coach looks at): trading right after a loss, bigger size after a
 *  loss, streaks, holding losers longer than winners, trading with and without a stop, trades a day, the first trade
 *  of the day against the rest, sessions, the day after a losing day, and this week against an average week.
 *  `closed`: closed trades with a P&L, oldest first. */
export function behaviourOf(closed: Trade[], today = new Date().toISOString().slice(0, 10)) {
  const afterLoss: Trade[] = [], calm: Trade[] = [], upAfterLoss: Trade[] = [], afterTwo: Trade[] = [];
  let run = 0, bestRun = 0, worstRun = 0;
  closed.forEach((t, i) => {
    const prev = closed[i - 1], prev2 = closed[i - 2];
    if (prev) {
      const gap = msOf(t.entryTime) - msOf(prev.exitTime);
      ((prev.pnl as number) < 0 && Number.isFinite(gap) && gap >= 0 && gap <= 30 * 6e4 ? afterLoss : calm).push(t);
      if ((prev.pnl as number) < 0 && t.qty > prev.qty) upAfterLoss.push(t);
      if (prev2 && (prev.pnl as number) < 0 && (prev2.pnl as number) < 0) afterTwo.push(t);
    }
    const p = t.pnl as number;
    run = p > 0 ? (run > 0 ? run + 1 : 1) : p < 0 ? (run < 0 ? run - 1 : -1) : 0;
    bestRun = Math.max(bestRun, run); worstRun = Math.min(worstRun, run);
  });
  const mins = (ts: Trade[]) => { const v = ts.map(minutes).filter((x): x is number => x != null); return v.length ? Math.round(median(v)) : null; };
  const day = (t: Trade) => (t.entryTime ?? t.exitTime ?? "").slice(0, 10);
  const byDay = new Map<string, Trade[]>();
  for (const t of closed) byDay.set(day(t), [...(byDay.get(day(t)) ?? []), t]);
  const days = [...byDay].sort((a, b) => a[0].localeCompare(b[0]));
  const perDay = (lo: number, hi: number) => { const ds = days.filter(([, ts]) => ts.length >= lo && ts.length <= hi); return { days: ds.length, net: r2(sum(ds.map(([, ts]) => sum(ts.map((t) => t.pnl as number))))) }; };
  const first = days.map(([, ts]) => ts[0]), later = days.flatMap(([, ts]) => ts.slice(1));
  const afterBadDay = days.filter((_, i) => i > 0 && sum(days[i - 1][1].map((t) => t.pnl as number)) < 0).flatMap(([, ts]) => ts);
  const session = (t: Trade) => { const h = Number((t.entryTime ?? "").slice(11, 13)); return h < 7 ? "asia" : h < 12 ? "london" : h < 17 ? "newYork" : h < 21 ? "newYorkLate" : "night"; };
  const sessions = groups(closed, session);
  // this week (from Monday) against the average of the earlier weeks
  const d = new Date(`${today}T00:00:00Z`), mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
  const wk = closed.filter((t) => day(t) >= mon), before = closed.filter((t) => day(t) < mon);
  const weeks = before.length ? Math.max(1, (msOf(`${mon}T00:00:00`) - msOf(`${day(before[0])}T00:00:00`)) / (7 * 864e5)) : 0;
  const sl = closed.filter((t) => t.sl != null && t.sl > 0);
  return {
    tradeWithin30MinAfterLoss: sumUp(afterLoss), otherTrades: sumUp(calm),
    biggerSizeRightAfterLoss: sumUp(upAfterLoss), afterTwoLossesInARow: sumUp(afterTwo),
    longestWinStreak: bestRun, longestLossStreak: -worstRun,
    medianMinutesHeld: { winners: mins(closed.filter((t) => (t.pnl as number) > 0)), losers: mins(closed.filter((t) => (t.pnl as number) < 0)) },
    withStopLoss: sumUp(sl), withoutStopLoss: sumUp(closed.filter((t) => !(t.sl != null && t.sl > 0))),
    tradesPerDay: { oneTrade: perDay(1, 1), twoOrThree: perDay(2, 3), fourOrMore: perDay(4, 999) },
    firstTradeOfDay: sumUp(first), laterTradesOfDay: sumUp(later), dayAfterALosingDay: sumUp(afterBadDay),
    bySessionUtc: sessions,
    biggestWin: closed.length ? r2(Math.max(...closed.map((t) => t.pnl as number))) : null, biggestLoss: closed.length ? r2(Math.min(...closed.map((t) => t.pnl as number))) : null,
    thisWeek: { ...sumUp(wk), averageWeekBefore: weeks ? { trades: r2(before.length / weeks), net: r2(sum(before.map((t) => t.pnl as number)) / weeks) } : null },
  };
}

/** The last `n` weeks (Monday to Sunday, by entry day), oldest first: the trader's progress over months, counted from
 *  the trades themselves. Each week: trades, result, win rate, trades within 30 min after a loss (and their result),
 *  trades without a stop, days with 4+ trades. Weeks without trades are left out. */
export function weeksOf(closed: Trade[], today = new Date().toISOString().slice(0, 10), n = 12) {
  const day = (t: Trade) => (t.entryTime ?? t.exitTime ?? "").slice(0, 10);
  const monOf = (d: string) => { const x = new Date(`${d}T00:00:00Z`); return new Date(x.getTime() - ((x.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
  const first = new Date(new Date(`${monOf(today)}T00:00:00Z`).getTime() - (n - 1) * 7 * 864e5).toISOString().slice(0, 10);
  const by = new Map<string, Trade[]>();
  for (const t of closed) { const d = day(t); if (d >= first) by.set(monOf(d), [...(by.get(monOf(d)) ?? []), t]); }
  return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([week, ts]) => {
    const b = behaviourOf(ts, today), s = sumUp(ts);
    return { week, trades: s.n, net: s.net, wr: s.wr, afterLoss: b.tradeWithin30MinAfterLoss, noStop: b.withoutStopLoss.n, daysWith4Plus: b.tradesPerDay.fourOrMore.days };
  });
}

/** What the AI gets: totals, results by symbol / side / weekday / entry hour / month, how the trader behaves, the
 *  advisor's findings, the plan, the rules the trader adopted (and how well they were kept), the last 20 trades. */
export function journalContext(trades: Trade[], plan: Plan, currency: string | null,
  extra: { rules?: { rule: string; since: string; kept: number; of: number }[]; title?: (a: Advice) => string;
    /** what the trader logged on a trade (mood, mistakes, strategy, note) */ info?: (t: Trade) => Record<string, unknown>;
    /** results by mood, mistake, strategy, plan (advisorPsych.psychOf) */ psych?: Record<string, unknown>;
    /** how things stand right now, for the coach's first line */ moment?: Record<string, unknown>;
    /** the trader's own profile and goals, and what they said they would do */ profile?: Record<string, unknown>; commitments?: { said: string; on: string }[];
    /** week by week over the last months (weeksOf), whatever the period shown */ weeks?: ReturnType<typeof weeksOf> } = {}) {
  const closed = trades.filter((t) => t.status === "closed" && t.pnl != null && Number.isFinite(t.pnl)).sort((a, b) => (a.exitTime ?? "").localeCompare(b.exitTime ?? ""));
  const m = metrics(closed);
  const one = (t: Trade) => ({ closed: (t.exitTime ?? "").slice(0, 16), symbol: t.symbol, side: t.side, qty: t.qty, pnl: r2(t.pnl as number), minutes: minutes(t), stopLoss: t.sl != null && t.sl > 0, ...(extra.info?.(t) ?? {}) });
  const wd = (t: Trade) => DAYS[(new Date(`${(t.entryTime ?? t.exitTime ?? "").slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7];
  return {
    currency: currency ?? "mixed", trades: m.n, from: closed[0]?.exitTime?.slice(0, 10) ?? null, to: closed[closed.length - 1]?.exitTime?.slice(0, 10) ?? null,
    totals: { net: r2(m.net), winRate: m.winRate == null ? null : r2(m.winRate), profitFactor: m.pf == null ? null : r2(m.pf), avgWin: r2(m.avgWin), avgLoss: r2(m.avgLoss), maxDrawdown: r2(m.maxDD), withStopLoss: closed.filter((t) => t.sl != null && t.sl > 0).length },
    bySymbol: groups(closed, (t) => t.symbol), bySide: groups(closed, (t) => t.side), byWeekday: groups(closed, wd),
    byEntryHour: groups(closed, (t) => (t.entryTime ?? "").slice(11, 13)).sort((a, b) => a.k.localeCompare(b.k)), byMonth: groups(closed, (t) => (t.exitTime ?? "").slice(0, 7)),
    findings: plan.advice.map((a) => ({ id: a.id, ...(extra.title ? { title: extra.title(a) } : {}), kind: a.kind, trades: a.n, moneyEffect: a.impact == null ? null : r2(a.impact), evidence: a.proof, halves: a.halves?.map(r2) ?? null, data: Object.fromEntries(Object.entries(a.data).map(([k, v]) => [k, typeof v === "number" ? r2(v) : v])) })),
    behaviour: behaviourOf(closed),
    ...(extra.weeks?.length ? { lastWeeks: extra.weeks } : {}),
    plan: plan.plan ? { rules: plan.plan.ids, moneyEffect: r2(plan.plan.impact) } : null,
    adoptedRules: extra.rules ?? [],
    ...(extra.moment ? { moment: extra.moment } : {}),
    ...(extra.profile && Object.keys(extra.profile).length ? { traderProfile: extra.profile } : {}),
    ...(extra.commitments?.length ? { commitments: extra.commitments } : {}),
    ...(extra.psych && Object.keys(extra.psych).length ? { logged: extra.psych } : {}),
    best: [...closed].sort((a, b) => (b.pnl as number) - (a.pnl as number)).slice(0, 3).map(one),
    worst: [...closed].sort((a, b) => (a.pnl as number) - (b.pnl as number)).slice(0, 3).map(one),
    recent: closed.slice(-20).map(one),
  };
}

// ---------- progress: the trades a piece of advice is about, this month against last month ----------

export interface Progress { cur: { n: number; net: number; wr: number }; prev: { n: number; net: number; wr: number } }
/** For advice about a group of trades (a weekday, entry hours, a market, a side, news releases): the group's result
 *  this calendar month and last month, by close day. `today`: "YYYY-MM-DD" (the trader's day). Null when the advice
 *  is not about a group, or neither month has a trade in it. */
export function progressOf(a: Pick<Advice, "id" | "data">, trades: Trade[], today: string, newsZone?: (t: Trade) => string | null): Progress | null {
  const d = a.data, inside = (t: Trade, h: number, end: number) => { const x = hourOf(t); return h < end ? x >= h && x < end : x >= h || x < end; };
  const pick: ((t: Trade) => boolean) | null =
    a.id === "weekday" ? (t) => weekday(t.entryTime ?? t.exitTime ?? "") === Number(d.d)
      : a.id === "hours" ? (t) => inside(t, Number(d.a), Number(d.b))
        : a.id === "symbol" || a.id === "mainSymbol" || a.id === "mainSymbol0" ? (t) => t.symbol === d.s
          : a.id === "side" ? (t) => t.side === d.side
            : a.id === "news" && newsZone ? (t) => ["before", "atRelease", "held"].includes(newsZone(t) ?? "")
              : null;
  if (!pick) return null;
  const m = today.slice(0, 7), y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7));
  const prevM = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
  const of = (month: string) => stat(trades.filter((t) => isClosed(t) && (t.exitTime ?? "").slice(0, 7) === month && pick(t)));
  const cur = of(m), prev = of(prevM);
  return cur.n || prev.n ? { cur, prev } : null;
}
