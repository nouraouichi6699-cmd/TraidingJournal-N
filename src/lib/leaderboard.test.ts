// Monthly competition: guards, ranking, divisions, the trader's own month. Run: npx tsx src/lib/leaderboard.test.ts
import { biggestClimber, biggestFaller, breaks, ddOf, demoField, gloriaHeroOf, historyOf, LEAGUE, ligueOne, monthEnd, seasonOf, timeLeft, demoLastWeek, entryOf, kindOf, movesOf, pastPodiums, rank, sizeOf, tierOf, weekStart, worst, type Entry } from "./leaderboard";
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

is("week starts on Monday", weekStart(new Date(2026, 11, 9)) === "2026-12-07" && weekStart(new Date(2026, 11, 7)) === "2026-12-07" && weekStart(new Date(2026, 11, 13)) === "2026-12-07");
const nowR = rank([{ ...base, id: "a", returnPct: 20 }, { ...base, id: "b", returnPct: 15 }, { ...base, id: "c", returnPct: 10 }, { ...base, id: "n", returnPct: 5 }]);
const wasR = rank([{ ...base, id: "c", returnPct: 9 }, { ...base, id: "b", returnPct: 8 }, { ...base, id: "a", returnPct: 7 }, { ...base, id: "n", returnPct: 5, trades: 3 }]);
const mv = movesOf(nowR, wasR);
is("climbed, fell, new", mv.get("a")!.by === 2 && mv.get("c")!.by === -2 && mv.get("b")!.by === 0 && mv.get("n")!.from === null);
is("biggest climber", biggestClimber(mv, ["a", "b", "c", "n"]) === "a" && biggestClimber(movesOf(wasR, wasR), ["a", "b", "c"]) === null);
is("biggest faller", biggestFaller(mv, ["a", "b", "c", "n"]) === "c" && biggestFaller(movesOf(wasR, wasR), ["a", "b", "c"]) === null);
const f = demoField("live", "small", "2026-12");
is("last week's sample is stable and moves people", same(demoLastWeek(f, "2026-12-07"), demoLastWeek(f, "2026-12-07")) && [...movesOf(rank(f), rank(demoLastWeek(f, "2026-12-07"))).values()].some((m) => m.by !== 0));
const ew = entryOf(acc, [tr(2, 100, "2026-12-01T10:00"), tr(3, 50, "2026-12-08T10:00")], "2026-12", { name: "me", hero: "elf", showMoney: false, until: "2026-12-07" });
is("my symbols, most traded first, with counts", same(entryOf(acc, [tr(2, 1, "2026-12-01T10:00"), { ...tr(3, 1, "2026-12-02T10:00"), symbol: "EURUSD" }, tr(4, 1, "2026-12-03T10:00")], "2026-12", { name: "me", hero: "elf", showMoney: false }).assets, [{ symbol: "XAUUSD", trades: 2 }, { symbol: "EURUSD", trades: 1 }]));
is("sample symbols add up to the trades", demoField("live", "small", "2026-12").every((e) => e.assets.reduce((a, b) => a + b.trades, 0) === e.trades && e.assets.every((x, i, l) => !i || l[i - 1].trades >= x.trades)));
is("my month until the week began", ew.trades === 1 && ew.returnPct === 10);

const round2 = (n: number) => Math.round(n * 100) / 100;
// the sample's figures agree with each other, to the cent
const all = (["live", "prop", "demo"] as const).flatMap((k) => (["micro", "small", "medium", "large"] as const).flatMap((z) => demoField(k, z, "2026-12")));
is("sample curve: one point per trade, ending on the return", all.every((e) => e.curve.length === e.trades && e.curve[e.trades - 1] === e.returnPct));
is("sample drawdown comes from the curve", all.every((e) => e.maxDD === ddOf(e.curve)));
is("sample win rate is whole wins out of the trades", all.every((e) => [...Array(e.trades + 1).keys()].some((w) => Math.round((w / e.trades) * 100) === e.winRate)));
is("sample days never exceed trades", all.every((e) => e.days >= 1 && e.days <= e.trades));
is("sample profit is the return on a balance inside the division", all.every((e) => e.profit == null || e.returnPct === 0 || sizeOf(Math.round(e.profit / (e.returnPct / 100))) === e.size || Math.abs(e.returnPct) < 1));
is("drawdown of a curve", ddOf([10, 5, 12, 0]) === round2((12 / 112) * 100) && ddOf([1, 2, 3]) === 0);

// the season countdown
is("month ends at midnight on the 1st", monthEnd(new Date(2026, 11, 10, 22, 0)).getTime() === new Date(2027, 0, 1).getTime());
is("time left splits into d h m s", same(timeLeft(new Date(2027, 0, 1), new Date(2026, 11, 10, 19, 47, 51)), { d: 21, h: 4, m: 12, s: 9 }));
is("no negative time", same(timeLeft(new Date(2026, 0, 1), new Date(2026, 0, 2)), { d: 0, h: 0, m: 0, s: 0 }));
is("December is season XII, Frost", seasonOf("2026-12").n === "XII" && seasonOf("2026-12").en === "Frost" && seasonOf("2027-01").n === "I");

// a trader's past seasons
{
  const now = new Date(2026, 11, 10), past = rank(demoField("live", "small", "2026-11"));
  const h = historyOf(past[0].id, "live", "small", now, 3);
  is("history: six months back, newest first", h.length === 3 && h[0].month === "2026-11" && h[2].month === "2026-09");
  is("history: last month's winner was first", h[0].rank === 1 && h[0].returnPct === past[0].returnPct && h[0].of === past.length);
  is("history: unknown trader never ranked", historyOf("nobody", "live", "small", now, 2).every((x) => x.rank === null));
}

// the two leagues
{
  const l1 = ligueOne("live", "small", "2026-12");
  is("Ligue 1 holds 26 traders, last month's top 26", l1.size === LEAGUE && same([...l1], rank(demoField("live", "small", "2026-11")).slice(0, LEAGUE).map((e) => e.id)));
  is("January's Ligue 1 comes from December", same([...ligueOne("demo", "large", "2027-01")], rank(demoField("demo", "large", "2026-12")).slice(0, LEAGUE).map((e) => e.id)));
  is("a newcomer starts in Ligue 2", !l1.has("someone-new"));
}

// heroes come from GLORIA: each sample trader's hero is GLORIA's pick on his own numbers, except last month's #1,
// who wears the crowned Elf; and every win rate follows from the curve
{
  const month = "2026-12", f = demoField("live", "small", month), prev = demoField("live", "small", "2026-11", 60, false);
  const champ = rank(prev)[0].id;
  is("last month's #1 wears the crowned Elf", f.some((e) => e.id === champ && e.hero === "elf" && e.crowned));
  is("only one crowned trader", f.filter((e) => e.crowned).length === 1);
  is("every other hero is GLORIA's pick", f.every((e, i) => e.crowned || e.hero === gloriaHeroOf(e, prev[i].returnPct < 0)));
  is("win rate = winning steps of the curve", f.every((e) => e.winRate === Math.round((e.curve.filter((v, k) => v > (k ? e.curve[k - 1] : 0)).length / e.trades) * 100)));
  is("a Savage only for a month below -5% or a drawdown above 20%", f.every((e) => e.hero !== "savage" || e.returnPct < -5 || e.maxDD > 20));
  is("no Rogue or Savage would be shown as a winner: every winning hero is above +3%", f.every((e) => ["rogue", "savage"].includes(e.hero) || e.crowned || e.returnPct > 3));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
