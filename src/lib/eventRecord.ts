// "Your record" on an economic event: how the trader's own closed trades went around each past release of the same
// event (same currency and title). A trade counts for a release when its symbol involves that currency and it was
// opened within `windowMin` minutes of the release or was still open across it. Pure; used by the Calendar page.
import type { Trade } from "../types";
import { tradeOutcomeOf } from "./outcome";

export interface EventRecord { trades: number; wins: number; net: number; winRate: number }

/** Same event across releases: currency + title, case and spacing ignored, a trailing "(Nov)"-style tag dropped. */
export const eventKey = (currency: string, title: string): string =>
  `${currency.toUpperCase()}|${title.toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim()}`;

const touches = (symbol: string, currency: string) => symbol.toUpperCase().includes(currency.toUpperCase());

export function eventRecords(
  trades: Trade[],
  pastEvents: { time: string; currency: string; title: string }[],
  windowMin: number,
  now = Date.now(),
): Map<string, EventRecord> {
  const closed = trades.filter((t) => t.status === "closed" && t.pnl != null && t.entryTime);
  const w = windowMin * 60_000;
  const byKey = new Map<string, Set<Trade>>();
  for (const e of pastEvents) {
    const at = Date.parse(e.time);
    if (!(at <= now)) continue;
    const key = eventKey(e.currency, e.title);
    for (const t of closed) {
      if (!touches(t.symbol, e.currency)) continue;
      const open = Date.parse(t.entryTime ?? ""), close = t.exitTime ? Date.parse(t.exitTime) : open;
      if (Math.abs(open - at) <= w || (open <= at && close >= at)) (byKey.get(key) ?? byKey.set(key, new Set()).get(key)!).add(t);
    }
  }
  const out = new Map<string, EventRecord>();
  for (const [key, set] of byKey) {
    let wins = 0, net = 0;
    for (const t of set) { if (tradeOutcomeOf(t) === "win") wins++; net += t.pnl as number; }
    out.set(key, { trades: set.size, wins, net, winRate: (wins / set.size) * 100 });
  }
  return out;
}

/** Open trades whose symbol involves the currency. */
export const openTradesIn = (trades: Trade[], currency: string): number =>
  trades.filter((t) => t.status === "open" && touches(t.symbol, currency)).length;
