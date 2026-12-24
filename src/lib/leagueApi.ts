// The real TRAIDERS LEAGUE, read from Supabase (see supabase/migrations/20261223_league.sql). The database computes
// every member's month from his own trades each night; the page only reads two views that carry no user id and no
// money, and joins or leaves through two functions. A division (live / prop / demo) opens once it has LEAGUE_MIN
// members; until then the page keeps showing the marked example.
import { supabase } from "./supabase";
import { gloriaHeroOf, HEROES, rank, type Entry, type Hero, type Kind, type Size } from "./leaderboard";

export const LEAGUE_MIN = 4;

interface Row {
  month: string; public_id: string; name: string; hero: string; country: string | null; city: string | null;
  kind: Kind; size: Size; verified: boolean; return_pct: number | string; max_dd: number | string; win_rate: number;
  trades: number; days: number; best_share: number | string; assets: { symbol: string; trades: number }[] | null;
  curve: (number | string)[] | null; rank: number | null; me: boolean | null;
  sample?: boolean | null; max_risk?: number | string | null; prev_rank?: number | null;
}

/** A row of a view, as the page's own entry shape (numbers come back from Postgres numerics as strings). */
export function entryFromRow(r: Row): Entry {
  return {
    id: r.public_id, name: r.name, hero: (HEROES as string[]).includes(r.hero) ? (r.hero as Hero) : "rogue",
    verified: r.verified, kind: r.kind, size: r.size,
    returnPct: Number(r.return_pct), maxDD: Number(r.max_dd), winRate: r.win_rate, trades: r.trades, days: r.days,
    bestShare: Number(r.best_share), maxRisk: r.max_risk == null ? null : Number(r.max_risk),
    assets: r.assets ?? [], curve: (r.curve ?? []).map(Number), profit: null,
    country: r.country ?? undefined, city: r.city ?? undefined, me: !!r.me, ...(r.sample ? { sample: true } : {}), prevRank: r.prev_rank ?? null,
  };
}

/** The sample traders wear GLORIA's verdict on their own month, like real traders; last month's #1 of the kind wears
 *  the Elf as the champion's trophy. Real members keep the hero the database gives them. */
export function dressSamples(now: Entry[], last: Entry[]): Entry[] {
  const before = new Map(last.map((e) => [e.id, e]));
  const champ = rank(last)[0]?.id;
  return now.map((e) => !e.sample ? e
    : e.id === champ ? { ...e, hero: "elf", crowned: true }
    : { ...e, hero: gloriaHeroOf(e, (before.get(e.id)?.returnPct ?? 0) < 0) });
}

export interface League {
  /** This month's members, by kind of account. */
  board: Record<Kind, Entry[]>;
  /** Final tables of past months, by month then kind (empty until a month has ended with members). */
  past: Record<string, Record<Kind, Entry[]>>;
  /** Your membership, or null. */
  me: { accountId: string; pseudonym: string | null; isProp: boolean } | null;
}

const byKind = (list: Entry[]): Record<Kind, Entry[]> => ({
  live: list.filter((e) => e.kind === "live"), prop: list.filter((e) => e.kind === "prop"), demo: list.filter((e) => e.kind === "demo"),
});

export async function loadLeague(month: string, pastMonths: string[]): Promise<League> {
  const [board, past, me] = await Promise.all([
    supabase.from("league_board").select("*").eq("month", month),
    pastMonths.length ? supabase.from("league_past").select("*").in("month", pastMonths) : Promise.resolve({ data: [], error: null }),
    supabase.rpc("league_me"),
  ]);
  if (board.error) throw board.error;
  const pastBy: League["past"] = {};
  for (const r of (past.data ?? []) as Row[]) (pastBy[r.month] ??= { live: [], prop: [], demo: [] })[r.kind].push(entryFromRow(r));
  const m = ((me.data ?? []) as { account_id: string; pseudonym: string | null; is_prop: boolean }[])[0];
  const now = byKind(((board.data ?? []) as Row[]).map(entryFromRow));
  const last = pastMonths[0] ? pastBy[pastMonths[0]] : undefined;
  for (const k of ["live", "prop", "demo"] as Kind[]) now[k] = dressSamples(now[k], last?.[k] ?? []);
  for (const [i, m] of pastMonths.entries()) {
    const p = pastBy[m];
    if (p) for (const k of ["live", "prop", "demo"] as Kind[]) p[k] = dressSamples(p[k], pastBy[pastMonths[i + 1]]?.[k] ?? []);
  }
  return {
    board: now,
    past: pastBy,
    me: m ? { accountId: m.account_id, pseudonym: m.pseudonym, isProp: m.is_prop } : null,
  };
}

export async function joinLeague(accountId: string, pseudonym: string, isProp: boolean): Promise<void> {
  const { error } = await supabase.rpc("league_join", { acc: accountId, pseudo: pseudonym, prop: isProp });
  if (error) throw error;
}

export async function leaveLeague(): Promise<void> {
  const { error } = await supabase.rpc("league_leave");
  if (error) throw error;
}

/** Real traders in a list (the samples left out). */
export const realCount = (list: Entry[] | undefined) => (list ?? []).filter((e) => !e.sample).length;
/** Whether a division plays for real: enough real members (the database then stops sending the samples). */
export const isOpen = (list: Entry[] | undefined) => realCount(list) >= LEAGUE_MIN;
