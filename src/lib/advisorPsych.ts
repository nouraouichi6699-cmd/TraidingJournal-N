// What the trader logged beside the trades (moods before / after, mistake tags, notes, strategies, the plan answer,
// the day's mood), for the advisor chat: the results of each, and the same details on single trades for examples.
// Reads the synced settings; the summary itself is pure (psychOf takes everything as arguments).
import type { Trade } from "../types";
import { parseDayNotes, DAY_NOTES_KEY, type DayNotes } from "./dayNotes";
import { readMoods, type TradeMoods } from "./tradeMood";
import { readMistakes, type TradeMistakes } from "./tradeMistakes";
import { readNotes } from "./tradeNotes";
import { readLinks, shownOf, type AnyId } from "./myStrategies";
import { readCustom } from "./customStrategies";
import { readPlan } from "./tradePlan";
import { moodStats, mistakeStats } from "./psychStats";
import { BOT_KEY, readAnswers, ruleResults, type BotRules, type RuleAnswer } from "./tradeRules";

const r2 = (x: number) => Math.round(x * 100) / 100;
export interface PsychData { moods: TradeMoods; mistakes: TradeMistakes; notes: Record<string, string>; strategy: (t: Trade) => string | undefined; plan: Record<string, boolean>; days: DayNotes;
  /** the trader's strategies with their entry rules (and coach), and which rules each trade broke (answered on Telegram) */ rules?: { list: BotRules["list"]; answers: Record<string, RuleAnswer> } }

export function readPsych(): PsychData {
  const links = readLinks(), custom = readCustom();
  let days: DayNotes = {};
  try { days = parseDayNotes(localStorage.getItem(DAY_NOTES_KEY)); } catch { /* blocked */ }
  let list: BotRules["list"] = [];
  try { const v = JSON.parse(localStorage.getItem(BOT_KEY) ?? "null"); if (Array.isArray(v?.list)) list = v.list; } catch { /* blocked */ }
  return { rules: { list, answers: readAnswers() }, moods: readMoods(), mistakes: readMistakes(), notes: readNotes(), plan: readPlan(), days, strategy: (t) => { const id = links[t.key] as AnyId | undefined; return id ? shownOf(id, custom)?.name : undefined; } };
}

const sumUp = (ts: Trade[]) => { const p = ts.map((t) => t.pnl as number); return { n: ts.length, net: r2(p.reduce((a, b) => a + b, 0)), wr: ts.length ? r2((p.filter((x) => x > 0).length / ts.length) * 100) : null }; };

/** Results by mood before and after the trade, by mistake tag (and trades with none), by strategy, in or out of the
 *  plan, and the trader's mood on each of the last days with trades. Empty parts are left out. */
export function psychOf(closed: Trade[], d: PsychData) {
  const rows = <K extends string>(xs: { id: K; n: number; net: number; winRate: number }[]) => xs.map((x) => ({ k: x.id, n: x.n, net: r2(x.net), wr: r2(x.winRate) }));
  const before = moodStats(closed, d.moods, "before"), after = moodStats(closed, d.moods, "after"), mis = mistakeStats(closed, d.mistakes);
  const byStrat = new Map<string, Trade[]>();
  for (const t of closed) { const s = d.strategy(t); if (s) byStrat.set(s, [...(byStrat.get(s) ?? []), t]); }
  const inPlan = closed.filter((t) => d.plan[t.key] === true), outPlan = closed.filter((t) => d.plan[t.key] === false);
  const dayNet = new Map<string, number>();
  for (const t of closed) { const k = (t.exitTime ?? t.entryTime ?? "").slice(0, 10); dayNet.set(k, (dayNet.get(k) ?? 0) + (t.pnl as number)); }
  const dayMoods = Object.entries(d.days).filter(([k, e]) => e.mood && dayNet.has(k)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7).map(([k, e]) => ({ day: k, mood: e.mood, net: r2(dayNet.get(k) as number) }));
  const out: Record<string, unknown> = {};
  if (before.tagged) out.byMoodBeforeTrade = rows(before.moods);
  if (after.tagged) out.byMoodAfterTrade = rows(after.moods);
  if (mis.tagged) { out.byMistake = rows(mis.mistakes); if (mis.clean) out.tradesWithNoMistake = { n: mis.clean.n, net: r2(mis.clean.net), wr: r2(mis.clean.winRate) }; }
  if (byStrat.size) out.byStrategy = [...byStrat].map(([k, ts]) => ({ k, ...sumUp(ts) }));
  if (inPlan.length || outPlan.length) out.inTheirPlan = { yes: sumUp(inPlan), no: sumUp(outPlan) };
  if (dayMoods.length) out.dayMoods = dayMoods;
  // each strategy's entry rules: trades that kept them all against trades that broke one, and the costliest rule
  const rules = (d.rules?.list ?? []).map((x) => {
    const r = ruleResults(x.id, closed, d.rules?.answers ?? {}, x.rules.length);
    if (!r.answered) return null;
    const worst = r.each[0];
    return { strategy: x.name, ...(x.coach ? { fromCoach: x.coach.name } : {}), answered: r.answered, allKept: { n: r.kept.n, net: r2(r.kept.net) }, ruleBroken: { n: r.broke.n, net: r2(r.broke.net) },
      ...(worst ? { mostCostlyRule: { rule: x.rules[worst.i], n: worst.n, net: r2(worst.net) } } : {}) };
  }).filter(Boolean);
  if (rules.length) out.strategyRules = rules;
  return out;
}

/** What the trader logged on one trade (for examples), or nothing. */
export function tradeInfo(t: Trade, d: PsychData) {
  const m = d.moods[t.key], tags = d.mistakes[t.key], s = d.strategy(t), note = d.notes[t.key];
  return {
    ...(m?.before ? { moodBefore: m.before } : {}), ...(m?.after ? { moodAfter: m.after } : {}),
    ...(tags?.length ? { mistakes: tags } : {}), ...(s ? { strategy: s } : {}),
    ...(d.plan[t.key] != null ? { inPlan: d.plan[t.key] } : {}), ...(note ? { note: note.slice(0, 100) } : {}),
    ...(() => { const a = d.rules?.answers[t.key], x = a && d.rules?.list.find((y) => y.id === a.s); return a?.b.length && x ? { brokeRules: a.b.map((i) => x.rules[i]).filter(Boolean).map((r) => r.slice(0, 80)) } : {}; })(),
  };
}
