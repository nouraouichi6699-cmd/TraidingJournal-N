// Run: npx tsx src/components/gloria/gloriaBossHealth.test.ts
// Checks bossHealth (gloriaZones): the boss's health is what's left of its zone's regular challenges.
import assert from "node:assert/strict";
import { bossHealth } from "./gloriaZones";
import type { GloriaChallenge, GloriaQuestStatus } from "../../types/gloria";

let checks = 0;
const eq = (a: unknown, b: unknown, m: string) => { checks++; assert.equal(a, b, m); };
const ch = (id: string) => ({ id } as GloriaChallenge);
const row = (id: string, status: GloriaQuestStatus) => ({ challenge: ch(id), status });

const four = (s: GloriaQuestStatus[]) => s.map((st, i) => row(`f${i + 1}`, st));

eq(bossHealth(four(["locked", "locked", "locked", "locked"]), false, {}), 100, "nothing started: full health");
eq(bossHealth(four(["completed", "locked", "locked", "locked"]), false, {}), 75, "one of four done: 75");
eq(bossHealth(four(["completed", "completed", "completed", "completed"]), false, {}), 0, "all four done: 0");
eq(bossHealth(four(["completed", "active", "active", "locked"]), false, { f2: 50, f3: 20 }), Math.round(100 - (100 + 50 + 20) / 4), "partial progress wears it down");
eq(bossHealth(four(["active", "active", "active", "active"]), false, {}), 100, "active but not evaluated yet counts as 0 progress");
eq(bossHealth(four(["active", "locked", "locked", "locked"]), false, { f1: 140 }), 75, "progress is clamped to 100");
eq(bossHealth(four(["active", "locked", "locked", "locked"]), false, { f1: -5 }), 100, "and to 0");
eq(bossHealth(four(["locked", "locked", "locked", "locked"]), true, {}), 0, "a defeated boss has no health left");
eq(bossHealth([], false, {}), 100, "no regular challenges: full");

console.log(`gloriaBossHealth.test: ${checks} checks passed`);
