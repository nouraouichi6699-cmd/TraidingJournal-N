// The shared result of the admin's history import (public.lean_snapshot): what the lean learnt from years of releases,
// never the releases themselves. Compact on purpose (one row, read by every user): the events are listed once and
// every call, record and recent release points at them by index.
import { learnAdaptive, moverReport, summarize, type Call, type Learner, type MoverReport, type PastRelease, type SignalUse, type Tally } from "./leanAccuracy";
import type { Dir } from "./eventReaction";
import { supabase } from "./supabase";

type Num = (s: string) => number;
type Rec = { hits: number; n: number };
/** Headline numbers, readable on their own (the import's before / after compares these). */
export interface SnapshotSummary { all: Tally; strong: Tally; weak: Tally; movers: { tag: string; currency: string; calls: Tally }[] }
export interface LeanSnapshot {
  v: 1;
  releases: number; from: string | null; to: string | null;
  summary: SnapshotSummary;
  /** [event key, currency, latest title, big-release tag] */
  keys: [string, string, string, string | null][];
  /** newest first: [event index, time, dir up = 1, strong = 1, outcome up = 1] */
  calls: [number, string, 0 | 1, 0 | 1, 0 | 1][];
  /** the signals behind the latest misses (the panel explains them), by call index */
  uses: Record<number, SignalUse[]>;
  ownF: [number, number, number][]; ownH: [number, number, number][]; allF: Rec; allH: Rec;
  /** the last 10 releases of each event with both figures, one per day (what the beat history reads): [event index, time, actual, forecast, previous] */
  recent: [number, string, string, string, string][];
  movers: MoverReport[];
}

const RECENT = 10, MISS_REASONS = 60;

export function summaryOf(L: Learner, movers: MoverReport[]): SnapshotSummary {
  const s = summarize(L.calls);
  return { all: s.all, strong: s.strong, weak: s.weak, movers: movers.filter((m) => m.calls.n > 0).map((m) => ({ tag: m.tag, currency: m.currency, calls: m.calls })) };
}

/** Replays the releases and packs what was learnt. */
export function buildSnapshot(rows: PastRelease[], num: Num): LeanSnapshot {
  const L = learnAdaptive(rows, num), movers = moverReport(L, num);
  const idx = new Map<string, number>(), keys: LeanSnapshot["keys"] = [];
  const at = (key: string, r: { currency: string; title: string; tag?: string | null }) => {
    let i = idx.get(key);
    if (i === undefined) { i = keys.length; idx.set(key, i); keys.push([key, r.currency.toUpperCase(), r.title, r.tag ?? null]); }
    return i;
  };
  const recent: LeanSnapshot["recent"] = [];
  for (const [key, list] of L.seen) {
    const last = list[list.length - 1];
    const i = at(key, last);
    keys[i][2] = last.title;
    // the beat history reads the last 10 releases that have both figures, one per day: keep exactly those
    const keep: PastRelease[] = [], days = new Set<string>();
    for (let j = list.length - 1; j >= 0 && keep.length < RECENT; j--) {
      const r = list[j], day = r.time.slice(0, 10);
      if (days.has(day) || isNaN(num(r.actual ?? "")) || isNaN(num(r.forecast ?? ""))) continue;
      days.add(day); keep.unshift(r);
    }
    for (const r of keep) recent.push([i, r.time, r.actual ?? "", r.forecast ?? "", r.previous ?? ""]);
  }
  for (const c of L.calls) { const i = at(c.key, c); if (c.tag) keys[i][3] = c.tag; }
  const uses: LeanSnapshot["uses"] = {};
  let missed = 0;
  const calls = L.calls.map((c, n): LeanSnapshot["calls"][number] => {
    if (!c.hit && missed < MISS_REASONS && c.uses?.length) { uses[n] = c.uses; missed++; }
    return [idx.get(c.key)!, c.time, c.dir === "up" ? 1 : 0, c.strength === "strong" ? 1 : 0, c.outcome === "up" ? 1 : 0];
  });
  const recs = (m: Map<string, Rec>) => [...m].map(([k, r]): [number, number, number] => [idx.get(k) ?? -1, r.hits, r.n]).filter((x) => x[0] >= 0);
  const times = rows.map((r) => r.time).sort();
  return {
    v: 1, releases: rows.length, from: times[0] ?? null, to: times[times.length - 1] ?? null,
    summary: summaryOf(L, movers), keys, calls, uses,
    ownF: recs(L.ownF), ownH: recs(L.ownH), allF: { ...L.allF }, allH: { ...L.allH }, recent, movers,
  };
}

/** Unpacks a snapshot into the learner the page works with (calls, signal records, recent releases). */
export function learnerFrom(s: LeanSnapshot): Learner {
  const dir = (b: number): Dir => (b ? "up" : "down");
  const calls: Call[] = s.calls.map(([i, time, d, st, o], n) => {
    const [key, currency, title, tag] = s.keys[i];
    return { key, day: time.slice(0, 10), time, title, currency, tag, dir: dir(d), strength: st ? "strong" : "weak", outcome: dir(o), hit: d === o,
      byForecast: null, history: null, uses: s.uses[n] };
  });
  const recs = (xs: [number, number, number][]) => new Map(xs.map(([i, hits, n]) => [s.keys[i][0], { hits, n }]));
  const seen = new Map<string, PastRelease[]>();
  for (const [i, time, actual, forecast, previous] of s.recent) {
    const [key, currency, title] = s.keys[i];
    (seen.get(key) ?? seen.set(key, []).get(key)!).push({ time, title, currency, actual, forecast, previous });
  }
  return { calls, ownF: recs(s.ownF), ownH: recs(s.ownH), allF: { ...s.allF }, allH: { ...s.allH }, seen, base: s.to ? { to: s.to, movers: s.movers } : undefined };
}

// ---------- the shared row ----------
export interface SnapshotHead { releases: number; from: string | null; to: string | null; updatedAt: string; summary: SnapshotSummary | null }

/** The saved snapshot's header and headline numbers only (not the whole result), or null when none is saved. */
export async function loadSnapshotHead(): Promise<SnapshotHead | null> {
  const { data, error } = await supabase.from("lean_snapshot").select("releases,from_time,to_time,updated_at,summary:data->summary").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  const d = data as unknown as { releases: number; from_time: string | null; to_time: string | null; updated_at: string; summary: SnapshotSummary | null };
  return { releases: d.releases, from: d.from_time, to: d.to_time, updatedAt: d.updated_at, summary: d.summary };
}

const CACHE = "mizan-lean-snapshot";
let memo: Promise<LeanSnapshot | null> | null = null;
/** The whole saved snapshot (null when none): kept in this browser and fetched again only when the admin replaced it. */
export function loadSnapshot(): Promise<LeanSnapshot | null> {
  if (!memo) {
    memo = (async () => {
      const { data: h, error } = await supabase.from("lean_snapshot").select("updated_at").eq("id", 1).maybeSingle();
      if (error) return null;
      if (!h) { try { localStorage.removeItem(CACHE); } catch { /* none */ } return null; }
      const stamp = (h as { updated_at: string }).updated_at;
      try {
        const c = JSON.parse(localStorage.getItem(CACHE) ?? "null") as { at: string; snap: LeanSnapshot } | null;
        if (c && c.at === stamp && c.snap?.v === 1) return c.snap;
      } catch { /* fetch it */ }
      const { data, error: e2 } = await supabase.from("lean_snapshot").select("data").eq("id", 1).maybeSingle();
      const snap = !e2 && data ? (data as { data: LeanSnapshot }).data : null;
      if (snap?.v !== 1) return null;
      try { localStorage.setItem(CACHE, JSON.stringify({ at: stamp, snap })); } catch { /* too big for this browser: fetched each visit */ }
      return snap;
    })().catch(() => null);
  }
  return memo;
}

/** Saves (replaces) the shared snapshot. Admins only (row-level security). */
export async function saveSnapshot(s: LeanSnapshot): Promise<boolean> {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from("lean_snapshot").upsert({
    id: 1, data: s, releases: s.releases, from_time: s.from, to_time: s.to, updated_at: new Date().toISOString(), updated_by: u.user?.id ?? null,
  });
  if (!error) memo = null; // read the new one next time
  return !error;
}
