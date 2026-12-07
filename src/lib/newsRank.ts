// Picks the stories that lead the news page: a score from how strong the story is, whether it touches the reader's
// own trades, how many outlets confirm it, and whether it is official, fading after six hours. A confirmed world
// shock (war, crash, coup...) gets its own banner above the top three.

export type Level = "high" | "medium" | "low";
export interface RankItem {
  id: string; title: string; date: string; sources: string[]; category: string;
  impact?: { level: Level; assets: { sym: string; dir: "up" | "down" | "flat" }[]; shock?: boolean };
}
export type Reason =
  | { k: "shock" }
  | { k: "open"; s: string }
  | { k: "trade"; s: string }
  | { k: "sources"; n: number }
  | { k: "official"; s: string }
  | { k: "high" };
export interface RankCtx {
  now: number;
  /** the reader's open position this story touches, if any */
  openHit: (i: RankItem) => string | undefined;
  /** a symbol the reader trades that this story touches, if any */
  traded: (i: RankItem) => string | undefined;
}

export const OFFICIAL = new Set([
  "Federal Reserve", "ECB", "Bank of England", "Bank of Japan", "Reserve Bank of Australia", "Bank of Canada",
  "Reserve Bank of New Zealand", "Swiss National Bank", "US BEA",
]);
const HOUR = 3_600_000;

/** A world shock counts as confirmed when two outlets carry it or an official source says it. */
const confirmed = (i: RankItem) => i.sources.length >= 2 || i.sources.some((s) => OFFICIAL.has(s));

export function scoreOf(i: RankItem, ctx: RankCtx): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const level = i.impact?.level ?? "low";
  let score = level === "high" ? 6 : level === "medium" ? 3 : 0;
  if (i.impact?.shock) { score += confirmed(i) ? 12 : 6; reasons.push({ k: "shock" }); }
  const open = ctx.openHit(i), traded = open ? undefined : ctx.traded(i);
  if (open) { score += 5; reasons.push({ k: "open", s: open }); }
  else if (traded) { score += 3; reasons.push({ k: "trade", s: traded }); }
  if (i.sources.length >= 2) { score += Math.min(3, i.sources.length - 1); reasons.push({ k: "sources", n: i.sources.length }); }
  const official = i.sources.find((s) => OFFICIAL.has(s));
  if (official) { score += 2; reasons.push({ k: "official", s: official }); }
  if ((i.impact?.assets ?? []).some((a) => a.dir !== "flat")) score += 1;
  if (level === "high" && !i.impact?.shock) reasons.push({ k: "high" });
  const age = (ctx.now - +new Date(i.date)) / HOUR;
  if (age > 6) score *= Math.max(0.3, 1 - (age - 6) / 18);
  return { score, reasons };
}

const keyOf = (i: RankItem) => (i.impact?.assets ?? [])[0]?.sym ?? i.category;

/** The banner (a confirmed shock from the last 6 h, if any) and the top three: best scores of the last 24 h,
 *  one per asset (or topic) first so three gold stories never fill the row, then topped up with the newest. */
export function pickTop<T extends RankItem>(items: T[], ctx: RankCtx): { banner?: T; top: T[]; why: Map<string, Reason[]> } {
  const why = new Map<string, Reason[]>();
  const fresh = items
    .filter((i) => ctx.now - +new Date(i.date) <= 24 * HOUR)
    .map((i) => { const s = scoreOf(i, ctx); why.set(i.id, s.reasons); return { i, s: s.score }; })
    .sort((a, b) => b.s - a.s || +new Date(b.i.date) - +new Date(a.i.date));
  const banner = fresh.find(({ i }) => i.impact?.shock && confirmed(i) && ctx.now - +new Date(i.date) <= 6 * HOUR)?.i;
  const pool = fresh.filter(({ i }) => i !== banner && (scoreOf(i, ctx).score > 0));
  const top: T[] = [], used = new Set<string>();
  for (const { i } of pool) if (top.length < 3 && !used.has(keyOf(i))) { top.push(i); used.add(keyOf(i)); }
  for (const { i } of pool) if (top.length < 3 && !top.includes(i)) top.push(i);
  const newest = [...items].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  for (const i of newest) if (top.length < 3 && i !== banner && !top.includes(i)) { top.push(i); if (!why.has(i.id)) why.set(i.id, scoreOf(i, ctx).reasons); }
  return { banner, top, why };
}

/** Today's news pressure per asset: how many stories called it up and down (since local midnight), busiest first. */
export function pressure(items: RankItem[], now = Date.now()): { sym: string; up: number; down: number }[] {
  const d = new Date(now), start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const m = new Map<string, { sym: string; up: number; down: number }>();
  for (const i of items) {
    if (+new Date(i.date) < start) continue;
    for (const a of i.impact?.assets ?? []) {
      if (a.dir === "flat") continue;
      const r = m.get(a.sym) ?? { sym: a.sym, up: 0, down: 0 };
      if (a.dir === "up") r.up++; else r.down++;
      m.set(a.sym, r);
    }
  }
  return [...m.values()].sort((a, b) => b.up + b.down - (a.up + a.down));
}
