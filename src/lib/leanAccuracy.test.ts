// Run: npx tsx src/lib/leanAccuracy.test.ts
import { scoreCalls, summarize } from "./leanAccuracy";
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
const s = summarize(calls);
is("5 hits of 6", s.all.hits === 5 && s.all.n === 6, JSON.stringify(s.all));
is("the miss is the May NFP", s.misses.length === 1 && s.misses[0].day === "2026-05-08");
is("NFP listed by its short name", s.byEvent.some((e) => e.label === "NFP" && e.tally.n === 5));
is("claims has too few calls for the event list", !s.byEvent.some((e) => e.label === "Claims"));
is("by currency", s.byCurrency[0].currency === "USD" && s.byCurrency[0].tally.n === 6);
is("strong + weak = all", s.strong.n + s.weak.n === s.all.n);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
