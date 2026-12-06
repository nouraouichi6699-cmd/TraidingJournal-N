import { useEffect, useMemo, useState } from "react";
import StyledIcon from "./StyledIcon";
import { useIconGlass } from "../useIconGlass";
import { createPortal } from "react-dom";
import {
  Search, RefreshCw, ExternalLink, ShieldCheck, Bitcoin, Globe2, Landmark, DollarSign, ChevronLeft, ChevronRight, X,
  ArrowUp, ArrowDown, Equal, Coins, Droplet, Euro, PoundSterling, JapaneseYen, CircleDollarSign, Siren,
  SlidersHorizontal, TriangleAlert, CalendarDays, ChevronDown, Rows3, Columns2, TrendingUp,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { markNewsSeen } from "../useTopBadges";
import type { Key } from "../i18n";
import type { Lang, Trade } from "../types";
import HeartButton from "./HeartButton";
import { newsKey, type Interests } from "../useInterests";
import { bucketOf, clusterSimilar, laneOf, type Bucket, type Lane } from "../lib/newsGroups";

type Cat = "forex" | "crypto" | "geopolitics" | "economy";
type Level = "high" | "medium" | "low";
type Dir = "up" | "down" | "flat";
interface Asset { sym: string; dir: Dir }
interface Item {
  id: string; title: string; summary: string; url: string; sources: string[]; category: Cat; date: string;
  image?: string; impact?: { level: Level; assets: Asset[] };
}
interface Payload { items: Item[]; failed: string[]; updated: string; sources: string[]; covers?: Record<string, [number, number]> }

const CATS: Cat[] = ["forex", "crypto", "geopolitics", "economy"];
const LEVELS: Level[] = ["high", "medium", "low"];
const PREF = "mizan-news";
const CAT_ICON = { forex: DollarSign, crypto: Bitcoin, geopolitics: Globe2, economy: Landmark } as const;

// Severity colours as requested: very high = black + red text, medium = white + blue text, normal = green + white text.
const SEV_STYLE: Record<Level, string> = {
  high: "bg-black text-[var(--impact-high)] border border-[color-mix(in_srgb,var(--impact-high)_60%,transparent)]",
  medium: "bg-white text-[#2563eb] border border-[#2563eb]/30",
  low: "bg-[#16a34a] text-white border border-[#16a34a]",
};
const SEV_KEY = { high: "sevHigh", medium: "sevMedium", low: "sevLow" } as const;
const DIR_STYLE: Record<Dir, { c: string; Icon: typeof ArrowUp }> = {
  up: { c: "text-[var(--profit)] border-[color-mix(in_srgb,var(--profit)_40%,transparent)] bg-[color-mix(in_srgb,var(--profit)_10%,transparent)]", Icon: ArrowUp },
  down: { c: "text-[var(--loss)] border-[color-mix(in_srgb,var(--loss)_40%,transparent)] bg-[color-mix(in_srgb,var(--loss)_10%,transparent)]", Icon: ArrowDown },
  flat: { c: "text-[#3b82f6] border-[#3b82f6]/40 bg-[#3b82f6]/10", Icon: Equal },
};

function symIcon(sym: string) {
  const s = sym.toUpperCase();
  if (s === "BTC") return <Bitcoin size={14} />;
  if (s === "ETH") return <span className="text-[13px] font-bold leading-none">Ξ</span>;
  if (s === "XAU") return <Coins size={14} />;
  if (s === "OIL") return <Droplet size={14} />;
  const base = s.split("/")[0];
  if (base === "USD") return <DollarSign size={14} />;
  if (base === "EUR") return <Euro size={14} />;
  if (base === "GBP") return <PoundSterling size={14} />;
  if (base === "JPY") return <JapaneseYen size={14} />;
  return <CircleDollarSign size={14} />;
}
const symLabel = (s: string) => (s === "XAU" ? "XAU · Gold" : s === "OIL" ? "OIL" : s);

const loadPrefs = (): { cats: Cat[]; q: string } => {
  try {
    const p = JSON.parse(localStorage.getItem(PREF) ?? "{}");
    return { cats: Array.isArray(p.cats) ? p.cats.filter((c: Cat) => CATS.includes(c)) : [], q: "" };
  } catch {
    return { cats: [], q: "" };
  }
};

function Sev({ level, t, big }: { level: Level; t: (k: Key) => string; big?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-bold ${big ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs"} ${SEV_STYLE[level]}`}>
      {level === "high" && <Siren size={big ? 15 : 13} />}
      {t(SEV_KEY[level])}
    </span>
  );
}

function Assets({ assets, t }: { assets: Asset[]; t: (k: Key) => string }) {
  if (assets.length === 0)
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold ${DIR_STYLE.flat.c}`}>
        <Equal size={14} />{t("noEffect")}
      </span>
    );
  return (
    <>
      {assets.map((a) => {
        const { c, Icon } = DIR_STYLE[a.dir];
        return (
          <span key={a.sym} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-bold ${c}`}>
            {symIcon(a.sym)}
            <span className="tnum">{symLabel(a.sym)}</span>
            <Icon size={14} strokeWidth={3} />
          </span>
        );
      })}
    </>
  );
}

/** The story's picture; with none (or a broken one), a cover drawn from the story itself: the assets it moves, with
 *  their arrows, on a ground tinted by the direction (green up, red down, blue mixed or flat), the topic's icon faint
 *  behind. `size`: "lg" the lead story, "md" the cards, "sm" the list rows. */
// Real photos by topic (free-licence stock pictures kept in public/news-covers/) for stories the publisher gave no
// picture: the story's first asset picks the topic, its id the variant. A file not there yet falls back to the drawn cover.
const TOPIC_PHOTOS: Record<string, number> = {
  gold: 3, oil: 3, dollar: 2, fed: 3, euro: 2, ecb: 2, yen: 2, pound: 2, bitcoin: 3, crypto: 2, world: 2, bank: 3, market: 2,
};
function topicOf(item: Item): string {
  const a = (item.impact?.assets ?? [])[0]?.sym.toUpperCase() ?? "";
  const fed = /\b(fed|fomc|powell|federal reserve)\b/i.test(item.title) || item.sources.includes("Federal Reserve");
  const ecb = /\b(ecb|lagarde)\b/i.test(item.title) || item.sources.includes("ECB");
  if (a === "XAU") return "gold";
  if (a === "OIL") return "oil";
  if (a === "BTC") return "bitcoin";
  if (a === "ETH" || item.category === "crypto") return "crypto";
  if (a.startsWith("USD")) return fed ? "fed" : "dollar";
  if (a.startsWith("EUR")) return ecb ? "ecb" : "euro";
  if (a.startsWith("JPY")) return "yen";
  if (a.startsWith("GBP")) return "pound";
  if (item.category === "geopolitics") return "world";
  if (item.category === "economy") return fed ? "fed" : ecb ? "ecb" : "bank";
  return "market";
}
function topicPhoto(item: Item): string | null {
  const t = topicOf(item), n = TOPIC_PHOTOS[t] ?? 0;
  if (!n) return null; // no photo for this topic yet: the drawn cover
  let h = 0;
  for (const ch of item.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `/news-covers/${t}-${(h % n) + 1}.jpg`;
}

function Cover({ item, className, size = "md" }: { item: Item; className: string; size?: "sm" | "md" | "lg"; big?: boolean }) {
  // the publisher's picture, else a topic photo, else the drawn cover
  const photo = topicPhoto(item);
  const [step, setStep] = useState(item.image ? 0 : photo ? 1 : 2);
  const Icon = CAT_ICON[item.category];
  if (step < 2) {
    const first = (item.impact?.assets ?? [])[0];
    return (
      <span className={`${className} relative block overflow-hidden`}>
        <img src={step === 0 ? item.image : photo ?? ""} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setStep(step === 0 && photo ? 1 : 2)} className="h-full w-full object-cover" />
        {/* on a stock photo the story's own direction stays readable */}
        {step === 1 && first && size !== "sm" && (
          <span className={`absolute bottom-2 end-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 font-mono font-bold ${size === "lg" ? "text-base" : "text-xs"}`}
            style={{ color: first.dir === "up" ? "var(--profit)" : first.dir === "down" ? "var(--loss)" : "#60a5fa" }}>
            {first.sym}{first.dir === "up" ? <ArrowUp size={14} strokeWidth={3} /> : first.dir === "down" ? <ArrowDown size={14} strokeWidth={3} /> : <Equal size={14} strokeWidth={3} />}
          </span>
        )}
      </span>
    );
  }
  const assets = (item.impact?.assets ?? []).slice(0, size === "sm" ? 1 : 2);
  const dirs = new Set(assets.map((a) => a.dir));
  const tone = dirs.size === 1 && dirs.has("up") ? "var(--profit)" : dirs.size === 1 && dirs.has("down") ? "var(--loss)" : "#3b82f6";
  const txt = size === "lg" ? "text-4xl sm:text-5xl" : size === "md" ? "text-2xl" : "text-sm";
  return (
    <div aria-hidden className={`${className} relative flex items-center justify-center overflow-hidden`}
      style={{ background: `radial-gradient(120% 90% at 30% 20%, color-mix(in srgb, ${tone} 22%, transparent), transparent 70%), linear-gradient(135deg, color-mix(in srgb, ${tone} 10%, var(--surface)), var(--surface))` }}>
      <Icon size={size === "lg" ? 220 : size === "md" ? 120 : 60} strokeWidth={1} className="absolute -bottom-6 -end-4 opacity-[0.07]" />
      {assets.length ? (
        <div className={`relative flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono font-black tracking-tight ${txt}`}>
          {assets.map((a) => {
            const c = a.dir === "up" ? "var(--profit)" : a.dir === "down" ? "var(--loss)" : "#60a5fa";
            const A = a.dir === "up" ? ArrowUp : a.dir === "down" ? ArrowDown : Equal;
            return <span key={a.sym} className="inline-flex items-center gap-1" style={{ color: c }}>{a.sym}<A size={size === "lg" ? 40 : size === "md" ? 24 : 14} strokeWidth={3} /></span>;
          })}
        </div>
      ) : (
        <Icon size={size === "lg" ? 64 : size === "md" ? 40 : 24} className="relative text-icon opacity-50" strokeWidth={1.4} />
      )}
    </div>
  );
}

// ---------- the compact layout (top three with covers, then a list) ----------
type L3 = readonly [string, string, string];
const TX = {
  forYou: ["For you", "يهمّك", "Pour vous"],
  forYouTip: ["News on the symbols you trade (from your journal)", "أخبار الرموز اللي تتداول فيها (من الجورنال متاعك)", "Les actualités des symboles que vous tradez (votre journal)"],
  forYouNone: ["No news yet on the symbols you trade.", "ما فماش أخبار توّا على الرموز اللي تتداول فيها.", "Pas encore d'actualités sur vos symboles."],
  langAll: ["All", "الكل", "Toutes"],
  langAr: ["Arabic", "عربي", "Arabe"],
  langLabel: ["Language", "اللغة", "Langue"],
  filters: ["Filters", "فلاتر", "Filtres"],
  latest: ["Latest", "الأحدث", "Dernières"],
  hour: ["Last hour", "الساعة الأخيرة", "Dernière heure"],
  today: ["Earlier today", "اليوم", "Plus tôt aujourd'hui"],
  yesterday: ["Yesterday", "البارح", "Hier"],
  older: ["Older", "أقدم", "Plus ancien"],
  related: ["+{n} related", "+{n} مشابهة", "+{n} liées"],
  hide: ["Hide", "خبّي", "Masquer"],
  markets: ["Markets", "الأسواق", "Marchés"],
  world: ["World", "العالم", "Monde"],
  oneList: ["One list", "ليستة وحدة", "Une liste"],
  twoLanes: ["Markets | World", "الأسواق | العالم", "Marchés | Monde"],
  laneNone: ["Nothing here right now.", "ما فما شي توّا.", "Rien pour l'instant."],
  affects: ["Affects your open {s}", "يأثّر على صفقتك المفتوحة {s}", "Concerne votre position {s}"],
  next: ["Next on the calendar", "التالي في التقويم", "Prochainement au calendrier"],
  nextNone: ["No big release coming up.", "ما فماش أخبار كبيرة جاية.", "Aucune annonce majeure à venir."],
  openCal: ["Open the calendar", "افتح التقويم", "Ouvrir le calendrier"],
  confirmed: ["confirmed by {n} sources", "مؤكد من {n} مصادر", "confirmé par {n} sources"],
} satisfies Record<string, L3>;
const SEV_DOT: Record<Level, string> = { high: "var(--impact-high)", medium: "#f59e0b", low: "#71717a" };
const AR_RE = /[\u0600-\u06FF]/;
const isArabic = (i: Item) => AR_RE.test(i.title);
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

/** "5 min ago", "2 hr. ago", "3 days ago" (Latin digits in Arabic too). */
function relTime(iso: string, lang: Lang) {
  const sec = (Date.now() - +new Date(iso)) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar-u-nu-latn" : lang, { numeric: "auto", style: "narrow" });
  if (sec < 60) return rtf.format(0, "minute");
  if (sec < 3600) return rtf.format(-Math.round(sec / 60), "minute");
  if (sec < 86400) return rtf.format(-Math.round(sec / 3600), "hour");
  return rtf.format(-Math.round(sec / 86400), "day");
}

/** Does a news asset ("XAU", "USD", "EUR/USD", "OIL", "BTC") concern this trading symbol ("XAUUSD", "EURUSD.m",
 *  "USOIL")? The symbol's main asset (its first: EUR in EURUSD, XAU in XAUUSD) always counts; its quote currency (USD
 *  in EURUSD) only for a very-high story, so ordinary dollar news does not flood every USD pair. */
export function assetHits(asset: string, symbol: string, level: Level = "high"): boolean {
  const s = symbol.toUpperCase().replace(/[^A-Z]/g, "");
  const a = asset.toUpperCase();
  if (a === "OIL") return /OIL|WTI|BRENT|XTI|XBR|^CL/.test(s);
  if (a === "XAU") return s.startsWith("XAU") || s.includes("GOLD");
  if (a.includes("/")) return a.split("/").every((p) => s.includes(p));
  if (a.length < 3 || !s.includes(a)) return false;
  return s.startsWith(a) || level === "high";
}

/** The symbols a trader is in now (open) and traded lately (90 days). */
function mySymbols(trades: Trade[]) {
  const since = Date.now() - 90 * 864e5;
  const open = new Set<string>(), recent = new Set<string>();
  for (const tr of trades) {
    if (!tr.symbol) continue;
    if (tr.status === "open") open.add(tr.symbol.toUpperCase());
    else if (tr.entryTime && +new Date(tr.entryTime) >= since) recent.add(tr.symbol.toUpperCase());
  }
  return { open: [...open], all: [...new Set([...open, ...recent])] };
}

interface CalRow { time: string; currency: string; title: string; impact: string }

export default function NewsView({ t, lang, interests, trades = [], onCalendar }: { t: (k: Key) => string; lang: Lang; interests: Interests; trades?: Trade[]; onCalendar?: () => void }) {
  const LL = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const { glass } = useIconGlass();
  const ibtn = glass ? "icon-btn mz-no-glass" : "icon-btn border border-border"; // a coloured tile brings its own surface
  const [data, setData] = useState<Payload | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [{ cats, q }, setF] = useState(loadPrefs);
  const [source, setSource] = useState("");
  const [sev, setSev] = useState<Level | "">("");
  const [multi, setMulti] = useState(false);
  const [mine, setMine] = useState(false); // "For you"
  const [langF, setLangF] = useState<"all" | "en" | "ar">("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cal, setCal] = useState<CalRow[]>([]);
  const [lanes, setLanesState] = useState(() => { try { return localStorage.getItem("mizan-news-lanes") === "1"; } catch { return false; } });
  const setLanes = (on: boolean) => { setLanesState(on); try { localStorage.setItem("mizan-news-lanes", on ? "1" : "0"); } catch {} };
  const [unfold, setUnfold] = useState<Set<string>>(new Set());
  const syms = useMemo(() => mySymbols(trades), [trades]);
  // only medium and very-high stories: a background item never reaches "For you" or the open-trade badge
  const hits = (i: Item, list: string[]) => {
    const lv = i.impact?.level ?? "low";
    return lv === "low" ? undefined : list.find((sym) => (i.impact?.assets ?? []).some((a) => assetHits(a.sym, sym, lv)));
  };
  const openHit = (i: Item) => hits(i, syms.open);
  const forMe = (i: Item) => !!hits(i, syms.all);
  const [open, setOpen] = useState<number | null>(null);
  const [dir, setDir] = useState<"next" | "prev" | "none">("none");

  const load = async () => {
    setBusy(true);
    setErr(false);
    const { data, error } = await supabase.functions.invoke("news");
    setBusy(false);
    if (error || !data?.items) return setErr(true);
    setData(data as Payload);
    // which publishers gave a picture through their article page ([found, tried]): blocked ones show 0
    if (data.covers && Object.keys(data.covers).length) console.info("[news] article pictures found", data.covers);
    const newest = (data as Payload).items.reduce((m, i) => (i.date > m ? i.date : m), "");
    if (newest) markNewsSeen(newest); // the top bar's News count goes back to zero
  };
  useEffect(() => { void load(); }, []);
  // the next big releases, for the side column
  useEffect(() => {
    let live = true;
    void supabase.functions.invoke("news", { body: { type: "calendar" } }).then(({ data }) => {
      if (live && Array.isArray(data?.events)) setCal(data.events as CalRow[]);
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  const setCats = (next: Cat[]) => {
    setF((f) => ({ ...f, cats: next }));
    try { localStorage.setItem(PREF, JSON.stringify({ cats: next })); } catch {}
  };
  const toggle = (c: Cat) => setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c]);

  const items = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (i) =>
        (cats.length === 0 || cats.includes(i.category)) &&
        (!source || i.sources.includes(source)) &&
        (!sev || (i.impact?.level ?? "low") === sev) &&
        (!multi || i.sources.length > 1) &&
        (langF === "all" || (langF === "ar") === isArabic(i)) &&
        (!mine || forMe(i)) &&
        (!n || (i.title + " " + i.summary).toLowerCase().includes(n)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, cats, q, source, sev, multi, langF, mine, syms]);
  const mineCount = useMemo(() => (data?.items ?? []).filter(forMe).length, [data, syms]); // eslint-disable-line react-hooks/exhaustive-deps

  // the top three: the newest very-high story leads (else the newest), then the next two, covers first
  const { hero, side, rest } = useMemo(() => {
    const hero = items.find((i) => i.impact?.level === "high") ?? items[0];
    const others = items.filter((i) => i !== hero);
    const side = [...others.filter((i) => i.image), ...others.filter((i) => !i.image)].slice(0, 2);
    return { hero, side, rest: others.filter((i) => !side.includes(i)) };
  }, [items]);
  // related stories fold under the newest one, then the list splits by time (and by lane when asked)
  const grouped = useMemo(() => {
    const byTime = (list: Item[]) => {
      const out: { b: Bucket; list: { lead: Item; more: Item[] }[] }[] = [];
      for (const c of clusterSimilar(list)) {
        const b = bucketOf(c.lead.date);
        if (out[out.length - 1]?.b === b) out[out.length - 1].list.push(c);
        else out.push({ b, list: [c] });
      }
      return out;
    };
    return {
      all: byTime(rest),
      markets: byTime(rest.filter((i) => laneOf(i) === "markets")),
      world: byTime(rest.filter((i) => laneOf(i) === "world")),
    };
  }, [rest]);
  const upcoming = useMemo(() => {
    const now = Date.now();
    const fut = cal.filter((e) => +new Date(e.time) > now && (e.impact === "high" || e.impact === "medium"));
    const high = fut.filter((e) => e.impact === "high");
    return (high.length >= 3 ? high : fut).slice(0, 5);
  }, [cal]);
  const activeFilters = (sev ? 1 : 0) + (source ? 1 : 0) + (multi ? 1 : 0);

  const go = (d: 1 | -1) => {
    if (open === null) return;
    const n = open + d;
    if (n < 0 || n >= items.length) return;
    setDir(d === 1 ? "next" : "prev");
    setOpen(n);
  };
  useEffect(() => {
    if (open === null) return;
    const rtl = document.documentElement.dir === "rtl";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(rtl ? -1 : 1);
      if (e.key === "ArrowLeft") go(rtl ? 1 : -1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  });

  const fmtTime = (iso: string) =>
    new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

  const openItem = (i: Item) => { setDir("none"); setOpen(items.indexOf(i)); };
  const heart = (i: Item, overlay?: boolean, className = "") => (
    <HeartButton on={interests.has(newsKey(i))} label={interests.has(newsKey(i)) ? t("unfollow") : t("follow")} onClick={() => interests.toggle(newsKey(i))} overlay={overlay} className={className} />
  );
  const dot = (level: Level) => <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: SEV_DOT[level] }} />;
  const meta = (i: Item) => (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted">
      {dot(i.impact?.level ?? "low")}
      <span className="sr-only">{t(SEV_KEY[i.impact?.level ?? "low"])}</span>
      <span className="truncate">{i.sources[0]}</span>
      <span aria-hidden>·</span>
      <time dateTime={i.date} title={fmtTime(i.date)}>{relTime(i.date, lang)}</time>
      {i.sources.length > 1 && <span className="inline-flex items-center gap-1 text-icon"><ShieldCheck size={12} />+{i.sources.length - 1}</span>}
    </span>
  );
  const affects = (i: Item, overlay?: boolean) => {
    const sym = openHit(i);
    return sym ? (
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-[#fcd34d] ${overlay ? "bg-black/75" : "border border-[#fcd34d]/30 bg-[#fcd34d]/10"}`}>
        <TriangleAlert size={13} />{fill(LL(TX.affects), { s: sym })}
      </span>
    ) : null;
  };
  const one = (i: Item) => { const a = i.impact?.assets ?? []; return a.length ? <Assets assets={a.slice(0, 1)} t={t} /> : null; };
  const row = (i: Item, narrow: boolean, sub?: boolean) => {
    const Icon = CAT_ICON[i.category];
    const quiet = !openHit(i) && !(i.impact?.assets ?? []).length && (i.impact?.level ?? "low") === "low";
    const impact = openHit(i) ? affects(i) : one(i);
    return (
      <li key={i.id} className={`flex items-center gap-3 border-t border-border px-3 py-2.5 hover:bg-primary-tint/40 ${sub ? "bg-bg/30 ps-8" : ""} ${quiet ? "opacity-60 hover:opacity-100" : ""}`}>
        <button type="button" onClick={() => openItem(i)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
          <Cover item={i} size="sm" className={`${sub ? "h-12 w-16" : "h-16 w-24"} shrink-0 overflow-hidden rounded-xl`} />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span dir="auto" className="line-clamp-2 font-semibold leading-snug" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{i.title}</span>
            {meta(i)}
            {narrow && impact && <span className="flex flex-wrap gap-1.5">{impact}</span>}
          </span>
        </button>
        {/* the impact column: same place on every row */}
        {!narrow && (
          <span className="hidden w-44 shrink-0 flex-col items-end gap-1.5 sm:flex">
            <span className="flex flex-wrap justify-end gap-1.5">{impact}</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted"><Icon size={12} />{t(`cat_${i.category}` as Key)}</span>
          </span>
        )}
        {heart(i, false, "shrink-0")}
      </li>
    );
  };
  const listOf = (groups: { b: Bucket; list: { lead: Item; more: Item[] }[] }[], narrow: boolean) => (
    <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
      {groups.map((g) => [
        <li key={`g-${g.b}`} className="border-t border-border bg-bg/40 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted first:border-t-0">
          {LL(TX[g.b])} <span className="tnum font-medium">· {g.list.reduce((n, c) => n + 1 + c.more.length, 0)}</span>
        </li>,
        ...g.list.flatMap((c) => {
          const shown = unfold.has(c.lead.id);
          const flip = () => setUnfold((u) => { const n = new Set(u); if (n.has(c.lead.id)) n.delete(c.lead.id); else n.add(c.lead.id); return n; });
          return [
            row(c.lead, narrow),
            ...(c.more.length
              ? [
                  <li key={`m-${c.lead.id}`} className="-mt-px px-3 pb-2 ps-[7.5rem]">
                    <button type="button" onClick={flip} aria-expanded={shown} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold text-icon hover:bg-primary-tint">
                      <ChevronDown size={13} className={`transition ${shown ? "rotate-180" : ""}`} />
                      {shown ? LL(TX.hide) : fill(LL(TX.related), { n: c.more.length })}
                    </button>
                  </li>,
                  ...(shown ? c.more.map((m) => row(m, narrow, true)) : []),
                ]
              : []),
          ];
        }),
      ])}
    </ul>
  );
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-medium transition ${on ? "border-icon bg-primary-tint text-icon" : "border-border text-muted hover:text-text"}`;

  return (
    <section className="flex w-full flex-col gap-4">
      {/* search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-icon" />
          <input className="field !ps-9" value={q} onChange={(e) => setF((f) => ({ ...f, q: e.target.value }))} placeholder={t("newsSearch")} aria-label={t("newsSearch")} />
        </div>
        <button type="button" onClick={load} disabled={busy} aria-label={t("refresh")} title={t("refresh")} className={ibtn}>
          <StyledIcon icon={RefreshCw} size={30} color="#d946ef" plain={{ size: 16, className: `text-icon ${busy ? "animate-spin" : ""}` }} className={busy ? "animate-spin" : ""} />
        </button>
      </div>

      {/* one filter row: topics + For you; language and the rest of the filters on the far side */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("newsInterests")}>
          <button type="button" className={chip(cats.length === 0 && !mine)} onClick={() => { setCats([]); setMine(false); }}>{t("catAll")}</button>
          <button type="button" aria-pressed={mine} title={LL(TX.forYouTip)} onClick={() => setMine(!mine)}
            className={`${chip(mine)} inline-flex items-center gap-1.5 ${mine ? "" : "!border-[#fcd34d]/40 !text-[#fcd34d]"}`}>
            {LL(TX.forYou)}{mineCount > 0 && <span className="tnum rounded-full bg-[#f5b731] px-1.5 text-[11px] font-bold text-black">{mineCount}</span>}
          </button>
          {CATS.map((c) => (
            <button key={c} type="button" aria-pressed={cats.includes(c)} className={chip(cats.includes(c))} onClick={() => toggle(c)}>
              {t(`cat_${c}` as Key)}
            </button>
          ))}
        </div>
        <div className="relative ms-auto flex items-center gap-2">
          <div role="group" aria-label={LL(TX.langLabel)} className="flex overflow-hidden rounded-xl border border-border text-xs">
            {(["all", "en", "ar"] as const).map((l) => (
              <button key={l} type="button" aria-pressed={langF === l} onClick={() => setLangF(l)}
                className={`px-3 py-2 font-semibold ${langF === l ? "bg-primary-tint text-icon" : "text-muted hover:text-text"}`}>
                {l === "all" ? LL(TX.langAll) : l === "en" ? "EN" : LL(TX.langAr)}
              </button>
            ))}
          </div>
          <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${activeFilters ? "border-icon text-icon" : "border-border text-muted hover:text-text"}`}>
            <SlidersHorizontal size={15} />{LL(TX.filters)}{activeFilters > 0 && <span className="tnum rounded-full bg-primary-tint px-1.5 text-[11px]">{activeFilters}</span>}
          </button>
          {filtersOpen && (
            <>
              <button type="button" aria-label="close" tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setFiltersOpen(false)} />
              <div className="absolute end-0 top-full z-40 mt-2 flex w-[min(340px,90vw)] flex-col gap-3 rounded-2xl border border-border bg-bg p-4 shadow-2xl">
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-muted">{t("sevFilter")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={chip(sev === "")} onClick={() => setSev("")}>{t("catAll")}</button>
                    {LEVELS.map((l) => (
                      <button key={l} type="button" aria-pressed={sev === l} onClick={() => setSev(sev === l ? "" : l)} className={`${chip(sev === l)} inline-flex items-center gap-1.5`}>
                        {dot(l)}{t(SEV_KEY[l])}
                      </button>
                    ))}
                  </div>
                </div>
                <select className="field !min-h-0 !py-1.5 text-sm" value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("newsSource")}>
                  <option value="">{t("allSources")}</option>
                  {(data?.sources ?? []).map((src) => <option key={src}>{src}</option>)}
                </select>
                <button type="button" aria-pressed={multi} className={`${chip(multi)} inline-flex items-center justify-center gap-1.5`} onClick={() => setMulti(!multi)}>
                  <ShieldCheck size={14} />{t("multiOnly")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {err && <p role="alert" className="rounded-xl border border-loss/40 p-4 text-sm text-loss">{t("newsError")}</p>}
      {!err && !data && (
        <div className="grid gap-4 lg:grid-cols-3" aria-busy="true" aria-label={t("loadingNews")}>
          <div className="news-skel h-[420px] rounded-2xl lg:col-span-2" />
          <div className="flex flex-col gap-4"><div className="news-skel h-[202px] rounded-2xl" /><div className="news-skel h-[202px] rounded-2xl" /></div>
        </div>
      )}
      {data && items.length === 0 && <p className="text-muted">{mine ? LL(TX.forYouNone) : t("noNews")}</p>}

      {/* the top three, with covers */}
      {hero && (
        <div className="grid gap-4 lg:grid-cols-3">
          <article className={`group relative overflow-hidden rounded-2xl border bg-surface lg:col-span-2 ${hero.impact?.level === "high" ? "border-[color-mix(in_srgb,var(--impact-high)_50%,transparent)]" : "border-border"}`}>
            <button type="button" onClick={() => openItem(hero)} className="flex h-full w-full flex-col text-start">
              <div className="relative h-56 w-full shrink-0 overflow-hidden sm:h-72 xl:h-80">
                <Cover item={hero} size="lg" className="h-full w-full transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-2 pe-10">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 text-xs font-bold" style={{ color: SEV_DOT[hero.impact?.level ?? "low"] }}>
                    <span className={`h-2 w-2 rounded-full ${hero.impact?.level === "high" ? "animate-pulse" : ""}`} style={{ background: SEV_DOT[hero.impact?.level ?? "low"] }} />
                    {t(SEV_KEY[hero.impact?.level ?? "low"])}
                  </span>
                  <span className="ms-auto">{affects(hero, true)}</span>
                </div>
              </div>
              <div dir={isArabic(hero) ? "rtl" : undefined} className="flex flex-1 flex-col gap-2 p-5">
                {meta(hero)}
                <h2 dir="auto" className="font-heading text-xl font-bold leading-snug sm:text-2xl">{hero.title}</h2>
                {hero.summary && <p dir="auto" className="line-clamp-2 text-sm text-muted">{hero.summary}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 pt-1"><Assets assets={(hero.impact?.assets ?? []).slice(0, 2)} t={t} /></div>
              </div>
            </button>
            {heart(hero, true, "absolute end-3 top-3 z-10")}
          </article>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            {side.map((i) => (
              <article key={i.id} className="group relative overflow-hidden rounded-2xl border border-border bg-surface">
                <button type="button" onClick={() => openItem(i)} className="flex h-full w-full flex-col text-start">
                  <div className="relative h-32 w-full shrink-0 overflow-hidden xl:h-36">
                    <Cover item={i} className="h-full w-full transition-transform duration-500 group-hover:scale-105" />
                    {openHit(i) && <span className="absolute start-3 top-3">{affects(i, true)}</span>}
                  </div>
                  <div dir={isArabic(i) ? "rtl" : undefined} className="flex flex-1 flex-col gap-1.5 p-4">
                    {meta(i)}
                    <h3 dir="auto" className="line-clamp-2 font-heading font-semibold leading-snug">{i.title}</h3>
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-1">{one(i)}</div>
                  </div>
                </button>
                {heart(i, true, "absolute end-3 top-3 z-10")}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* the rest as a list, with the calendar beside it */}
      <div className="flex flex-wrap items-start gap-4">
        {rest.length > 0 && (
          <div className="flex min-w-0 flex-[999_1_640px] flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">{LL(TX.latest)}</h3>
              <div role="group" className="flex rounded-full border border-border p-0.5 text-xs">
                <button type="button" aria-pressed={!lanes} onClick={() => setLanes(false)} title={LL(TX.oneList)} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${!lanes ? "bg-primary-tint text-icon" : "text-muted hover:text-text"}`}><Rows3 size={13} />{LL(TX.oneList)}</button>
                <button type="button" aria-pressed={lanes} onClick={() => setLanes(true)} title={LL(TX.twoLanes)} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${lanes ? "bg-primary-tint text-icon" : "text-muted hover:text-text"}`}><Columns2 size={13} />{LL(TX.twoLanes)}</button>
              </div>
            </div>
            {lanes ? (
              <div className="grid gap-3 md:grid-cols-2">
                {(["markets", "world"] as Lane[]).map((l) => (
                  <div key={l} className="flex min-w-0 flex-col gap-2">
                    <h4 className="flex items-center gap-1.5 text-sm font-bold">{l === "markets" ? <TrendingUp size={15} className="text-icon" /> : <Globe2 size={15} className="text-icon" />}{LL(TX[l])}</h4>
                    {grouped[l].length ? listOf(grouped[l], true) : <p className="rounded-2xl border border-border bg-surface p-4 text-xs text-muted">{LL(TX.laneNone)}</p>}
                  </div>
                ))}
              </div>
            ) : listOf(grouped.all, false)}
          </div>
        )}
        <aside className="flex min-w-[260px] flex-[1_1_300px] flex-col gap-3 rounded-2xl border border-border bg-surface p-4 lg:mt-6">
          <h3 className="flex items-center gap-2 text-sm font-bold"><CalendarDays size={15} className="text-icon" />{LL(TX.next)}</h3>
          {upcoming.length === 0 ? <p className="text-xs text-muted">{LL(TX.nextNone)}</p> : (
            <ul className="flex flex-col gap-2.5 text-sm">
              {upcoming.map((e) => (
                <li key={e.time + e.currency + e.title} className="flex items-center gap-2.5">
                  <span className="tnum w-11 shrink-0 text-icon">{new Date(e.time).toLocaleTimeString(lang === "ar" ? "ar-u-nu-latn" : lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
                  <span className="min-w-0 flex-1 truncate" title={e.title}><b className="tnum">{e.currency}</b> {e.title}</span>
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: e.impact === "high" ? "var(--impact-high)" : "#f59e0b" }} />
                </li>
              ))}
            </ul>
          )}
          {onCalendar && <button type="button" onClick={onCalendar} className="self-start text-xs font-semibold text-icon hover:underline">{LL(TX.openCal)} →</button>}
          {data && data.failed.length > 0 && <p className="text-[11px] text-muted" title={data.failed.join(", ")}>{t("someSourcesDown")} {data.failed.length}</p>}
        </aside>
      </div>

      {open !== null && items[open] && (() => {
        const i = items[open];
        const level = i.impact?.level ?? "low";
        return createPortal( // outside the animated page wrapper, so the overlay really covers the screen
          <div className="news-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setOpen(null)} role="dialog" aria-modal="true">
            <div className="news-panel relative flex max-h-full w-full max-w-2xl items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <button type="button" aria-label="previous" disabled={open === 0} onClick={() => go(-1)} className="icon-btn shrink-0 border border-border bg-surface disabled:opacity-30 directional-icon">
                <ChevronLeft size={20} className="text-icon" />
              </button>
              <article key={i.id} className={`max-h-[90vh] min-w-0 flex-1 overflow-y-auto rounded-2xl border bg-surface ${level === "high" ? "border-[color-mix(in_srgb,var(--impact-high)_60%,transparent)]" : "border-icon"} ${dir === "next" ? "news-slide-next" : dir === "prev" ? "news-slide-prev" : ""}`}>
                <div className="relative h-52 overflow-hidden sm:h-64">
                  <Cover item={i} size="lg" className="h-full w-full" />
                  <span className="absolute start-4 top-4"><Sev level={level} t={t} big /></span>
                  <HeartButton on={interests.has(newsKey(i))} label={interests.has(newsKey(i)) ? t("unfollow") : t("follow")} onClick={() => interests.toggle(newsKey(i))} overlay className="absolute end-14 top-3" />
                  <button type="button" aria-label="close" onClick={() => setOpen(null)} className="icon-btn absolute end-3 top-3 !h-8 !w-8 bg-black/50"><X size={18} className="text-white" /></button>
                </div>
                <div className="p-6">
                  <div className="mb-2 flex items-center gap-2 text-xs text-muted">
                    <span className="font-semibold text-icon">{t(`cat_${i.category}` as Key)}</span>
                    <span aria-hidden>·</span>
                    <time dateTime={i.date}>{fmtTime(i.date)}</time>
                  </div>
                  <h2 dir="auto" className="font-heading text-xl font-bold leading-snug sm:text-2xl">{i.title}</h2>
                  {i.summary && <p dir="auto" className="mt-3 text-sm leading-relaxed text-muted">{i.summary}</p>}
                  <div className="mt-4">
                    <p className="mb-1.5 text-xs font-semibold text-muted">{t("impactOn")}</p>
                    <div className="flex flex-wrap gap-1.5"><Assets assets={i.impact?.assets ?? []} t={t} /></div>
                    <p className="mt-2 text-xs text-muted">{t("autoNote")}</p>
                  </div>
                  {i.sources.length > 1 && (
                    <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-icon"><ShieldCheck size={15} />{t("reportedBy")} {i.sources.length} {t("sourcesCount")}</p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    {i.sources.map((s) => <span key={s} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted">{s}</span>)}
                    <a href={i.url} target="_blank" rel="noopener noreferrer" className="ms-auto flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary">
                      {t("readAtSource")} <ExternalLink size={15} />
                    </a>
                  </div>
                  <p className="mt-3 text-center text-xs text-muted">{open + 1} / {items.length}</p>
                </div>
              </article>
              <button type="button" aria-label="next" disabled={open === items.length - 1} onClick={() => go(1)} className="icon-btn shrink-0 border border-border bg-surface disabled:opacity-30 directional-icon">
                <ChevronRight size={20} className="text-icon" />
              </button>
            </div>
          </div>
        , document.body);
      })()}
      <p className="text-xs text-muted">{t("newsDisclaimer")}</p>
    </section>
  );
}
