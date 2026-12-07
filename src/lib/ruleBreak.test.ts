import assert from "node:assert/strict";
import { test } from "node:test";
import { brokenAtEntry } from "./ruleBreak";
import type { Trade } from "../types";

const tr = (key: string, entry: string, o: Partial<Trade> = {}): Trade => ({
  key, accountId: "a", no: 1, symbol: "XAUUSD", side: "long", qty: 1, entryTime: entry, entryPrice: 1, exitTime: null, exitPrice: null,
  pnl: null, returnPct: null, commission: 0, status: "open", ...o,
});
const keys = (b: { key: string }[]) => b.map((x) => x.key).sort().join();

test("day, hours, market and side are checked at the entry", () => {
  const t = tr("x", "2026-12-08 15:20", { side: "short" }); // a Tuesday
  assert.equal(keys(brokenAtEntry(t, [], { skipDays: [1], hours: [9, 15], skipSymbols: ["XAUUSD"], side: "long" }, "en")), "days,hours,side,symbols");
  assert.equal(brokenAtEntry(t, [], { skipDays: [0], hours: [15, 17], side: "short" }, "en").length, 0);
  assert.match(brokenAtEntry(t, [], { skipDays: [1] }, "en")[0].detail, /Tuesday/);
});

test("the day so far: trade count, losses in a row, daily loss and gain", () => {
  const day = [
    tr("a", "2026-12-08 09:00", { status: "closed", exitTime: "2026-12-08 09:30", pnl: -10 }),
    tr("b", "2026-12-08 10:00", { status: "closed", exitTime: "2026-12-08 10:30", pnl: -15 }),
  ];
  const t = tr("x", "2026-12-08 11:00");
  assert.equal(keys(brokenAtEntry(t, day, { maxDay: 2, streak: 2, dayLoss: 20 }, "en")), "dayLoss,maxDay,streak");
  assert.equal(brokenAtEntry(t, day, { maxDay: 3, streak: 3, dayLoss: 30, dayGain: 5 }, "en").length, 0);
  // another day and another account do not count
  assert.equal(brokenAtEntry(tr("y", "2026-12-09 11:00"), day, { maxDay: 1 }, "en").length, 0);
  assert.equal(brokenAtEntry({ ...t, accountId: "b" }, day, { maxDay: 1 }, "en").length, 0);
});
