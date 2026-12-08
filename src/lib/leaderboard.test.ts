// Monthly competition: guards, ranking, divisions, the trader's own month. Run: npx tsx src/lib/leaderboard.test.ts
import { breaks, demoField, entryOf, kindOf, pastPodiums, rank, sizeOf, tierOf, worst, type Entry } from "./leaderboard";
import type { Account, Trade } from "../types";

let pass = 0, fail = 0;
const is = (name: string, c: boolean, d = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${name}${c ? "" : "  " + d}`); };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const base: Entry = {
  id: "a", name: "A", hero: "elf", verified: true, kind: "live", size: "small", returnPct: 10, maxDD: 5, winRate: 60,
  trades: 20, days: 8, bestShare: 20, maxRisk: 2, assets: [], curve: [], profit: null,
};

is("a clean month passes", same(breaks(base), []));
is("drawdown over 20%", same(breaks({ ...base, maxDD: 21 }), ["dd"]));
is("one trade over 50% of the profit", same(breaks({ ...base, bestShare: 60 }), ["share"]));
is("over 10% risked on one trade", same(breaks({ ...base, maxRisk: 11 }), ["risk"]));
is("too few trades", same(breaks({ ...base, trades: 9 }), ["trades"]));
is("too few days", same(breaks({ ...base, days: 4 }), ["days"]));
is("not MT5-verified", same(breaks({ ...base, verified: false }), ["verified"]));
is("one-trade share ignored when the month is not in profit", same(breaks({ ...base, returnPct: -3, bestShare: 90 }), []));

const r = rank([
  { ...base, id: "x", returnPct: 8 },
  { ...base, id: "y", returnPct: 12, maxDD: 9 },
  { ...base, id: "z", returnPct: 12, maxDD: 3 },
  { ...base, id: "g", returnPct: 90, bestShare: 80 },
]);
is("by return, tie to the smaller drawdown, gambler dropped", same(r.map((e) => e.id), ["z", "y", "x"]));
is("first is the Master", r[0].tier === "master");
is("tiers", same([1, 2, 3, 4, 10, 11, 50, 51].map(tierOf), ["master", "top3", "top3", "top10", "top10", "top50", "top50", null]));
is("sizes", sizeOf(100) === "micro" && sizeOf(500) === "small" && sizeOf(5000) === "medium" && sizeOf(50000) === "large");
is("kinds: demo, prop, live", kindOf("demo") === "demo" && kindOf("real", true) === "prop" && kindOf("real") === "live" && kindOf("demo", true) === "demo");
is("demo field stable per kind, size and month", same(demoField("prop", "small", "2026-12"), demoField("prop", "small", "2026-12")));
is("kinds get different fields", !same(demoField("live", "small", "2026-12"), demoField("prop", "small", "2026-12")));
is("demo field ranks more than 10", rank(demoField("live", "small", "2026-12")).length > 10);
const pp = pastPodiums("live", "small", new Date(2026, 11, 8), 3);
is("past podiums: last 3 months, 3 places each", same(pp.map((p) => p.month), ["2026-11", "2026-10", "2026-09"]) && pp.every((p) => p.top.length === 3 && p.top[1].rank === 2));
const w = worst([{ ...base, id: "a", returnPct: 5 }, { ...base, id: "b", returnPct: -12, maxDD: 25 }, { ...base, id: "c", returnPct: -3 }], 5);
is("worst: losers only, lowest first, with the broken rules", same(w.map((e) => e.id), ["b", "c"]) && same(w[0].out, ["dd"]));

const acc: Account = { id: "acc", platform: "mt5", name: "A", currency: "USD", startBalance: 1000, tradeMode: "real", createdAt: 0 };
const tr = (no: number, pnl: number, day: string): Trade => ({
  key: `acc${no}`, accountId: "acc", no, symbol: "XAUUSD", side: "long", qty: 1, entryTime: day, entryPrice: 1, exitTime: day,
  exitPrice: 1, pnl, returnPct: null, commission: 0, status: "closed",
});
const e = entryOf(acc, [tr(1, 1000, "2026-11-20T10:00"), tr(2, 100, "2026-12-01T10:00"), tr(3, -50, "2026-12-02T10:00"), tr(4, 150, "2026-12-03T10:00")], "2026-12", { name: "me", hero: "elf", showMoney: false });
is("return on the month's starting balance (+200 on 2000)", e.returnPct === 10, String(e.returnPct));
is("trades, days, win rate", e.trades === 3 && e.days === 3 && e.winRate === 67);
is("best trade share of the profit", e.bestShare === 75, String(e.bestShare));
is("dollars hidden unless shown", e.profit === null && entryOf(acc, [tr(2, 100, "2026-12-01T10:00")], "2026-12", { name: "me", hero: "elf", showMoney: true }).profit === 100);
is("size from the month's balance, live, MT5 verified", e.size === "small" && e.kind === "live" && e.verified);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
