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

export function summarize(calls: Call[], minPerEvent = 3): Accuracy {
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

// ---------- experimental: a lean that learns from its own track record ----------
// Same two signals (forecast vs previous, the release's beat history), but each is weighed by how it did *before*:
// on this event when it has 4+ past calls, otherwise across all events (10+). A signal right 55%+ of the time is used,
// one right 45% or less is used the other way round (it has been pointing backwards), anything in between is ignored.
// No usable signal = no call. Walk-forward: every decision only sees releases before it.

import { beatHistory, forecastLean } from "./eventReaction";

type Rec = { hits: number; n: number };
const flip = (d: Dir): Dir => (d === "up" ? "down" : "up");
function weigh(sig: Dir | null, own: Rec | undefined, all: Rec): Dir | null {
  if (!sig) return null;
  const r = own && own.n >= 4 ? own : all.n >= 10 ? all : null;
  if (!r) return null;
  const rate = r.hits / r.n;
  return rate >= 0.55 ? sig : rate <= 0.45 ? flip(sig) : null;
}

export function scoreAdaptive(rows: PastRelease[], num: Num): Call[] {
  const byRelease = new Map<string, PastRelease>();
  for (const r of rows) {
    const id = `${eventKey(r.currency, r.title)}|${r.time.slice(0, 10)}`;
    const had = byRelease.get(id);
    if (!had || (!had.actual && r.actual)) byRelease.set(id, r);
  }
  const ordered = [...byRelease.values()].sort((a, b) => a.time.localeCompare(b.time));
  const seen = new Map<string, PastRelease[]>();
  const ownF = new Map<string, Rec>(), ownH = new Map<string, Rec>();
  const allF: Rec = { hits: 0, n: 0 }, allH: Rec = { hits: 0, n: 0 };
  const calls: Call[] = [];
  for (const r of ordered) {
    const key = eventKey(r.currency, r.title), before = seen.get(key) ?? [];
    const a = num(r.actual ?? ""), f = num(r.forecast ?? "");
    if (!isNaN(a) && !isNaN(f) && a !== f) {
      const good = LOWER_BETTER.test(r.title) ? a < f : a > f;
      const outcome: Dir = good ? "up" : "down";
      const sF = forecastLean(r.title, r.forecast ?? "", r.previous ?? "", num);
      const hist = beatHistory(r.title, before, num);
      const hr = hist ? hist.better / hist.n : 0.5;
      const sH: Dir | null = hist ? (hr >= 0.6 ? "up" : hr <= 0.4 ? "down" : null) : null;
      const uF = weigh(sF, ownF.get(key), allF), uH = weigh(sH, ownH.get(key), allH);
      const vote = (uF === "up" ? 1 : uF === "down" ? -1 : 0) + (uH === "up" ? 1 : uH === "down" ? -1 : 0);
      if (vote !== 0) {
        const dir: Dir = vote > 0 ? "up" : "down";
        calls.push({ key, day: r.time.slice(0, 10), time: r.time, title: r.title, currency: r.currency.toUpperCase(), tag: marketMoverTag(r.title, r.currency),
          dir, strength: Math.abs(vote) === 2 ? "strong" : "weak", outcome, hit: dir === outcome, byForecast: uF, history: hist });
      }
      // learn: how each raw signal did on this release
      const learn = (m: Map<string, Rec>, all: Rec, s: Dir | null) => {
        if (!s) return;
        const o = m.get(key) ?? { hits: 0, n: 0 }, h = s === outcome ? 1 : 0;
        m.set(key, { hits: o.hits + h, n: o.n + 1 }); all.hits += h; all.n += 1;
      };
      learn(ownF, allF, sF); learn(ownH, allH, sH);
    }
    seen.set(key, [...before, r]);
  }
  return calls.sort((x, y) => y.time.localeCompare(x.time));
}
