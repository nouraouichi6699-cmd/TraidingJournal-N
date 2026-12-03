// The little red counts on the top bar's Calendar and News buttons.
//  - Calendar: today's high-impact economic events in the user's currencies (the same filter as the calendar dots).
//  - News: headlines published since the user last opened News. The feed is fetched quietly every 15 minutes (the
//    function caches it server-side for 10); opening News marks everything seen (markNewsSeen) and clears the count.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import { econEventDay, filterEconEvents } from "./lib/econEvents";
import { useEconEvents } from "./useEconEvents";
import { useSettings } from "./useSettings";

const SEEN = "mizan-news-seen";
const SEEN_EVENT = "mizan-news-seen";
const NEWS_EVERY_MS = 15 * 60_000;

const readSeen = (): number | null => {
  try { const v = localStorage.getItem(SEEN); return v ? Date.parse(v) || null : null; } catch { return null; }
};
/** News calls this with the newest headline's date once its list is loaded. */
export function markNewsSeen(newest: string) {
  try { localStorage.setItem(SEEN, newest); } catch { /* the count stays until storage works */ }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

export function useNewsCount(): number {
  const [dates, setDates] = useState<number[]>([]);
  const [seen, setSeen] = useState(readSeen);
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (document.hidden) return;
      const { data, error } = await supabase.functions.invoke("news");
      if (!live || error || !data?.items) return;
      const ds = (data.items as { date: string }[]).map((i) => Date.parse(i.date)).filter((d) => d > 0);
      setDates(ds);
      // first visit ever: nothing counts as new yet
      if (readSeen() == null && ds.length) markNewsSeen(new Date(Math.max(...ds)).toISOString());
    };
    void load();
    const id = window.setInterval(() => void load(), NEWS_EVERY_MS);
    const onSeen = () => setSeen(readSeen());
    window.addEventListener(SEEN_EVENT, onSeen);
    return () => { live = false; window.clearInterval(id); window.removeEventListener(SEEN_EVENT, onSeen); };
  }, []);
  return seen == null ? 0 : dates.filter((d) => d > seen).length;
}

export function useHighImpactToday(): number {
  const { dayStart, econCurrencies } = useSettings();
  const today = econEventDay(new Date().toISOString(), dayStart);
  const { allEventsByDay } = useEconEvents(today, today);
  return useMemo(() => filterEconEvents(allEventsByDay.get(today)?.events ?? [], ["high"], econCurrencies).length, [allEventsByDay, today, econCurrencies]);
}
