// The little red counts on the top bar's Calendar and News buttons.
//  - Calendar: today's high-impact economic events in the user's currencies (the same filter as the calendar dots).
//  - News: headlines published since the user last opened News. The feed is fetched quietly every 15 minutes (the
//    function caches it server-side for 10); opening News marks everything seen (markNewsSeen) and clears the count.
import { useEffect, useMemo, useState } from "react";
import { getNews, onNews } from "./lib/newsFeed";
import { econEventDay, filterEconEvents } from "./lib/econEvents";
import { useEconEvents } from "./useEconEvents";
import { useSettings } from "./useSettings";

const SEEN = "mizan-news-seen";
const SEEN_EVENT = "mizan-news-seen";
const NEWS_EVERY_MS = 15 * 60_000;

export const readNewsSeen = (): number | null => {
  try { const v = localStorage.getItem(SEEN); return v ? Date.parse(v) || null : null; } catch { return null; }
};
/** News calls this with the newest headline's date once its list is loaded. */
export function markNewsSeen(newest: string) {
  try { localStorage.setItem(SEEN, newest); } catch { /* the count stays until storage works */ }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

export function useNewsCount(): number {
  const [dates, setDates] = useState<number[]>([]);
  const [seen, setSeen] = useState(readNewsSeen);
  useEffect(() => {
    let live = true;
    const use = (data: { items: unknown[] } | null) => {
      if (!live || !data?.items) return;
      const ds = (data.items as { date: string }[]).map((i) => Date.parse(i.date)).filter((d) => d > 0);
      setDates(ds);
      // first visit ever: nothing counts as new yet
      if (readNewsSeen() == null && ds.length) markNewsSeen(new Date(Math.max(...ds)).toISOString());
    };
    // the shared feed (the bell refreshes it every 5 minutes); this hook just listens, and asks once at start
    void getNews().then(use);
    const off = onNews(use);
    const id = window.setInterval(() => { if (!document.hidden) void getNews(NEWS_EVERY_MS).then(use); }, NEWS_EVERY_MS);
    const onSeen = () => setSeen(readNewsSeen());
    window.addEventListener(SEEN_EVENT, onSeen);
    return () => { live = false; off(); window.clearInterval(id); window.removeEventListener(SEEN_EVENT, onSeen); };
  }, []);
  return seen == null ? 0 : dates.filter((d) => d > seen).length;
}

/** The strongest story of the last hour ("high" / "medium"), for the pulsing dot on the News button. */
export function useHotNews(): "high" | "medium" | null {
  const [items, setItems] = useState<{ date: string; impact?: { level?: string } }[]>([]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const use = (d: { items: unknown[] } | null) => { if (d?.items) setItems(d.items as typeof items); };
    void getNews().then(use);
    const off = onNews(use);
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => { off(); window.clearInterval(id); };
  }, []);
  return useMemo(() => {
    const fresh = items.filter((i) => now - Date.parse(i.date) < 3_600_000);
    return fresh.some((i) => i.impact?.level === "high") ? "high" : fresh.some((i) => i.impact?.level === "medium") ? "medium" : null;
  }, [items, now]);
}

export function useHighImpactToday(): number {
  const { dayStart, econCurrencies } = useSettings();
  const today = econEventDay(new Date().toISOString(), dayStart);
  const { allEventsByDay } = useEconEvents(today, today);
  return useMemo(() => filterEconEvents(allEventsByDay.get(today)?.events ?? [], ["high"], econCurrencies).length, [allEventsByDay, today, econCurrencies]);
}
