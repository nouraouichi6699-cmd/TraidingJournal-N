// The broker's clock: the UTC offset model (with or without daylight saving) and "now" on an account's clock. Kept
// apart from Trade path (path.ts / pathData.ts) so the app shell can read the clock without loading that analysis.
import type { Account } from "../types";

export type Dst = "none" | "us" | "eu";
export interface TimeModel { base: number; dst: Dst } // broker clock = UTC + base hours (+1 while daylight saving is on)
export const modelId = (m: TimeModel) => `${m.base}|${m.dst}`;
export const parseModel = (s: string): TimeModel | null => { const [b, d] = s.split("|"); const base = Number(b); return Number.isInteger(base) && base >= -12 && base <= 14 && (d === "none" || d === "us" || d === "eu") ? { base, dst: d } : null; };

const H = 3600e3;
const sundayOn = (y: number, m0: number, day: number) => { const d = new Date(Date.UTC(y, m0, day)); return Date.UTC(y, m0, day + ((7 - d.getUTCDay()) % 7)); }; // first Sunday on or after
const lastSunday = (y: number, m0: number) => { const d = new Date(Date.UTC(y, m0 + 1, 0)); return Date.UTC(y, m0, d.getUTCDate() - d.getUTCDay()); };
/** Daylight saving at a UTC instant: US (2nd Sunday of March to 1st Sunday of November, 2:00 New York) or EU (last Sunday of March to last Sunday of October, 1:00 UTC). */
export function dstOn(dst: Dst, u: number): boolean {
  if (dst === "none") return false;
  const y = new Date(u).getUTCFullYear();
  return dst === "us" ? u >= sundayOn(y, 2, 8) + 7 * H && u < sundayOn(y, 10, 1) + 6 * H : u >= lastSunday(y, 2) + H && u < lastSunday(y, 9) + H;
}
export const offsetMs = (m: TimeModel, u: number) => (m.base + (dstOn(m.dst, u) ? 1 : 0)) * H;
/** Broker wall time (read as UTC) → true UTC. */
export const wallToUtc = (m: TimeModel, w: number) => w - offsetMs(m, w - m.base * H);

/** Broker clock: chosen by the user (applies to every account) or detected per account (Trade path). */
export const CLOCK = "mizan-path-clock:v1";
export interface ClockStore { override: string; auto: Record<string, { m: string; n: number; at: number }> }
export const readClock = (): ClockStore => {
  try { return { override: "", auto: {}, ...((JSON.parse(localStorage.getItem(CLOCK) ?? "null") as Partial<ClockStore>) ?? {}) }; } catch { return { override: "", auto: {} }; }
};

const GUESS: TimeModel = { base: 2, dst: "us" };
/** Now on the account's clock ("YYYY-MM-DDTHH:MM"): the broker's (Trade path's clock, else UTC+2/+3) for MT5, the device's for others. */
export function nowFor(a: Account | undefined, now = Date.now()) {
  if (a?.platform !== "mt5") return new Date(now - new Date(now).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const c = readClock(), m = (c.override && parseModel(c.override)) || (c.auto[a.id] && parseModel(c.auto[a.id].m)) || GUESS;
  return new Date(now + offsetMs(m, now)).toISOString().slice(0, 16);
}
/** Today in the account's clock (YYYY-MM-DD). */
export const todayFor = (a: Account | undefined, now = Date.now()) => nowFor(a, now).slice(0, 10);
