// Run: npx tsx src/lib/psychStats.test.ts
import { mistakeStats, moodStats } from "./psychStats";
import type { Trade } from "../types";

let pass = 0, fail = 0;
const is = (name: string, ok: boolean, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + info}`); };
const near = (a: number | null | undefined, b: number) => a != null && Math.abs(a - b) <= 0.01;
const T = (key: string, pnl: number | null, status = "closed"): Trade => ({ key, accountId: "a", symbol: "X", side: "long", qty: 1, entryTime: "2026-01-05T10:00", exitTime: "2026-01-05T11:00", pnl, status } as unknown as Trade);

const trades = [T("a", 10), T("b", -5), T("c", 20), T("d", -15), T("e", 0), T("f", 7, "open"), T("g", null)];

// moods
{
  const s = moodStats(trades, { a: { before: "happy" }, b: { before: "angry", after: "down" }, c: { before: "happy" }, d: { before: "angry" }, f: { before: "happy" } }, "before");
  is("only closed trades with a P&L count", s.total === 5);
  is("tagged = closed trades with a mood", s.tagged === 4);
  is("base win rate over all closed trades (2 of 5)", near(s.base.winRate, 40));
  is("base average", near(s.base.avg, 2));
  is("moods in the fixed order, unlogged left out", s.moods.map((m) => m.id).join() === "happy,angry");
  const h = s.moods[0], a = s.moods[1];
  is("happy: 2 trades, 100%, net 30", h.n === 2 && near(h.winRate, 100) && near(h.net, 30) && near(h.avg, 15));
  is("angry: 2 trades, 0%, net -20, 2 losses", a.n === 2 && near(a.winRate, 0) && near(a.net, -20) && a.losses === 2);
  is("open trade's mood ignored", h.n === 2);
  const after = moodStats(trades, { b: { before: "angry", after: "down" } }, "after");
  is("after reads the after side", after.moods.length === 1 && after.moods[0].id === "down" && after.tagged === 1);
  const none = moodStats([], {}, "before");
  is("no trades: base null, no rows", none.base.winRate == null && none.base.avg == null && none.moods.length === 0);
}

// mistakes
{
  const s = mistakeStats(trades, { b: ["fomo", "revenge"], d: ["fomo"], a: ["closed-early"] });
  is("tagged trades", s.tagged === 3 && s.total === 5);
  is("costliest first", s.mistakes.map((m) => m.id).join() === "fomo,revenge,closed-early", s.mistakes.map((m) => m.id).join());
  is("fomo: 2 trades, net -20", s.mistakes[0].n === 2 && near(s.mistakes[0].net, -20));
  is("two tags: counted under both", s.mistakes[1].n === 1 && near(s.mistakes[1].net, -5));
  is("clean = untagged closed trades (c, e)", s.clean?.n === 2 && near(s.clean?.net ?? NaN, 20));
  is("breakeven is neither win nor loss", s.clean?.wins === 1 && s.clean?.losses === 0);
  is("no tags at all: no clean row", mistakeStats(trades, {}).clean === null);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
