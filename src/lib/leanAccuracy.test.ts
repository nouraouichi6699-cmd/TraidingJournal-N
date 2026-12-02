// Run: npx tsx src/lib/leanAccuracy.test.ts
import { learnAdaptive, leanFor, moverReport, scoreAdaptive, scoreCalls, summarize } from "./leanAccuracy";
let pass = 0, fail = 0;
const is = (n: string, ok: boolean, i = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + i}`); };
const num = (s: string) => { const v = parseFloat(s.replace(/[^\d.-]/g, "")); return v; };
const R = (d: string, title: string, a: string, f: string, p: string, cur = "USD") => ({ time: `2026-${d}T13:30:00Z`, title, currency: cur, actual: a, forecast: f, previous: p });
const rows = [
  R("01-09", "Non-Farm Employment Change", "200", "150", "100"), // forecast > previous: up; came better: hit
  R("02-06", "Non-Farm Employment Change", "120", "160", "200"), // forecast < previous: down; history 1/1 better (<3, none): down; came worse: hit
  R("03-06", "Non-Farm Employment Change", "180", "140", "120"), // forecast up; history 1/2 -> none: up; better: hit
  R("04-03", "Non-Farm Employment Change", "100", "150", "180"), // forecast down; history 2/3 better -> up: disagree, thin -> forecast: down; worse: hit
  R("05-08", "Non-Farm Employment Change", "90", "130", "100"),  // forecast up; history 2/4 -> none: up; worse: miss
  R("05-08", "Nonfarm Payrolls", "90", "130", "100"),            // same release from the other source: deduped
  R("01-15", "Unemployment Claims", "210", "220", "230"),        // lower better: forecast 220 < 230 = better -> up; actual 210 < 220 better: hit
  R("01-22", "Unemployment Claims", "220", "220", "210"),        // in line: not scored
  R("01-10", "Speech", "", "", ""),
];
const calls = scoreCalls(rows, num);
is("5 NFP + 1 claims calls (dupe, in-line and empty skipped)", calls.length === 6, String(calls.length));
const s = summarize(calls, 3);
is("5 hits of 6", s.all.hits === 5 && s.all.n === 6, JSON.stringify(s.all));
is("the miss is the May NFP", s.misses.length === 1 && s.misses[0].day === "2026-05-08");
is("NFP listed by its short name", s.byEvent.some((e) => e.label === "NFP" && e.tally.n === 5));
is("claims has too few calls for the event list", !s.byEvent.some((e) => e.label === "Claims"));
is("by currency", s.byCurrency[0].currency === "USD" && s.byCurrency[0].tally.n === 6);
is("strong + weak = all", s.strong.n + s.weak.n === s.all.n);
// a market where "forecast better than previous" is always followed by a disappointment
const contrarian = Array.from({ length: 40 }, (_, i) => {
  const up = i % 2 === 0; // forecast above previous on even releases ... and the figure always disappoints
  return { time: new Date(Date.UTC(2025, 0, 1) + i * 9 * 864e5).toISOString(), title: `Index ${i % 4}`, currency: "USD", actual: up ? "90" : "110", forecast: "100", previous: up ? "95" : "105" };
});
const old = summarize(scoreCalls(contrarian, num)).all, neu = summarize(scoreAdaptive(contrarian, num)).all;
is("old lean is worse than a coin on a contrarian market", old.n > 0 && old.hits / old.n < 0.5, JSON.stringify(old));
is("adaptive lean learns to flip it", neu.n > 10 && neu.hits / neu.n > 0.7, JSON.stringify(neu));
is("adaptive makes no call before it has learnt", scoreAdaptive(contrarian.slice(0, 3), num).length === 0);
{ const L = learnAdaptive(contrarian, num);
  const l = leanFor(L, { time: "2026-06-01T13:30:00Z", title: "Index 0", currency: "USD", forecast: "100", previous: "95" }, num);
  is("leanFor: forecast above previous, learnt backwards -> down", l.dir === "down" && l.uses.some((u) => u.sig === "forecast" && u.flipped && u.rate < 0.45), JSON.stringify(l));
  const c = L.calls[0]; is("calls carry the signals used", !!c.uses?.length); }
is("events need 6 calls by default", summarize(calls).byEvent.length === 0);
{ const L = learnAdaptive([...rows, R("06-05", "CPI m/m", "0.3%", "0.3%", "0.2%"), R("07-10", "CPI m/m", "", "0.3%", "0.3%")], num);
  const rep = moverReport(L, num), nfp = rep.find((m) => m.tag === "NFP"), cpi = rep.find((m) => m.tag === "CPI");
  is("NFP first, 5 releases", rep[0].tag === "NFP" && nfp?.releases === 5, JSON.stringify(rep));
  is("CPI: one in line, one without figure, no call", cpi?.releases === 2 && cpi.inLine === 1 && cpi.noData === 1 && cpi.calls.n === 0); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
