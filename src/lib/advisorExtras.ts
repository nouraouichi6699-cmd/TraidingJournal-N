// The advisor chat's extra lines (no imports of the app's services, so the tests run it directly).
import type { Rules } from "./whatif";

// Before that line the model may add "CHART: <breakdown>" (a chart of the trader's own numbers to show under the
// answer) and "RULE: {json}" (the rule it proposes, in What-if terms, for the Try / Adopt buttons).
export const CHART_KEYS = ["bySession", "byEntryHour", "byWeekday", "bySymbol", "bySide", "byMonth"] as const;
export type ChartKey = (typeof CHART_KEYS)[number];
const int = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** Only the What-if rules the app can replay, with sane values; null when nothing usable is left. */
export function cleanRule(v: unknown): Partial<Rules> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, r: Partial<Rules> = {};
  const streak = int(o.streak, 1, 20), maxDay = int(o.maxDay, 1, 50);
  if (streak != null) r.streak = streak;
  if (maxDay != null) r.maxDay = maxDay;
  for (const k of ["dayLoss", "dayGain"] as const) { const x = o[k]; if (typeof x === "number" && Number.isFinite(x) && x > 0) r[k] = Math.round(x * 100) / 100; }
  if (Array.isArray(o.skipDays)) { const d = [...new Set(o.skipDays.map((x) => int(x, 0, 6)).filter((x): x is number => x != null))]; if (d.length && d.length < 7) r.skipDays = d.sort(); }
  if (Array.isArray(o.hours) && o.hours.length === 2) { const a = int(o.hours[0], 0, 23), b = int(o.hours[1], 0, 24); if (a != null && b != null && a !== b % 24) r.hours = [a, b % 24]; }
  if (Array.isArray(o.skipSymbols)) { const x = o.skipSymbols.filter((y): y is string => typeof y === "string" && /^[A-Za-z0-9._\-]{1,20}$/.test(y)); if (x.length) r.skipSymbols = x; }
  if (o.side === "long" || o.side === "short") r.side = o.side;
  if (o.skipNews === true) r.skipNews = true;
  return Object.keys(r).length ? r : null;
}
/** The answer without its CHART / RULE lines, and what they asked for. */
export function splitExtras(raw: string): { answer: string; chart: ChartKey | null; rule: Partial<Rules> | null } {
  let chart: ChartKey | null = null, rule: Partial<Rules> | null = null;
  const answer = raw.split("\n").filter((line) => {
    const c = /^[ \t*_>-]*CHART\s*\**\s*:\s*\**\s*([A-Za-z]+)/.exec(line);
    if (c) { if ((CHART_KEYS as readonly string[]).includes(c[1])) chart = c[1] as ChartKey; return false; }
    const r = /^[ \t*_>-]*RULE\s*\**\s*:\s*\**\s*(\{.*\})/.exec(line);
    if (r) { try { rule = cleanRule(JSON.parse(r[1])); } catch { /* not JSON: no buttons */ } return false; }
    return true;
  }).join("\n").trim();
  return { answer, chart, rule };
}

