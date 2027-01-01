import { useEffect, useMemo, useRef, useState } from "react";
import StyledIcon from "./StyledIcon";
import { useIconGlass } from "../useIconGlass";
import { createPortal } from "react-dom";
import {
  Search, RefreshCw, ExternalLink, ShieldCheck, Bitcoin, Globe2, Landmark, DollarSign, ChevronLeft, ChevronRight, X,
  ArrowUp, ArrowDown, Equal, Coins, Droplet, Euro, PoundSterling, JapaneseYen, CircleDollarSign, Siren,
  SlidersHorizontal, TriangleAlert, CalendarDays, ChevronDown, Clock, LayoutGrid, Star, Gauge, Activity, Languages, Flame, BadgeCheck, Building2, Target,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { markNewsSeen } from "../useTopBadges";
import { colon, type Key } from "../i18n";
import type { Lang, Trade } from "../types";
import HeartButton from "./HeartButton";
import { newsKey, type Interests } from "../useInterests";
import { bucketOf, clusterSimilar, type Bucket } from "../lib/newsGroups";
import { pickTop, pressure, type Reason } from "../lib/newsRank";
import { assetHits, getNews, getCalendar, onNews } from "../lib/newsFeed";
import { readNewsSeen } from "../useTopBadges";

type Cat = "forex" | "crypto" | "geopolitics" | "economy";
type Level = "high" | "medium" | "low";
type Dir = "up" | "down" | "flat";
interface Asset { sym: string; dir: Dir }
interface Item {
  id: string; title: string; summary: string; url: string; sources: string[]; category: Cat; date: string;
  image?: string; impact?: { level: Level; assets: Asset[]; shock?: boolean }; ai?: { sym: string; dir: "up" | "down"; k: number }[]; move?: { sym: string; pct: number }; trs?: { ar?: string; en?: string; fr?: string };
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

function Cover({ item, className, size = "md", bare }: { item: Item; className: string; size?: "sm" | "md" | "lg"; big?: boolean; bare?: boolean }) {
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
        {step === 1 && first && size !== "sm" && !bare && (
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
    <div aria-hidden className={`${className} relative flex items-center justify-center overflow-hidden ${bare ? "pb-[30%]" : ""}`}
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
  twodays: ["2 days ago", "قبل يومين", "Il y a 2 jours"],
  byTime: ["Time", "الوقت", "Heure"],
  byCat: ["Category", "القسم", "Catégorie"],
  colNone: ["Nothing here.", "ما فما شي.", "Rien ici."],
  top3: ["Top 3 right now", "أهم 3 أخبار توّا", "Top 3 du moment"],
  ranked: ["ranked by importance", "مرتّبين حسب الأهمية", "classés par importance"],
  updated: ["updated {t}", "تحدّث {t}", "mis à jour {t}"],
  youTrade: ["You trade {s}", "تتداول {s}", "Vous tradez {s}"],
  official: ["Official: {s}", "رسمي: {s}", "Officiel : {s}"],
  shock: ["Global shock", "صدمة عالمية", "Choc mondial"],
  breaking: ["Breaking", "عاجل", "Urgent"],
  calIn: ["{c} {e} {t}", "{c} {e} {t}", "{c} {e} {t}"],
  tipUp: ["may push {s} up", "ينجم يطلّع {s}", "peut faire monter {s}"],
  tipDown: ["may push {s} down", "ينجم يهبّط {s}", "peut faire baisser {s}"],
  tipFlat: ["no clear direction for {s}", "ما فماش اتجاه واضح لـ {s}", "pas de direction claire pour {s}"],
  tipStrength: ["Strength: {l}", "القوّة: {l}", "Force : {l}"],
  tipWords: ["From the words: {w}", "من الكلمات: {w}", "D'après les mots : {w}"],
  tipAcc: ["Past calls on {s}: {p}% right (4 h, {n})", "التوقّعات اللي فاتت على {s}: {p}% صحاح (4 ساعات، {n})", "Appels passés sur {s} : {p}% justes (4 h, {n})"],
  tipAccWait: ["Past calls on {s}: still measuring ({n})", "التوقّعات اللي فاتت على {s}: مازلنا نقيسو ({n})", "Appels passés sur {s} : mesure en cours ({n})"],
  accAll: ["Direction calls right: {p}% (4 h after, {n} calls)", "التوقّعات الصحيحة: {p}% (بعد 4 ساعات، {n} توقّع)", "Directions justes : {p}% (4 h après, {n} appels)"],
  accWait: ["Measuring direction calls against prices… ({n} so far)", "نقيسو التوقّعات بالأسعار… ({n} لتوّا)", "Mesure des directions en cours… ({n})"],
  tipAi: ["AI reads: {d}", "الذكاء الاصطناعي يقرا: {d}", "L'IA lit : {d}"],
  aiUp: ["up", "طلوع", "hausse"], aiDown: ["down", "هبوط", "baisse"], aiNone: ["no clear effect", "ما فماش تأثير واضح", "pas d'effet clair"],
  aiStr: ["strength {k}/3", "قوّة {k}/3", "force {k}/3"],
  accVs: ["Words {a}% · AI {b}% right (4 h)", "الكلمات {a}% · الذكاء الاصطناعي {b}% صحاح (4 ساعات)", "Mots {a}% · IA {b}% justes (4 h)"],
  mySources: ["My sources (tap to hide)", "مصادري (انقر باش تخبّي)", "Mes sources (touchez pour masquer)"],
  srcAll: ["All", "الكل", "Toutes"],
  srcNone: ["None", "حتى واحد", "Aucune"],
  pressure: ["News pressure today", "ضغط الأخبار اليوم", "Pression des news aujourd'hui"],
  pressTip: ["{s}: {u} stories called it up, {d} down today", "{s}: {u} أخبار قالت طلوع، و {d} هبوط اليوم", "{s} : {u} news à la hausse, {d} à la baisse aujourd'hui"],
  since: ["since the story", "من وقت الخبر", "depuis la news"],
  sinceTip: ["Real price move since the story came out (Yahoo Finance, 15-min bars)", "حركة السعر الحقيقية من وقت ما خرج الخبر (Yahoo Finance، شمعات 15 دقيقة)", "Mouvement réel du prix depuis la publication (Yahoo Finance, barres 15 min)"],
  asCalled: ["as called", "كيما التوقّع", "comme prévu"],
  translate: ["Translate", "ترجمة", "Traduire"],
  trTip: ["Read the headlines in another language (AI translation); the site's language stays", "اقرا العناوين بلغة أخرى (ترجمة بالذكاء الاصطناعي)؛ لغة الموقع ما تتبدّلش", "Lire les titres dans une autre langue (traduction IA) ; la langue du site ne change pas"],
  trOff: ["Original", "الأصل", "Original"],
  trAr: ["Arabic", "العربية", "Arabe"],
  trEn: ["English", "الإنجليزية", "Anglais"],
  trFr: ["French", "الفرنسية", "Français"],
  original: ["Original", "الأصل", "Original"],
  live: ["Live", "مباشر", "Direct"],
  isNew: ["New", "جديد", "Nouveau"],
  newStories: ["{n} new stories", "{n} أخبار جديدة", "{n} nouvelles actualités"],
  tipNote: ["An estimate from the headline, not a forecast.", "تقدير من العنوان، موش توقّع مضمون.", "Estimation d'après le titre, pas une prévision."],
  affects: ["Affects your open {s}", "يأثّر على صفقتك المفتوحة {s}", "Concerne votre position {s}"],
  next: ["Next on the calendar", "التالي في التقويم", "Prochainement au calendrier"],
  nextNone: ["No big release coming up.", "ما فماش أخبار كبيرة جاية.", "Aucune annonce majeure à venir."],
  openCal: ["Open the calendar", "افتح التقويم", "Ouvrir le calendrier"],
  confirmed: ["confirmed by {n} sources", "مؤكد من {n} مصادر", "confirmé par {n} sources"],
} satisfies Record<string, L3>;
const SEV_DOT: Record<Level, string> = { high: "var(--impact-high)", medium: "#f59e0b", low: "#71717a" };
const AR_RE = /[\u0600-\u06FF]/;
const isArabic = (i: Item) => AR_RE.test(i.title);
// The headline words the direction estimate leans on (shown in the impact tooltip).
const TRIGGER = /\b(war|invasion|invades?|missiles?|air ?strikes?|strikes?|attacks?|escalat\w+|tensions?|sanctions?|blockade|hormuz|ceasefire|truce|peace|hikes?|cuts?|pause\w*|hawkish|dovish|inflation|cools?|hot|jobs|payrolls|rall\w+|jumps?|surges?|soars?|climbs?|rises?|gains?|rebounds?|records?|highs?|falls?|drops?|slips?|slides?|plunges?|tumbles?|sinks?|lows?|weak\w*|strong\w*|crash\w*|default|coup)\b|(حرب|هجوم|ضربة|تصعيد|عقوبات|هدنة|رفع الفائدة|خفض الفائدة|ارتفاع|يرتفع|صعود|قفز|انخفاض|ينخفض|تراجع|يتراجع|هبوط|انهيار)/gi;
const triggers = (title: string) => [...new Set((title.match(TRIGGER) ?? []).map((w) => w.toLowerCase()))].slice(0, 4);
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

export { assetHits } from "../lib/newsFeed";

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

interface Score { n: number; hit: number }
const pct = (s: Score) => Math.round((s.hit / s.n) * 100);
interface CalRow { time: string; currency: string; title: string; impact: string }

export default function NewsView({ t, lang, interests, trades = [], onCalendar }: { t: (k: Key) => string; lang: Lang; interests: Interests; trades?: Trade[]; onCalendar?: () => void }) {
  const LL = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const { glass } = useIconGlass();
  const ibtn = glass ? "icon-btn mz-no-glass" : "icon-btn border border-border"; // a coloured tile brings its own surface
  const [data, setData] = useState<Payload | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [{ cats, q }, setF] = useState(loadPrefs);
  // the sources the reader switched off (kept in this browser); everything else shows
  const [hidden, setHiddenState] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem("mizan-news-hidden") ?? "[]")); } catch { return new Set(); } });
  const setHidden = (next: Set<string>) => { setHiddenState(next); try { localStorage.setItem("mizan-news-hidden", JSON.stringify([...next])); } catch {} };
  const flipSource = (src: string) => { const n = new Set(hidden); if (n.has(src)) n.delete(src); else n.add(src); setHidden(n); };
  const [sev, setSev] = useState<Level | "">("");
  const [multi, setMulti] = useState(false);
  const [mine, setMine] = useState(false); // "For you"
  const [langF, setLangF] = useState<"all" | "en" | "ar">("all");
  // AI translation of headlines into the page's language (English titles in Arabic, Arabic titles in English)
  // the headlines' language, chosen apart from the site's: original, all in Arabic, or all in English
  const [trTo, setTrToState] = useState<"off" | "ar" | "en" | "fr">(() => { try { const v = localStorage.getItem("mizan-news-tr-to"); return v === "ar" || v === "en" || v === "fr" ? v : "off"; } catch { return "off"; } });
  const setTrTo = (v: "off" | "ar" | "en" | "fr") => { setTrToState(v); setTrMenu(false); try { localStorage.setItem("mizan-news-tr-to", v); } catch {} };
  const [trMenu, setTrMenu] = useState(false);
  // the feeds are English and Arabic: an Arabic title is never "translated" into Arabic, nor an English one into English
  const translated = (i: Item) => trTo !== "off" && !!i.trs?.[trTo] && (trTo === "ar" ? !isArabic(i) : trTo === "en" ? isArabic(i) : true);
  const ttl = (i: Item) => (translated(i) ? i.trs![trTo as "ar" | "en" | "fr"]! : i.title);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cal, setCal] = useState<CalRow[]>([]);
  const [board, setBoardState] = useState<"time" | "cat">(() => { try { return localStorage.getItem("mizan-news-board") === "cat" ? "cat" : "time"; } catch { return "time"; } });
  const setBoard = (b: "time" | "cat") => { setBoardState(b); try { localStorage.setItem("mizan-news-board", b); } catch {} };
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

  // "new since your last visit": what the top-bar count said before this page marked everything seen
  const [prevSeen] = useState(() => readNewsSeen());
  const [pending, setPending] = useState<Payload | null>(null);
  const shown = useRef<Payload | null>(null);
  shown.current = data;
  const load = async (force = false) => {
    setBusy(true);
    setErr(false);
    const data = await getNews(force ? 0 : 60_000);
    setBusy(false);
    if (!data?.items) return setErr(true);
    setPending(null);
    setData(data as unknown as Payload);
    // which publishers gave a picture through their article page ([found, tried]): blocked ones show 0
    if (data.covers && Object.keys(data.covers).length) console.info("[news] article pictures found", data.covers);
    const newest = (data as unknown as Payload).items.reduce((m, i) => (i.date > m ? i.date : m), "");
    if (newest) markNewsSeen(newest); // the top bar's News count goes back to zero
  };
  useEffect(() => { void load(); }, []);
  // the feed refreshes in the background (every 5 minutes): new stories wait behind a "N new" button, so the page
  // never jumps while it is being read
  useEffect(() => onNews((p) => {
    const cur = shown.current;
    if (!cur) return;
    const have = new Set(cur.items.map((i) => i.id));
    if ((p.items as Item[]).some((i) => !have.has(i.id))) setPending(p as unknown as Payload);
  }), []);
  const pendingNew = useMemo(() => {
    if (!pending || !data) return 0;
    const have = new Set(data.items.map((i) => i.id));
    return pending.items.filter((i) => !have.has(i.id)).length;
  }, [pending, data]);
  const showPending = () => {
    if (!pending) return;
    setData(pending);
    setPending(null);
    const newest = pending.items.reduce((m, i) => (i.date > m ? i.date : m), "");
    if (newest) markNewsSeen(newest);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const isNew = (i: Item) => prevSeen != null && +new Date(i.date) > prevSeen;
  // how past direction calls did against real prices (4 h after the story)
  const [acc, setAcc] = useState<{ all: Score; bySym: Record<string, Score> } | null>(null);
  const [accAi, setAccAi] = useState<{ all: Score; bySym: Record<string, Score> } | null>(null);
  useEffect(() => {
    let live = true;
    void supabase.functions.invoke("news", { body: { type: "accuracy" } }).then(({ data }) => {
      if (live && data?.h4?.all) setAcc(data.h4);
      if (live && data?.ai?.h4?.all) setAccAi(data.ai.h4);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  // the next big releases, for the side column
  useEffect(() => {
    let live = true;
    void getCalendar().then((ev) => { if (live && ev) setCal(ev as CalRow[]); });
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
        i.sources.some((x) => !hidden.has(x)) &&
        (!sev || (i.impact?.level ?? "low") === sev) &&
        (!multi || i.sources.length > 1) &&
        (langF === "all" || (langF === "ar") === isArabic(i)) &&
        (!mine || forMe(i)) &&
        (!n || (i.title + " " + Object.values(i.trs ?? {}).join(" ") + " " + i.summary).toLowerCase().includes(n)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, cats, q, hidden, sev, multi, langF, mine, syms]); // eslint-disable-line react-hooks/exhaustive-deps
  const mineCount = useMemo(() => (data?.items ?? []).filter(forMe).length, [data, syms]); // eslint-disable-line react-hooks/exhaustive-deps

  // the top three by importance (strength, the reader's trades, confirmations, official, freshness); a confirmed
  // world shock gets a banner above them
  const { banner, hero, side, rest, why } = useMemo(() => {
    const r = pickTop(items, { now: Date.now(), openHit: (i) => openHit(i as Item), traded: (i) => hits(i as Item, syms.all) });
    const lead = new Set<Item>([...(r.banner ? [r.banner] : []), ...r.top]);
    return { banner: r.banner, hero: r.top[0], side: r.top.slice(1, 3), rest: items.filter((i) => !lead.has(i)), why: r.why };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, syms]);
  // the board below the top three: five columns, by time or by category (newest first in each, related stories folded)
  const columns = useMemo(() => {
    type Col = { key: string; label: string; Icon?: typeof Clock; list: { lead: Item; more: Item[] }[] };
    const newest = [...rest].sort((a, b) => +new Date(b.date) - +new Date(a.date));
    if (board === "time") {
      const keys: Bucket[] = ["hour", "today", "yesterday", "twodays", "older"];
      return keys.map((k): Col => ({ key: k, label: LL(TX[k]), list: clusterSimilar(newest.filter((i) => bucketOf(i.date) === k)) }));
    }
    const cols: Col[] = CATS.map((c) => ({ key: c, label: t(`cat_${c}` as Key), Icon: CAT_ICON[c], list: clusterSimilar(newest.filter((i) => i.category === c)) }));
    cols.push({ key: "mine", label: LL(TX.forYou), Icon: Star, list: clusterSimilar(newest.filter(forMe)) });
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rest, board, lang, syms]);
  const press = useMemo(() => pressure(items).slice(0, 8), [items]);
  // very-high stories of the last hour run in the ticker, like a TV news crawl
  const breaking = useMemo(() => items.filter((i) => i.impact?.level === "high" && Date.now() - +new Date(i.date) < 3_600_000).slice(0, 5), [items]);
  const upcoming = useMemo(() => {
    const now = Date.now();
    const fut = cal.filter((e) => +new Date(e.time) > now && (e.impact === "high" || e.impact === "medium"));
    const high = fut.filter((e) => e.impact === "high");
    return (high.length >= 3 ? high : fut).slice(0, 5);
  }, [cal]);
  const activeFilters = (sev ? 1 : 0) + (hidden.size ? 1 : 0) + (multi ? 1 : 0);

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
  // a story of the last hour that matters (very high / medium) gets a pulsing dot
  const hotDot = (i: Item) => {
    const lv = i.impact?.level ?? "low";
    if (lv === "low" || Date.now() - +new Date(i.date) > 3_600_000) return dot(lv);
    return (
      <span aria-hidden className="relative inline-flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: SEV_DOT[lv] }} />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: SEV_DOT[lv] }} />
      </span>
    );
  };
  const meta = (i: Item) => (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted">
      {isNew(i) && <span className="rounded-full bg-[var(--impact-high)] px-1.5 py-px text-[10px] font-black uppercase tracking-wide text-white">{LL(TX.isNew)}</span>}
      {hotDot(i)}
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
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${overlay ? "bg-black/75 text-[#fcd34d]" : "border border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[color-mix(in_srgb,#f59e0b_65%,var(--text))]"}`}>
        <TriangleAlert size={13} />{fill(LL(TX.affects), { s: sym })}
      </span>
    ) : null;
  };
  const one = (i: Item) => { const a = i.impact?.assets ?? []; return a.length ? <Assets assets={a.slice(0, 1)} t={t} /> : null; };
  const card = (i: Item, sub?: boolean) => {
    const level = i.impact?.level ?? "low";
    const quiet = !openHit(i) && !(i.impact?.assets ?? []).length && level === "low";
    const impact = openHit(i) ? affects(i) : one(i);
    return (
      <li key={i.id} className={`group relative shrink-0 overflow-hidden rounded-xl border bg-surface transition hover:border-icon ${level === "high" ? "border-[color-mix(in_srgb,var(--impact-high)_55%,transparent)]" : "border-border"} ${sub ? "ms-3" : ""} ${quiet ? "opacity-60 hover:opacity-100" : ""}`}>
        <button type="button" onClick={() => openItem(i)} className="flex w-full flex-col text-start">
          {!sub && <Cover item={i} size="sm" className="h-24 w-full overflow-hidden" />}
          <span className="flex flex-col gap-1.5 p-2.5">
            <span dir="auto" className="line-clamp-3 text-sm font-semibold leading-snug" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{ttl(i)}</span>
            {meta(i)}
            {(impact || i.move) && <span className="flex flex-wrap gap-1.5">{impact}{since(i)}</span>}
          </span>
        </button>
        {heart(i, true, "absolute end-1.5 top-1.5 scale-90")}
      </li>
    );
  };
  const REASON_STYLE = {
    shock: "bg-[color-mix(in_srgb,var(--impact-high)_15%,transparent)] text-[var(--impact-high)] border-[color-mix(in_srgb,var(--impact-high)_40%,transparent)]",
    open: "bg-[#fcd34d]/10 text-[#fcd34d] border-[#fcd34d]/35",
    trade: "bg-[#fcd34d]/10 text-[#fcd34d] border-[#fcd34d]/35",
    sources: "bg-[color-mix(in_srgb,var(--profit)_10%,transparent)] text-[var(--profit)] border-[color-mix(in_srgb,var(--profit)_35%,transparent)]",
    official: "bg-[#3b82f6]/10 text-[#60a5fa] border-[#3b82f6]/35",
    high: "bg-[color-mix(in_srgb,var(--impact-high)_10%,transparent)] text-[var(--impact-high)] border-[color-mix(in_srgb,var(--impact-high)_35%,transparent)]",
  } as const;
  const reasonChip = (r: Reason) => {
    const [Icon, text] =
      r.k === "shock" ? [Siren, LL(TX.shock)] :
      r.k === "open" ? [TriangleAlert, fill(LL(TX.affects), { s: r.s })] :
      r.k === "trade" ? [Star, fill(LL(TX.youTrade), { s: r.s })] :
      r.k === "sources" ? [BadgeCheck, fill(LL(TX.confirmed), { n: r.n })] :
      r.k === "official" ? [Building2, fill(LL(TX.official), { s: r.s })] :
      [Flame, t("sevHigh")];
    return (
      <span key={r.k} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${REASON_STYLE[r.k]}`}>
        <Icon size={12} />{text}
      </span>
    );
  };
  const reasons = (i: Item, n = 3) => {
    const list = (why.get(i.id) ?? []).slice(0, n);
    return list.length ? <div className="flex flex-wrap gap-1.5">{list.map(reasonChip)}</div> : null;
  };
  // the asset, its direction and three strength bars (very high 3, medium 2, low 1)
  const meter = (i: Item, n = 3) => {
    const lv = i.impact?.level ?? "low", bars = lv === "high" ? 3 : lv === "medium" ? 2 : 1;
    const list = (i.impact?.assets ?? []).slice(0, n);
    if (!list.length) return null;
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {list.map((a) => {
          const { Icon } = DIR_STYLE[a.dir];
          const col = a.dir === "up" ? "var(--profit)" : a.dir === "down" ? "var(--loss)" : "#3b82f6";
          return (
            <span key={a.sym} tabIndex={0} className="group/m relative inline-flex items-center gap-1.5 text-sm font-bold outline-none" style={{ color: col }}>
              {symIcon(a.sym)}<span className="tnum">{symLabel(a.sym)}</span><Icon size={15} strokeWidth={3} />
              <span aria-hidden className="ms-0.5 inline-flex items-end gap-0.5">
                {[6, 10, 14].map((h, k) => <span key={h} className="w-1 rounded-sm" style={{ height: h, background: k < bars ? col : "var(--border)" }} />)}
              </span>
              <span role="tooltip" className="pointer-events-none absolute bottom-full start-0 z-30 mb-2 hidden w-64 flex-col gap-1 rounded-xl border border-border bg-[#0b0f1a] p-3 text-start text-xs font-normal text-text shadow-xl group-hover/m:flex group-focus/m:flex">
                <b className="text-sm" style={{ color: col }}>{fill(LL(a.dir === "up" ? TX.tipUp : a.dir === "down" ? TX.tipDown : TX.tipFlat), { s: symLabel(a.sym) })}</b>
                <span>{fill(LL(TX.tipStrength), { l: t(SEV_KEY[lv]) })}</span>
                {triggers(i.title).length > 0 && <span className="text-muted">{fill(LL(TX.tipWords), { w: triggers(i.title).join(", ") })}</span>}
                {i.ai && (() => { const x = i.ai.find((y) => y.sym === a.sym); return <span className="text-muted">{fill(LL(TX.tipAi), { d: x ? `${LL(x.dir === "up" ? TX.aiUp : TX.aiDown)} · ${fill(LL(TX.aiStr), { k: x.k })}` : LL(TX.aiNone) })}</span>; })()}
                {(() => { const sc = acc?.bySym[a.sym]; return sc ? <span className="text-muted">{fill(LL(sc.n >= 10 ? TX.tipAcc : TX.tipAccWait), { s: symLabel(a.sym), p: sc.n ? pct(sc) : 0, n: sc.n })}</span> : null; })()}
                <span className="text-[11px] italic text-muted">{LL(TX.tipNote)}</span>
              </span>
            </span>
          );
        })}
      </div>
    );
  };
  // the next calendar release (24 h) on a currency this story moves
  const calNext = (i: Item) => {
    const ccy = new Set((i.impact?.assets ?? []).flatMap((a) => a.sym === "XAU" || a.sym === "OIL" ? ["USD"] : a.sym.split("/")));
    const now = Date.now();
    const e = cal.find((x) => ccy.has(x.currency) && +new Date(x.time) > now && +new Date(x.time) - now < 864e5 && (x.impact === "high" || x.impact === "medium"));
    if (!e) return null;
    const mins = Math.round((+new Date(e.time) - now) / 60000);
    const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar-u-nu-latn" : lang, { numeric: "auto", style: "narrow" });
    const when = mins < 60 ? rtf.format(mins, "minute") : rtf.format(Math.round(mins / 60), "hour");
    return (
      <span role="link" tabIndex={0} onClick={(ev) => { ev.stopPropagation(); onCalendar?.(); }} onKeyDown={(ev) => { if (ev.key === "Enter") { ev.stopPropagation(); onCalendar?.(); } }} className="inline-flex min-w-0 cursor-pointer items-center gap-1 text-xs text-muted hover:text-icon">
        <CalendarDays size={13} className="shrink-0 text-icon" /><span className="truncate">{fill(LL(TX.calIn), { c: e.currency, e: e.title, t: when })}</span>
      </span>
    );
  };
  // the real move of the story's main asset since it came out
  const since = (i: Item, overlay?: boolean) => {
    const m = i.move;
    if (!m) return null;
    const flat = Math.abs(m.pct) < 0.05;
    const col = flat ? "#94a3b8" : m.pct > 0 ? "var(--profit)" : "var(--loss)";
    const call = (i.impact?.assets ?? []).find((a) => a.sym === m.sym)?.dir;
    const hit = !flat && call && call !== "flat" && (call === "up") === m.pct > 0;
    const p = `${m.pct > 0 ? "+" : ""}${m.pct.toFixed(2)}%`;
    return (
      <span title={LL(TX.sinceTip)} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${overlay ? "bg-black/55" : ""}`} style={{ color: col, borderColor: `color-mix(in srgb, ${col} 45%, transparent)` }}>
        <Activity size={12} /><span><bdi dir="ltr" className="tnum">{m.sym} {p}</bdi> {LL(TX.since)}</span>
        {hit && <span className="ms-0.5 opacity-80">· ✓ {LL(TX.asCalled)}</span>}
      </span>
    );
  };
  const rank = (n: number, tone: "red" | "gold" | "plain", big?: boolean) => (
    <span className={`absolute start-3 top-3 z-10 flex items-center justify-center rounded-full border-2 bg-black/80 font-heading font-black ${big ? "h-11 w-11 text-xl" : "h-8 w-8 text-sm"}`}
      style={{ color: tone === "red" ? "var(--impact-high)" : tone === "gold" ? "#fcd34d" : "#e5e7eb", borderColor: tone === "red" ? "var(--impact-high)" : tone === "gold" ? "#fcd34d" : "rgba(255,255,255,.35)" }}>
      {n}
    </span>
  );
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-medium transition ${on ? "border-icon bg-primary-tint text-icon" : "border-border text-muted hover:text-text"}`;

  return (
    <section className="flex w-full flex-col gap-4">
      {/* the market ticker, at the very top: the next releases and today's news pressure, running in a loop
          like a stock-exchange board (pauses under the pointer) */}
      {(upcoming.length > 0 || press.length > 0 || breaking.length > 0) && (() => {
        const run = (copy: number) => (
          <span key={copy} aria-hidden={copy === 1 || undefined} className="flex shrink-0 items-center gap-6 pe-6">
            {breaking.map((i) => (
              <button key={i.id} type="button" tabIndex={copy === 1 ? -1 : undefined} onClick={() => openItem(i)} className="inline-flex items-center gap-1.5 font-semibold hover:underline">
                <Siren size={13} className="text-[var(--impact-high)]" />
                <span className="rounded bg-[var(--impact-high)] px-1 text-[10px] font-black uppercase text-white">{LL(TX.breaking)}</span>
                <span dir="auto">{ttl(i)}</span>
                <span className="font-normal text-muted">· {i.sources[0]}</span>
              </button>
            ))}
            {upcoming.map((e) => (
              <span key={e.time + e.currency + e.title} className="inline-flex items-center gap-1.5" title={e.title}>
                <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: e.impact === "high" ? "var(--impact-high)" : "#f59e0b" }} />
                <CalendarDays size={12} className="text-icon" />
                <span className="tnum text-icon">{new Date(e.time).toLocaleTimeString(lang === "ar" ? "ar-u-nu-latn" : lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
                <b className="tnum">{e.currency}</b><span>{e.title}</span>
              </span>
            ))}
            {press.map((p) => {
              const tot = p.up + p.down, upW = Math.round((p.up / tot) * 100);
              return (
                <span key={p.sym} title={fill(LL(TX.pressTip), { s: symLabel(p.sym), u: p.up, d: p.down })} className="inline-flex items-center gap-1.5">
                  <Gauge size={12} className="text-icon" />{symIcon(p.sym)}<b className="tnum">{p.sym}</b>
                  <span className="tnum font-bold text-[var(--profit)]">▲{p.up}</span>
                  <span aria-hidden className="flex h-1.5 w-10 overflow-hidden rounded-full bg-[var(--loss)]"><span className="h-full bg-[var(--profit)]" style={{ width: `${upW}%` }} /></span>
                  <span className="tnum font-bold text-[var(--loss)]">▼{p.down}</span>
                </span>
              );
            })}
          </span>
        );
        return (
          <div className="news-ticker flex min-w-0 items-center overflow-hidden rounded-xl border border-border bg-surface text-xs">
            <span className="z-10 flex shrink-0 items-center gap-1.5 border-e border-border bg-surface px-3 py-2 font-bold"><Activity size={14} className="text-[var(--impact-high)]" />{LL(TX.live)}</span>
            <div className="news-ticker-viewport min-w-0 flex-1 overflow-hidden whitespace-nowrap py-2" style={{ maskImage: "linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent)" }}>
              <div className="news-ticker-track flex w-max" style={{ ["--ticker-s" as string]: `${Math.max(25, (upcoming.length + press.length) * 6 + breaking.length * 12)}s` }}>{run(0)}{run(1)}</div>
            </div>
            {onCalendar && <button type="button" onClick={onCalendar} className="z-10 shrink-0 border-s border-border bg-surface px-3 py-2 font-semibold text-icon hover:underline">{LL(TX.openCal)} →</button>}
          </div>
        );
      })()}

      {/* search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-icon" />
          <input className="field !ps-9" value={q} onChange={(e) => setF((f) => ({ ...f, q: e.target.value }))} placeholder={t("newsSearch")} aria-label={t("newsSearch")} />
        </div>
        <button type="button" onClick={() => void load(true)} disabled={busy} aria-label={t("refresh")} title={t("refresh")} className={ibtn}>
          <StyledIcon icon={RefreshCw} size={30} color="#d946ef" plain={{ size: 16, className: `text-icon ${busy ? "animate-spin" : ""}` }} className={busy ? "animate-spin" : ""} />
        </button>
      </div>

      {/* one filter row: topics + For you; language and the rest of the filters on the far side */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("newsInterests")}>
          <button type="button" className={chip(cats.length === 0 && !mine)} onClick={() => { setCats([]); setMine(false); }}>{t("catAll")}</button>
          <button type="button" aria-pressed={mine} title={LL(TX.forYouTip)} onClick={() => setMine(!mine)}
            className={`${chip(mine)} inline-flex items-center gap-1.5 ${mine ? "" : "!border-[#f59e0b]/45 !text-[color-mix(in_srgb,#f59e0b_65%,var(--text))]"}`}>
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
          <div className="relative">
          <button type="button" aria-haspopup="menu" aria-expanded={trMenu} onClick={() => setTrMenu(!trMenu)} title={LL(TX.trTip)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${trTo !== "off" ? "border-icon bg-primary-tint text-icon" : "border-border text-muted hover:text-text"}`}>
            <Languages size={15} />{LL(TX.translate)}{trTo !== "off" && <>{colon(lang)} {LL(trTo === "ar" ? TX.trAr : trTo === "en" ? TX.trEn : TX.trFr)}</>}<ChevronDown size={13} />
          </button>
          {trMenu && (
            <>
              <button type="button" aria-label="close" tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setTrMenu(false)} />
              <div role="menu" className="absolute end-0 top-full z-40 mt-2 flex w-44 flex-col rounded-xl border border-border bg-bg p-1 shadow-2xl">
                {(["off", "ar", "en", "fr"] as const).map((v) => (
                  <button key={v} type="button" role="menuitemradio" aria-checked={trTo === v} onClick={() => setTrTo(v)}
                    className={`rounded-lg px-3 py-2 text-start text-sm ${trTo === v ? "bg-primary-tint font-semibold text-icon" : "hover:bg-primary-tint/50"}`}>
                    {LL(v === "off" ? TX.trOff : v === "ar" ? TX.trAr : v === "en" ? TX.trEn : TX.trFr)}
                  </button>
                ))}
              </div>
            </>
          )}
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
                <div>
                  <p className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted">
                    {LL(TX.mySources)}
                    <span className="flex gap-2">
                      <button type="button" className="text-icon hover:underline" onClick={() => setHidden(new Set())}>{LL(TX.srcAll)}</button>
                      <button type="button" className="text-icon hover:underline" onClick={() => setHidden(new Set(data?.sources ?? []))}>{LL(TX.srcNone)}</button>
                    </span>
                  </p>
                  <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                    {(data?.sources ?? []).map((src) => (
                      <button key={src} type="button" aria-pressed={!hidden.has(src)} onClick={() => flipSource(src)} className={`${chip(!hidden.has(src))} !px-2.5 !py-1 !text-xs ${hidden.has(src) ? "line-through opacity-60" : ""}`}>{src}</button>
                    ))}
                  </div>
                </div>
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

      {/* stories that arrived while the page was open */}
      {pendingNew > 0 && (
        <button type="button" onClick={showPending} className="sticky top-3 z-30 mx-auto inline-flex items-center gap-1.5 rounded-full border border-icon bg-surface px-4 py-1.5 text-sm font-bold text-icon shadow-lg hover:bg-primary-tint">
          <ArrowUp size={15} strokeWidth={3} />{fill(LL(TX.newStories), { n: pendingNew })}
        </button>
      )}

      {/* a confirmed world shock: full width, above everything */}
      {banner && (
        <button type="button" onClick={() => openItem(banner)} className="group flex w-full items-stretch gap-4 overflow-hidden rounded-2xl border-2 border-[var(--impact-high)] bg-[color-mix(in_srgb,var(--impact-high)_12%,var(--surface))] text-start">
          <Cover item={banner} size="sm" className="hidden h-auto w-48 shrink-0 overflow-hidden sm:block" />
          <span className="flex min-w-0 flex-1 flex-col gap-2 py-3 pe-4 ps-4 sm:ps-0">
            <span className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--impact-high)]">
              <Siren size={16} className="animate-pulse" />{LL(TX.breaking)} · {LL(TX.shock)}
              <span className="font-medium normal-case tracking-normal text-muted">{meta(banner)}</span>
            </span>
            <span dir="auto" className="font-heading text-xl font-bold leading-snug sm:text-2xl">{ttl(banner)}</span>
            {meter(banner, 4)}
          </span>
        </button>
      )}

      {/* the top three, ranked by importance */}
      {hero && (
        <div className="flex flex-col gap-2">
          <h2 className="flex flex-wrap items-center gap-2">
            <Flame size={18} className="text-[var(--impact-high)]" />
            <span className="font-heading text-lg font-bold">{LL(TX.top3)}</span>
            <span className="text-xs text-muted">· {LL(TX.ranked)}{data?.updated ? ` · ${fill(LL(TX.updated), { t: relTime(data.updated, lang) })}` : ""}</span>
            {acc && (
              <span className={`ms-auto inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${acc.all.n >= 20 && pct(acc.all) >= 55 ? "border-[color-mix(in_srgb,var(--profit)_40%,transparent)] text-[var(--profit)]" : "border-border text-muted"}`}>
                <Target size={12} />{accAi && accAi.all.n >= 20 && acc.all.n >= 20
                  ? fill(LL(TX.accVs), { a: pct(acc.all), b: pct(accAi.all) })
                  : fill(LL(acc.all.n >= 20 ? TX.accAll : TX.accWait), { p: acc.all.n ? pct(acc.all) : 0, n: acc.all.n })}
              </span>
            )}
          </h2>
          <div className="grid gap-4 lg:grid-cols-3">
            <article className={`group relative h-[440px] overflow-hidden rounded-2xl border-2 sm:h-[480px] lg:col-span-2 xl:h-[520px] ${hero.impact?.level === "high" ? "border-[color-mix(in_srgb,var(--impact-high)_70%,transparent)] shadow-[0_0_28px_-6px_color-mix(in_srgb,var(--impact-high)_55%,transparent)]" : "border-[#fcd34d]/50 shadow-[0_0_24px_-8px_rgba(252,211,77,.45)]"}`}>
              <button type="button" onClick={() => openItem(hero)} className="absolute inset-0 text-start">
                {/* the photo fills the card; the words sit on a dark fade at the bottom */}
                <Cover item={hero} size="lg" bare className="absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-105" />
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/65 via-35% to-transparent to-70%" />
                {rank(1, hero.impact?.level === "high" ? "red" : "gold", true)}
                <span className="absolute end-14 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 text-xs font-bold" style={{ color: SEV_DOT[hero.impact?.level ?? "low"] }}>
                  <span className={`h-2 w-2 rounded-full ${hero.impact?.level === "high" ? "animate-pulse" : ""}`} style={{ background: SEV_DOT[hero.impact?.level ?? "low"] }} />
                  {t(SEV_KEY[hero.impact?.level ?? "low"])}
                </span>
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-5 text-white [&_.text-muted]:text-white/70">
                  {meta(hero)}
                  <h3 dir="auto" className="font-heading text-2xl font-bold leading-snug text-white drop-shadow sm:text-3xl" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{ttl(hero)}</h3>
                  {hero.summary && <p dir="auto" className="line-clamp-2 text-sm text-white/75">{hero.summary}</p>}
                  {reasons(hero)}
                  <span className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
                    <span className="flex flex-wrap items-center gap-3">{meter(hero)}{since(hero, true)}</span>
                    {calNext(hero)}
                  </span>
                </span>
              </button>
              {heart(hero, true, "absolute end-3 top-3 z-10")}
            </article>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2">
              {side.map((i, k) => (
                <article key={i.id} className={`group relative h-[260px] overflow-hidden rounded-2xl border lg:h-auto ${k === 0 ? "border-[#fcd34d]/45" : "border-border"}`}>
                  <button type="button" onClick={() => openItem(i)} className="absolute inset-0 text-start">
                    <Cover item={i} bare className="absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-105" />
                    <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/60 via-40% to-transparent to-75%" />
                    {rank(k + 2, k === 0 ? "gold" : "plain")}
                    <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4 text-white [&_.text-muted]:text-white/70">
                      {meta(i)}
                      <h3 dir="auto" className="line-clamp-2 font-heading text-lg font-semibold leading-snug text-white drop-shadow" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{ttl(i)}</h3>
                      {reasons(i, 2)}
                      <span className="flex flex-wrap items-center justify-between gap-2"><span className="flex flex-wrap items-center gap-2">{meter(i, 2)}{since(i, true)}</span>{calNext(i)}</span>
                    </span>
                  </button>
                  {heart(i, true, "absolute end-3 top-3 z-10")}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* the board: five columns that fill the screen, each scrolling on its own */}
      {rest.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-muted">{LL(TX.latest)}
              {data && data.failed.length > 0 && <span className="font-medium normal-case tracking-normal" title={data.failed.join(", ")}>{t("someSourcesDown")} {data.failed.length}</span>}
            </h3>
            <div role="group" className="flex rounded-full border border-border p-0.5 text-xs">
              <button type="button" aria-pressed={board === "time"} onClick={() => setBoard("time")} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${board === "time" ? "bg-primary-tint text-icon" : "text-muted hover:text-text"}`}><Clock size={13} />{LL(TX.byTime)}</button>
              <button type="button" aria-pressed={board === "cat"} onClick={() => setBoard("cat")} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${board === "cat" ? "bg-primary-tint text-icon" : "text-muted hover:text-text"}`}><LayoutGrid size={13} />{LL(TX.byCat)}</button>
            </div>
          </div>
          <div className="flex h-[calc(100vh-7rem)] min-h-[420px] snap-x gap-3 overflow-x-auto pb-1 xl:grid xl:grid-cols-5 xl:overflow-visible">
            {columns.map((col) => {
              const n = col.list.reduce((s, c) => s + 1 + c.more.length, 0);
              const Icon = col.Icon;
              return (
                <section key={col.key} className="flex h-full w-[78vw] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-border bg-bg/40 sm:w-[260px] xl:w-auto xl:max-w-none">
                  <h4 className="flex items-center gap-1.5 border-b border-border px-3 py-2 text-xs font-bold uppercase tracking-wider">
                    {Icon && <Icon size={13} className="text-icon" />}<span className="truncate">{col.label}</span>
                    <span className="tnum ms-auto rounded-full bg-primary-tint px-1.5 text-[11px] text-icon">{n}</span>
                  </h4>
                  {n === 0 ? <p className="p-4 text-xs text-muted">{LL(TX.colNone)}</p> : (
                    <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [scrollbar-width:thin]">
                      {col.list.flatMap((c) => {
                        const shown = unfold.has(c.lead.id);
                        const flip = () => setUnfold((u) => { const x = new Set(u); if (x.has(c.lead.id)) x.delete(c.lead.id); else x.add(c.lead.id); return x; });
                        return [
                          card(c.lead),
                          ...(c.more.length
                            ? [
                                <li key={`m-${c.lead.id}`} className="-mt-1 shrink-0">
                                  <button type="button" onClick={flip} aria-expanded={shown} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold text-icon hover:bg-primary-tint">
                                    <ChevronDown size={13} className={`transition ${shown ? "rotate-180" : ""}`} />
                                    {shown ? LL(TX.hide) : fill(LL(TX.related), { n: c.more.length })}
                                  </button>
                                </li>,
                                ...(shown ? c.more.map((m) => card(m, true)) : []),
                              ]
                            : []),
                        ];
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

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
                  <h2 dir="auto" className="font-heading text-xl font-bold leading-snug sm:text-2xl">{ttl(i)}</h2>
                  {translated(i) && <p dir="auto" className="mt-1.5 flex items-start gap-1.5 text-xs text-muted"><Languages size={13} className="mt-0.5 shrink-0" />{LL(TX.original)}{colon(lang)} {i.title}</p>}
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
