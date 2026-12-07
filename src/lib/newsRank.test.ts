import assert from "node:assert/strict";
import { test } from "node:test";
import { pickTop, scoreOf, type RankItem, type RankCtx } from "./newsRank";

const NOW = Date.UTC(2026, 11, 6, 22, 0);
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const it = (id: string, h: number, level: "high" | "medium" | "low", sym?: string, extra: Partial<RankItem> = {}): RankItem => ({
  id, title: id, date: ago(h), sources: ["CNBC"], category: "economy",
  impact: { level, assets: sym ? [{ sym, dir: "up" }] : [] }, ...extra,
});
const ctx = (open: string[] = [], traded: string[] = []): RankCtx => ({
  now: NOW,
  openHit: (i) => (i.impact?.assets ?? []).map((a) => a.sym).find((s) => open.includes(s)),
  traded: (i) => (i.impact?.assets ?? []).map((a) => a.sym).find((s) => traded.includes(s)),
});

test("a strong story beats a newer weak one", () => {
  const { top } = pickTop([it("new-low", 0.1, "low"), it("fed", 2, "high", "USD")], ctx());
  assert.equal(top[0].id, "fed");
});

test("the reader's open trade lifts a medium story above a high one", () => {
  const { top, why } = pickTop([it("war", 1, "high", "OIL"), it("gold", 1, "medium", "XAU")], ctx(["XAU"]));
  assert.equal(top[0].id, "gold");
  assert.deepEqual(why.get("gold")?.[0], { k: "open", s: "XAU" });
});

test("one story per asset first: three gold stories do not fill the row", () => {
  const { top } = pickTop([it("g1", 1, "high", "XAU"), it("g2", 1, "high", "XAU"), it("g3", 1, "high", "XAU"), it("eur", 1, "medium", "EUR")], ctx());
  assert.deepEqual(top.map((i) => i.id), ["g1", "eur", "g2"]);
});

test("a confirmed shock gets the banner; an unconfirmed one only ranks", () => {
  const shock = it("war", 1, "high", "XAU", { sources: ["Reuters", "Al Jazeera"], impact: { level: "high", assets: [], shock: true } });
  const r = pickTop([it("fed", 1, "high", "USD"), shock], ctx());
  assert.equal(r.banner?.id, "war");
  assert.ok(!r.top.includes(r.banner!));
  const lone = { ...shock, sources: ["Al Jazeera"] };
  const r2 = pickTop([it("fed", 1, "high", "USD"), lone], ctx());
  assert.equal(r2.banner, undefined);
  assert.equal(r2.top[0].id, "war");
});

test("old stories fade, and over 24 h they leave the ranking", () => {
  assert.ok(scoreOf(it("a", 12, "high"), ctx()).score < scoreOf(it("b", 1, "high"), ctx()).score);
  const { top } = pickTop([it("old", 30, "high", "USD"), it("fresh", 1, "low")], ctx());
  assert.equal(top[0].id, "fresh");
});

import { pressure } from "./newsRank";
test("pressure counts today's up / down calls per asset, busiest first", () => {
  const p = pressure([it("a", 1, "high", "XAU"), it("b", 2, "low", "XAU"), { ...it("c", 3, "low"), impact: { level: "low", assets: [{ sym: "OIL", dir: "down" }, { sym: "USD", dir: "flat" }] } }, it("old", 30, "high", "OIL")], NOW);
  assert.deepEqual(p, [{ sym: "XAU", up: 2, down: 0 }, { sym: "OIL", up: 0, down: 1 }]);
});
