// Run with: npx tsx --test supabase/functions/news/grade.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { tickerOf, barsOf, priceAt, grade, tally } from "./grade.ts";

test("tickerOf maps assets and pairs", () => {
  assert.deepEqual(tickerOf("XAU"), { t: "GC=F", inv: false, noise: 0.1 });
  assert.equal(tickerOf("JPY")?.inv, true);
  assert.equal(tickerOf("EUR/USD")?.t, "EURUSD=X");
  assert.equal(tickerOf("Crypto"), null);
});

test("barsOf skips empty closes; priceAt takes the last bar before, within the gap", () => {
  const bars = barsOf({ chart: { result: [{ timestamp: [0, 900, 1800], indicators: { quote: [{ close: [10, null, 12] }] } }] } });
  assert.deepEqual(bars, [{ t: 0, c: 10 }, { t: 1_800_000, c: 12 }]);
  assert.equal(priceAt(bars, 1_000_000), 10);
  assert.equal(priceAt(bars, 2_000_000), 12);
  assert.equal(priceAt(bars, 1_800_000 + 3 * 3_600_000), undefined); // market closed
});

test("grade: hit, miss, flat, inverted", () => {
  assert.equal(grade("up", 100, 101, false, 0.1).res, "hit");
  assert.equal(grade("up", 100, 99, false, 0.1).res, "miss");
  assert.equal(grade("down", 100, 100.05, false, 0.1).res, "flat");
  // yen called up, USD/JPY fell: the yen rose
  assert.equal(grade("up", 150, 149, true, 0.03).res, "hit");
});

test("tally counts hits and misses only", () => {
  const t = tally([{ sym: "XAU", res: "hit" }, { sym: "XAU", res: "miss" }, { sym: "XAU", res: "flat" }, { sym: "OIL", res: "hit" }, { sym: "OIL", res: null }]);
  assert.deepEqual(t.all, { n: 3, hit: 2 });
  assert.deepEqual(t.bySym.XAU, { n: 2, hit: 1 });
});
