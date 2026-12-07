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

import { parseAi, aiPrompt, parseAiTr } from "./ai.ts";
test("parseAi keeps only known assets and directions", () => {
  const r = parseAi('Sure: {"items":[{"i":0,"a":[{"s":"xau","d":"up","k":5},{"s":"SPX","d":"up","k":2},{"s":"USD","d":"sideways","k":1}]},{"i":7,"a":[{"s":"OIL","d":"up"}]},{"i":1,"a":[]}]}', 2);
  assert.deepEqual(r, [[{ sym: "XAU", dir: "up", k: 3 }], []]);
  assert.deepEqual(parseAi("not json", 1), [[]]);
  assert.match(aiPrompt([{ title: "A", summary: "" }, { title: "B", summary: "c" }]), /^0\. A\n1\. B — c$/);
});

test("parseAiTr reads translations by index and language", () => {
  assert.deepEqual(parseAiTr('{"items":[{"i":1,"t":{"ar":" الذهب يرتفع ","fr":"L\'or monte","de":"x"}},{"i":0,"t":"plain"},{"i":9,"t":{"en":"x"}}]}', 2), [{}, { ar: "الذهب يرتفع", fr: "L'or monte" }]);
});
