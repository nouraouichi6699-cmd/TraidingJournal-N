// Run: npx tsx src/lib/leanSnapshot.test.ts
import { learnAdaptive, leanFor, moverReport, summarize } from "./leanAccuracy";
import { buildSnapshot, learnerFrom } from "./leanSnapshot";
let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`); };
const num = (s: string) => parseFloat(s);

// two years of three monthly events, deterministic pseudo-random surprises
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rows = [];
for (const [currency, title] of [["USD", "Non-Farm Employment Change"], ["USD", "CPI m/m"], ["EUR", "German ZEW Economic Sentiment"]]) {
  for (let m = 0; m < 24; m++) {
    const up = rnd() < 0.5, f = 100, p = up ? 95 : 105, a = rnd() < 0.7 ? (up ? 90 : 110) : (up ? 110 : 90);
    rows.push({ time: new Date(Date.UTC(2024, m, 5, 13, 30)).toISOString(), currency, title, actual: String(a), forecast: String(f), previous: String(p) });
  }
}
const L = learnAdaptive(rows, num), s = buildSnapshot(rows, num), back = learnerFrom(s);
eq("same number of calls", back.calls.length, L.calls.length);
eq("same hits, dirs, strengths", back.calls.map((c) => [c.key, c.day, c.dir, c.strength, c.hit]), L.calls.map((c) => [c.key, c.day, c.dir, c.strength, c.hit]));
eq("same summary", summarize(back.calls).all, summarize(L.calls).all);
eq("summary stored", s.summary.all, summarize(L.calls).all);
eq("signal records kept", [back.allF, back.allH, [...back.ownF].sort()], [L.allF, L.allH, [...L.ownF].sort()]);
eq("recent: at most 10 per event", Math.max(...[...back.seen.values()].map((l) => l.length)), 10);
const next = { time: "2026-02-05T13:30:00.000Z", currency: "USD", title: "CPI m/m", forecast: "100", previous: "95" };
eq("same lean for a release to come", leanFor(back, next, num).dir, leanFor(L, next, num).dir);
eq("range", [s.from, s.to, s.releases], [rows[0].time, "2025-12-05T13:30:00.000Z", rows.length]);
eq("misses keep their reasons", back.calls.filter((c) => !c.hit).slice(0, 3).every((c) => (c.uses?.length ?? 0) > 0), true);
eq("NFP tag kept", s.movers.some((m) => m.tag === "NFP"), true);

// carrying on from a snapshot: the same as replaying everything at once
const cut = "2025-06-15T00:00:00.000Z";
const head = rows.filter((r) => r.time < cut), tail = rows.filter((r) => r.time >= cut);
const cont = learnAdaptive(tail, num, learnerFrom(buildSnapshot(head, num)));
eq("continued: same calls", cont.calls.map((c) => [c.key, c.day, c.dir, c.hit]), L.calls.map((c) => [c.key, c.day, c.dir, c.hit]));
eq("continued: same lean ahead", leanFor(cont, next, num), leanFor(L, next, num));
const mv = (x: typeof L) => moverReport(x, num).map((m) => [m.currency, m.tag, m.releases, m.inLine, m.noData, m.calls]);
eq("continued: same big-release report", mv(cont), mv(L));

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
