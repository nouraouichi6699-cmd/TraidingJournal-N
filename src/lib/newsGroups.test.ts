import assert from "node:assert/strict";
import { test } from "node:test";
import { bucketOf, sameStory, clusterSimilar, laneOf } from "./newsGroups";

test("bucketOf: hour, today, yesterday, two days ago, older", () => {
  const now = new Date(2026, 11, 6, 23, 0);
  assert.equal(bucketOf(new Date(2026, 11, 6, 22, 30).toISOString(), now), "hour");
  assert.equal(bucketOf(new Date(2026, 11, 6, 9, 0).toISOString(), now), "today");
  assert.equal(bucketOf(new Date(2026, 11, 5, 23, 30).toISOString(), now), "yesterday");
  assert.equal(bucketOf(new Date(2026, 11, 4, 12, 0).toISOString(), now), "twodays");
  assert.equal(bucketOf(new Date(2026, 11, 3, 12, 0).toISOString(), now), "older");
});

test("sameStory: shared names join, shared common words do not", () => {
  assert.ok(sameStory("Jensen Huang’s congressional testimony deepens the Nvidia quandary", "No evidence Huang, Nvidia committed a crime, Attorney General says"));
  assert.ok(!sameStory("Fed holds rates steady", "ECB holds rates steady"));
  assert.ok(!sameStory("Oil jumps on Red Sea attack", "Gold slips as dollar firms"));
  assert.ok(sameStory("ارتفاع أسعار النفط بعد هجوم البحر الأحمر", "النفط يرتفع وأسعار الخام تقفز بعد هجوم في البحر الأحمر"));
});

test("clusterSimilar folds related stories under the newest", () => {
  const it = (title: string, h: number) => ({ title, date: new Date(Date.UTC(2026, 11, 6, h)).toISOString() });
  const c = clusterSimilar([it("Nvidia's Huang testifies before Congress", 20), it("Oil jumps", 19), it("Huang says Nvidia did nothing wrong", 18)]);
  assert.equal(c.length, 2);
  assert.equal(c[0].more.length, 1);
  // too far apart in time: kept separate
  assert.equal(clusterSimilar([it("Nvidia's Huang testifies", 20), { title: "Huang and Nvidia again", date: "2026-11-01T00:00:00Z" }]).length, 2);
});

test("laneOf: geopolitics without an asset is World", () => {
  assert.equal(laneOf({ category: "geopolitics" }), "world");
  assert.equal(laneOf({ category: "geopolitics", impact: { assets: [{}] } }), "markets");
  assert.equal(laneOf({ category: "economy" }), "markets");
});
