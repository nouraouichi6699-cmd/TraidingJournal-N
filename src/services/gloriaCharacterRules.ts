// GLORIA_RPG: the single source of truth for WHAT each character requires -- pure, no I/O, no Supabase import, so it
// can be unit-tested under plain Node (src/services/gloriaHero.test.ts).
//
// determineCharacters() (who the analysis picks), the roster's locked-state hints, the per-character progress bars
// and the "why this is your hero" explanation all read the same CHARACTER_PATHS table below. Before this module the
// thresholds were hard-coded inside determineCharacters/scorePositives and could not be shown or measured.
//
// Types are imported type-only from gloriaCharacterService (erased at runtime, so no circular import).
import type { GloriaRadarStats } from "../types/gloria";
import type { GloriaCharacterId, GloriaMonthlyStats } from "./gloriaCharacterService";

// ── Radar / Elf meter (moved here from gloriaCharacterService, which re-exports them) ───────────────────────────

const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** The 7-axis radar, each 0-100, derived from the month's stats. Thresholds are gamification tuning, not risk metrics. */
export function calculateRadarStats(s: GloriaMonthlyStats): GloriaRadarStats {
  const wr = s.winRate ?? 0, dd = s.maxDrawdown ?? 0, rr = s.avgRR ?? 0, pf = s.profitFactor ?? 0;
  return {
    precision: clamp(wr),
    speed: clamp((s.totalTrades / 30) * 100),
    defense: clamp(100 - dd),
    wisdom: s.followedPlanRate != null ? clamp(s.followedPlanRate) : clamp(wr * 0.6 + (100 - dd) * 0.4),
    recovery: clamp((s.previousMonthWasLoss && s.netPnl > 0 ? 50 : 0) + wr / 2),
    intelligence: clamp((pf / 3) * 100),
    power: clamp(rr * 100), // average R per trade: 1R or better = full bar, 0 or negative = empty
  };
}

/** Average of the 7 radar axes, rounded. Elf requires every axis above 70 (checked separately, not just the average). */
export function calculateElfMeter(radar: GloriaRadarStats): number {
  const vals = Object.values(radar);
  return Math.round(vals.reduce((a, x) => a + x, 0) / vals.length);
}

// ── Requirements ────────────────────────────────────────────────────────────────────────────────────────────────

/** Which number a criterion reads. A null reading (nothing measured yet) never satisfies a criterion. `radarMin` is the weakest of the 7 radar axes (Elf wants every axis above 70). */
export type CriterionMetric = "return" | "days" | "bestShare" | "trades" | "winRate" | "drawdown" | "rr" | "profitFactor" | "pairs" | "prevLoss" | "stopRate" | "radarMin" | "positives";
/** gt/gte are floors ("more than"), lt/lte are ceilings, between is an inclusive band [value, hi], flag is a yes/no. */
export type CriterionOp = "gt" | "gte" | "lt" | "lte" | "between" | "flag";

export interface Criterion {
  metric: CriterionMetric;
  op: CriterionOp;
  value: number;
  /** Upper bound, `between` only. */
  hi?: number;
}

const c = (metric: CriterionMetric, op: CriterionOp, value: number, hi?: number): Criterion => ({ metric, op, value, hi });

/**
 * A character is reached when ONE of its paths has every criterion met. The rules (agreed December 2026):
 *
 *  1. Too little to read: fewer than 5 closed trades, or trades on fewer than 3 days -> Rogue (newcomer).
 *  2. The month's return (one account, deposits and withdrawals taken out) picks the family:
 *     - below -5% -> Savage (a losing month);
 *     - a drawdown above 20%, even in profit -> Savage (reckless: the account was put in danger);
 *     - -5% to +3% -> Rogue (around break-even, still finding the edge).
 *  3. Above +3% but not a real edge yet -> Rogue:
 *     - one trade made more than half of the profit (luck);
 *     - fewer than 30% of the trades had a stop-loss.
 *  4. Otherwise a winning hero: the Elf (the legend), else the Joker (3+ styles at once), else the first style met in
 *     the order Sniper, Assassin, Mage, Tank, Healer; every other winning month is the Warrior.
 * A null measurement fails its gate (no known balance: see pickCharacter's fallback).
 */
const ENTRY = [c("trades", "gte", 5), c("days", "gte", 3)];
/** What every winning hero needs: a winning month, no reckless drawdown, no single lucky trade, stop-losses used. */
export const WIN_GUARDS: Criterion[] = [...ENTRY, c("return", "gt", 3), c("drawdown", "lte", 20), c("bestShare", "lte", 50), c("stopRate", "gte", 30)];
export const CHARACTER_PATHS: Record<GloriaCharacterId, Criterion[][]> = {
  // the legend: hard but reachable (about 1 winning month in 40 on the sample league)
  elf: [[...WIN_GUARDS, c("trades", "gte", 15), c("return", "gt", 20), c("winRate", "gt", 65), c("drawdown", "lt", 5), c("profitFactor", "gt", 2.5)]],
  joker: [[...WIN_GUARDS, c("positives", "gte", 3)]],
  savage: [
    [...ENTRY, c("return", "lt", -5)],
    [...ENTRY, c("drawdown", "gt", 20)],
  ],
  rogue: [
    [c("trades", "between", 1, 4)],
    [c("days", "between", 1, 2)],
    [...ENTRY, c("return", "between", -5, 3)],
    [...ENTRY, c("return", "gt", 3), c("bestShare", "gt", 50)],
    [...ENTRY, c("return", "gt", 3), c("stopRate", "lt", 30)],
  ],
  sniper: [[...WIN_GUARDS, c("trades", "lte", 15), c("winRate", "gte", 55)]],
  assassin: [[...WIN_GUARDS, c("trades", "gte", 20), c("winRate", "gte", 58), c("drawdown", "lt", 8)]],
  mage: [[...WIN_GUARDS, c("pairs", "gte", 4), c("profitFactor", "gt", 1.8)]],
  tank: [[...WIN_GUARDS, c("drawdown", "lt", 3)]],
  healer: [[...WIN_GUARDS, c("prevLoss", "flag", 1)]],
  warrior: [WIN_GUARDS],
};

/** The winning styles, in the order they are chosen. The Warrior (any winning month) comes after them all. */
export const STYLE_ORDER = ["sniper", "assassin", "mage", "tank", "healer"] as const;

/** A week, a quarter or a year read on the month's scale, so the same rules fit every period: the gain bands are
 *  +1% / +3% / +6% / +12% and the loss bands -2% / -5% / -8% / -15% (week / month / quarter / year). */
const SCALE = { week: { win: 1, loss: 2 }, month: { win: 3, loss: 5 }, quarter: { win: 6, loss: 8 }, year: { win: 12, loss: 15 } } as const;
export function onMonthScale(s: GloriaMonthlyStats, period: keyof typeof SCALE): GloriaMonthlyStats {
  const r = s.returnPct, k = SCALE[period];
  if (r == null || period === "month") return s;
  return { ...s, returnPct: r >= 0 ? (r * SCALE.month.win) / k.win : (r * SCALE.month.loss) / k.loss };
}

/** The 6 characters ranked by score (everything between Rogue and Elf). */
export const POSITIVE_IDS = ["warrior", "sniper", "tank", "healer", "mage", "assassin"] as const;
export type PositiveCharacterId = (typeof POSITIVE_IDS)[number];

/** Savage is the free starter every player owns from the first day; it is never "locked". */
export const STARTER_CHARACTER: GloriaCharacterId = "savage";

export function metricValue(m: CriterionMetric, s: GloriaMonthlyStats, radar: GloriaRadarStats): number | null {
  switch (m) {
    case "return": return s.returnPct ?? null;
    case "days": return s.tradingDays;
    case "bestShare": return s.bestTradeShare;
    case "trades": return s.totalTrades;
    case "winRate": return s.winRate;
    case "drawdown": return s.maxDrawdown;
    case "profitFactor": return s.profitFactor;
    case "rr": return s.avgRR; // null stays null: no trade with a recorded stop-loss means no RR gate can pass
    case "pairs": return s.uniquePairsCount;
    // Recovery counts from a losing month OR a losing week: a trader who bounces back inside a month is a Healer too.
    // Recovery counts from a losing MONTH (a losing week is too common to name a hero after)
    case "prevLoss": return s.previousMonthWasLoss ? 1 : 0;
    case "stopRate": return s.stopRate;
    case "radarMin": return Math.min(...Object.values(radar));
    // the Joker counts styles; the Warrior (any winning month) is not a style of its own
    case "positives": return STYLE_ORDER.filter((id) => qualifiesFor(id, s, radar)).length;
  }
}

export interface CriterionResult {
  criterion: Criterion;
  current: number | null;
  met: boolean;
  /** 0-1, how close `current` is to satisfying the criterion; always < 1 while not met. */
  progress: number;
}

/**
 * Progress for the average-R metric, which is signed (a losing month is below 0), so the ratio-to-the-line used for
 * the other metrics does not work. Linear between anchors of -1R (nothing) and +1R (beyond any gate here): reaching a
 * floor means climbing from -1R up to it; reaching a ceiling means coming down from +1R; a band is approached from
 * whichever side the player is on.
 */
const R_LOW = -1, R_HIGH = 1;
function rProgress(k: Criterion, cur: number): number {
  const up = (target: number) => (cur - R_LOW) / (target - R_LOW);
  const down = (target: number) => (R_HIGH - cur) / (R_HIGH - target);
  if (k.op === "gt" || k.op === "gte") return up(k.value);
  if (k.op === "lt" || k.op === "lte") return down(k.value);
  return cur < k.value ? up(k.value) : down(k.hi ?? k.value);
}

export function evaluateCriterion(crit: Criterion, s: GloriaMonthlyStats, radar: GloriaRadarStats): CriterionResult {
  const cur = metricValue(crit.metric, s, radar);
  if (cur == null) return { criterion: crit, current: null, met: false, progress: 0 };
  const { op, value, hi } = crit;
  const met =
    op === "gt" ? cur > value
    : op === "gte" ? cur >= value
    : op === "lt" ? cur < value
    : op === "lte" ? cur <= value
    : op === "between" ? cur >= value && cur <= (hi ?? value)
    : cur >= value; // flag
  if (met) return { criterion: crit, current: cur, met, progress: 1 };
  // Not met: the ratio toward the line, capped just under 1 so a value sitting exactly on a strict bound
  // ("> 50" at exactly 50) never reads as done.
  let p: number;
  if (crit.metric === "rr") p = rProgress(crit, cur);
  else if (op === "gt" || op === "gte" || op === "flag") p = value > 0 ? cur / value : 0;
  else if (op === "lt" || op === "lte") p = cur > 0 ? value / cur : 0;
  else p = cur < value ? (value > 0 ? cur / value : 0) : (hi ?? value) / cur;
  return { criterion: crit, current: cur, met, progress: Math.max(0, Math.min(0.99, p)) };
}

export interface PathResult {
  results: CriterionResult[];
  met: boolean;
  /** Mean of the criteria's progress, 0-1. */
  progress: number;
}

export interface CharacterProgress {
  id: GloriaCharacterId;
  /** Every path evaluated (usually one). */
  paths: PathResult[];
  /** The path closest to done (the one to show / aim for). */
  best: PathResult;
  /** Some path has every criterion met. */
  qualifies: boolean;
  /** 0-100 for the progress bar. 100 only when `qualifies`. */
  percent: number;
}

export function characterProgress(id: GloriaCharacterId, s: GloriaMonthlyStats, radar: GloriaRadarStats): CharacterProgress {
  const paths: PathResult[] = CHARACTER_PATHS[id].map((path) => {
    const results = path.map((k) => evaluateCriterion(k, s, radar));
    return { results, met: results.every((r) => r.met), progress: results.reduce((a, r) => a + r.progress, 0) / results.length };
  });
  const best = paths.reduce((a, b) => (b.progress > a.progress ? b : a));
  const qualifies = paths.some((p) => p.met);
  return { id, paths, best, qualifies, percent: qualifies ? 100 : Math.min(99, Math.floor(best.progress * 100)) };
}

const qualifiesFor = (id: GloriaCharacterId, s: GloriaMonthlyStats, radar: GloriaRadarStats) =>
  CHARACTER_PATHS[id].some((path) => path.every((k) => evaluateCriterion(k, s, radar).met));

// ── Matching ────────────────────────────────────────────────────────────────────────────────────────────────────

interface PositiveCandidate { id: PositiveCharacterId; qualifies: boolean; score: number }

/**
 * A qualifying character (its hard gates from the design sheet all hold) always outranks a non-qualifying one
 * (the +1000 bonus). Within either group, ties break on a 0-100ish blend of the already-bounded radar axes,
 * so an outlier raw metric (e.g. a profit factor of 20 from one lucky trade) can't swamp the ranking.
 */
function scorePositives(s: GloriaMonthlyStats, radar: GloriaRadarStats): PositiveCandidate[] {
  const pairBonus = Math.min(100, s.uniquePairsCount * 20);
  const fewTradesBonus = Math.max(0, 15 - s.totalTrades) * 2;
  const score: Record<PositiveCharacterId, number> = {
    warrior: radar.speed * 0.4 + radar.precision * 0.3 + radar.defense * 0.3,
    sniper: radar.precision * 0.4 + radar.power * 0.4 + radar.defense * 0.2 + fewTradesBonus,
    tank: radar.defense * 0.6 + radar.precision * 0.4,
    healer: radar.recovery * 0.6 + radar.precision * 0.4,
    mage: radar.intelligence * 0.4 + radar.wisdom * 0.3 + pairBonus * 0.3,
    assassin: radar.speed * 0.3 + radar.precision * 0.4 + radar.power * 0.3,
  };
  return POSITIVE_IDS.map((id) => {
    const q = qualifiesFor(id, s, radar);
    return { id, qualifies: q, score: score[id] + (q ? 1000 : 0) };
  });
}

/** Why the analysis landed on this hero, so the guide can explain it in plain words. */
export type HeroReason =
  | "starter" // no closed trades yet: the free starter
  | "newcomer" // fewer than 5 closed trades: Rogue
  | "elf"
  | "savage"
  | "rogue" // the break-even band
  | "reckless" // Savage: a drawdown above 20%, even in profit
  | "lucky" // Rogue: in profit, but one trade made more than half of it
  | "noStops" // Rogue: in profit, but under 30% of the trades had a stop-loss
  | "qualified" // a positive character whose gates all hold
  | "closest"; // no positive character qualified: Rogue, with the best-scoring positive one as the second

export interface CharacterPick {
  primary: GloriaCharacterId;
  secondary: GloriaCharacterId | null;
  reason: HeroReason;
}

/** Pure matching logic, no I/O: the rules in the header of CHARACTER_PATHS, in that order. */
export function pickCharacter(s: GloriaMonthlyStats, radar: GloriaRadarStats): CharacterPick | null {
  if (s.totalTrades === 0) return null;
  if (s.totalTrades < 5 || s.tradingDays < 3) return { primary: "rogue", secondary: null, reason: "newcomer" };
  // the hero to aim for next, shown beside a Rogue or a Savage: the closest winning style
  const aim = () => scorePositives(s, radar).sort((a, b) => b.score - a.score)[0].id;
  let st = s;
  if (s.returnPct == null) {
    // no balance known, so no return: read the month from its profit factor instead (wins vs losses in money)
    const pf = s.profitFactor ?? (s.netPnl > 0 ? Infinity : 0);
    st = { ...s, returnPct: pf < 0.8 ? -5.01 : pf <= 1.2 ? 0 : 3.01 };
  }
  const r = st.returnPct as number;
  if (r < -5) return { primary: "savage", secondary: aim(), reason: "savage" };
  if (st.maxDrawdown != null && st.maxDrawdown > 20) return { primary: "savage", secondary: aim(), reason: "reckless" };
  if (r <= 3) return { primary: "rogue", secondary: aim(), reason: "rogue" };
  if (st.bestTradeShare == null || st.bestTradeShare > 50) return { primary: "rogue", secondary: aim(), reason: "lucky" };
  if (st.stopRate == null || st.stopRate < 30) return { primary: "rogue", secondary: aim(), reason: "noStops" };
  return pickWinner(st, radar);
}

/** A winning month: the Elf, else the Joker (3+ styles), else the first style met, else the Warrior. */
function pickWinner(s: GloriaMonthlyStats, radar: GloriaRadarStats): CharacterPick {
  if (qualifiesFor("elf", s, radar)) return { primary: "elf", secondary: null, reason: "elf" };
  const met = STYLE_ORDER.filter((id) => qualifiesFor(id, s, radar));
  if (met.length >= 3) return { primary: "joker", secondary: met[0], reason: "qualified" };
  if (met.length) return { primary: met[0], secondary: met[1] ?? "warrior", reason: "qualified" };
  return { primary: "warrior", secondary: null, reason: "qualified" };
}

/** Same pick without the reason. `elfMeter` is accepted for call-site compatibility; the Elf gate reads the radar itself. */
export function determineCharacters(s: GloriaMonthlyStats, radar: GloriaRadarStats, _elfMeter?: number): { primary: GloriaCharacterId; secondary: GloriaCharacterId | null } | null {
  const p = pickCharacter(s, radar);
  return p ? { primary: p.primary, secondary: p.secondary } : null;
}
