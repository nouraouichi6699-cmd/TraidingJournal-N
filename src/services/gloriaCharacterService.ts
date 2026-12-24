// GLORIA_RPG: assigns a trader one (negative/neutral) or two (positive) RPG characters for a given month,
// from their real trade history. See supabase/migrations/20261114_gloria_characters_reseed.sql for the roster.
import { supabase } from "../lib/supabase";
import type { Account, Trade } from "../types";
import { signed, timeWeightedReturn, type CashFlow } from "../lib/cashflow";
import type { GloriaRadarStats } from "../types/gloria";
import { tradeCore, ticketOf } from "../lib/stats";
import { rStats, tiltSplit } from "../lib/tradeLab";
import { readAnswers } from "../lib/tradeRules";
import { calculateElfMeter, calculateRadarStats, pickCharacter, type HeroReason } from "./gloriaCharacterRules";

export type GloriaCharacterId = "savage" | "rogue" | "warrior" | "sniper" | "tank" | "healer" | "mage" | "assassin" | "elf" | "joker";

export interface GloriaMonthlyStats {
  month: string; // "YYYY-MM"
  totalTrades: number;
  winRate: number | null; // percent, 0-100
  maxDrawdown: number | null; // percent of the month's peak equity, 0-100 (see monthlyDrawdownPct)
  avgRR: number | null; // PRECISE average R-multiple per trade, outliers removed, null under MIN_R_TRADES (see averageR); can be negative
  rTradesUsed?: number; // trades behind avgRR
  rTradesFlagged?: number; // outlier trades left out of it
  profitFactor: number | null;
  uniquePairsCount: number;
  hadRevengeTrades: boolean;
  followedPlanRate: number | null; // percent, 0-100; null when no rule-answer data exists for the month
  /** Percent of the period's closed trades that carry a usable R, i.e. a recorded stop-loss. null with no trades. */
  stopRate: number | null;
  previousMonthWasLoss: boolean;
  /** The seven days immediately before the period lost money. Recovery counts from a losing week, not only a losing month. */
  previousWeekWasLoss: boolean;
  netPnl: number;
  /** The month's net P&L as a percent of the equity it started with. null when no balance is known. Picks the hero
   *  first: below -5% Savage, -5% to +3% Rogue (still finding the edge), above +3% a winning hero. */
  returnPct: number | null;
  /** Distinct days with a closed trade. Under 3, the period is too short to read a style. */
  tradingDays: number;
  /** The best winning trade as a percent of the net profit (null when the period did not make money). Over 50%, one
   *  trade made the month: luck, not yet a style. */
  bestTradeShare: number | null;
}

export interface GloriaCharacterAssignmentResult {
  primary: GloriaCharacterId;
  secondary: GloriaCharacterId | null;
  stats: GloriaMonthlyStats;
  radar: GloriaRadarStats;
  elfMeter: number;
}

const closeKey = (t: Trade) => t.exitTime || t.entryTime || "";
const monthOf = (t: Trade) => closeKey(t).slice(0, 7);
const isClosedInMonth = (t: Trade, month: string) => t.status === "closed" && t.pnl != null && monthOf(t) === month;

/**
 * The calendar month to snapshot: "now" if it already has a closed trade, otherwise the most recent month that
 * does. Without this, a trader (or a demo/test account) whose closed trades are all dated before the current
 * calendar month would show no hero, a zero Elf Meter and a flat radar all month, even though real trade history
 * exists -- "now" is just an unlucky default, not a real gate. Exported so the HUD's live preview and
 * gloriaPlayerService's persisted snapshot resolve to the exact same month.
 */
export function mostRecentTradingMonth(allTrades: Trade[], now: string = new Date().toISOString().slice(0, 7)): string {
  const closedMonths = new Set(allTrades.filter((t) => t.status === "closed" && t.pnl != null).map(monthOf).filter(Boolean));
  if (!closedMonths.size || closedMonths.has(now)) return now;
  return [...closedMonths].sort().pop() as string;
}

/** The seven days ending the day before `day` (YYYY-MM-DD), as an inclusive [from, to] range. */
const weekBefore = (day: string): { from: string; to: string } => {
  const d = new Date(`${day}T00:00:00Z`);
  const to = new Date(d.getTime() - 86400000);
  const from = new Date(d.getTime() - 7 * 86400000);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
};

const prevMonth = (month: string): string => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/**
 * Max peak-to-trough decline within the month, as a percent of the peak equity reached. `baseline` is the equity
 * the month started from (account start balance(s) plus every closed trade before it); the curve is baseline + the
 * month's running P&L, so a give-back is sized against real equity rather than against the month's own tiny peak.
 * Without a baseline (no accounts known) the curve starts at 0, as a fallback.
 */
function monthlyDrawdownPct(closed: Trade[], baseline: number): number | null {
  if (!closed.length) return null;
  const ordered = [...closed].sort((a, b) => closeKey(a).localeCompare(closeKey(b)) || ticketOf(a) - ticketOf(b));
  let cum = baseline, peak = baseline, worst = 0;
  for (const t of ordered) {
    cum += t.pnl as number;
    if (cum > peak) peak = cum;
    else if (peak > 0) worst = Math.max(worst, peak - cum);
  }
  if (peak > 0) return (worst / peak) * 100;
  return cum < 0 ? 100 : 0;
}

/** Equity at the start of `month`: the known accounts' start balances plus every closed trade before it. */
function equityBeforeMonth(allTrades: Trade[], accounts: Account[], month: string): number {
  const base = accounts.reduce((s, a) => s + a.startBalance, 0);
  const prior = allTrades.filter((t) => t.status === "closed" && t.pnl != null && monthOf(t) !== "" && monthOf(t) < month);
  return base + prior.reduce((s, t) => s + (t.pnl as number), 0);
}

/**
 * Average R-multiple per trade: the plain mean of rMultiple() over every closed trade of the month that has a valid R
 * (a recorded stop-loss), wins and losses in one pool. This is the trade expectancy in R: 0 is break-even, 0.3 means
 * the average trade made 0.3x what it risked, negative means the month lost money per unit risked. null when no trade
 * has a valid R (no stop-losses recorded), so no RR gate can pass on guesswork.
 * This is the same formula as the "R-multiple" analysis on the Charts page (ChartsView, metric "rmult": rInfo.avg =
 * mean of rMultiple() over the shown trades), so the number matches what the player already sees there.
 * (It used to be a payoff ratio, mean win R / mean loss R, which blew up to figures like 8.7 when losses were small.)
 */
function averageR(closed: Trade[]): { avg: number | null; used: number; flagged: number; valid: number } {
  // lib/tradeLab.rStats: the one shared definition (the Dashboard card uses it too). Outlier R trades (likely stop-loss
  // data-entry errors) are left out of the mean, and under MIN_R_TRADES valid trades there is no average at all, so a
  // requirement can never be "met" on a handful of trades. The value is the precise one: thresholds compare THIS, the
  // rounded "1:X" is display only.
  const r = rStats(closed);
  return { avg: r.avg, used: r.usedN, flagged: r.flagged.length, valid: r.validN };
}

/**
 * The hero reads ONE account: the one with the most closed trades in the period (ties: the larger traded P&L). Mixing
 * accounts would blur the trader: +20% on a 1,000 live account beside an idle 100,000 demo would read as +0.2%.
 * With no trade in the period, everything is kept as it is.
 */
export function focusAccount(allTrades: Trade[], accounts: Account[], flows: CashFlow[], inPeriod: (t: Trade) => boolean) {
  const tally = new Map<string, { n: number; size: number }>();
  for (const t of allTrades) {
    if (!inPeriod(t)) continue;
    const x = tally.get(t.accountId) ?? { n: 0, size: 0 };
    x.n++; x.size += Math.abs(t.pnl ?? 0);
    tally.set(t.accountId, x);
  }
  if (tally.size <= 1 && accounts.length <= 1) return { trades: allTrades, accounts, flows };
  const id = [...tally.entries()].sort((a, b) => b[1].n - a[1].n || b[1].size - a[1].size)[0]?.[0];
  if (id == null) return { trades: allTrades, accounts, flows };
  return { trades: allTrades.filter((t) => t.accountId === id), accounts: accounts.filter((a) => a.id === id), flows: flows.filter((f) => f.accountId === id) };
}

/** The period's return in percent on the equity it started with, deposits and withdrawals taken out (time-weighted).
 *  null when no starting balance is known. */
function periodReturn(equity: number, closed: Trade[], flows: CashFlow[], from: string, to: string): number | null {
  if (!(equity > 0)) return null;
  const inside = flows.filter((f) => f.t.slice(0, 10) >= from && f.t.slice(0, 10) <= to);
  return timeWeightedReturn(equity, closed.map((t) => ({ t: closeKey(t), pnl: t.pnl as number })), inside);
}

/** Days with a closed trade, and the best winning trade's share of the net profit. */
function shape(closed: Trade[], net: number) {
  const best = Math.max(0, ...closed.map((t) => t.pnl ?? 0));
  return { tradingDays: new Set(closed.map((t) => closeKey(t).slice(0, 10))).size, bestTradeShare: net > 0 ? (best / net) * 100 : null };
}

/** Deposits and withdrawals before a day: they are part of the equity a period starts with. */
const flowsBefore = (flows: CashFlow[], day: string) => flows.filter((f) => f.t.slice(0, 10) < day).reduce((s, f) => s + signed(f), 0);

export function calculateMonthlyStats(allTradesIn: Trade[], month: string, accountsIn: Account[] = [], flowsIn: CashFlow[] = []): GloriaMonthlyStats {
  const { trades: allTrades, accounts, flows } = focusAccount(allTradesIn, accountsIn, flowsIn, (t) => isClosedInMonth(t, month));
  const closed = allTrades.filter((t) => isClosedInMonth(t, month));
  const core = tradeCore(closed);
  const equity = equityBeforeMonth(allTrades, accounts, month) + flowsBefore(flows, `${month}-01`);
  const rAvg = averageR(closed);

  const revenge = tiltSplit(allTrades).afterLossBigger.some((t) => monthOf(t) === month);

  const answers = readAnswers();
  const answered = closed.filter((t) => answers[t.key]);
  const followedPlanRate = answered.length
    ? (answered.filter((t) => answers[t.key].done && answers[t.key].b.length === 0).length / answered.length) * 100
    : null;

  const prevClosed = allTrades.filter((t) => isClosedInMonth(t, prevMonth(month)));
  const previousMonthWasLoss = prevClosed.length > 0 && tradeCore(prevClosed).net < 0;
  const wk = weekBefore(`${month}-01`);
  const wkClosed = allTrades.filter((t) => {
    const d = closeKey(t).slice(0, 10);
    return t.status === "closed" && t.pnl != null && d >= wk.from && d <= wk.to;
  });
  const previousWeekWasLoss = wkClosed.length > 0 && tradeCore(wkClosed).net < 0;

  return {
    month,
    totalTrades: core.n,
    winRate: core.winRate,
    maxDrawdown: monthlyDrawdownPct(closed, equity),
    avgRR: rAvg.avg,
    rTradesUsed: rAvg.used,
    rTradesFlagged: rAvg.flagged,
    profitFactor: core.pf,
    uniquePairsCount: new Set(closed.map((t) => t.symbol)).size,
    hadRevengeTrades: revenge,
    followedPlanRate,
    stopRate: core.n ? (rAvg.valid / core.n) * 100 : null,
    previousMonthWasLoss,
    previousWeekWasLoss,
    netPnl: core.net,
    returnPct: periodReturn(equity, closed, flows, `${month}-01`, `${month}-31`),
    ...shape(closed, core.net),
  };
}

/**
 * The same stats as calculateMonthlyStats, over any date range (YYYY-MM-DD, both ends included) -- a week, a quarter
 * or a year -- so a hero card for one of those periods is picked by exactly the same rules as the monthly hero.
 * `prev` is the equal period just before (for previousMonthWasLoss, which then means "the previous period lost").
 * `month` is set to the range's first month (only ever shown, never matched on).
 */
export function calculatePeriodStats(
  allTradesIn: Trade[], from: string, to: string, accountsIn: Account[] = [], prev?: { from: string; to: string }, flowsIn: CashFlow[] = [],
): GloriaMonthlyStats {
  const day = (t: Trade) => closeKey(t).slice(0, 10);
  const inRange = (t: Trade, a: string, b: string) => t.status === "closed" && t.pnl != null && day(t) >= a && day(t) <= b;
  const { trades: allTrades, accounts, flows } = focusAccount(allTradesIn, accountsIn, flowsIn, (t) => inRange(t, from, to));
  const closed = allTrades.filter((t) => inRange(t, from, to));
  const core = tradeCore(closed);
  const rAvg = averageR(closed);
  const revenge = tiltSplit(allTrades).afterLossBigger.some((t) => day(t) >= from && day(t) <= to);
  const answers = readAnswers();
  const answered = closed.filter((t) => answers[t.key]);
  const followedPlanRate = answered.length
    ? (answered.filter((t) => answers[t.key].done && answers[t.key].b.length === 0).length / answered.length) * 100
    : null;
  const prevClosed = prev ? allTrades.filter((t) => inRange(t, prev.from, prev.to)) : [];
  const base = accounts.reduce((sum, a) => sum + a.startBalance, 0);
  const before = allTrades.filter((t) => t.status === "closed" && t.pnl != null && day(t) !== "" && day(t) < from);
  const equity = base + before.reduce((sum, t) => sum + (t.pnl as number), 0) + flowsBefore(flows, from);
  return {
    month: from.slice(0, 7),
    totalTrades: core.n,
    winRate: core.winRate,
    maxDrawdown: monthlyDrawdownPct(closed, equity),
    avgRR: rAvg.avg,
    rTradesUsed: rAvg.used,
    rTradesFlagged: rAvg.flagged,
    profitFactor: core.pf,
    uniquePairsCount: new Set(closed.map((t) => t.symbol)).size,
    hadRevengeTrades: revenge,
    followedPlanRate,
    stopRate: core.n ? (rAvg.valid / core.n) * 100 : null,
    previousMonthWasLoss: prevClosed.length > 0 && tradeCore(prevClosed).net < 0,
    previousWeekWasLoss: (() => {
      const wk = weekBefore(from);
      const c = allTrades.filter((t) => inRange(t, wk.from, wk.to));
      return c.length > 0 && tradeCore(c).net < 0;
    })(),
    netPnl: core.net,
    returnPct: periodReturn(equity, closed, flows, from, to),
    ...shape(closed, core.net),
  };
}

// Matching, radar and Elf meter live in gloriaCharacterRules (pure, shared with the roster / progress UI).
// Re-exported so existing imports keep working.
export { calculateElfMeter, calculateRadarStats, determineCharacters, pickCharacter } from "./gloriaCharacterRules";
export type { HeroReason } from "./gloriaCharacterRules";

/** Stats, radar and the pick for one month, or null when it has no closed trades. Pure: no I/O. */
export function analyzeMonth(allTrades: Trade[], month: string, accounts: Account[] = [], flows: CashFlow[] = []): GloriaCharacterAssignmentResult & { reason: HeroReason } | null {
  const stats = calculateMonthlyStats(allTrades, month, accounts, flows);
  if (stats.totalTrades === 0) return null;
  const radar = calculateRadarStats(stats);
  const picked = pickCharacter(stats, radar);
  if (!picked) return null;
  return { ...picked, stats, radar, elfMeter: calculateElfMeter(radar) };
}

/**
 * Persists a month's analysis into gloria_character_assignments (the per-month record), replacing whatever that
 * month held. A null analysis (no closed trades) just clears the month. Not called per page load any more: the
 * scheduled hero update (gloriaHeroService) is the only caller, so these rows move only on the weekly/monthly beat.
 */
export async function saveMonthAssignment(userId: string, month: string, a: GloriaCharacterAssignmentResult | null): Promise<void> {
  const monthDate = `${month}-01`;
  const { error: delErr } = await supabase.from("gloria_character_assignments").delete().eq("user_id", userId).eq("month", monthDate);
  if (delErr) throw delErr;
  if (!a) return;

  const snapshot = { ...a.stats, radar: a.radar, elfMeter: a.elfMeter };
  const rows = [
    { user_id: userId, character_id: a.primary, month: monthDate, is_primary: true, stats_snapshot: snapshot },
    ...(a.secondary ? [{ user_id: userId, character_id: a.secondary, month: monthDate, is_primary: false, stats_snapshot: snapshot }] : []),
  ];
  const { error: insErr } = await supabase.from("gloria_character_assignments").insert(rows);
  // 23505 = unique_violation on (user_id, month, character_id): an overlapping call for this same user (two
  // tabs, or two evaluation passes that raced) already assigned this month between our delete and our insert.
  // Whoever won assigned the same trade history to the same character, so there is nothing to reconcile.
  if (insErr && insErr.code !== "23505") throw insErr;
}

/** Computes and persists the month's character assignment(s) for a user. Returns null when the month has no trades. */
export async function assignCharacter(userId: string, month: string, allTrades: Trade[], accounts: Account[] = []): Promise<GloriaCharacterAssignmentResult | null> {
  const analysis = analyzeMonth(allTrades, month, accounts);
  await saveMonthAssignment(userId, month, analysis);
  return analysis;
}
