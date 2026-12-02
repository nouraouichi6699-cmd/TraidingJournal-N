// Run: NODE_OPTIONS="--import <css stub hook>" npx tsx src/components/gloria/gloriaHeroCard.test.ts
// Checks the hero card's periods: only completed ones, the right dates, and the 5-trade minimum.
import assert from "node:assert/strict";
import { completedPeriod, heroForPeriod, MIN_TRADES } from "./gloriaHeroCard";
import type { Trade } from "../../types";

let checks = 0;
const eq = (a: unknown, b: unknown, m: string) => { checks++; assert.deepEqual(a, b, m); };
const ok = (c: unknown, m: string) => { checks++; assert.ok(c, m); };

const now = new Date(2026, 11, 2, 12); // Wednesday 2 December 2026
eq(completedPeriod("week", 0, now), { from: "2026-11-23", to: "2026-11-29" }, "last full week: Mon 23 - Sun 29 Nov");
eq(completedPeriod("week", 1, now), { from: "2026-11-16", to: "2026-11-22" }, "the one before");
eq(completedPeriod("week", 0, new Date(2026, 10, 30, 9)), { from: "2026-11-23", to: "2026-11-29" }, "on a Monday, last week is the one that just ended");
eq(completedPeriod("week", 0, new Date(2026, 10, 29, 23)), { from: "2026-11-16", to: "2026-11-22" }, "on a Sunday, the current week isn't over yet");
eq(completedPeriod("month", 0, now), { from: "2026-11-01", to: "2026-11-30" }, "last full month: November");
eq(completedPeriod("month", 11, now), { from: "2025-12-01", to: "2025-12-31" }, "twelve months back crosses the year");
eq(completedPeriod("quarter", 0, now), { from: "2026-07-01", to: "2026-09-30" }, "last full quarter: Q3");
eq(completedPeriod("quarter", 0, new Date(2026, 1, 10)), { from: "2025-10-01", to: "2025-12-31" }, "in Q1, the last full quarter is last year's Q4");
eq(completedPeriod("year", 0, now), { from: "2025-01-01", to: "2025-12-31" }, "last full year: 2025");

let k = 0;
const trade = (day: string, pnl: number): Trade => ({ key: `t${k++}`, status: "closed", pnl, exitTime: `${day}T10:00:00`, entryTime: `${day}T09:00:00`, symbol: "XAUUSD" } as unknown as Trade);
const few = Array.from({ length: MIN_TRADES - 1 }, (_, i) => trade(`2026-11-2${4 + (i % 4)}`, 10));
ok(heroForPeriod(few, [], "week", now) === null, "fewer than 5 trades in every recent week: no card");
const enough = [...few, trade("2026-11-25", -5)];
const h = heroForPeriod(enough, [], "week", now);
ok(h && h.from === "2026-11-23" && h.to === "2026-11-29" && h.stats.totalTrades === MIN_TRADES, "5 trades in last week: a card for that week");
const older = Array.from({ length: 6 }, (_, i) => trade(`2026-11-1${6 + (i % 5)}`, 5));
const h2 = heroForPeriod(older, [], "week", now);
ok(h2 && h2.from === "2026-11-16", "last week empty: falls back to the most recent full week with enough trades");
ok(heroForPeriod(enough, [], "year", now) === null, "no trades in 2025: no year card");
const thisWeek = Array.from({ length: 8 }, () => trade("2026-12-01", 5));
ok(heroForPeriod(thisWeek, [], "week", now) === null, "trades only in the current, unfinished week: no card yet");

console.log(`gloriaHeroCard.test: ${checks} checks passed`);
