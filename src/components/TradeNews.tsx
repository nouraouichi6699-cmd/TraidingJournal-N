// Journal › trade replay: the economic releases and the news stories around one trade (from an hour before the entry
// to the exit), so a review can see "entered 5 minutes before CPI" or "a very-high story hit while the trade was open".
// Releases come from the stored calendar (econ_events); stories from the stored news calls (news_calls, since they
// started being recorded). Broker times are turned into UTC with the replay's clock.
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Newspaper, TriangleAlert } from "lucide-react";
import type { Lang, Trade } from "../types";
import { supabase } from "../lib/supabase";
import { assetHits } from "../lib/newsFeed";
import { wall } from "../lib/pathData";
import { wallToUtc, type TimeModel } from "../lib/brokerClock";

type L3 = Record<Lang, string>;
const T = {
  title: { en: "News around this trade", ar: "الأخبار حول هذه الصفقة", fr: "Actualités autour de ce trade" },
  none: { en: "No big release or story on {s} from an hour before the entry to the exit.", ar: "لا يوجد خبر أو إعلان كبير على {s} من ساعة قبل الدخول حتى الخروج.", fr: "Aucune annonce ni actualité majeure sur {s} d'une heure avant l'entrée à la sortie." },
  before: { en: "{m} before your entry", ar: "{m} قبل دخولك", fr: "{m} avant votre entrée" },
  during: { en: "while open · {m} after entry", ar: "والصفقة مفتوحة · {m} بعد الدخول", fr: "trade ouvert · {m} après l'entrée" },
  warnBefore: { en: "You entered {m} before {e}.", ar: "دخلت قبل {e} بـ {m}.", fr: "Entrée {m} avant {e}." },
  warnDuring: { en: "A very-high release came out while the trade was open: {e}.", ar: "صدر إعلان مرتفع جدًا والصفقة مفتوحة: {e}.", fr: "Une annonce très forte est sortie pendant le trade : {e}." },
  note: { en: "Times use your broker's clock as the replay reads it. Stories: since Mizan started recording them.", ar: "الأوقات حسب ساعة الوسيط كما تقرؤها الإعادة. الأخبار: منذ بدأ ميزان بتسجيلها.", fr: "Heures selon l'horloge du courtier lue par la relecture. Actualités : depuis leur enregistrement par Mizan." },
} satisfies Record<string, L3>;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
const ISO = ["USD", "EUR", "GBP", "JPY", "AUD", "NZD", "CAD", "CHF"];

/** The currencies whose releases move a symbol: the ISO codes in it, else the dollar (gold, oil, indices, crypto). */
export function currenciesOf(symbol: string): string[] {
  const s = symbol.toUpperCase().replace(/[^A-Z]/g, "");
  const found = ISO.filter((c) => s.includes(c));
  return found.length ? found : ["USD"];
}

type Row = { kind: "event" | "news"; t: number; title: string; sub: string; level: string };
const mins = (ms: number, lang: Lang) => {
  const m = Math.max(1, Math.round(Math.abs(ms) / 60000));
  if (m < 60) return lang === "ar" ? `${m} د` : `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return lang === "ar" ? `${h} س${r ? ` ${r} د` : ""}` : `${h} h${r ? ` ${r} min` : ""}`;
};

export default function TradeNews({ trade, lang, model }: { trade: Trade; lang: Lang; model: TimeModel | null }) {
  const L = (x: L3) => x[lang];
  const m = model ?? { base: 2, dst: "us" as const };
  const entry = useMemo(() => wallToUtc(m, wall(trade.entryTime)), [trade.entryTime, m.base, m.dst]); // eslint-disable-line react-hooks/exhaustive-deps
  const exit = useMemo(() => (trade.exitTime ? wallToUtc(m, wall(trade.exitTime)) : Date.now()), [trade.exitTime, m.base, m.dst]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (!Number.isFinite(entry)) return;
    let live = true;
    const from = new Date(entry - 3_600_000).toISOString(), to = new Date(exit).toISOString();
    void Promise.all([
      supabase.from("econ_events").select("time,currency,title,impact").gte("time", from).lte("time", to).in("impact", ["high", "medium"]).in("currency", currenciesOf(trade.symbol)),
      supabase.from("news_calls").select("title,source,published,sym,level").gte("published", from).lte("published", to).in("level", ["high", "medium"]).limit(200),
    ]).then(([ev, nw]) => {
      if (!live) return;
      const out: Row[] = [];
      for (const e of (ev.data ?? []) as { time: string; currency: string; title: string; impact: string }[])
        out.push({ kind: "event", t: Date.parse(e.time), title: `${e.currency} · ${e.title}`, sub: "", level: e.impact });
      const seen = new Set<string>();
      for (const n of (nw.data ?? []) as { title: string; source: string; published: string; sym: string; level: string }[]) {
        if (seen.has(n.title) || !assetHits(n.sym, trade.symbol, n.level as "high")) continue;
        seen.add(n.title);
        out.push({ kind: "news", t: Date.parse(n.published), title: n.title, sub: n.source, level: n.level });
      }
      setRows(out.sort((a, b) => a.t - b.t));
    });
    return () => { live = false; };
  }, [entry, exit, trade.symbol]);

  if (!Number.isFinite(entry) || rows === null) return null;
  // the one line a review should not miss
  const soonAfter = rows.find((r) => r.kind === "event" && r.level === "high" && r.t >= entry && r.t - entry <= 30 * 60_000);
  const during = rows.find((r) => r.kind === "event" && r.level === "high" && r.t > entry && r.t <= exit);
  const warn = soonAfter ? fill(L(T.warnBefore), { m: mins(soonAfter.t - entry, lang), e: soonAfter.title }) : during ? fill(L(T.warnDuring), { e: during.title }) : null;
  const time = (t: number) => new Date(t).toLocaleTimeString(lang === "ar" ? "ar-u-nu-latn" : lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  return (
    <div className="border-b border-border px-4 py-3 sm:px-5">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted"><Newspaper size={13} />{L(T.title)}</p>
      {warn && <p className="mb-2 flex items-start gap-1.5 rounded-lg border border-[#fcd34d]/40 bg-[#fcd34d]/10 px-3 py-2 text-sm font-semibold text-[#fcd34d]"><TriangleAlert size={15} className="mt-0.5 shrink-0" />{warn}</p>}
      {rows.length === 0 ? <p className="text-xs text-muted">{fill(L(T.none), { s: trade.symbol })}</p> : (
        <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {rows.map((r, k) => (
            <li key={k} className="flex items-start gap-2.5 text-sm">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: r.level === "high" ? "var(--impact-high)" : "#f59e0b" }} />
              <span className="tnum mt-px w-11 shrink-0 text-xs text-icon" dir="ltr">{time(r.t)}</span>
              {r.kind === "event" ? <CalendarDays size={14} className="mt-0.5 shrink-0 text-muted" /> : <Newspaper size={14} className="mt-0.5 shrink-0 text-muted" />}
              <span className="min-w-0 flex-1">
                <span dir="auto" className="line-clamp-2">{r.title}</span>
                <span className="text-xs text-muted">{fill(L(r.t < entry ? T.before : T.during), { m: mins(r.t - entry, lang) })}{r.sub ? ` · ${r.sub}` : ""}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted">{L(T.note)}</p>
    </div>
  );
}
