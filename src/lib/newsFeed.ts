// One shared copy of the news feed and the calendar for the whole app: the page, the top-bar count and the bell all
// read from here, so the edge function is called once instead of three or four times. A call within `maxAge` of the
// last one returns the kept copy; calls made while one is on its way share it. Every fresh copy is announced.
import { supabase } from "./supabase";

type Payload = { items: unknown[]; [k: string]: unknown };
type Kept<T> = { at: number; data: T } | null;
const subs = new Set<(p: Payload) => void>();
let news: Kept<Payload> = null, newsWay: Promise<Payload | null> | null = null;
let cal: Kept<unknown[]> = null, calWay: Promise<unknown[] | null> | null = null;

/** The news payload ({ items, failed, updated, ... }), fetched again when the kept copy is older than maxAge. */
export function getNews(maxAge = 60_000): Promise<Payload | null> {
  if (news && Date.now() - news.at < maxAge) return Promise.resolve(news.data);
  newsWay ??= supabase.functions.invoke("news")
    .then(({ data, error }) => {
      if (!error && Array.isArray(data?.items)) {
        news = { at: Date.now(), data: data as Payload };
        subs.forEach((f) => f(data as Payload));
      }
      return news?.data ?? null;
    })
    .catch(() => news?.data ?? null)
    .finally(() => { newsWay = null; });
  return newsWay;
}
/** Called with every fresh news payload. Returns the unsubscribe. */
export function onNews(f: (p: Payload) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}

/** The calendar events (this week and next), kept 5 minutes. */
export function getCalendar(maxAge = 5 * 60_000): Promise<unknown[] | null> {
  if (cal && Date.now() - cal.at < maxAge) return Promise.resolve(cal.data);
  calWay ??= supabase.functions.invoke("news", { body: { type: "calendar" } })
    .then(({ data, error }) => {
      if (!error && Array.isArray(data?.events)) cal = { at: Date.now(), data: data.events as unknown[] };
      return cal?.data ?? null;
    })
    .catch(() => cal?.data ?? null)
    .finally(() => { calWay = null; });
  return calWay;
}

/** Does a news asset ("XAU", "USD", "EUR/USD", "OIL", "BTC") concern this trading symbol ("XAUUSD", "EURUSD.m",
 *  "USOIL")? The symbol's main asset (its first: EUR in EURUSD, XAU in XAUUSD) always counts; its quote currency (USD
 *  in EURUSD) only for a very-high story, so ordinary dollar news does not flood every USD pair. */
export function assetHits(asset: string, symbol: string, level: "high" | "medium" | "low" = "high"): boolean {
  const s = symbol.toUpperCase().replace(/[^A-Z]/g, "");
  const a = asset.toUpperCase();
  if (a === "OIL") return /OIL|WTI|BRENT|XTI|XBR|^CL/.test(s);
  if (a === "XAU") return s.startsWith("XAU") || s.includes("GOLD");
  if (a.includes("/")) return a.split("/").every((p) => s.includes(p));
  if (a.length < 3 || !s.includes(a)) return false;
  return s.startsWith(a) || level === "high";
}

