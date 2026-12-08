// Monthly competition: ranked by return % on the account balance (leverage plays no part), inside divisions by
// account size so a 100$ account never races a 50,000$ one. Traders are free to trade as they like; the guards
// below only keep gamblers and cheats out of the ranking, they never add or remove points.
import type { Account, Trade } from "../types";

export type Division = "micro" | "small" | "medium" | "large" | "prop" | "demo";
export const DIVISIONS: Division[] = ["micro", "small", "medium", "large", "prop", "demo"];

export type Hero = "savage" | "rogue" | "warrior" | "sniper" | "tank" | "healer" | "mage" | "assassin" | "elf";
export const HEROES: Hero[] = ["savage", "rogue", "warrior", "sniper", "tank", "healer", "mage", "assassin", "elf"];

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
  division: Division;
  returnPct: number;
  maxDD: number;
  winRate: number; // 0..100
  trades: number;
  days: number;
  bestShare: number; // % of the month's profit from the best trade
  maxRisk: number | null; // % of the account; null when no stop loss was set
  assets: string[];
  curve: number[]; // cumulative return % after each trade
  profit: number | null; // in dollars, only when the trader chose to show it
  me?: boolean;
}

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

export function divisionOf(balance: number, mode?: Account["tradeMode"], prop = false): Division {
  if (mode === "demo") return "demo";
  if (prop) return "prop";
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

export function monthKey(d = new Date(), back = 0): string {
  const x = new Date(d.getFullYear(), d.getMonth() - back, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
}

/** The account's own entry for a month: return on the balance it started the month with. */
export function entryOf(acc: Account, trades: Trade[], month: string, opts: { name: string; hero: Hero; showMoney: boolean; prop?: boolean }): Entry {
  const closed = trades
    .filter((t) => t.accountId === acc.id && t.status === "closed" && t.pnl != null && t.exitTime)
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
    division: divisionOf(start, acc.tradeMode, opts.prop),
    returnPct: round(total), maxDD: round(dd),
    winRate: inMonth.length ? Math.round((wins / inMonth.length) * 100) : 0,
    trades: inMonth.length, days: days.size,
    bestShare: run > 0 ? round((best / run) * 100) : 0,
    maxRisk: null, // stop distance alone can't give account risk without the contract size: not judged yet
    assets: [...assets.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s).slice(0, 3),
    curve: curve.map(round), profit: opts.showMoney ? Math.round(run * 100) / 100 : null,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

// ---- demo data until the live competition opens ----

const NAMES = ["FalconX", "NightOwl", "Zen_Trader", "GoldRanger", "PipHunter", "SilentWolf", "AtlasFX", "Nomad", "LastHope", "Kairos", "BlueLion", "Sahara", "Medina", "Carthage", "Orion", "Vega", "Rook", "Tide", "Ember", "Echo", "Saber", "Jasmine", "Hannibal", "Olive", "Djerba", "Kelibia", "Sirocco", "Phoenix", "Granite", "Maple", "Cobalt", "Onyx", "Quartz", "Raven", "Summit", "Delta", "Monk", "Comet", "Nova", "Harbor", "Lynx", "Pine", "Storm", "Ivory", "Atlas2", "Bishop", "Cedar", "Dune", "Flint", "Gale", "Haze", "Iris", "Jade", "Karma", "Lotus", "Mirage", "Nile", "Opal", "Prism", "Quill"];
const ASSETS = ["XAUUSD", "NAS100", "EURUSD", "GBPUSD", "US30", "BTCUSD", "USDJPY", "GBPJPY"];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A stable, believable field for a division and month: some break the guards on purpose. */
export function demoField(div: Division, month: string, count = 60): Entry[] {
  const r = rng(hash(div + month));
  const scale = { micro: 1.4, small: 1.1, medium: 0.8, large: 0.6, prop: 0.7, demo: 1.6 }[div];
  return Array.from({ length: count }, (_, i) => {
    const trades = 6 + Math.floor(r() * 90);
    const ret = (r() ** 1.6) * 38 * scale - 4;
    const dd = 2 + r() * (r() < 0.12 ? 35 : 16);
    const curve: number[] = [];
    const steps = Math.min(trades, 24);
    let v = 0;
    for (let k = 1; k <= steps; k++) { v += (ret / steps) * (0.4 + r() * 1.2) + (r() - 0.5) * dd * 0.3; curve.push(round(k === steps ? ret : v)); }
    const a = Array.from(new Set([ASSETS[Math.floor(r() * 3)], ASSETS[Math.floor(r() * ASSETS.length)], ASSETS[Math.floor(r() * ASSETS.length)]])).slice(0, 1 + Math.floor(r() * 3));
    const bal = { micro: 300, small: 2500, medium: 20000, large: 120000, prop: 50000, demo: 10000 }[div];
    return {
      id: `${div}-${i}`, name: NAMES[(i + hash(month)) % NAMES.length] + (i >= NAMES.length ? `_${i}` : ""), hero: HEROES[Math.floor(r() * HEROES.length)],
      verified: r() > 0.04, division: div, returnPct: round(ret), maxDD: round(dd),
      winRate: Math.round(35 + r() * 55), trades, days: Math.min(22, 3 + Math.floor(r() * 20)),
      bestShare: round(r() < 0.08 ? 55 + r() * 40 : 8 + r() * 35), maxRisk: round(0.5 + r() * (r() < 0.05 ? 14 : 4)),
      assets: a, curve, profit: r() > 0.6 ? Math.round((ret / 100) * bal * 100) / 100 : null,
    };
  });
}

/** Past masters for the hall of legends. */
export function legends(div: Division, now = new Date(), months = 6): { month: string; master: Ranked | undefined }[] {
  return Array.from({ length: months }, (_, i) => {
    const m = monthKey(now, i + 1);
    return { month: m, master: rank(demoField(div, m))[0] };
  });
}
