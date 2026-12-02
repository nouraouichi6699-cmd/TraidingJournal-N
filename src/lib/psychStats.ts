// Psychology vs results (Reports > Trade outcomes): how closed trades went for each mood the trader logged (before or
// after the trade) and for each mistake tag. Win rate = wins / trades, the same rule as everywhere else (stats.ts).
// Pure: the stored moods and tags are passed in (lib/tradeMood, lib/tradeMistakes).
import type { Trade } from "../types";
import { MOODS, type MoodId } from "./dayNotes";
import { tradeOutcomeOf } from "./outcome";
import type { TradeMoods } from "./tradeMood";
import type { MistakeId, TradeMistakes } from "./tradeMistakes";

export interface PsychRow<K extends string> { id: K; n: number; wins: number; losses: number; winRate: number; net: number; avg: number }
export interface PsychStats {
  /** Closed trades in the period, and how many of them carry the data. */
  total: number; tagged: number;
  /** All closed trades of the period: the line the rows are compared with. */
  base: { winRate: number | null; avg: number | null };
  /** In the fixed mood order; moods never logged are left out. */
  moods: PsychRow<MoodId>[];
  /** Costliest first (lowest net). */
  mistakes: PsychRow<MistakeId>[];
  /** Trades of the period with no mistake tagged. */
  clean: PsychRow<"clean"> | null;
}

/** Fewer trades than this and a row is shown as a hint only, never as a finding. */
export const MIN_SAMPLE = 5;

const closedOf = (trades: Trade[]) => trades.filter((t) => t.status === "closed" && t.pnl != null);

function row<K extends string>(id: K, ts: Trade[]): PsychRow<K> {
  let wins = 0, losses = 0, net = 0;
  for (const t of ts) {
    const o = tradeOutcomeOf(t);
    if (o === "win") wins++; else if (o === "loss") losses++;
    net += t.pnl as number;
  }
  const n = ts.length;
  return { id, n, wins, losses, winRate: n ? (wins / n) * 100 : 0, net, avg: n ? net / n : 0 };
}

export function moodStats(trades: Trade[], moods: TradeMoods, when: "before" | "after"): Omit<PsychStats, "mistakes" | "clean"> {
  const closed = closedOf(trades), by = new Map<MoodId, Trade[]>();
  for (const t of closed) {
    const m = moods[t.key]?.[when];
    if (m) (by.get(m) ?? by.set(m, []).get(m)!).push(t);
  }
  const all = row("all", closed);
  return {
    total: closed.length, tagged: [...by.values()].reduce((s, l) => s + l.length, 0),
    base: { winRate: closed.length ? all.winRate : null, avg: closed.length ? all.avg : null },
    moods: MOODS.map((m) => m.id).filter((id) => by.has(id)).map((id) => row(id, by.get(id)!)),
  };
}

export function mistakeStats(trades: Trade[], tags: TradeMistakes): Omit<PsychStats, "moods"> {
  const closed = closedOf(trades), by = new Map<MistakeId, Trade[]>(), clean: Trade[] = [];
  for (const t of closed) {
    const ts = tags[t.key];
    if (!ts?.length) { clean.push(t); continue; }
    for (const id of ts) (by.get(id) ?? by.set(id, []).get(id)!).push(t); // a trade with two tags counts under both
  }
  const all = row("all", closed), tagged = closed.length - clean.length;
  return {
    total: closed.length, tagged,
    base: { winRate: closed.length ? all.winRate : null, avg: closed.length ? all.avg : null },
    mistakes: [...by].map(([id, l]) => row(id, l)).sort((a, b) => a.net - b.net || b.n - a.n),
    // Only meaningful once some trades are tagged: otherwise "clean" would just be every trade.
    clean: tagged ? row("clean", clean) : null,
  };
}
