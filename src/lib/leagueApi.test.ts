// Run: npx tsx src/lib/leagueApi.test.ts
import assert from "node:assert/strict";
import { dressSamples, entryFromRow, isOpen, LEAGUE_MIN, realCount } from "./leagueApi";
import { breaks, rank } from "./leaderboard";

let pass = 0, fail = 0;
const test = (name: string, fn: () => void) => { try { fn(); pass++; } catch (e) { fail++; console.error("FAIL", name, e); } };

const row = (over: Record<string, unknown> = {}) => ({
  month: "2026-12", public_id: "a1b2c3", name: "Nour", hero: "mage", country: "tn", city: "Sfax", kind: "live", size: "small",
  verified: true, return_pct: "15.28", max_dd: "1.82", win_rate: 71, trades: 14, days: 7, best_share: "32.80",
  assets: [{ symbol: "XAUUSD", trades: 7 }], curve: ["1.5", "3.25"], rank: 1, me: true, ...over,
}) as Parameters<typeof entryFromRow>[0];

test("numbers from Postgres numerics become numbers", () => {
  const e = entryFromRow(row());
  assert.equal(e.returnPct, 15.28); assert.equal(e.maxDD, 1.82); assert.equal(e.bestShare, 32.8); assert.deepEqual(e.curve, [1.5, 3.25]);
});
test("no money and no risk ever reach the page", () => { const e = entryFromRow(row()); assert.equal(e.profit, null); assert.equal(e.maxRisk, null); });
test("the public id stands in for the account", () => assert.equal(entryFromRow(row()).id, "a1b2c3"));
test("flag and city carried, empty ones dropped", () => {
  assert.equal(entryFromRow(row()).country, "tn"); assert.equal(entryFromRow(row({ country: null, city: null })).city, undefined);
});
test("an unknown hero falls back to the rogue", () => assert.equal(entryFromRow(row({ hero: "dragon" })).hero, "rogue"));
test("me is a plain boolean", () => { assert.equal(entryFromRow(row({ me: null })).me, false); assert.equal(entryFromRow(row()).me, true); });
test("null lists become empty", () => { const e = entryFromRow(row({ assets: null, curve: null })); assert.deepEqual(e.assets, []); assert.deepEqual(e.curve, []); });
test("the page's rules agree with the database's ranking", () => {
  const ok = entryFromRow(row()), share = entryFromRow(row({ public_id: "x", best_share: "99", rank: null }));
  assert.deepEqual(breaks(ok), []); assert.deepEqual(breaks(share), ["share"]);
  assert.deepEqual(rank([share, ok]).map((e) => e.id), ["a1b2c3"]);
});
test("a division opens at 4 members", () => {
  assert.equal(LEAGUE_MIN, 4);
  const four = Array.from({ length: 4 }, (_, i) => entryFromRow(row({ public_id: String(i) })));
  assert.equal(isOpen(four.slice(0, 3)), false); assert.equal(isOpen(four), true); assert.equal(isOpen(undefined), false);
});

test("samples do not count toward the 4", () => {
  const list = [...Array.from({ length: 3 }, (_, i) => entryFromRow(row({ public_id: "r" + i }))), ...Array.from({ length: 30 }, (_, i) => entryFromRow(row({ public_id: "s" + i, sample: true })))];
  assert.equal(realCount(list), 3); assert.equal(isOpen(list), false);
  assert.equal(entryFromRow(row({ sample: true })).sample, true); assert.equal(entryFromRow(row()).sample, undefined);
});
test("the sample risk reaches the rules", () => {
  assert.deepEqual(breaks(entryFromRow(row({ max_risk: "12.5" }))), ["risk"]); assert.equal(entryFromRow(row({ max_risk: null })).maxRisk, null);
});
test("last month's #1 sample wears the Elf; real members keep their hero", () => {
  const last = [entryFromRow(row({ public_id: "s1", sample: true, return_pct: "20" })), entryFromRow(row({ public_id: "s2", sample: true, return_pct: "5" }))];
  const now = [entryFromRow(row({ public_id: "s1", sample: true })), entryFromRow(row({ public_id: "s2", sample: true })), entryFromRow(row({ public_id: "me", hero: "tank" }))];
  const out = dressSamples(now, last);
  assert.equal(out[0].hero, "elf"); assert.equal(out[0].crowned, true);
  assert.notEqual(out[1].hero, "elf"); assert.equal(out[2].hero, "tank");
});

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
