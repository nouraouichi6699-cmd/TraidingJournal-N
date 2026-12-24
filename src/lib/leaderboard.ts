// Monthly competition: ranked by return % on the account balance (leverage plays no part), inside divisions by
// account size so a 100$ account never races a 50,000$ one. Traders are free to trade as they like; the guards
// below only keep gamblers and cheats out of the ranking, they never add or remove points.
import type { Account, Trade } from "../types";
import { calculateRadarStats, pickCharacter } from "../services/gloriaCharacterRules";
import type { GloriaMonthlyStats } from "../services/gloriaCharacterService";

/** Two filters make a division: the kind of account, and its size. A Prop Medium trader races Prop Medium traders. */
export type Kind = "live" | "prop" | "demo";
export const KINDS: Kind[] = ["live", "prop", "demo"];
export type Size = "micro" | "small" | "medium" | "large";
export const SIZES: Size[] = ["micro", "small", "medium", "large"];

export type Hero = "savage" | "rogue" | "warrior" | "sniper" | "tank" | "healer" | "mage" | "assassin" | "elf" | "joker";
export const HEROES: Hero[] = ["savage", "rogue", "warrior", "sniper", "tank", "healer", "mage", "assassin", "elf", "joker"];
/** The sample field draws from the first nine, so adding the Joker did not reshuffle every sample trader's hero. */
const DEMO_HEROES = HEROES.filter((h) => h !== "joker");

/** The guards. A trader who breaks one is out of this month's ranking (not penalised, just not ranked). */
export const RULES = {
  maxDrawdown: 20, // % of the account, peak to trough in the month
  maxTradeShare: 50, // % of the month's profit that one trade may bring
  maxRisk: 10, // % of the account risked on one trade (when the stop loss is known)
  minTrades: 10,
  minDays: 5,
};

export interface Entry {
  id: string;
  name: string;
  hero: Hero;
  verified: boolean; // MT5-synced, not typed by hand
  kind: Kind;
  size: Size;
  returnPct: number;
  maxDD: number;
  winRate: number; // 0..100
  trades: number;
  days: number;
  bestShare: number; // % of the month's profit from the best trade
  maxRisk: number | null; // % of the account; null when no stop loss was set
  assets: Asset[]; // every symbol traded in the month, most traded first
  curve: number[]; // cumulative return % after each trade
  profit: number | null; // in dollars, only when the trader chose to show it
  country?: string; // ISO 3166-1 alpha-2, lower case (for the flag)
  city?: string;
  me?: boolean;
  /** A sample trader of the league's example (shown until a division has enough real traders). */
  sample?: boolean;
  /** The real league: the place this trader had 7 days ago (null: not ranked then, or the month's first week). */
  prevRank?: number | null;
  /** Last month's champion (the #1 of the division): wears the Elf this month as a trophy, whatever GLORIA says. */
  crowned?: boolean;
}

export interface Asset { symbol: string; trades: number }

export type Break = "dd" | "share" | "risk" | "trades" | "days" | "verified";

/** Every rule the entry breaks; empty means it can be ranked. */
export function breaks(e: Entry): Break[] {
  const out: Break[] = [];
  if (!e.verified) out.push("verified");
  if (e.trades < RULES.minTrades) out.push("trades");
  if (e.days < RULES.minDays) out.push("days");
  if (e.maxDD > RULES.maxDrawdown) out.push("dd");
  if (e.returnPct > 0 && e.bestShare > RULES.maxTradeShare) out.push("share");
  if (e.maxRisk != null && e.maxRisk > RULES.maxRisk) out.push("risk");
  return out;
}

export const kindOf = (mode?: Account["tradeMode"], prop = false): Kind => (mode === "demo" ? "demo" : prop ? "prop" : "live");

export function sizeOf(balance: number): Size {
  if (balance < 500) return "micro";
  if (balance < 5000) return "small";
  if (balance < 50000) return "medium";
  return "large";
}

export type Tier = "master" | "top3" | "top10" | "top50" | null;
export const tierOf = (rank: number): Tier => (rank === 1 ? "master" : rank <= 3 ? "top3" : rank <= 10 ? "top10" : rank <= 50 ? "top50" : null);

export interface Ranked extends Entry { rank: number; tier: Tier }

/** Eligible entries by return % (best first); a tie goes to the smaller drawdown. */
export function rank(list: Entry[]): Ranked[] {
  return list
    .filter((e) => breaks(e).length === 0)
    .sort((a, b) => b.returnPct - a.returnPct || a.maxDD - b.maxDD)
    .map((e, i) => ({ ...e, rank: i + 1, tier: tierOf(i + 1) }));
}

// ---- the trader's own month, from the journal ----

const monthOf = (iso: string | null) => (iso ? iso.slice(0, 7) : "");

/** When the month (the season) ends: midnight starting the 1st of next month, local time, like monthKey. */
export function monthEnd(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 1);
}

/** Time left until `end`, split for the countdown; zero once it has passed. */
export function timeLeft(end: Date, now = new Date()): { d: number; h: number; m: number; s: number } {
  const t = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

/** Each month is a season with its own name and sign; its number is the month in Roman numerals (December = XII). */
export const SEASONS = [
  { icon: "❄", en: "Ice", ar: "الجليد", fr: "Glace" },
  { icon: "⛈", en: "Storm", ar: "العاصفة", fr: "Tempête" },
  { icon: "🌬", en: "Wind", ar: "الرياح", fr: "Vent" },
  { icon: "🌸", en: "Bloom", ar: "الأزهار", fr: "Floraison" },
  { icon: "🍃", en: "Jade", ar: "اليشم", fr: "Jade" },
  { icon: "☀", en: "Sun", ar: "الشمس", fr: "Soleil" },
  { icon: "🔥", en: "Blaze", ar: "اللهب", fr: "Brasier" },
  { icon: "⚡", en: "Thunder", ar: "الرعد", fr: "Tonnerre" },
  { icon: "🌾", en: "Harvest", ar: "الحصاد", fr: "Moisson" },
  { icon: "🍂", en: "Ember", ar: "الجمر", fr: "Braise" },
  { icon: "🌑", en: "Shadow", ar: "الظل", fr: "Ombre" },
  { icon: "❄", en: "Frost", ar: "الصقيع", fr: "Givre" },
] as const;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
export function seasonOf(month: string): { n: string; icon: string; en: string; ar: string; fr: string } {
  const i = Number(month.slice(5, 7)) - 1;
  return { n: ROMAN[i], ...SEASONS[i] };
}

export function monthKey(d = new Date(), back = 0): string {
  const x = new Date(d.getFullYear(), d.getMonth() - back, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
}

/** The account's own entry for a month: return on the balance it started the month with. */
export function entryOf(acc: Account, trades: Trade[], month: string, opts: { name: string; hero: Hero; showMoney: boolean; prop?: boolean; until?: string }): Entry {
  const closed = trades
    .filter((t) => t.accountId === acc.id && t.status === "closed" && t.pnl != null && t.exitTime && (!opts.until || (t.exitTime as string).slice(0, 10) < opts.until))
    .sort((a, b) => (a.exitTime as string).localeCompare(b.exitTime as string));
  const before = closed.filter((t) => monthOf(t.exitTime) < month).reduce((s, t) => s + (t.pnlOwn ?? t.pnl ?? 0), 0);
  const inMonth = closed.filter((t) => monthOf(t.exitTime) === month);
  const start = Math.max(1, (acc.startBalance || 0) + before);
  let run = 0, peak = 0, dd = 0, wins = 0, best = 0;
  const curve: number[] = [];
  const days = new Set<string>();
  const assets = new Map<string, number>();
  for (const t of inMonth) {
    const p = t.pnlOwn ?? t.pnl ?? 0;
    run += p;
    peak = Math.max(peak, run);
    dd = Math.max(dd, ((peak - run) / (start + peak)) * 100);
    if (p > 0) { wins++; best = Math.max(best, p); }
    curve.push((run / start) * 100);
    days.add((t.exitTime as string).slice(0, 10));
    assets.set(t.symbol, (assets.get(t.symbol) ?? 0) + 1);
  }
  const total = (run / start) * 100;
  return {
    id: acc.id, name: opts.name, hero: opts.hero, me: true,
    verified: acc.platform === "mt5" && !!acc.tradeMode,
    kind: kindOf(acc.tradeMode, opts.prop), size: sizeOf(start),
    returnPct: round(total), maxDD: round(dd),
    winRate: inMonth.length ? Math.round((wins / inMonth.length) * 100) : 0,
    trades: inMonth.length, days: days.size,
    bestShare: run > 0 ? round((best / run) * 100) : 0,
    maxRisk: null, // stop distance alone can't give account risk without the contract size: not judged yet
    assets: [...assets.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([symbol, n]) => ({ symbol, trades: n })),
    curve: curve.map(round), profit: opts.showMoney ? Math.round(run * 100) / 100 : null,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

// ---- demo data until the live competition opens ----

const NAMES = ["FalconX", "NightOwl", "Zen_Trader", "GoldRanger", "PipHunter", "SilentWolf", "AtlasFX", "Nomad", "LastHope", "Kairos", "BlueLion", "Sahara", "Medina", "Carthage", "Orion", "Vega", "Rook", "Tide", "Ember", "Echo", "Saber", "Jasmine", "Hannibal", "Olive", "Djerba", "Kelibia", "Sirocco", "Phoenix", "Granite", "Maple", "Cobalt", "Onyx", "Quartz", "Raven", "Summit", "Delta", "Monk", "Comet", "Nova", "Harbor", "Lynx", "Pine", "Storm", "Ivory", "Atlas2", "Bishop", "Cedar", "Dune", "Flint", "Gale", "Haze", "Iris", "Jade", "Karma", "Lotus", "Mirage", "Nile", "Opal", "Prism", "Quill"];
const ASSETS = ["XAUUSD", "NAS100", "EURUSD", "GBPUSD", "US30", "BTCUSD", "USDJPY", "GBPJPY", "ETHUSD", "XAGUSD", "AUDUSD", "GER40", "USOIL", "EURJPY"];

/** A sample trader's symbols: one main market and a tail of others, the month's trades shared out between them. */
function demoAssets(id: string, trades: number): Asset[] {
  const r = rng(hash(id + "assets"));
  const n = Math.min(trades, 1 + Math.floor(r() ** 2 * 8));
  const picked = new Set<string>([ASSETS[Math.floor(r() * 3)]]);
  while (picked.size < n) picked.add(ASSETS[Math.floor(r() * ASSETS.length)]);
  const w = [...picked].map((_, i) => (i === 0 ? 3 + r() * 4 : 0.4 + r()));
  const sum = w.reduce((a, b) => a + b, 0);
  const out = [...picked].map((symbol, i) => ({ symbol, trades: Math.max(1, Math.round((w[i] / sum) * trades)) }));
  out[0].trades += trades - out.reduce((a, b) => a + b.trades, 0); // the counts add up to the trades
  return out.sort((a, b) => b.trades - a.trades);
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A stable, believable field for a division and month: some break the guards on purpose. */
export function demoField(kind: Kind, size: Size, month: string, count = 60, heroes = true): Entry[] {
  const r = rng(hash(kind + size + month));
  const scale = { micro: 1.4, small: 1.1, medium: 0.8, large: 0.6 }[size] * { live: 1, prop: 0.8, demo: 1.5 }[kind];
  const field: Entry[] = Array.from({ length: count }, (_, i) => {
    const trades = 6 + Math.floor(r() * 90);
    const ret = round((r() ** 1.6) * 40 * scale - 9);
    const swing = 2 + r() * (r() < 0.12 ? 35 : 16); // how rough the month is: sets the drawdown
    // the curve: one point per trade (cumulative return %), bent so it ends exactly on the month's return
    const raw: number[] = [];
    let v = 0;
    for (let k = 0; k < trades; k++) { v += (ret / trades) * (0.4 + r() * 1.2) + (r() - 0.5) * (swing * 0.5 + Math.abs(ret) * 0.15); raw.push(v); }
    const curve = raw.map((x, k) => round(x + (ret - v) * ((k + 1) / trades)));
    curve[trades - 1] = ret;
    // every other figure follows from the trades: drawdown from the curve, win rate from whole wins, days <= trades
    const maxDD = ddOf(curve);
    r(); // was the drawn win count: wins now come from the curve itself
    const wins = curve.filter((v, k) => v > (k ? curve[k - 1] : 0)).length;
    const days = Math.min(trades, 22, 3 + Math.floor(r() * 20));
    r(); r(); r(); // the old draws, kept so the rest of the sample stays the same
    const [lo, hi] = BAL[size];
    const bal = Math.round(lo + r() * (hi - lo)); // the balance the month started with
    return {
      id: `${kind}-${size}-${i}`, name: NAMES[(i + hash(month)) % NAMES.length] + (i >= NAMES.length ? `_${i}` : ""), hero: DEMO_HEROES[Math.floor(r() * DEMO_HEROES.length)],
      verified: r() > 0.04, kind, size, returnPct: ret, maxDD,
      winRate: Math.round((wins / trades) * 100), trades, days,
      bestShare: round(r() < 0.08 ? 55 + r() * 40 : 8 + r() * 35), maxRisk: round(0.5 + r() * (r() < 0.05 ? 14 : 4)),
      assets: demoAssets(`${kind}-${size}-${i}-${month}`, trades), curve, profit: r() > 0.6 ? round((ret / 100) * bal) : null,
      ...placeOf(`${kind}-${size}-${i}`),
    };
  });
  if (!heroes) return field;
  // Every hero is GLORIA's verdict on the trader's own numbers (the drawn one above only keeps the sample stable),
  // and last month's #1 wears the Elf as the champion's trophy for this month.
  const prev = demoField(kind, size, monthKey(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15), 1), count, false);
  const champ = rank(prev)[0]?.id;
  return field.map((e, i) => (e.id === champ ? { ...e, hero: "elf", crowned: true } : { ...e, hero: gloriaHeroOf(e, prev[i].returnPct < 0) }));
}

/** GLORIA's inputs from a leaderboard entry. A sample trader risks `maxRisk` % on every trade, so each trade's R is
 *  its step on the curve divided by that; the average then follows GLORIA's own rule (outliers outside -3R..10R
 *  left out, no average under 10 trades, see tradeLab). */
export function gloriaStatsOf(e: Entry, prevLoss: boolean): GloriaMonthlyStats {
  const steps = e.curve.map((v, k) => v - (k ? e.curve[k - 1] : 0));
  const rs = e.maxRisk ? steps.map((d) => d / (e.maxRisk as number)).filter((x) => x >= -3 && x <= 10) : [];
  const gains = steps.filter((d) => d > 0).reduce((a, b) => a + b, 0), losses = -steps.filter((d) => d < 0).reduce((a, b) => a + b, 0);
  return {
    month: "", totalTrades: e.trades, winRate: e.winRate, maxDrawdown: e.maxDD,
    avgRR: rs.length >= 10 ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
    profitFactor: losses > 0 ? gains / losses : null, uniquePairsCount: e.assets.length,
    hadRevengeTrades: false, followedPlanRate: null,
    stopRate: e.maxRisk && e.trades ? (rs.length / e.trades) * 100 : null, // no risk figure: unknown, not zero
    previousMonthWasLoss: prevLoss, previousWeekWasLoss: false, netPnl: e.returnPct, returnPct: e.returnPct,
    tradingDays: e.days, bestTradeShare: e.returnPct > 0 ? e.bestShare : null,
  };
}
export function gloriaHeroOf(e: Entry, prevLoss: boolean): Hero {
  const s = gloriaStatsOf(e, prevLoss);
  return (pickCharacter(s, calculateRadarStats(s))?.primary ?? "savage") as Hero;
}

/** Where a sample trader lives: a country (for its flag) and a city in it. Its own random draw, so adding it left
 *  every other sample figure unchanged; stable per trader id, not per month. */
const PLACES_SAMPLE: [string, string][] = [
  ["tn", "Tunis"], ["tn", "Sfax"], ["tn", "Sousse"], ["fr", "Paris"], ["fr", "Lyon"], ["ma", "Casablanca"], ["dz", "Algiers"],
  ["eg", "Cairo"], ["sa", "Riyadh"], ["ae", "Dubai"], ["gb", "London"], ["de", "Berlin"], ["es", "Madrid"], ["it", "Milan"],
  ["tr", "Istanbul"], ["us", "New York"], ["ca", "Montreal"], ["br", "São Paulo"], ["ng", "Lagos"], ["in", "Mumbai"], ["jp", "Tokyo"],
];
function placeOf(id: string): { country: string; city: string } {
  const [country, city] = PLACES_SAMPLE[Math.floor(rng(hash(id + "|place"))() * PLACES_SAMPLE.length)];
  return { country, city };
}

/** The month-start balances each sample division draws from (inside the division's limits). */
const BAL: Record<Size, [number, number]> = { micro: [150, 499], small: [500, 4999], medium: [5000, 49999], large: [50000, 250000] };

/** Max drawdown (%) of a cumulative-return curve, measured on equity from its running peak; the month starts at 0. */
export function ddOf(curve: number[]): number {
  let peak = 0, dd = 0;
  for (const c of curve) { peak = Math.max(peak, c); dd = Math.max(dd, ((peak - c) / (100 + peak)) * 100); }
  return round(dd);
}

/** The two leagues of a division. Ligue 1 holds LEAGUE places; everyone else plays in Ligue 2. At the end of a month
 *  the bottom MOVE of Ligue 1 go down and the top MOVE of Ligue 2 go up, so this month's Ligue 1 is simply last
 *  month's top LEAGUE of the whole division. A newcomer (not ranked last month) starts in Ligue 2. */
export const LEAGUE = 26, MOVE = 3;
export function ligueOne(kind: Kind, size: Size, month: string, mineLast?: Entry | null): Set<string> {
  const [y, m] = month.split("-").map(Number);
  const prev = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`;
  const field = demoField(kind, size, prev);
  if (mineLast && mineLast.kind === kind && mineLast.size === size) field.push(mineLast);
  return new Set(rank(field).slice(0, LEAGUE).map((e) => e.id));
}

/** The podium of each past month (Master, 2nd, 3rd): the hall of legends and the podium history. */
export function pastPodiums(kind: Kind, size: Size, now = new Date(), months = 6): { month: string; top: Ranked[] }[] {
  return Array.from({ length: months }, (_, i) => {
    const m = monthKey(now, i + 1);
    return { month: m, top: rank(demoField(kind, size, m)).slice(0, 3) };
  });
}

/** One trader's past seasons: for each of the last `months` months, their final place and return in their
 *  division (null when they were not ranked that month). `mine` adds your own entry to that month's field. */
export function historyOf(id: string, kind: Kind, size: Size, now = new Date(), months = 6, mine?: (month: string) => Entry | null):
  { month: string; rank: number | null; returnPct: number | null; of: number }[] {
  return Array.from({ length: months }, (_, i) => {
    const m = monthKey(now, i + 1);
    const field = demoField(kind, size, m);
    const me = mine?.(m);
    if (me && me.kind === kind && me.size === size) field.push(me);
    const ranked = rank(field), hit = ranked.find((e) => e.id === id);
    return { month: m, rank: hit ? hit.rank : null, returnPct: hit ? hit.returnPct : null, of: ranked.length };
  });
}

/** Worst results of the month, by name: every losing trader in the field, eligible or not, lowest return first. */
export function worst(list: Entry[], n = 20): (Entry & { out: Break[] })[] {
  return list.filter((e) => e.returnPct < 0).sort((a, b) => a.returnPct - b.returnPct || b.maxDD - a.maxDD).slice(0, n).map((e) => ({ ...e, out: breaks(e) }));
}

// ---- weekly movement: the table is compared with where it stood when this week began ----

/** The Monday that starts the week of d, as YYYY-MM-DD. */
export function weekStart(d = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

/** Sample field as it stood a week ago: each trader a little behind (or ahead), and some not yet in. */
export function demoLastWeek(list: Entry[], week: string): Entry[] {
  return list.map((e) => {
    const r = rng(hash(e.id + week));
    const delta = (r() - 0.35) * 9; // most traders gained this week, some lost
    const fresh = r() < 0.08; // joined the table this week
    return { ...e, returnPct: round(e.returnPct - delta), trades: fresh ? Math.min(e.trades, RULES.minTrades - 1) : e.trades };
  });
}

export interface Move { from: number | null; by: number } // from: last week's place (null: new in the table)

/** How each ranked trader moved since last week: by > 0 climbed, by < 0 fell. */
export function movesOf(now: Ranked[], before: Ranked[]): Map<string, Move> {
  const was = new Map(before.map((e) => [e.id, e.rank]));
  return new Map(now.map((e) => {
    const from = was.get(e.id) ?? null;
    return [e.id, { from, by: from == null ? 0 : from - e.rank }];
  }));
}

/** The trader who climbed the most places this week (none when nobody climbed). */
export function biggestClimber(moves: Map<string, Move>, among: string[]): string | null {
  let best: string | null = null, by = 0;
  for (const id of among) { const m = moves.get(id); if (m && m.by > by) { by = m.by; best = id; } }
  return best;
}

/** The trader who fell the most places this week (none when nobody fell). */
export function biggestFaller(moves: Map<string, Move>, among: string[]): string | null {
  let worst: string | null = null, by = 0;
  for (const id of among) { const m = moves.get(id); if (m && m.by < by) { by = m.by; worst = id; } }
  return worst;
}
