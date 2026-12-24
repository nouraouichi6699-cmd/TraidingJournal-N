// Run: npx tsx src/services/gloriaHero.test.ts
// Checks the pure parts of the scheduled-hero system (no Supabase, no DOM):
//  1. gloriaHeroSchedule: weekly (Saturday 00:00 UTC) / monthly / initial due-checks and the next-date helpers.
//  2. gloriaCharacterRules: the table-driven pickCharacter gives exactly the rules written out plainly (specDetermine)
//     over a large randomized sweep.
//  3. the cases that started the December 2026 rules, and characterProgress (100% only when a path is fully met).
import assert from "node:assert/strict";
import type { GloriaRadarStats } from "../types/gloria";
import type { GloriaCharacterId, GloriaMonthlyStats } from "./gloriaCharacterService";
import { calculateElfMeter, calculateRadarStats, characterProgress, determineCharacters, pickCharacter, CHARACTER_PATHS } from "./gloriaCharacterRules";
import { dueUpdate, nextMonthStart, nextSaturdayAfter, nextUpdateAt, nextWeeklyAt } from "./gloriaHeroSchedule";

let checks = 0;
const ok = (cond: unknown, msg: string) => { checks++; assert.ok(cond, msg); };
const eq = <T,>(a: T, b: T, msg: string) => { checks++; assert.deepEqual(a, b, msg); };

// -- 1. schedule ------------------------------------------------------------------------------------------------
const at = (s: string) => new Date(s);
eq(dueUpdate(null, at("2026-11-18T10:00:00Z")), "initial", "no stored update -> initial");
eq(dueUpdate("garbage", at("2026-11-18T10:00:00Z")), "initial", "unparseable stored time -> initial");
eq(dueUpdate("2026-11-18T10:00:00Z", at("2026-11-18T10:00:00Z")), null, "same instant -> not due");
// 2026-11-18 is a Wednesday; the next Saturday 00:00 UTC is 2026-11-21
eq(dueUpdate("2026-11-18T10:00:00Z", at("2026-11-20T23:59:59Z")), null, "Wed check, still Friday -> not due");
eq(dueUpdate("2026-11-18T10:00:00Z", at("2026-11-21T00:00:00Z")), "weekly", "Wed check, Saturday 00:00 UTC -> weekly");
eq(dueUpdate("2026-11-18T10:00:00Z", at("2026-11-25T10:00:00Z")), "weekly", "Wed check, a full week later (past Saturday) -> weekly");
eq(dueUpdate("2026-11-20T23:00:00Z", at("2026-11-21T00:30:00Z")), "weekly", "Friday-night check, 90 minutes later but across Saturday -> weekly");
eq(dueUpdate("2026-11-14T10:00:00Z", at("2026-11-20T23:00:00Z")), null, "Saturday check: next boundary is the FOLLOWING Saturday, 6 days is not enough");
eq(dueUpdate("2026-11-14T10:00:00Z", at("2026-11-21T00:00:00Z")), "weekly", "Saturday check -> due the next Saturday");
eq(dueUpdate("2026-11-15T10:00:00Z", at("2026-11-20T10:00:00Z")), null, "Sunday check, Friday of the same week -> not due");
eq(dueUpdate("2026-11-15T10:00:00Z", at("2026-11-21T00:00:00Z")), "weekly", "Sunday check -> due that Saturday (6 days, not 7)");
eq(dueUpdate("2026-11-10T10:00:00Z", at("2026-11-29T10:00:00Z")), "weekly", "long gap in one month -> weekly");
eq(dueUpdate("2026-11-30T23:00:00Z", at("2026-12-01T00:30:00Z")), "monthly", "crossing a month boundary after 90 minutes -> monthly");
eq(dueUpdate("2026-11-25T10:00:00Z", at("2026-12-04T10:00:00Z")), "monthly", "both weekly and monthly due -> monthly wins");
eq(dueUpdate("2025-12-31T10:00:00Z", at("2026-12-31T10:00:00Z")), "monthly", "same month number, different year -> monthly");
eq(dueUpdate("2026-11-20T10:00:00Z", at("2026-11-18T10:00:00Z")), null, "stored time in the future (clock skew) -> not due");
eq(nextSaturdayAfter(at("2026-11-18T10:00:00Z")).toISOString(), "2026-11-21T00:00:00.000Z", "Wednesday -> that Saturday");
eq(nextSaturdayAfter(at("2026-11-21T00:00:00Z")).toISOString(), "2026-11-28T00:00:00.000Z", "exactly Saturday 00:00 -> the following one");
eq(nextSaturdayAfter(at("2026-11-20T23:59:59Z")).toISOString(), "2026-11-21T00:00:00.000Z", "Friday 23:59:59 -> next second's Saturday");
eq(nextSaturdayAfter(at("2026-11-22T12:00:00Z")).toISOString(), "2026-11-28T00:00:00.000Z", "Sunday -> next Saturday");
eq(nextSaturdayAfter(at("2026-12-30T12:00:00Z")).toISOString(), "2027-01-02T00:00:00.000Z", "rolls the year");
for (let d = 0; d < 7; d++) {
  const day = at(`2026-11-${15 + d}T08:00:00Z`);
  ok(nextSaturdayAfter(day).getUTCDay() === 6 && nextSaturdayAfter(day).getUTCHours() === 0, `every weekday lands on a Saturday midnight (from ${day.toISOString()})`);
}
eq(nextWeeklyAt("2026-11-18T10:00:00Z", at("2026-11-19T00:00:00Z")).toISOString(), "2026-11-21T00:00:00.000Z", "next weekly = upcoming Saturday, not +7 days");
eq(nextWeeklyAt(null, at("2026-11-18T10:00:00Z")).toISOString(), "2026-11-21T00:00:00.000Z", "no update yet -> upcoming Saturday");
eq(nextWeeklyAt("2026-11-01T10:00:00Z", at("2026-11-18T10:00:00Z")).toISOString(), "2026-11-21T00:00:00.000Z", "stale stored time never shows a past date");
eq(nextMonthStart(at("2026-11-18T10:00:00Z")).toISOString(), "2026-12-01T00:00:00.000Z", "next month start");
eq(nextMonthStart(at("2026-12-31T23:59:59Z")).toISOString(), "2027-01-01T00:00:00.000Z", "next month start rolls the year");
eq(nextUpdateAt("2026-11-18T10:00:00Z", at("2026-11-19T00:00:00Z")).toISOString(), "2026-11-21T00:00:00.000Z", "Saturday comes first");
eq(nextUpdateAt("2026-11-29T10:00:00Z", at("2026-11-29T12:00:00Z")).toISOString(), "2026-12-01T00:00:00.000Z", "month start comes first (Dec 1 is before Saturday Dec 5)");
eq(nextUpdateAt("2026-11-26T10:00:00Z", at("2026-11-27T00:00:00Z")).toISOString(), "2026-11-28T00:00:00.000Z", "Saturday Nov 28 comes before Dec 1");

// -- 2. the rules, written out plainly ----------------------------------------------------------------------------
// The hero rules as agreed (December 2026), as plain ifs, independent of the CHARACTER_PATHS table: the sweep below
// checks the table-driven pickCharacter gives exactly the same answer.
function specDetermine(s: GloriaMonthlyStats) {
  if (s.totalTrades === 0) return null;
  if (s.totalTrades < 5 || s.tradingDays < 3) return "rogue";
  const wr = s.winRate, dd = s.maxDrawdown, pf = s.profitFactor;
  let ret = s.returnPct;
  if (ret == null) { const p = pf ?? (s.netPnl > 0 ? Infinity : 0); ret = p < 0.8 ? -5.01 : p <= 1.2 ? 0 : 3.01; }
  if (ret < -5) return "savage";
  if (dd != null && dd > 20) return "savage";
  if (ret <= 3) return "rogue";
  if (s.bestTradeShare == null || s.bestTradeShare > 50) return "rogue"; // not proven: not yet an edge
  if (s.stopRate == null || s.stopRate < 30) return "rogue";
  if (s.totalTrades >= 15 && ret > 20 && wr != null && wr > 65 && dd != null && dd < 5 && pf != null && pf > 2.5) return "elf";
  const styles: [GloriaCharacterId, boolean][] = [
    ["sniper", s.totalTrades <= 15 && wr != null && wr >= 55],
    ["assassin", s.totalTrades >= 20 && wr != null && wr >= 58 && dd != null && dd < 8],
    ["mage", s.uniquePairsCount >= 4 && pf != null && pf > 1.8],
    ["tank", dd != null && dd < 3],
    ["healer", s.previousMonthWasLoss],
  ];
  const met = styles.filter(([, ok]) => ok).map(([id]) => id);
  if (met.length >= 3) return "joker";
  return met[0] ?? "warrior";
}

// deterministic PRNG so a failure is reproducible
let seed = 20261118;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
// bias toward the exact threshold values, where an off-by-one (> vs >=) would show
const near = (vals: number[], lo: number, hi: number) => (rnd() < 0.5 ? pick(vals) : lo + rnd() * (hi - lo));

const counts: Partial<Record<GloriaCharacterId, number>> = {};
for (let i = 0; i < 80000; i++) {
  const totalTrades = rnd() < 0.5 ? pick([0, 1, 4, 5, 6, 9, 10, 14, 15, 16, 19, 20, 21]) : Math.floor(rnd() * 45);
  const s: GloriaMonthlyStats = {
    month: "2026-11",
    totalTrades,
    winRate: totalTrades === 0 ? null : near([54.99, 55, 57.99, 58, 65, 65.01], 0, 100),
    maxDrawdown: totalTrades === 0 ? null : near([2.99, 3, 4.99, 5, 7.99, 8, 20, 20.01], 0, 30),
    avgRR: rnd() < 0.1 ? null : near([0, 0.5], -1, 1.2),
    profitFactor: rnd() < 0.05 ? null : near([0.79, 0.8, 1.2, 1.21, 1.8, 1.81, 2.5, 2.51], 0, 6),
    uniquePairsCount: Math.floor(rnd() * 8),
    hadRevengeTrades: rnd() < 0.5,
    followedPlanRate: rnd() < 0.5 ? null : rnd() * 100,
    previousMonthWasLoss: rnd() < 0.3,
    previousWeekWasLoss: rnd() < 0.4,
    stopRate: rnd() < 0.05 ? null : near([29.99, 30], 0, 100),
    netPnl: (rnd() - 0.4) * 1000,
    returnPct: rnd() < 0.08 ? null : near([-5.01, -5, 3, 3.01, 20, 20.01], -25, 40),
    tradingDays: pick([1, 2, 3, 4, 10, 20]),
    bestTradeShare: rnd() < 0.1 ? null : near([50, 50.01], 0, 100),
  };
  const radar = calculateRadarStats(s);
  const expected = specDetermine(s);
  const got = determineCharacters(s, radar, calculateElfMeter(radar));
  checks++;
  assert.deepEqual(got?.primary ?? null, expected, `pickCharacter differs from the written rules at i=${i}: ${JSON.stringify(s)}`);
  // and the roster's progress bars agree with the pick: the picked hero's own card reads 100%
  if (got && expected && s.returnPct != null && got.primary !== "rogue") { checks++; assert.ok(characterProgress(got.primary, s, radar).qualifies, `progress disagrees with the pick at i=${i}: ${got.primary}`); }
  if (got) counts[got.primary] = (counts[got.primary] ?? 0) + 1;
}
for (const id of Object.keys(CHARACTER_PATHS) as GloriaCharacterId[]) ok((counts[id] ?? 0) > 0, `sweep reaches ${id}: ${JSON.stringify(counts)}`);

// -- 3. the loopholes, one by one, and progress --------------------------------------------------------------------
const base: GloriaMonthlyStats = { month: "2026-11", totalTrades: 12, winRate: 62, maxDrawdown: 4, avgRR: 0.55, profitFactor: 2.8, uniquePairsCount: 3, hadRevengeTrades: false, followedPlanRate: 80, stopRate: 100, previousMonthWasLoss: false, previousWeekWasLoss: false, netPnl: 500, returnPct: 8, tradingDays: 8, bestTradeShare: 25 };
const r0 = calculateRadarStats(base);
const heroOf = (x: Partial<GloriaMonthlyStats>) => { const st = { ...base, ...x }; return pickCharacter(st, calculateRadarStats(st)); };
eq(heroOf({ totalTrades: 34, winRate: 48, maxDrawdown: 8.8, profitFactor: 1.4, returnPct: 11.44 })?.primary, "warrior", "+11% at 48% wins is a winner (Warrior), never the Rogue");
eq(heroOf({ returnPct: 2, maxDrawdown: 1 })?.primary, "rogue", "a Tank-like month at +2% is still the Rogue (no winning hero under +3%)");
eq(heroOf({ returnPct: 3 })?.primary, "rogue", "exactly +3% is the Rogue band");
eq(heroOf({ returnPct: -5 })?.primary, "rogue", "exactly -5% is the Rogue band");
eq(heroOf({ returnPct: -5.01 })?.primary, "savage", "below -5% -> Savage");
// loophole 3: one lucky trade
eq(heroOf({ bestTradeShare: 80 })?.reason, "lucky", "one trade made 80% of the profit -> Rogue (lucky)");
eq(heroOf({ bestTradeShare: 50 })?.primary !== "rogue", true, "exactly half from one trade is still a style");
// loophole 4: reckless drawdown
eq(heroOf({ maxDrawdown: 25, returnPct: 4 })?.reason, "reckless", "+4% with a 25% drawdown -> Savage (reckless)");
eq(heroOf({ maxDrawdown: 25, returnPct: 0 })?.primary, "savage", "a flat month with a 25% drawdown -> Savage");
// loophole 5: no stop-losses
eq(heroOf({ stopRate: 10 })?.reason, "noStops", "winning with 10% of trades under a stop -> Rogue");
eq(heroOf({ stopRate: 30 })?.primary !== "rogue", true, "30% with a stop is enough");
// loophole 6: Healer needs a losing month, and comes after the other styles
eq(heroOf({ previousWeekWasLoss: true, winRate: 50 })?.primary, "warrior", "a losing week alone does not make a Healer");
eq(heroOf({ previousMonthWasLoss: true, winRate: 50 })?.primary, "healer", "back in profit after a losing month -> Healer");
eq(heroOf({ previousMonthWasLoss: true, winRate: 56, totalTrades: 12, maxDrawdown: 9 })?.primary, "sniper", "a clear Sniper stays a Sniper after a losing month");
// loophole 7: trading days
eq(heroOf({ tradingDays: 2 })?.reason, "newcomer", "trades on 2 days only -> too little to read");
eq(heroOf({ tradingDays: 3 })?.primary !== "rogue", true, "3 days is enough");
// loophole 9: the Assassin is many precise trades; the Sniper few
eq(heroOf({})?.primary, "sniper", "12 trades at 62%: Sniper");
eq(heroOf({ totalTrades: 25 })?.primary, "assassin", "25 trades at 62% with a small drawdown: Assassin");
eq(heroOf({ totalTrades: 25, maxDrawdown: 2, uniquePairsCount: 5 })?.primary, "joker", "Assassin + Mage + Tank at once -> Joker");
eq(heroOf({ totalTrades: 25, winRate: 75, maxDrawdown: 2, profitFactor: 4, returnPct: 22, previousMonthWasLoss: true })?.primary, "elf", "the Elf comes before the Joker");
eq(heroOf({ totalTrades: 25, winRate: 75, maxDrawdown: 2, profitFactor: 4, returnPct: 19 })?.primary !== "elf", true, "the Elf needs more than +20%");
eq(heroOf({ totalTrades: 25, winRate: 64, maxDrawdown: 2, profitFactor: 4, returnPct: 25 })?.primary !== "elf", true, "the Elf needs a win rate over 65%");
eq(heroOf({ totalTrades: 14, winRate: 75, maxDrawdown: 2, profitFactor: 4, returnPct: 25 })?.primary !== "elf", true, "the Elf needs 15 trades or more");
eq(heroOf({ totalTrades: 3 })?.reason, "newcomer", "under 5 trades: newcomer Rogue");
ok(pickCharacter({ ...base, totalTrades: 0 }, r0) === null, "no trades -> no pick (the service falls back to the starter)");
ok(heroOf({ returnPct: -12 })?.secondary != null, "a Savage keeps a winning style to aim for");
// no balance known: the profit factor decides
eq(heroOf({ returnPct: null, profitFactor: 0.7 })?.primary, "savage", "no balance: profit factor under 0.8 -> Savage");
eq(heroOf({ returnPct: null, profitFactor: 1.1 })?.primary, "rogue", "no balance: profit factor 0.8-1.2 -> Rogue");
eq(heroOf({ returnPct: null, profitFactor: 2 })?.primary, "sniper", "no balance: profit factor above 1.2 -> a winning hero by style");
// loophole 8: the period's scale
{
  const { onMonthScale } = await import("./gloriaCharacterRules");
  const wk = (r: number) => { const st = onMonthScale({ ...base, returnPct: r }, "week"); return pickCharacter(st, calculateRadarStats(st))?.primary; };
  eq(wk(1.5), "sniper", "+1.5% in a week is a winning week");
  eq(wk(0.9), "rogue", "+0.9% in a week is flat");
  eq(wk(-2.5), "savage", "-2.5% in a week is a losing week");
  const yr = (r: number) => { const st = onMonthScale({ ...base, returnPct: r }, "year"); return pickCharacter(st, calculateRadarStats(st))?.primary; };
  eq(yr(8), "rogue", "+8% over a year is flat on the month's scale");
  eq(yr(14), "sniper", "+14% over a year is a winning year");
  eq(yr(-14), "rogue", "-14% over a year is still in the band");
  eq(onMonthScale({ ...base, returnPct: 8 }, "month").returnPct, 8, "the month is unchanged");
}
// progress
ok(characterProgress("sniper", base, r0).percent === 100, "sniper profile -> 100%");
const loss = { ...base, returnPct: -2 };
const p = characterProgress("warrior", loss, calculateRadarStats(loss));
ok(!p.qualifies && p.percent < 100, "warrior not reached at -2%, percent < 100");
ok(characterProgress("warrior", { ...base, returnPct: 1 }, r0).best.progress > p.best.progress, "a better return raises warrior progress");
ok(characterProgress("warrior", { ...base, returnPct: 3 }, r0).percent < 100, "a strict bound exactly on the line is not 100%");
ok(characterProgress("warrior", { ...base, bestTradeShare: 80 }, r0).percent < 100, "a lucky month does not fill the Warrior bar");
ok(characterProgress("rogue", { ...base, totalTrades: 3 }, r0).qualifies, "rogue newcomer path (1-4 trades) qualifies");
ok(characterProgress("warrior", { ...base, returnPct: null }, r0).best.results.find((r) => r.criterion.metric === "return")?.progress === 0, "no balance -> return criterion at 0");

// one account, deposits taken out
{
  const { calculateMonthlyStats } = await import("./gloriaCharacterService");
  let n = 0;
  const t = (acc: string, pnl: number, day: number): import("../types").Trade => ({ key: `f${n++}`, accountId: acc, no: n, symbol: "EURUSD", side: "long", qty: 1, entryTime: `2026-11-${String(day).padStart(2, "0")}T08:00:00Z`, entryPrice: 1, exitTime: `2026-11-${String(day).padStart(2, "0")}T09:00:00Z`, exitPrice: 1, pnl, returnPct: null, commission: 0, sl: 0.99, status: "closed" });
  const acc = (id: string, bal: number) => ({ id, platform: "mt5", name: id, currency: "USD", startBalance: bal }) as import("../types").Account;
  const live = Array.from({ length: 10 }, (_, i) => t("live", 20, 2 + i));
  const demo = [t("demo", 5, 3), t("demo", -5, 4)];
  const st = calculateMonthlyStats([...live, ...demo], "2026-11", [acc("live", 1000), acc("demo", 100000)]);
  ok(st.returnPct != null && Math.abs(st.returnPct - 20) < 1e-9, `+200 on a 1,000 live beside a 100,000 demo reads +20%, not +0.2% (got ${st.returnPct})`);
  ok(st.totalTrades === 10, "the hero reads the busiest account only");
  const dep = [{ id: "d", accountId: "live", t: "2026-11-06T00:00:00Z", type: "deposit" as const, amount: 1000 }];
  const withDep = calculateMonthlyStats(live, "2026-11", [acc("live", 1000)], dep);
  // days 2-5: +80 on 1000 (+8%); the deposit on day 6 makes 2080; days 6-11: +120 on 2080 (+5.77%): time-weighted,
  // about +14.2%, not +200 / 1000 = +20% and not +200 / 2000 = +10%
  ok(withDep.returnPct != null && Math.abs(withDep.returnPct - ((1080 / 1000) * (2200 / 2080) - 1) * 100) < 1e-9, `a deposit is taken out of the return (got ${withDep.returnPct})`);
  ok(st.tradingDays === 10 && Math.abs((st.bestTradeShare ?? 0) - 10) < 1e-9, "trading days and the best trade's share are measured");
}

// calculateMonthlyStats: avgRR is the PRECISE mean R over closed trades with a valid R, outliers (R outside -3..10) left
// out, and null until 10 such trades exist
{
  const { calculateMonthlyStats } = await import("./gloriaCharacterService");
  let n = 0;
  // long trade entering at 100 with the stop at 99 (risk 1): exit price == entry + R
  const tr = (r: number, day = 10): import("../types").Trade => ({
    key: `k${n++}`, accountId: "a", no: n, symbol: "EURUSD", side: "long", qty: 1,
    entryTime: `2026-11-${String(day).padStart(2, "0")}T08:00:00Z`, entryPrice: 100,
    exitTime: `2026-11-${String(day).padStart(2, "0")}T09:00:00Z`, exitPrice: 100 + r,
    pnl: r * 10, returnPct: null, commission: 0, sl: 99, status: "closed",
  });
  const near2 = (x: number | null, y: number, msg = "") => ok(x != null && Math.abs(x - y) < 1e-9, `avgRR ${x} should be ${y} ${msg}`);
  const ten = (r: number) => Array.from({ length: 10 }, () => tr(r));
  near2(calculateMonthlyStats(ten(0.4), "2026-11").avgRR, 0.4, "(10 trades: precise, not rounded)");
  ok(calculateMonthlyStats(ten(0.4).slice(0, 9), "2026-11").avgRR === null, "9 valid trades -> null (not enough data)");
  // wins and losses pooled; precise mean kept unrounded
  near2(calculateMonthlyStats([...Array.from({ length: 6 }, () => tr(1.5)), ...Array.from({ length: 4 }, () => tr(-1))], "2026-11").avgRR, (9 - 4) / 10);
  // an outlier is excluded from the mean (and from the count of 10), not just damped
  const withOutlier = [...ten(1), tr(40)];
  near2(calculateMonthlyStats(withOutlier, "2026-11").avgRR, 1, "(+40R outlier ignored)");
  const st = calculateMonthlyStats(withOutlier, "2026-11");
  ok(st.rTradesUsed === 10 && st.rTradesFlagged === 1, "stats report used/flagged counts");
  ok(calculateMonthlyStats([...ten(1).slice(0, 9), tr(40)], "2026-11").avgRR === null, "9 valid + 1 outlier -> still not enough");
  near2(calculateMonthlyStats([...ten(1), tr(-4)], "2026-11").avgRR, 1, "(-4R is below -3: outlier)");
  near2(calculateMonthlyStats([...ten(1).slice(0, 9), tr(10), tr(-3)], "2026-11").avgRR, (9 + 10 - 3) / 11, "(exactly 10R and -3R are kept: bounds are inclusive)");
  ok(calculateMonthlyStats([...ten(1)].map((t) => ({ ...t, sl: null })), "2026-11").avgRR === null, "no stop-losses -> null");
  ok(calculateMonthlyStats(ten(1), "2026-10").avgRR === null, "other month's trades are not pooled in");
}

// shared R helpers (lib/tradeLab): Total R is a SUM over every trade; Avg is the outlier-filtered MEAN shown as the
// nearest clean "1:X" step; one colour rule
{
  const { OUTLIER_R_MAX, OUTLIER_R_MIN, MIN_R_TRADES, R_STEPS, avgRText, formatAvgRRatio, fmtTotalR, ratioTone, roundToNearestRatioStep, rStats, rTone, rValues } = await import("../lib/tradeLab");
  ok(OUTLIER_R_MAX === 10 && OUTLIER_R_MIN === -3 && MIN_R_TRADES === 10 && R_STEPS.join() === "0.5,1,1.5,2,2.5,3,4,5,7,10", "constants as specified");
  // rounding to the nearest step
  eq([2.2, 1.4, 1.8, 2.8, 3.4, 3.6, 6, 8.6, 9.9].map(roundToNearestRatioStep), [2, 1.5, 2, 3, 3, 4, 5, 10, 10], "nearest step, positives");
  eq([-0.8, -1.4, -2.2, -0.6].map(roundToNearestRatioStep), [-1, -1.5, -2, -0.5], "negatives mirror the positives");
  eq([0.26, 0.74].map(roundToNearestRatioStep), [0.5, 0.5], "just past the half-step of 0.5 rounds up to it; 0.74 is still nearer 0.5 than 1");
  eq([0, 0.05, 0.24, -0.1].map(roundToNearestRatioStep), [0, 0, 0, 0], "under 0.25 reads 0 (deliberate: never overstate a break-even edge as 1:0.5)");
  eq(formatAvgRRatio(2.2), "1:2", "2.2 -> 1:2");
  eq(formatAvgRRatio(1.4), "1:1.5", "1.4 -> 1:1.5");
  eq(formatAvgRRatio(-0.8), "-1:1", "-0.8 -> -1:1");
  eq([formatAvgRRatio(-0.4), formatAvgRRatio(-0.9), formatAvgRRatio(-2.2), formatAvgRRatio(-1.4)], ["-1:0.5", "-1:1", "-1:2", "-1:1.5"], "losing averages: leading minus, same steps");
  ok(!["-0.8", "-2.2", "-5"].some((v) => formatAvgRRatio(Number(v)).includes("(")), "no text label on a losing ratio");
  eq(formatAvgRRatio(0.04), "1:0", "break-even -> 1:0");
  eq(formatAvgRRatio(-0.04), "1:0", "tiny negative -> 1:0, no minus (rounds to zero)");
  eq(avgRText(-0.9, "ar"), "-1:1", "the same string in every language");
  eq(avgRText(null, "en"), "Not enough data yet", "null -> not enough data");
  eq(avgRText(1.4, "fr"), "1:1.5", "rounded ratio");
  eq(fmtTotalR(24), "+24.00R", "positive total"); eq(fmtTotalR(-3.5), "-3.50R", "negative total"); eq(fmtTotalR(0), "0.00R", "zero total");
  eq([ratioTone(2.2), ratioTone(-0.8), ratioTone(0.1), ratioTone(null)], ["pos", "neg", "zero", "zero"], "ratio colour follows the DISPLAYED step (1:0 is neutral)");
  eq([rTone(1.2), rTone(-0.8), rTone(0), rTone(0.04, 2)], ["pos", "neg", "zero", "pos"], "total colour by sign");

  let n = 0;
  const mk = (r: number, sl: number | null = 99, day = "2026-11-10"): import("../types").Trade => ({ key: "t" + n++, accountId: "a", no: n, symbol: "GBPUSD", side: "long", qty: 1, entryTime: `${day}T08:00:00Z`, entryPrice: 100, exitTime: `${day}T09:00:00Z`, exitPrice: 100 + r, pnl: r, returnPct: null, commission: 0, sl, status: "closed" });
  const base10 = Array.from({ length: 10 }, (_, i) => mk(i % 2 ? 2.4 : 1.6)); // mean exactly 2
  const clean = rStats(base10);
  ok(clean.enough && clean.avg === 2 && clean.ratioText === "1:2" && clean.usedN === 10 && clean.flagged.length === 0 && clean.totalText === "+20.00R", "10 clean trades: avg 2 -> 1:2, total +20.00R");
  // an outlier: excluded from Avg, flagged with id/date/symbol/R, but STILL in Total R
  const dirty = rStats([...base10, mk(25, 99, "2026-11-12"), mk(-8, 99, "2026-11-13")]);
  ok(dirty.avg === 2 && dirty.ratioText === "1:2" && dirty.usedN === 10 && dirty.validN === 12, "outliers do not move the average");
  ok(Math.abs(dirty.total - (20 + 25 - 8)) < 1e-9 && dirty.totalText === "+37.00R", "Total R keeps the outliers");
  eq(dirty.flagged.map((f) => [f.date, f.symbol, f.r]), [["2026-11-12", "GBPUSD", 25], ["2026-11-13", "GBPUSD", -8]], "flagged list: date, symbol and R value");
  ok(dirty.flagged.every((f) => typeof f.key === "string" && typeof f.no === "number"), "flagged trades carry id (key/no)");
  // under 10 valid trades: no average, text says so; total still shows
  const few = rStats(base10.slice(0, 9));
  ok(!few.enough && few.avg === null && few.ratioText === "Not enough data yet" && Math.abs((few.avgAny as number) - 17.6 / 9) < 1e-9 && few.totalText === "+17.60R", "9 trades: Not enough data yet, precise value kept for the tooltip");
  ok(rStats([...base10.slice(0, 9), mk(30)]).avg === null, "9 + one outlier: still not enough");
  ok(rStats([mk(1, null)]).validN === 0 && rValues([mk(1, null)]).length === 0, "no stop-loss -> no R");
  // thresholds use the precise value, not the display step
  const sig = rStats(Array.from({ length: 10 }, () => mk(0.28)));
  ok(Math.abs((sig.avg as number) - 0.28) < 1e-9 && sig.ratioText === "1:0.5", "precise 0.28 stays 0.28 for gates while it DISPLAYS 1:0.5");
}

console.log(`gloriaHero.test: ${checks} checks passed`);

