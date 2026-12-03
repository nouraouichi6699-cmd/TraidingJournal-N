// How good is our hypothetical lean? Replayed on past releases: for each release with an actual and a forecast, the
// lean is worked out from what was known *before* it (its forecast and previous, and only the earlier releases as
// history), then checked against the surprise that came (better or worse than forecast, for the currency). This
// scores whether we called the direction of the surprise -- not the price move, which we have no prices for.
import { eventKey } from "./eventRecord";
import { hypotheticalLean, LOWER_BETTER, type Dir, type Lean } from "./eventReaction";
import { marketMoverTag } from "./marketMovers";

type Num = (s: string) => number;
export interface PastRelease { time: string; title: string; currency: string; actual?: string | null; forecast?: string | null; previous?: string | null }
export interface Call {
  key: string; day: string; time: string; title: string; currency: string; tag: string | null;
  dir: Dir; strength: Lean["strength"]; outcome: Dir; hit: boolean; byForecast: Dir | null; history: Lean["history"];
  /** learning lean only: the signals used and the record behind each */
  uses?: SignalUse[];
}
export interface Tally { hits: number; n: number }
export interface Accuracy {
  all: Tally; strong: Tally; weak: Tally;
  /** per event (short name or title), 3+ calls, best first */
  byEvent: { label: string; currency: string; tally: Tally }[];
  byCurrency: { currency: string; tally: Tally }[];
  /** the latest misses, newest first */
  misses: Call[];
}

export function scoreCalls(rows: PastRelease[], num: Num): Call[] {
  // one row per release (the two sources may both hold it): keep the one with an actual
  const byRelease = new Map<string, PastRelease>();
  for (const r of rows) {
    const id = `${eventKey(r.currency, r.title)}|${r.time.slice(0, 10)}`;
    const had = byRelease.get(id);
    if (!had || (!had.actual && r.actual)) byRelease.set(id, r);
  }
  const series = new Map<string, PastRelease[]>();
  for (const r of byRelease.values()) { const k = eventKey(r.currency, r.title); series.set(k, [...(series.get(k) ?? []), r]); }
  const calls: Call[] = [];
  for (const [key, list] of series) {
    list.sort((a, b) => a.time.localeCompare(b.time));
    list.forEach((r, i) => {
      const a = num(r.actual ?? ""), f = num(r.forecast ?? "");
      if (isNaN(a) || isNaN(f) || a === f) return;
      const lean = hypotheticalLean(r.title, r.forecast ?? "", r.previous ?? "", list.slice(0, i), num);
      if (!lean.dir) return;
      const good = LOWER_BETTER.test(r.title) ? a < f : a > f;
      const outcome: Dir = good ? "up" : "down";
      calls.push({ key, day: r.time.slice(0, 10), time: r.time, title: r.title, currency: r.currency.toUpperCase(), tag: marketMoverTag(r.title, r.currency),
        dir: lean.dir, strength: lean.strength, outcome, hit: lean.dir === outcome, byForecast: lean.byForecast, history: lean.history });
    });
  }
  return calls.sort((a, b) => b.time.localeCompare(a.time));
}

const tally = (cs: Call[]): Tally => ({ hits: cs.filter((c) => c.hit).length, n: cs.length });
const rate = (t: Tally) => (t.n ? t.hits / t.n : 0);

export function summarize(calls: Call[], minPerEvent = 6): Accuracy {
  const ev = new Map<string, Call[]>(), cur = new Map<string, Call[]>();
  for (const c of calls) {
    const label = `${c.currency}|${c.tag ?? c.title}`;
    ev.set(label, [...(ev.get(label) ?? []), c]);
    cur.set(c.currency, [...(cur.get(c.currency) ?? []), c]);
  }
  return {
    all: tally(calls),
    strong: tally(calls.filter((c) => c.strength === "strong")),
    weak: tally(calls.filter((c) => c.strength === "weak")),
    byEvent: [...ev].filter(([, cs]) => cs.length >= minPerEvent)
      .map(([l, cs]) => ({ label: l.split("|")[1], currency: l.split("|")[0], tally: tally(cs) }))
      .sort((a, b) => rate(b.tally) - rate(a.tally) || b.tally.n - a.tally.n),
    byCurrency: [...cur].map(([currency, cs]) => ({ currency, tally: tally(cs) })).sort((a, b) => b.tally.n - a.tally.n),
    misses: calls.filter((c) => !c.hit).slice(0, 8),
  };
}

// ---------- the learning lean (used by the page) ----------
// Same two signals (forecast vs previous, the release's beat history), but each is weighed by how it did *before*:
// on this event when it has 4+ past calls, otherwise across all events (10+). A signal right 55%+ of the time is used,
// one right 45% or less is used the other way round (it has been pointing backwards), anything in between is ignored.
// No usable signal = no call. Walk-forward: every decision only sees releases before it.

import { beatHistory, forecastLean } from "./eventReaction";

type Rec = { hits: number; n: number };
/** One signal as the learning lean used it: its raw direction, the direction used, and the record behind the choice. */
export interface SignalUse { sig: "forecast" | "history"; raw: Dir; used: Dir; flipped: boolean; rate: number; n: number; scope: "event" | "all" }
export interface LearnedLean { dir: Dir | null; strength: "strong" | "weak" | null; uses: SignalUse[]; history: Lean["history"] }
export interface Learner {
  calls: Call[];
  ownF: Map<string, Rec>; ownH: Map<string, Rec>; allF: Rec; allH: Rec;
  /** every saved release per event key, oldest first (from a snapshot: only its last usable ones, then the new ones) */
  seen: Map<string, PastRelease[]>;
  /** set when the learner continues a saved snapshot: up to when it covers, and its big-release counts */
  base?: { to: string; movers: MoverReport[] };
}

const flip = (d: Dir): Dir => (d === "up" ? "down" : "up");
function weigh(sig: "forecast" | "history", raw: Dir | null, own: Rec | undefined, all: Rec): SignalUse | null {
  if (!raw) return null;
  const scope = own && own.n >= 4 ? "event" : all.n >= 10 ? "all" : null;
  if (!scope) return null;
  const r = scope === "event" ? own! : all, rate = r.hits / r.n;
  if (rate > 0.45 && rate < 0.55) return null;
  const flipped = rate <= 0.45;
  return { sig, raw, used: flipped ? flip(raw) : raw, flipped, rate, n: r.n, scope };
}

function decide(key: string, title: string, forecast: string, previous: string, before: PastRelease[], L: Pick<Learner, "ownF" | "ownH" | "allF" | "allH">, num: Num) {
  const sF = forecastLean(title, forecast, previous, num);
  const hist = beatHistory(title, before, num);
  const hr = hist ? hist.better / hist.n : 0.5;
  const sH: Dir | null = hist ? (hr >= 0.6 ? "up" : hr <= 0.4 ? "down" : null) : null;
  const uses = [weigh("forecast", sF, L.ownF.get(key), L.allF), weigh("history", sH, L.ownH.get(key), L.allH)].filter((u): u is SignalUse => !!u);
  const vote = uses.reduce((v, u) => v + (u.used === "up" ? 1 : -1), 0);
  let dir: Dir | null = vote > 0 ? "up" : vote < 0 ? "down" : null;
  if (!dir && uses.length === 2) {
    // the two disagree: the one with the clearer record (further from 50%) settles it
    const [a, b] = uses.map((u) => Math.abs(u.rate - 0.5));
    if (a !== b) dir = (a > b ? uses[0] : uses[1]).used;
  }
  const lean: LearnedLean = { dir, strength: !dir ? null : Math.abs(vote) === 2 ? "strong" : "weak", uses, history: hist };
  return { lean, sF, sH };
}

/** Replays every saved release in time order: scores each call, and learns how each signal does. Given `start` (a saved
 *  snapshot's learner), it carries on from there with the releases after it. */
export function learnAdaptive(rows: PastRelease[], num: Num, start?: Learner): Learner {
  const byRelease = new Map<string, PastRelease>();
  for (const r of rows) {
    const id = `${eventKey(r.currency, r.title)}|${r.time.slice(0, 10)}`;
    const had = byRelease.get(id);
    if (!had || (!had.actual && r.actual)) byRelease.set(id, r);
  }
  const L: Learner = start
    ? { calls: [...start.calls], ownF: new Map(start.ownF), ownH: new Map(start.ownH), allF: { ...start.allF }, allH: { ...start.allH },
        seen: new Map([...start.seen].map(([k, v]) => [k, [...v]])), base: start.base }
    : { calls: [], ownF: new Map(), ownH: new Map(), allF: { hits: 0, n: 0 }, allH: { hits: 0, n: 0 }, seen: new Map() };
  for (const r of [...byRelease.values()].sort((a, b) => a.time.localeCompare(b.time))) {
    const key = eventKey(r.currency, r.title), before = L.seen.get(key) ?? [];
    const a = num(r.actual ?? ""), f = num(r.forecast ?? "");
    if (!isNaN(a) && !isNaN(f) && a !== f) {
      const outcome: Dir = (LOWER_BETTER.test(r.title) ? a < f : a > f) ? "up" : "down";
      const { lean, sF, sH } = decide(key, r.title, r.forecast ?? "", r.previous ?? "", before, L, num);
      if (lean.dir) {
        L.calls.push({ key, day: r.time.slice(0, 10), time: r.time, title: r.title, currency: r.currency.toUpperCase(), tag: marketMoverTag(r.title, r.currency),
          dir: lean.dir, strength: lean.strength, outcome, hit: lean.dir === outcome, byForecast: sF, history: lean.history, uses: lean.uses });
      }
      const learn = (m: Map<string, Rec>, all: Rec, sig: Dir | null) => {
        if (!sig) return;
        const o = m.get(key) ?? { hits: 0, n: 0 }, h = sig === outcome ? 1 : 0;
        m.set(key, { hits: o.hits + h, n: o.n + 1 }); all.hits += h; all.n += 1;
      };
      learn(L.ownF, L.allF, sF); learn(L.ownH, L.allH, sH);
    }
    L.seen.set(key, [...before, r]);
  }
  L.calls.sort((x, y) => y.time.localeCompare(x.time));
  return L;
}

export const scoreAdaptive = (rows: PastRelease[], num: Num): Call[] => learnAdaptive(rows, num).calls;

/** The learning lean for a release (usually one still to come): what has been learnt from every release before it. */
export function leanFor(L: Learner, e: { time: string; title: string; currency: string; forecast: string; previous: string }, num: Num): LearnedLean {
  const key = eventKey(e.currency, e.title), at = Date.parse(e.time) - 36e5;
  const before = (L.seen.get(key) ?? []).filter((x) => Date.parse(x.time) < at);
  return decide(key, e.title, e.forecast, e.previous, before, L, num).lean;
}

/** The big releases, always reported even with few calls: how many times each came out, how many landed exactly on the
 *  forecast (no surprise to call), and our record on the rest. Ordered by importance. */
export interface MoverReport { tag: string; currency: string; releases: number; inLine: number; noData: number; calls: Tally }
const MOVER_ORDER = ["NFP", "CPI", "Core CPI", "PPI", "Core PPI", "FOMC", "PCE", "Core PCE", "GDP", "Retail", "Unemployment", "Claims", "ISM", "JOLTS", "ADP", "ECB", "BoE", "BoJ", "BoC", "RBA", "RBNZ", "SNB"];
export function moverReport(L: Learner, num: Num): MoverReport[] {
  const out = new Map<string, MoverReport>();
  // from a snapshot: its counts, then only the releases after it (its own recent ones are already counted)
  for (const m of L.base?.movers ?? []) out.set(`${m.currency}|${m.tag}`, { ...m, calls: { hits: 0, n: 0 } });
  for (const list of L.seen.values()) {
    for (const r of list) {
      if (L.base && r.time <= L.base.to) continue;
      const tag = marketMoverTag(r.title, r.currency);
      if (!tag) continue;
      const id = `${r.currency.toUpperCase()}|${tag}`;
      const m = out.get(id) ?? { tag, currency: r.currency.toUpperCase(), releases: 0, inLine: 0, noData: 0, calls: { hits: 0, n: 0 } };
      const a = num(r.actual ?? ""), f = num(r.forecast ?? "");
      m.releases++;
      if (isNaN(a) || isNaN(f)) m.noData++; else if (a === f) m.inLine++;
      out.set(id, m);
    }
  }
  for (const c of L.calls) {
    if (!c.tag) continue;
    const m = out.get(`${c.currency}|${c.tag}`);
    if (m) { m.calls.n++; if (c.hit) m.calls.hits++; }
  }
  const rank = (t: string) => { const i = MOVER_ORDER.indexOf(t); return i < 0 ? 99 : i; };
  return [...out.values()].sort((a, b) => rank(a.tag) - rank(b.tag) || (a.currency === "USD" ? -1 : b.currency === "USD" ? 1 : a.currency.localeCompare(b.currency)));
}
