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
