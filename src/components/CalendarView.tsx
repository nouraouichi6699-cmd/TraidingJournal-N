import { useEffect, useMemo, useState, type ReactNode } from "react";
import StyledIcon from "./StyledIcon";
import { useIconGlass } from "../useIconGlass";
import { createPortal } from "react-dom";
import {
  Timer, ChevronDown, History, AlertTriangle, CheckCircle2, Zap, Target, Check, XCircle,
  Search, SlidersHorizontal, Bell, BellRing, Heart, Download, RefreshCw, X, CalendarDays, CalendarOff, Mic, ArrowUp, ArrowDown, Equal, Maximize2, Minimize2, LayoutGrid, Flame, Info, FileUp,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { econEventsByDay, mergeEconByDay, mt5CoverageRange, type StoredEconEvent } from "../lib/econEvents";

/** The events saved in the database (ForexFactory rows the site stored + the user's MT5 rows, MT5 winning on the days it
 *  covers -- the same rule as everywhere else), for last week to the week after next. Used when the live feed comes
 *  back empty, so the page and the top bar's count read the same events. */
async function loadSavedCalendar(): Promise<Ev[]> {
  const start = new Date(Date.now() - 10 * 864e5).toISOString(), end = new Date(Date.now() + 16 * 864e5).toISOString();
  const cols = "id,time,currency,title,impact,previous,forecast,actual";
  const [ff, mt5] = await Promise.all([
    supabase.from("econ_events").select(cols).gte("time", start).lte("time", end).order("time").limit(1000),
    supabase.from("econ_events_mt5").select(cols).gte("time", start).lte("time", end).order("time").limit(1000),
  ]);
  const ffRows = (ff.data ?? []) as StoredEconEvent[], mt5Rows = (mt5.data ?? []) as StoredEconEvent[];
  const merged = mergeEconByDay(econEventsByDay(mt5Rows), econEventsByDay(ffRows), mt5CoverageRange(mt5Rows));
  return [...merged.values()].flatMap((d) => d.events)
    .map((e) => ({ id: e.id, time: e.time, currency: e.currency, title: e.title, impact: e.impact as Impact, previous: e.previous ?? "", forecast: e.forecast ?? "", actual: e.actual ?? "" }))
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}
import { colon, type Key } from "../i18n";
import type { Lang, Trade } from "../types";
import { useEconEvents } from "../useEconEvents";
import { useSettings } from "../useSettings";
import { usePrivacy } from "../usePrivacy";
import { fmtMoney } from "../lib/money";
import { actualsFrom, eventKey, eventRecords, openTradesIn, type EventRecord } from "../lib/eventRecord";
import { marketMoverTag } from "../lib/marketMovers";
import { eventReaction, LOWER_BETTER, scenarioOf, type Move } from "../lib/eventReaction";
import { amIFeedbackAdmin } from "../lib/feedback";
import LeanImport from "./LeanImport";
import { learnerFrom, loadSnapshot, type LeanSnapshot } from "../lib/leanSnapshot";
import { learnAdaptive, leanFor, moverReport, summarize, type Call, type Learner, type SignalUse, type Tally } from "../lib/leanAccuracy";

type Past = { time: string; title: string; currency: string; actual: string | null; forecast: string | null };
/** Every currency's past high / medium releases with previous values, since `from` (two years back when there is no
 *  saved snapshot; otherwise just after the snapshot): what the accuracy replay needs. Paged (Supabase answers 1000
 *  rows at most), fetched once per visit. */
type PastFull = Past & { previous: string | null };
let allPastCache: Promise<PastFull[]> | null = null, allPastFrom = "";
function allPast(after?: string): Promise<PastFull[]> {
  const from = after ?? new Date(Date.now() - 730 * 864e5).toISOString();
  if (!allPastCache || allPastFrom !== from) {
    allPastFrom = from;
    const to = new Date().toISOString();
    const pageAll = async (table: string) => {
      const out: PastFull[] = [];
      for (let i = 0; i < 8000; i += 1000) {
        const { data, error } = await supabase.from(table).select("time,title,currency,actual,forecast,previous").in("impact", ["high", "medium"])
          [after ? "gt" : "gte"]("time", from).lte("time", to).order("time").range(i, i + 999);
        if (error || !data?.length) break;
        out.push(...(data as PastFull[]));
        if (data.length < 1000) break;
      }
      return out;
    };
    allPastCache = Promise.all([pageAll("econ_events_mt5"), pageAll("econ_events")]).then(([a, b]) => [...a, ...b]).catch(() => []);
  }
  return allPastCache;
}


/** A market mover's short name ("NFP", "CPI"...) on a ticket-shaped tag in its impact colour, so the big releases stand apart. */
function MoverTag({ tag, color, big = false }: { tag: string; color: string; big?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center font-black uppercase tracking-wider text-white ${big ? "h-7 ps-3 pe-4 text-sm" : "h-5 ps-2 pe-3 text-[10px]"}`}
      style={{ background: color, clipPath: "polygon(0 0, calc(100% - 7px) 0, 100% 50%, calc(100% - 7px) 100%, 0 100%, 5px 50%)" }}>
      {tag}
    </span>
  );
}
import HeartButton from "./HeartButton";
import DateInput from "./DateInput";
import { evKey, type Interests } from "../useInterests";
import fUS from "flag-icons/flags/1x1/us.svg?url";
import fEU from "flag-icons/flags/1x1/eu.svg?url";
import fGB from "flag-icons/flags/1x1/gb.svg?url";
import fJP from "flag-icons/flags/1x1/jp.svg?url";
import fAU from "flag-icons/flags/1x1/au.svg?url";
import fCA from "flag-icons/flags/1x1/ca.svg?url";
import fCH from "flag-icons/flags/1x1/ch.svg?url";
import fNZ from "flag-icons/flags/1x1/nz.svg?url";
import fCN from "flag-icons/flags/1x1/cn.svg?url";

type Impact = "high" | "medium" | "low" | "none" | "holiday";
interface Ev { id: string; time: string; currency: string; title: string; impact: Impact; previous: string; forecast: string; actual: string }
interface Prefs { tz: string; impacts: Impact[]; currencies: string[]; lead: number; alerts: string[] }

const FLAG: Record<string, string> = { USD: fUS, EUR: fEU, GBP: fGB, JPY: fJP, AUD: fAU, CAD: fCA, CHF: fCH, NZD: fNZ, CNY: fCN };
const MAJOR = ["AUD", "CAD", "CHF", "CNY", "EUR", "GBP", "JPY", "NZD", "USD"];
const REGIONS: Record<string, string[]> = {
  g20: "USD EUR GBP JPY CNY CAD AUD INR BRL MXN RUB ZAR KRW IDR TRY SAR ARS".split(" "),
  asia: "JPY CNY HKD SGD KRW INR IDR THB MYR TWD PHP AUD NZD".split(" "),
  me: "AED SAR ILS QAR KWD BHD OMR".split(" "),
  europe: "EUR GBP CHF SEK NOK DKK PLN CZK HUF RUB TRY".split(" "),
  americas: "USD CAD BRL MXN ARS CLP COP".split(" "),
  africa: "ZAR NGN EGP KES".split(" "),
};
const IMPACTS: Impact[] = ["high", "medium", "low", "none"];
const IMP_STYLE: Record<Impact, string> = {
  high: "bg-[color-mix(in_srgb,var(--impact-high)_15%,transparent)] text-[var(--impact-high)] border-[color-mix(in_srgb,var(--impact-high)_40%,transparent)]",
  medium: "bg-[color-mix(in_srgb,var(--impact-medium)_15%,transparent)] text-[var(--impact-medium)] border-[color-mix(in_srgb,var(--impact-medium)_40%,transparent)]",
  low: "bg-[color-mix(in_srgb,var(--impact-low)_15%,transparent)] text-[var(--impact-low)] border-[color-mix(in_srgb,var(--impact-low)_40%,transparent)]",
  none: "bg-primary-tint text-muted border-border",
  holiday: "bg-[#3b82f6]/15 text-[#3b82f6] border-[#3b82f6]/40",
};
const IMP_KEY = { high: "impHigh", medium: "impMedium", low: "impLow", none: "impNone", holiday: "calHoliday" } as const;
const PREF = "mizan-calendar";
const TZS = ["auto", ...Array.from({ length: 27 }, (_, i) => String(i - 12))];

const defPrefs = (): Prefs => ({ tz: "auto", impacts: ["high", "medium", "low", "none"], currencies: [...MAJOR], lead: 30, alerts: [] });
const loadPrefs = (): Prefs => {
  try {
    const p = JSON.parse(localStorage.getItem(PREF) ?? "{}");
    const d = defPrefs();
    return {
      tz: TZS.includes(p.tz) ? p.tz : d.tz,
      impacts: Array.isArray(p.impacts) ? p.impacts : d.impacts,
      currencies: Array.isArray(p.currencies) ? p.currencies : d.currencies,
      lead: Number.isFinite(p.lead) && p.lead > 0 ? p.lead : d.lead,
      alerts: Array.isArray(p.alerts) ? p.alerts : [],
    };
  } catch {
    return defPrefs();
  }
};

const pad = (n: number) => String(n).padStart(2, "0");
const offsetAt = (tz: string, iso: string) => (tz === "auto" ? -new Date(iso).getTimezoneOffset() / 60 : Number(tz));
const shifted = (iso: string, off: number) => new Date(+new Date(iso) + off * 3600e3);
const key = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (k: string, n: number) => key(new Date(Date.parse(k + "T00:00:00Z") + n * 864e5));
const fmtOff = (o: number) => `GMT${o < 0 ? "-" : "+"}${Math.floor(Math.abs(o))}${Math.abs(o) % 1 ? ":" + pad(Math.round((Math.abs(o) % 1) * 60)) : ""}`;

const num = (s: string) => {
  const m = s.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  if (!m) return NaN;
  const v = parseFloat(m[0]);
  const u = s.trim().slice(-1).toUpperCase();
  return u === "K" ? v * 1e3 : u === "M" ? v * 1e6 : u === "B" ? v * 1e9 : u === "T" ? v * 1e12 : v;
};
const actualTone = (e: Ev) => {
  const a = num(e.actual), f = num(e.forecast);
  if (!e.actual || isNaN(a) || isNaN(f)) return "text-text";
  if (a === f) return "text-muted";
  const better = LOWER_BETTER.test(e.title) ? a < f : a > f;
  return better ? "text-[var(--profit)]" : "text-[var(--loss)]";
};
const isSpeech = (t: string) => /speaks|speech|testifies|press conference|conference/i.test(t);

function Flag({ cur }: { cur: string }) {
  return FLAG[cur] ? (
    <img src={FLAG[cur]} alt="" className="h-5 w-5 rounded-full border border-border object-cover" />
  ) : (
    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border text-[8px] font-bold text-muted">{cur.slice(0, 2)}</span>
  );
}

type L3 = readonly [string, string, string];
const TX = {
  next: ["Next big event", "الخبر القوي القادم", "Prochaine annonce majeure"],
  noNext: ["No high-impact event ahead in your currencies.", "لا يوجد خبر قوي قادم بعملاتك.", "Aucune annonce majeure à venir dans vos devises."],
  rec: ["Your record", "سجلّك", "Votre historique"],
  fp: ["Forecast {f} · Previous {p}", "المتوقع {f} · السابق {p}", "Prévu {f} · Précédent {p}"],
  recNone: ["You never traded this release", "لم تتداول وقت هذا الخبر من قبل", "Jamais tradé sur cette annonce"],
  fa: ["Forecast → Actual", "المتوقع ← الفعلي", "Prévu → Réel"],
  lows: ["{n} low-impact events", "{n} أخبار ضعيفة التأثير", "{n} annonces à faible impact"],
  hide: ["Hide", "إخفاء", "Masquer"],
  react: ["Usual market reaction", "رد فعل السوق المعتاد", "Réaction habituelle du marché"],
  above: ["Actual above forecast", "الفعلي أعلى من المتوقع", "Réel au-dessus du prévu"],
  below: ["Actual below forecast", "الفعلي أقل من المتوقع", "Réel en dessous du prévu"],
  happened: ["What happened", "ما حدث", "Ce qui s'est passé"],
  yours: ["You trade it", "تتداوله", "Vous le tradez"],
  reactNote: ["Hypothetical analysis from the forecast and the release's history, not investment advice: markets can move the other way.", "تحليل افتراضي مبني على الأرقام المتوقعة وتاريخ الخبر، ليس نصيحة استثمارية: قد يتحرك السوق عكس ذلك.", "Analyse hypothétique fondée sur le prévu et l'historique de l'annonce, pas un conseil d'investissement : le marché peut aller dans l'autre sens."],
  likely: ["More likely · hypothetical", "الأرجح · تحليل افتراضي", "Plus probable · hypothétique"],
  unclear: ["Unclear", "غير واضح", "Incertain"],
  weak: ["Weak lean · hypothetical", "ميلان ضعيف · تحليل افتراضي", "Penchant faible · hypothétique"],
  pending: ["Pending", "منتظر", "En attente"],
  acc: ["How accurate is our lean", "دقّة توقعاتنا", "Précision de notre analyse"],
  accSub: ["{h} right out of {n} past releases", "صبنا {h} من {n} خبر سابق", "{h} justes sur {n} annonces passées"],
  accAll: ["Overall", "الإجمالي", "Global"],
  accStrong: ["Strong lean", "ميلان قوي", "Penchant fort"],
  accWeak: ["Weak lean", "ميلان ضعيف", "Penchant faible"],
  accBest: ["Where we are strong", "أين نحن أقوياء", "Nos points forts"],
  accWorst: ["Where we are weak", "أين نحن ضعفاء", "Nos points faibles"],
  accCur: ["By currency", "حسب العملة", "Par devise"],
  accMiss: ["Latest misses, and why", "آخر الأخطاء ولماذا", "Dernières erreurs, et pourquoi"],
  accNote5: ["Replayed on every saved release since {d} (MT5's economic calendar), plus the ones since: the lean is worked out with only what was known before each release, then checked against the surprise (actual better or worse than forecast). It scores the direction of the surprise, not the price move.", "أُعيد حسابها على كل الأخبار المحفوظة منذ {d} (التقويم الاقتصادي في MT5) و ما جاء بعدها: يُحسب الترجيح بما كان معروفاً قبل كل خبر فقط، ثم يُقارن بالمفاجأة (الفعلي أفضل أو أسوأ من المتوقع). تقيس جهة المفاجأة، لا حركة السعر.", "Rejoué sur toutes les annonces enregistrées depuis le {d} (calendrier économique de MT5) et les suivantes : le penchant est calculé avec ce qui était connu avant chaque annonce, puis comparé à la surprise (réel meilleur ou pire que prévu). Mesure le sens de la surprise, pas le mouvement du prix."],
  accNote: ["Replayed on two years of saved releases: the lean is worked out with only what was known before each release, then checked against the surprise (actual better or worse than forecast). It scores the direction of the surprise, not the price move.", "أُعيد حسابها على أحداث محفوظة لعامين: يُحسب الترجيح بما كان معروفاً قبل كل خبر فقط، ثم يُقارن بالمفاجأة (الفعلي أفضل أو أسوأ من المتوقع). تقيس جهة المفاجأة، لا حركة السعر.", "Rejoué sur deux ans d'annonces : le penchant est calculé avec ce qui était connu avant chaque annonce, puis comparé à la surprise (réel meilleur ou pire que prévu). Mesure le sens de la surprise, pas le mouvement du prix."],
  accNone: ["Not enough past releases with figures yet.", "لا توجد أخبار سابقة كافية بالأرقام بعد.", "Pas encore assez d'annonces passées avec chiffres."],
  missOk: ["{s} had been right {r}% of the time; this time it missed", "{s} كانت صحيحة {r}% من المرات، هذه المرة أخطأت", "{s} avait raison {r} % du temps ; cette fois non"],
  missFlip: ["{s} had been wrong {r}% of the time, so we read it backwards; this time it was right as is", "{s} كانت تخطئ {r}% من المرات فقلبناها، هذه المرة صدقت كما هي", "{s} se trompait {r} % du temps, on l'a inversé ; cette fois il avait raison"],
  sigF: ["The forecast-vs-previous signal", "إشارة المتوقع مقابل السابق", "Le signal prévu/précédent"],
  sigH: ["This release's history", "تاريخ هذا الخبر", "L'historique de l'annonce"],
  scopeEv: ["on this release", "على هذا الخبر", "sur cette annonce"],
  scopeAll: ["on all releases", "على كل الأخبار", "sur toutes les annonces"],
  useOk: ["right {r}% {scope} ({n})", "صحيحة {r}% {scope} ({n})", "juste {r} % {scope} ({n})"],
  useFlip: ["usually wrong ({r}% {scope}, {n}), so read backwards", "تخطئ عادة ({r}% {scope}، {n}) فقلبناها", "se trompe d'habitude ({r} % {scope}, {n}), donc inversé"],
  rLabel: ["Region", "المنطقة", "Région"],
  rAll: ["All", "الكل", "Tout"],
  rUs: ["USA", "أمريكا", "États-Unis"],
  rEu: ["Europe", "أوروبا", "Europe"],
  rAsia: ["Asia-Pacific", "آسيا والمحيط الهادئ", "Asie-Pacifique"],
  rCa: ["Canada", "كندا", "Canada"],
  showAll: ["Show all ({n})", "عرض الكل ({n})", "Tout afficher ({n})"],
  bigTitle: ["The big releases", "الأخبار الكبيرة", "Les grandes annonces"],
  bigNone: ["No call yet", "لم نرجّح بعد", "Pas encore de penchant"],
  bigReleases: ["{n} releases saved", "{n} مرات محفوظة", "{n} publications"],
  bigInLine: ["{n} exactly on forecast", "{n} مطابقة للمتوقع", "{n} pile au prévu"],
  bigNoData: ["{n} without figures", "{n} بلا أرقام", "{n} sans chiffres"],
  bigFew: ["Little data so far", "بيانات قليلة", "Peu de données"],
  bigDecision: ["Not scored: a decision, not a figure", "ما يتقيّمش: قرار، موش رقم", "Non noté : une décision, pas un chiffre"],
  vsUp: ["+{d} pts better than a coin flip", "أحسن من الصدفة بـ {d} نقطة", "+{d} pts de mieux qu'un pile ou face"],
  vsDown: ["{d} pts worse than a coin flip", "أسوأ من الصدفة بـ {d} نقطة", "{d} pts de moins qu'un pile ou face"],
  histTitle: ["Last releases", "آخر المرّات", "Dernières publications"],
  histDate: ["Date", "التاريخ", "Date"],
  histF: ["Forecast", "المتوقع", "Prévu"],
  histA: ["Actual", "الفعلي", "Réel"],
  histP: ["Previous", "السابق", "Précédent"],
  histLean: ["Our lean", "ترجيحنا", "Notre penchant"],
  histInLine: ["On forecast", "مطابق", "Pile au prévu"],
  histNone: ["No releases with figures saved yet.", "ما فماش مرّات محفوظة بالأرقام بعد.", "Aucune publication avec chiffres pour l'instant."],
  histOpen: ["Show its last releases", "ورّيني آخر المرّات", "Voir ses dernières publications"],
  bigFewTip: ["Fewer than 6 calls: this percentage can still move a lot", "أقل من 6 ترجيحات: النسبة هذي مازالت تنجم تتبدّل برشا", "Moins de 6 penchants : ce pourcentage peut encore beaucoup bouger"],
  vSum: ["Summary", "ملخّص", "Résumé"],
  expand: ["Full screen", "ملء الشاشة", "Plein écran"],
  shrink: ["Half screen", "نصف الشاشة", "Demi-écran"],
  imp: ["Import release history (admin)", "استيراد تاريخ الأخبار (admin)", "Importer l'historique (admin)"],
  accHits: ["{h} of {n} right", "صبنا {h} من {n}", "{h} justes sur {n}"],
  callHit: ["Our lean: {c} {d} · right", "ترجيحنا: {c} {d} · صحيح", "Notre penchant : {c} {d} · juste"],
  callMiss: ["Our lean: {c} {d} · wrong", "ترجيحنا: {c} {d} · خطأ", "Notre penchant : {c} {d} · faux"],
  atOnce: ["×{n}", "×{n}", "×{n}"],
  atOnceTip: ["{n} releases at the same minute: {c}", "{n} أخبار في نفس الدقيقة: {c}", "{n} annonces à la même minute : {c}"],
  bothHit: ["{p} moves on both", "{p} يتأثر بالخبرين", "{p} bouge sur les deux"],
  mixed: ["No reliable signal for this release yet", "لا توجد إشارة موثوقة لهذا الخبر بعد", "Pas encore de signal fiable pour cette annonce"],
  whyF: ["Forecast {d} than previous", "المتوقع {d} من السابق", "Prévu {d} que le précédent"],
  fBetter: ["better", "أفضل", "meilleur"],
  fWorse: ["worse", "أسوأ", "moins bon"],
  fHigher: ["higher", "أعلى", "plus haut"],
  fLower: ["lower", "أقل", "plus bas"],
  whyH: ["Better than forecast {b} of the last {n} times", "أفضل من المتوقع {b} من آخر {n} مرات", "Meilleur que prévu {b} des {n} dernières fois"],
  upcoming: ["Upcoming", "القادمة", "À venir"],
  released: ["Released", "صدرت", "Publiées"],
} satisfies Record<string, L3>;
const IMP_DOT: Record<Impact, string> = { high: "var(--impact-high)", medium: "var(--impact-medium)", low: "var(--impact-low)", none: "var(--muted)", holiday: "var(--muted)" };
/** The pairs made of two currencies releasing at once (base first, by market convention): USD + CAD -> USDCAD. */
const PAIR_ORDER = ["EUR", "GBP", "AUD", "NZD", "USD", "CAD", "CHF", "JPY"];
function crossPairs(curs: string[]): string[] {
  const c = curs.filter((x) => PAIR_ORDER.includes(x)).sort((a, b) => PAIR_ORDER.indexOf(a) - PAIR_ORDER.indexOf(b)), out: string[] = [];
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) out.push(c[i] + c[j]);
  return out;
}
// numbers get thousands separators (10,367), always in Latin digits like the rest of the page
/** Keeps a number with its sign and unit in reading order inside Arabic text. */
const iso = (s: string) => `\u2066${s}\u2069`;
const timesAr = (n: number) => (n === 1 ? "مرة واحدة" : n === 2 ? "مرتين" : n <= 10 ? `${n} مرات` : `${n} مرة`);
const recLine = (n: number, w: number, net: string): L3 => [
  `You traded it ${n === 1 ? "once" : n === 2 ? "twice" : `${n} times`} · win ${w}% · ${net}`,
  `تداولت وقته ${timesAr(n)} · ربح ${iso(`${w}%`)} · ${iso(net)}`,
  `Tradé ${n} fois · gain ${w} % · ${net}`,
];
const openLine = (n: number, c: string): L3 => [
  `${n} open trade${n === 1 ? "" : "s"} in ${c}`,
  `${n === 1 ? "صفقة مفتوحة واحدة" : n === 2 ? "صفقتان مفتوحتان" : n <= 10 ? `${n} صفقات مفتوحة` : `${n} صفقة مفتوحة`} بـ ${c}`,
  `${n} trade${n > 1 ? "s" : ""} ouvert${n > 1 ? "s" : ""} en ${c}`,
];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => { const x = v[k]; return typeof x === "number" ? x.toLocaleString("en-US") : String(x ?? ""); });

export default function CalendarView({ t, lang, interests, trades = [] }: { t: (k: Key) => string; lang: Lang; interests: Interests; trades?: Trade[] }) {
  const LL = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const { newsWindowMin } = useSettings();
  const { hidden } = usePrivacy();
  // amounts bidi-isolated so the minus stays in front inside Arabic text
  const money = (v: number) => `\u2066${hidden ? "••••" : fmtMoney(v, { sign: true })}\u2069`;
  const [lowOpen, setLowOpen] = useState<Set<string>>(() => new Set());
  const { glass } = useIconGlass();
  const ibtn = glass ? "icon-btn mz-no-glass" : "icon-btn border border-border"; // a coloured tile brings its own surface
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [err, setErr] = useState(false);
  const [saved, setSaved] = useState(false); // showing the saved events (live feed empty)
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [draft, setDraft] = useState<Prefs>(prefs);
  const [panel, setPanel] = useState(false);
  const [tab, setTab] = useState<"cal" | "hol">("cal");
  const [accOpen, setAccOpen] = useState(false); // the accuracy panel, over the page
  // the admin's history import (inside the accuracy panel); asked once, when the panel first opens
  const [admin, setAdmin] = useState(false), [impOpen, setImpOpen] = useState(false), [askedAdmin, setAskedAdmin] = useState(false);
  useEffect(() => { if (accOpen && !askedAdmin) { setAskedAdmin(true); void amIFeedbackAdmin().then(setAdmin); } }, [accOpen, askedAdmin]);
  const [q, setQ] = useState("");
  const [quick, setQuick] = useState<"yesterday" | "today" | "tomorrow" | "week" | "next" | "custom">("week");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pickDate, setPickDate] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const save = (p: Prefs) => {
    setPrefs(p);
    try { localStorage.setItem(PREF, JSON.stringify(p)); } catch {}
  };
  const say = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((c) => (c === m ? null : c)), 3500);
  };

  const load = async () => {
    setBusy(true);
    setErr(false);
    const { data, error } = await supabase.functions.invoke("news", { body: { type: "calendar" } });
    const live = !error && Array.isArray(data?.events) ? (data.events as Ev[]) : [];
    // The live feed failed or came back empty: show the events saved in the database instead.
    const fallback = live.length ? null : await loadSavedCalendar().catch(() => [] as Ev[]);
    setBusy(false);
    setSaved(!!fallback?.length);
    if (fallback?.length) return setEvents(fallback);
    if (error || !Array.isArray(data?.events)) return setErr(true);
    setEvents(live);
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const tzOff = prefs.tz === "auto" ? -new Date().getTimezoneOffset() / 60 : Number(prefs.tz);
  const clock = shifted(new Date(now).toISOString(), tzOff);
  const todayKey = key(clock);

  const [rs, re] = useMemo<[string, string]>(() => {
    const dow = (clock.getUTCDay() + 6) % 7;
    const mon = addDays(todayKey, -dow);
    switch (quick) {
      case "yesterday": return [addDays(todayKey, -1), addDays(todayKey, -1)];
      case "today": return [todayKey, todayKey];
      case "tomorrow": return [addDays(todayKey, 1), addDays(todayKey, 1)];
      case "week": return [mon, addDays(mon, 6)];
      case "next": return [addDays(mon, 7), addDays(mon, 13)];
      default: return [from || "0000-00-00", to || from || "9999-99-99"];
    }
  }, [quick, todayKey, from, to]);

  // Your record on each event: every past release in the saved calendar since your first trade.
  const firstDay = useMemo(() => trades.reduce<string | null>((m, x) => (x.entryTime && (!m || x.entryTime < m) ? x.entryTime : m), null)?.slice(0, 10) ?? null, [trades]);
  const { allEventsByDay } = useEconEvents(firstDay, firstDay ? todayKey : null);
  const records = useMemo(() => eventRecords(trades, [...allEventsByDay.values()].flatMap((d) => d.events), newsWindowMin), [trades, allEventsByDay, newsWindowMin]);
  const traded = useMemo(() => [...new Set(trades.map((x) => x.symbol))], [trades]);
  // our lean, replayed on past releases: scored per release (the row's check / cross) and in the accuracy card
  // The saved 5-year snapshot (the admin's import) when there is one, plus the releases saved since; otherwise two
  // years of saved releases. Loaded a moment after the page so the calendar itself shows at once.
  const [pastAll, setPastAll] = useState<PastFull[]>([]);
  const [snap, setSnap] = useState<LeanSnapshot | null>(null);
  useEffect(() => {
    let live = true;
    const id = window.setTimeout(() => void loadSnapshot().then((s) => allPast(s?.to ?? undefined).then((r) => { if (live) { setSnap(s); setPastAll(r); } })), 700);
    return () => { live = false; window.clearTimeout(id); };
  }, []);
  const learner = useMemo(() => {
    if (!snap?.to) return learnAdaptive(pastAll, num);
    const to = snap.to;
    return learnAdaptive(pastAll.filter((r) => r.time > to), num, learnerFrom(snap));
  }, [pastAll, snap]);
  const calls = learner.calls;
  const callOf = useMemo(() => { const m = new Map<string, Call>(); for (const c of calls) m.set(`${c.key}|${c.day}`, c); return m; }, [calls]);
  const recOf = (e: Ev): EventRecord | undefined => records.get(eventKey(e.currency, e.title));
  // The weekly feed carries no actuals: take them from the saved events (MT5) when they are there.
  const savedActual = useMemo(() => actualsFrom([...allEventsByDay.values()].flatMap((d) => d.events)), [allEventsByDay]);
  const filled = useMemo(() => events?.map((e) => (e.actual ? e : { ...e, actual: savedActual(e) })) ?? null, [events, savedActual]);
  // The next high-impact release in your currencies, for the countdown card.
  const nextBig = useMemo(() => (events ?? []).find((e) => e.impact === "high" && prefs.currencies.includes(e.currency) && Date.parse(e.time) > now) ?? null, [events, prefs.currencies, now]);

  const currenciesInData = useMemo(() => Array.from(new Set((events ?? []).map((e) => e.currency))).sort(), [events]);
  const others = currenciesInData.filter((c) => !MAJOR.includes(c));

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (filled ?? [])
      .filter((e) => {
        const k = key(shifted(e.time, offsetAt(prefs.tz, e.time)));
        if (k < rs || k > re) return false;
        if (tab === "hol") return e.impact === "holiday" && prefs.currencies.includes(e.currency);
        if (e.impact === "holiday") return prefs.impacts.includes("none") && prefs.currencies.includes(e.currency);
        return prefs.impacts.includes(e.impact) && prefs.currencies.includes(e.currency);
      })
      .filter((e) => !n || `${e.title} ${e.currency} ${e.impact}`.toLowerCase().includes(n));
  }, [filled, prefs, rs, re, q, tab]);

  const groups = useMemo(() => {
    const m = new Map<string, Ev[]>();
    for (const e of rows) {
      const k = key(shifted(e.time, offsetAt(prefs.tz, e.time)));
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [rows, prefs.tz]);
  // The list in two parts: what is still to come (soonest first) and what is out (most recent first).
  const sections = useMemo(() => {
    const byDay = (list: Ev[], desc: boolean) => {
      const m = new Map<string, Ev[]>();
      for (const e of list) { const k = key(shifted(e.time, offsetAt(prefs.tz, e.time))); m.set(k, [...(m.get(k) ?? []), e]); }
      const days = [...m.entries()].sort(([a], [b]) => (desc ? b.localeCompare(a) : a.localeCompare(b)));
      return desc ? days.map(([k, l]) => [k, [...l].reverse()] as [string, Ev[]]) : days;
    };
    const up = rows.filter((e) => Date.parse(e.time) > now), out = rows.filter((e) => Date.parse(e.time) <= now);
    return [
      { id: "up" as const, count: up.length, groups: byDay(up, false) },
      { id: "out" as const, count: out.length, groups: byDay(out, true) },
    ];
  }, [rows, prefs.tz, now]);

  const dayLabel = (k: string) =>
    new Intl.DateTimeFormat(lang, { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(k + "T00:00:00Z"));
  const dateCell = (e: Ev) => {
    const d = shifted(e.time, offsetAt(prefs.tz, e.time));
    const day = new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : lang, { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
    return `${day}${lang === "ar" ? "،" : ","} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  };
  const left = (e: Ev) => {
    const diff = +new Date(e.time) - now;
    if (diff > 0) {
      const m = Math.floor(diff / 60e3), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
      const [ud, uh, um] = lang === "ar" ? ["ي", "س", "د"] : lang === "fr" ? [" j", " h", " min"] : ["d", "h", "min"];
      return d > 0 ? `${d}${ud} ${h}${uh}` : h > 0 ? `${h}${uh} ${m % 60}${um}` : `${Math.max(1, m)}${um}`;
    }
    return null;
  };

  const toggleFollow = (e: Ev) => {
    const was = interests.has(evKey(e));
    interests.toggle(evKey(e));
    say(was ? t("calAlertOff") : `${t("follow")}: ${e.currency} · ${e.title}`);
  };

  const exportFile = (kind: "csv" | "xml") => {
    const head = ["time_utc", "currency", "event", "impact", "previous", "forecast", "actual"];
    const lines = rows.map((e) => [e.time, e.currency, e.title, e.impact, e.previous, e.forecast, e.actual]);
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const body =
      kind === "csv"
        ? "﻿" + [head, ...lines].map((r) => r.map(esc).join(",")).join("\n")
        : `<?xml version="1.0" encoding="UTF-8"?>\n<events>\n${lines.map((r) => `  <event>${head.map((h, i) => `<${h}>${x(r[i])}</${h}>`).join("")}</event>`).join("\n")}\n</events>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: kind === "csv" ? "text/csv;charset=utf-8" : "application/xml" }));
    a.download = `mizan-calendar.${kind}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const openPanel = () => { setDraft({ ...prefs, lead: interests.lead }); setPanel(true); };
  const flip = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const pill = (on: boolean) =>
    `rounded-lg border px-3 py-1.5 text-sm font-medium ${on ? "border-icon bg-primary-tint text-icon" : "border-border text-muted hover:text-text"}`;
  const quickBtns: [typeof quick, Key][] = [["yesterday", "calYesterday"], ["today", "calToday"], ["tomorrow", "calTomorrow"], ["week", "calThisWeek"], ["next", "calNextWeek"]];
  const grid = "md:grid md:grid-cols-[120px_84px_76px_minmax(0,1fr)_68px_150px_96px_36px] md:items-center md:gap-3";

  return (
    <section className="mx-auto flex max-w-6xl flex-col gap-4">
      {/* Time zone + live clock */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-xl font-bold">{t("calTitle")}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="tnum text-muted">{t("calCurrentTime")}{colon(lang)} <b className="text-text">{pad(clock.getUTCHours())}:{pad(clock.getUTCMinutes())}:{pad(clock.getUTCSeconds())}</b> ({fmtOff(tzOff)})</span>
          <select className="field !min-h-0 !w-auto !py-1" aria-label={t("calTz")} value={prefs.tz} onChange={(e) => save({ ...prefs, tz: e.target.value })}>
            {TZS.map((z) => <option key={z} value={z}>{z === "auto" ? t("calAuto") : fmtOff(Number(z))}</option>)}
          </select>
          <button type="button" onClick={load} disabled={busy} aria-label={t("refresh")} title={t("refresh")} className={ibtn}>
            <StyledIcon icon={RefreshCw} size={30} color="#06b6d4" plain={{ size: 16, className: `text-icon ${busy ? "animate-spin" : ""}` }} className={busy ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Search + quick ranges */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-icon" />
          <input className="field !ps-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("calSearch")} aria-label={t("calSearch")} />
        </div>
        {quickBtns.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={quick === k} className={pill(quick === k)} onClick={() => { setQuick(k); setPickDate(false); }}>{t(label)}</button>
        ))}
        <div className="relative">
          <button type="button" aria-label={t("calRange")} title={t("calRange")} aria-pressed={quick === "custom"} className={`${pill(quick === "custom")} flex items-center gap-1.5`} onClick={() => setPickDate(!pickDate)}>
            <CalendarDays size={16} />
          </button>
          {pickDate && (
            <div className="absolute end-0 z-30 mt-2 flex w-64 flex-col gap-2 rounded-xl border border-border bg-surface p-3 shadow-xl">
              <label className="flex flex-col gap-1 text-xs text-muted">{t("calFrom")}<DateInput value={from} onChange={(v) => { setFrom(v); setQuick("custom"); }} calendarLabel={t("calRange")} /></label>
              <label className="flex flex-col gap-1 text-xs text-muted">{t("calTo")}<DateInput value={to} min={from} onChange={(v) => { setTo(v); setQuick("custom"); }} calendarLabel={t("calRange")} /></label>
              <button type="button" className={pill(false)} onClick={() => setPickDate(false)}>OK</button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs + filters */}
      <div className="flex items-center justify-between gap-2 border-b border-border">
        <div className="flex gap-1" role="tablist">
          {([["cal", "tabCal"], ["hol", "tabHolidays"]] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === k ? "border-icon text-icon" : "border-transparent text-muted hover:text-text"}`}>{t(label)}</button>
          ))}
          {/* the accuracy panel opens over the page, so the calendar keeps its space */}
          <button type="button" onClick={() => setAccOpen(true)} aria-haspopup="dialog"
            className="ms-1 inline-flex items-center gap-1.5 self-center rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted transition hover:bg-primary-tint hover:text-text">
            <Target size={13} />{LL(TX.acc)}
            {calls.length > 0 && <b className="tnum" style={{ color: pctColor(summarize(calls).all) }}>{pct(summarize(calls).all)}%</b>}
          </button>
        </div>
        <div className="relative">
          <button type="button" onClick={() => (panel ? setPanel(false) : openPanel())} aria-expanded={panel} aria-label={t("calFilters")} title={t("calFilters")} className={ibtn}>
            <StyledIcon icon={SlidersHorizontal} size={30} color="#8b5cf6" plain={{ size: 16, className: "text-icon" }} />
          </button>
          {panel && (
            <div className="news-panel absolute end-0 z-30 mt-2 flex max-h-[80vh] w-[min(92vw,420px)] flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-surface p-4 shadow-2xl">
              <div className="flex items-center gap-2 text-sm">
                <BellRing size={16} className="text-icon" />
                <span className="flex-1">{t("calNotify")}</span>
                <input type="number" min={1} max={999} className="field !min-h-0 !w-16 !py-1" value={draft.lead} onChange={(e) => setDraft({ ...draft, lead: Math.max(1, Number(e.target.value) || 1) })} />
                <span className="text-muted">{t("calLead")}</span>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted">{t("colImpact")}</p>
                <div className="flex flex-wrap gap-2">
                  {IMPACTS.map((i) => (
                    <label key={i} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${IMP_STYLE[i]}`}>
                      <input type="checkbox" className="accent-[var(--icon)]" checked={draft.impacts.includes(i)} onChange={() => setDraft({ ...draft, impacts: flip(draft.impacts, i) })} />
                      {t(IMP_KEY[i])}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted">{t("calRegions")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(["g20", "asia", "me", "europe", "americas", "africa"] as const).map((r) => (
                    <button key={r} type="button" className={pill(false)} onClick={() => setDraft({ ...draft, currencies: REGIONS[r].filter((c) => currenciesInData.includes(c) || MAJOR.includes(c)) })}>{t(`reg_${r}` as Key)}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center gap-3 text-xs">
                  <span className="flex-1 font-semibold text-muted">{t("colCur")}</span>
                  <button type="button" className="text-icon hover:underline" onClick={() => setDraft({ ...draft, currencies: [] })}>{t("calNone")}</button>
                  <button type="button" className="text-icon hover:underline" onClick={() => setDraft({ ...draft, currencies: Array.from(new Set([...MAJOR, ...currenciesInData])) })}>{t("catAll")}</button>
                  <button type="button" className="text-icon hover:underline" onClick={() => setDraft({ ...draft, impacts: defPrefs().impacts, currencies: defPrefs().currencies })}>{t("calReset")}</button>
                </div>
                <p className="mb-1 text-xs text-muted">{t("calMajor")}</p>
                <div className="mb-2 grid grid-cols-3 gap-1.5">
                  {MAJOR.map((c) => (
                    <label key={c} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm">
                      <input type="checkbox" className="accent-[var(--icon)]" checked={draft.currencies.includes(c)} onChange={() => setDraft({ ...draft, currencies: flip(draft.currencies, c) })} />
                      <Flag cur={c} />{c}
                    </label>
                  ))}
                </div>
                {others.length > 0 && (
                  <>
                    <p className="mb-1 text-xs text-muted">{t("calOther")}</p>
                    <div className="grid max-h-32 grid-cols-4 gap-1.5 overflow-y-auto">
                      {others.map((c) => (
                        <label key={c} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs">
                          <input type="checkbox" className="accent-[var(--icon)]" checked={draft.currencies.includes(c)} onChange={() => setDraft({ ...draft, currencies: flip(draft.currencies, c) })} />{c}
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
                <Download size={15} className="text-icon" />
                <span className="text-muted">{t("calExport")}:</span>
                <button type="button" className="font-semibold text-icon hover:underline" onClick={() => exportFile("csv")}>CSV</button>
                <span aria-hidden>|</span>
                <button type="button" className="font-semibold text-icon hover:underline" onClick={() => exportFile("xml")}>XML</button>
                <span className="ms-auto flex gap-2">
                  <button type="button" className={pill(false)} onClick={() => setPanel(false)}>{t("calCancel")}</button>
                  <button type="button" className="rounded-lg bg-primary px-4 py-1.5 text-sm font-semibold text-on-primary" onClick={() => { save({ ...prefs, ...draft, tz: prefs.tz, alerts: prefs.alerts }); interests.setLead(draft.lead); setPanel(false); }}>{t("calApply")}</button>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {err && <p role="alert" className="rounded-xl border border-loss/40 p-4 text-sm text-loss">{t("calError")}</p>}
      {saved && (
        <p className="rounded-xl border border-border px-4 py-2 text-xs text-muted">
          {{ en: "The live calendar feed is not answering right now: showing the events saved earlier.", ar: "مصدر التقويم المباشر لا يستجيب الآن: نعرض الأحداث المحفوظة سابقاً.", fr: "Le flux du calendrier ne répond pas pour l'instant : affichage des événements enregistrés." }[lang]}
        </p>
      )}
      {!err && !events && (
        <div className="flex flex-col gap-2" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((k) => <div key={k} className="news-skel h-12 rounded-xl" />)}</div>
      )}

      {events && tab === "cal" && (
        <NextBigCard e={nextBig} now={now} traded={traded} learner={learner} rec={nextBig ? recOf(nextBig) : undefined} openN={nextBig ? openTradesIn(trades, nextBig.currency) : 0} money={money} LL={LL} dateCell={dateCell} />
      )}

      {accOpen && createPortal(<AccuracyPanel LL={LL} onClose={() => setAccOpen(false)} title={LL(TX.acc)} dir={lang === "ar" ? "rtl" : "ltr"}
        tools={admin ? <button type="button" onClick={() => setImpOpen((o) => !o)} aria-pressed={impOpen} aria-label={LL(TX.imp)} title={LL(TX.imp)} className="icon-btn !h-8 !w-8"><FileUp size={15} /></button> : null}>
        {impOpen && <LeanImport lang={lang} num={num} onClose={() => setImpOpen(false)} onSaved={() => void loadSnapshot().then((s) => s && allPast(s.to ?? undefined).then((r) => { setSnap(s); setPastAll(r); }))} />}
        <AccuracyCard calls={calls} learner={learner} LL={LL} since={snap?.from?.slice(0, 10) ?? null} /></AccuracyPanel>, document.body)}

      {events && (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <div className={`hidden border-b border-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted ${grid}`} style={{ background: "color-mix(in srgb, var(--text) 4%, var(--surface))" }}>
            <span>{t("colDate")}</span><span>{t("colLeft")}</span><span>{t("colCur")}</span><span>{t("colEvent")}</span>
            <span className="text-end">{t("colPrev")}</span><span className="text-end">{LL(TX.fa)}</span><span className="text-end">{LL(TX.rec)}</span>
            <Heart size={15} className="justify-self-center text-icon" aria-label={t("follow")} />
          </div>

          {groups.length === 0 && (
            <div className="flex flex-col items-center gap-3 px-4 py-14 text-center text-muted">
              <CalendarOff size={44} className="text-icon opacity-60" strokeWidth={1.4} />
              <p>{t("calEmpty")}</p>
            </div>
          )}

          {sections.map((sec) => sec.groups.length > 0 && (
            <div key={sec.id}>
              {/* section header: upcoming / released */}
              <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider" style={{ background: "color-mix(in srgb, var(--text) 6%, var(--surface))" }}>
                {sec.id === "up" ? <Timer size={14} className="text-[var(--impact-high)]" /> : <CheckCircle2 size={14} className="text-muted" />}
                <span className={sec.id === "up" ? "text-text" : "text-muted"}>{LL(sec.id === "up" ? TX.upcoming : TX.released)}</span>
                <span className="tnum rounded-full bg-bg/60 px-2 py-0.5 text-[10px] text-muted">{sec.count}</span>
              </div>
          {sec.groups.map(([k, list]) => (
            <div key={k}>
              <div className="sticky top-0 z-10 border-y border-border bg-bg px-4 py-1.5 text-sm font-bold text-text backdrop-blur">{dayLabel(k)}</div>
              {(() => {
                const isLow = (e: Ev) => e.impact === "low" && !marketMoverTag(e.title, e.currency); // a mover is never folded away
                const lows = list.filter(isLow), folded = lows.length > 1 && !lowOpen.has(`${sec.id}:${k}`);
                const shown = folded ? list.filter((e) => !isLow(e)) : list;
                // releases landing at the same minute: a badge on each, naming the currencies and the pairs hit by both
                const slots = new Map<string, Ev[]>();
                for (const x of list) { const m = x.time.slice(0, 16); slots.set(m, [...(slots.get(m) ?? []), x]); }
                const fk = `${sec.id}:${k}`, flip = () => setLowOpen((s) => { const n = new Set(s); if (n.has(fk)) n.delete(fk); else n.add(fk); return n; });
                return <>
              {shown.map((e) => {
                const l = left(e);
                const mins = (now - +new Date(e.time)) / 60e3;
                const on = interests.has(evKey(e));
                const open = openId === e.id;
                const mover = marketMoverTag(e.title, e.currency);
                return (
                  <div key={e.id} className="border-b border-border last:border-0">
                    <div role="row" tabIndex={0} onClick={() => setOpenId(open ? null : e.id)} onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), setOpenId(open ? null : e.id))}
                      className={`flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm transition-colors hover:bg-primary-tint ${grid}`}>
                      <span className="flex flex-col gap-0.5">
                        <span className="tnum text-muted">{dateCell(e)}</span>
                        {(() => {
                          const same = slots.get(e.time.slice(0, 16)) ?? [];
                          if (same.length < 2) return null;
                          const curs = [...new Set(same.map((x) => x.currency))];
                          const pairs = crossPairs(curs);
                          const tip = fill(LL(TX.atOnceTip), { n: same.length, c: curs.join(" + ") }) + (pairs.length ? ` · ${fill(LL(TX.bothHit), { p: pairs.join(", ") })}` : "");
                          return (
                            <span title={tip} className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
                              style={{ borderColor: "color-mix(in srgb, var(--impact-medium) 50%, transparent)", color: "var(--impact-medium)" }}>
                              <Zap size={10} />{fill(LL(TX.atOnce), { n: same.length })}{pairs.length ? ` · ${pairs[0]}` : ""}
                            </span>
                          );
                        })()}
                      </span>
                      <span className="tnum text-xs font-semibold">
                        {l ?? (mins < 30 && e.impact !== "holiday"
                          ? <span className="flex items-center gap-1.5 text-[var(--loss)]"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--loss)]" />{t("calLive")}</span>
                          : <span className="text-muted">{t("calReleased")}</span>)}
                      </span>
                      <span className="flex items-center gap-2 font-semibold"><Flag cur={e.currency} />{e.currency}</span>
                      <span dir="auto" className="flex min-w-0 flex-1 basis-full items-center gap-2 font-medium md:basis-auto">
                        {/* market movers: a diamond instead of the dot, and their short name on a tag */}
                        <span title={t(IMP_KEY[e.impact])} aria-label={t(IMP_KEY[e.impact])} className={`shrink-0 ${mover ? "h-3 w-3 rotate-45 rounded-[2px]" : `rounded-full ${e.impact === "high" ? "h-3 w-3" : "h-2.5 w-2.5"}`}`}
                          style={{ background: IMP_DOT[e.impact], boxShadow: e.impact === "high" || mover ? `0 0 8px ${IMP_DOT[e.impact]}` : undefined }} />
                        {mover && <MoverTag tag={mover} color={IMP_DOT[e.impact]} />}
                        <span className={`min-w-0 break-words ${e.impact === "high" || mover ? "font-bold" : ""}`}>{e.title}</span>{isSpeech(e.title) && <Mic size={13} className="shrink-0 text-icon" aria-hidden />}
                      </span>
                      <span className="tnum text-muted md:text-end"><span className="md:hidden">{t("colPrev")}{colon(lang)} </span><bdi dir="ltr">{e.previous || "—"}</bdi></span>
                      <span className="tnum md:text-end">
                        <span className="text-muted md:hidden">{LL(TX.fa)}{colon(lang)} </span>
                        <bdi dir="ltr" className="text-muted">{e.forecast || "—"}</bdi>
                        <span className="mx-1 text-muted" aria-hidden>{lang === "ar" ? "←" : "→"}</span>
                        {e.actual ? <bdi dir="ltr" className={`font-bold ${actualTone(e)}`}>{e.actual}</bdi> : Date.parse(e.time) > now ? <span className="text-[11px] font-semibold text-muted">{LL(TX.pending)}</span> : <span className="text-muted">—</span>}
                        {e.actual && actualTone(e).includes("profit") && <span className="ms-1 text-[var(--profit)]">▲</span>}
                        {e.actual && actualTone(e).includes("loss") && <span className="ms-1 text-[var(--loss)]">▼</span>}
                        {(() => {
                          const c = e.actual ? callOf.get(`${eventKey(e.currency, e.title)}|${e.time.slice(0, 10)}`) : undefined;
                          if (!c) return null;
                          const tip = fill(LL(c.hit ? TX.callHit : TX.callMiss), { c: c.currency, d: c.dir === "up" ? "▲" : "▼" });
                          return <span title={tip} aria-label={tip} className="ms-1.5 inline-flex align-middle">{c.hit ? <Check size={13} strokeWidth={3} className="text-[var(--profit)]" /> : <XCircle size={13} className="text-[var(--loss)]" />}</span>;
                        })()}
                      </span>
                      <span className="tnum text-xs md:text-end">
                        {(() => { const r = recOf(e); return r
                          ? <span className="font-semibold" title={LL(recLine(r.trades, Math.round(r.winRate), money(r.net)))}>{r.trades} · <span style={{ color: r.net >= 0 ? "var(--profit)" : "var(--loss)" }}>{money(r.net)}</span></span>
                          : <span className="text-muted">—</span>; })()}
                      </span>
                      <HeartButton on={on} label={on ? t("unfollow") : t("follow")} onClick={() => toggleFollow(e)} className="ms-auto justify-self-center md:ms-0" />
                    </div>
                    {open && (
                      <div className="news-overlay grid gap-3 bg-bg/60 px-4 py-4 text-sm sm:grid-cols-3">
                        <div><p className="text-xs text-muted">{t("colDate")}</p><p className="tnum font-semibold">{dateCell(e)} ({fmtOff(offsetAt(prefs.tz, e.time))})</p></div>
                        <div>
                          <p className="text-xs text-muted">{t("colForecast")} / {t("colPrev")}</p>
                          <p className="tnum flex items-center gap-2 font-semibold">
                            {e.forecast || "—"} / {e.previous || "—"}
                            {(() => {
                              const f = num(e.forecast), p = num(e.previous);
                              if (isNaN(f) || isNaN(p)) return null;
                              return f > p ? <ArrowUp size={15} className="text-[var(--profit)]" strokeWidth={3} /> : f < p ? <ArrowDown size={15} className="text-[var(--loss)]" strokeWidth={3} /> : <Equal size={15} className="text-[#3b82f6]" strokeWidth={3} />;
                            })()}
                          </p>
                        </div>
                        <div><p className="text-xs text-muted">{t("calAlerts")}</p><p className="font-semibold">{on ? `${interests.lead} min` : "—"}</p></div>
                        <Reaction e={e} traded={traded} learner={learner} LL={LL} />
                      </div>
                    )}
                  </div>
                );
              })}
              {lows.length > 1 && (
                <button type="button" onClick={flip} aria-expanded={!folded} className="flex w-full items-center gap-2 px-4 py-2 text-xs font-semibold text-muted transition hover:bg-primary-tint">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: IMP_DOT.low }} />
                  {folded ? fill(LL(TX.lows), { n: lows.length }) : LL(TX.hide)}
                  <ChevronDown size={14} className={`transition-transform ${folded ? "" : "rotate-180"}`} />
                </button>
              )}
                </>;
              })()}
            </div>
          ))}
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">{t("calNote")}</p>

      {toast && createPortal(
        <div role="status" className="news-panel fixed bottom-6 end-6 z-50 flex items-center gap-3 rounded-xl border border-icon bg-surface px-4 py-3 text-sm shadow-2xl">
          <BellRing size={16} className="text-icon" />{toast}
          <button type="button" aria-label="close" onClick={() => setToast(null)}><X size={14} className="text-muted" /></button>
        </div>,
        document.body,
      )}
    </section>
  );
}

const arrowOf = (d: "up" | "down") => (d === "up" ? "▲" : "▼");
/** One signal the learning lean used, in words: what it says, how often it was right, and whether we read it backwards.
 *  `oil`: the lean is about stock, so the arrow shown for USOIL is the other way. */
function useLine(u: SignalUse, label: string, oil: boolean, LL: (x: L3) => string) {
  const shown = oil ? (u.used === "up" ? "down" : "up") : u.used;
  const what = u.sig === "forecast"
    ? fill(LL(TX.whyF), { d: LL(oil ? (u.raw === "up" ? TX.fHigher : TX.fLower) : u.raw === "up" ? TX.fBetter : TX.fWorse) })
    : LL(TX.sigH);
  const scope = LL(u.scope === "event" ? TX.scopeEv : TX.scopeAll), r = Math.round(u.rate * 100);
  return <>{what} · {fill(LL(u.flipped ? TX.useFlip : TX.useOk), { r: u.flipped ? 100 - r : r, n: u.n, scope })} <b style={{ color: shown === "up" ? "var(--profit)" : "var(--loss)" }}>{label} {arrowOf(shown)}</b></>;
}

/** The usual reaction in two scenarios (actual above / below the forecast); once the figure is out, the scenario that
 *  happened is lit and the other dimmed. The trader's own pairs come first, starred. */
function Reaction({ e, traded, learner, LL, compact = false }: { e: Ev; traded: string[]; learner: Learner; LL: (x: L3) => string; compact?: boolean }) {
  const r = eventReaction(e.currency, e.title, traded, compact ? 4 : 6);
  const hit = scenarioOf(e.actual, e.forecast, num);
  // the learning lean: what every earlier release taught each signal
  const lean = useMemo(() => leanFor(learner, e, num), [learner, e]);
  // before the release: the scenario where the currency goes the more likely way
  // oil releases have no currency move: the lean reads as "more stock than before" (up) = oil down = the "above" side
  const oil = !r.currencyAbove && r.above[0]?.symbol === "USOIL";
  const favored = hit == null && lean.dir ? (r.currencyAbove ? (lean.dir === r.currencyAbove ? "above" : "below") : oil ? (lean.dir === "up" ? "above" : "below") : null) : null;
  if (!r.above.length) return null; // after the hooks
  const chip = (m: Move) => (
    <span key={m.symbol} title={m.mine ? LL(TX.yours) : undefined}
      className={`tnum inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold ${m.mine ? "border-[color-mix(in_srgb,var(--text)_35%,transparent)]" : "border-border"}`}>
      {m.mine && <span aria-hidden className="text-[10px] text-muted">★</span>}
      {m.symbol}
      <span style={{ color: m.dir === "up" ? "var(--profit)" : "var(--loss)" }}>{m.dir === "up" ? "▲" : "▼"}</span>
    </span>
  );
  // the verdict: what happened (after the release), the more likely side (before), or "unclear"
  const side = hit ?? favored;
  const curDir = (sd: "above" | "below") => (r.currencyAbove ? (sd === "above" ? r.currencyAbove : r.currencyAbove === "up" ? "down" : "up") : null);
  const vDir = side ? curDir(side) ?? (oil ? (side === "above" ? r.above : r.below)[0].dir : null) : null;
  const vLabel = r.currencyAbove ? e.currency : oil ? "USOIL" : "";
  const tone = vDir === "up" ? "var(--profit)" : vDir === "down" ? "var(--loss)" : "var(--muted)";
  const bigChip = (m: Move) => (
    <span key={m.symbol} title={m.mine ? LL(TX.yours) : undefined} className="tnum inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg/40 px-3 py-1.5 text-sm font-bold">
      {m.mine && <span aria-hidden className="text-xs text-muted">★</span>}{m.symbol}
      <span style={{ color: m.dir === "up" ? "var(--profit)" : "var(--loss)" }}>{m.dir === "up" ? "▲" : "▼"}</span>
    </span>
  );
  const row = (sd: "above" | "below") => {
    const cur = curDir(sd);
    return (
      <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${side === sd ? "" : "opacity-70"}`}>
        <span className="text-muted">{LL(sd === "above" ? TX.above : TX.below)}</span>
        {cur && <b className="tnum" style={{ color: cur === "up" ? "var(--profit)" : "var(--loss)" }}>{e.currency} {cur === "up" ? "▲" : "▼"}</b>}
        <span className="text-muted">·</span>
        {(sd === "above" ? r.above : r.below).map(chip)}
      </div>
    );
  };
  return (
    <div className={compact ? "" : "sm:col-span-3"}>
      {!compact && <p className="mb-2 text-xs text-muted">{LL(TX.react)}</p>}
      {/* 1. the verdict, big */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border p-3"
        style={{ borderColor: `color-mix(in srgb, ${tone} 45%, transparent)`, background: `color-mix(in srgb, ${tone} 9%, transparent)` }}>
        <div className="min-w-[150px]">
          <div className="text-[11px] font-bold uppercase tracking-wide text-muted">{LL(hit ? TX.happened : side ? (lean.strength === "weak" ? TX.weak : TX.likely) : TX.unclear)}</div>
          {side && vLabel && vDir
            ? <div className="tnum text-2xl font-black" style={{ color: tone }}>{vLabel} {vDir === "up" ? "▲" : "▼"}</div>
            : !side && <div className="text-sm font-semibold text-muted">{LL(TX.mixed)}</div>}
        </div>
        {side && <div className="flex flex-wrap gap-1.5">{(side === "above" ? r.above : r.below).map(bigChip)}</div>}
      </div>
      {/* 2. both scenarios, small */}
      <div className="mt-2 space-y-1.5">{row("above")}{row("below")}</div>
      {/* 3. why, then the note */}
      {hit == null && lean.uses.length > 0 && (r.currencyAbove || oil) && (
        <ul className="mt-2 space-y-0.5 text-[11px] text-muted">
          {lean.uses.map((u) => <li key={u.sig}>{useLine(u, oil ? "USOIL" : e.currency, oil, LL)}</li>)}
        </ul>
      )}
      <p className="mt-1 text-[11px] text-muted">{LL(TX.reactNote)}</p>
    </div>
  );
}

const pct = (t: Tally) => (t.n ? Math.round((t.hits / t.n) * 100) : 0);
const pctColor = (t: Tally) => (pct(t) >= 60 ? "var(--profit)" : pct(t) >= 50 ? "var(--impact-medium)" : "var(--loss)");

/** "How accurate is our lean" (its own tab beside Holidays): a one-line summary over the numbers -- overall, strong vs weak, where we are
 *  strong / weak, by currency, and the latest misses with the reason. */
/** A side panel over the page (closes with the cross, Esc or a click outside); it scrolls on its own. */
const WIDE_KEY = "mizan-acc-wide";
function AccuracyPanel({ title, dir, onClose, children, LL, tools }: { title: string; dir: "rtl" | "ltr"; onClose: () => void; children: ReactNode; LL: (x: L3) => string; tools?: ReactNode }) {
  // half screen by default; the reader can widen it to the whole screen (kept for next time)
  const [wide, setWide] = useState(() => { try { return localStorage.getItem(WIDE_KEY) === "1"; } catch { return false; } });
  const toggle = () => setWide((w) => { try { localStorage.setItem(WIDE_KEY, w ? "0" : "1"); } catch { /* not kept */ } return !w; });
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div dir={dir} className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`news-panel flex h-full flex-col border-s border-border bg-bg shadow-2xl transition-[width] duration-200 ${wide ? "w-screen" : "w-[min(760px,100vw)]"}`}>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Target size={18} className="text-muted" /><span className="font-heading font-bold">{title}</span>
          <span className="ms-auto" />{tools}
          <button type="button" onClick={toggle} aria-label={LL(wide ? TX.shrink : TX.expand)} title={LL(wide ? TX.shrink : TX.expand)} className="icon-btn hidden !h-8 !w-8 md:inline-flex">
            {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button type="button" onClick={onClose} aria-label="close" className="icon-btn !h-8 !w-8"><X size={16} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4"><div className={wide ? "mx-auto max-w-6xl" : ""}>{children}</div></div>
      </div>
    </div>
  );
}

/** Accuracy regions: most traders follow the US or Europe. */
const REGION_CUR: Record<string, string[] | null> = { all: null, us: ["USD"], eu: ["EUR", "GBP", "CHF"], asia: ["JPY", "AUD", "NZD", "CNY"], ca: ["CAD"] };
const REGION_KEY = "mizan-acc-region";
const VIEW_KEY = "mizan-acc-view";

/** A titled block that folds. */
function Fold({ title, extra, open: initial, children }: { title: string; extra?: ReactNode; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!!initial);
  return (
    <div className="rounded-xl border border-border">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2.5 text-start text-sm font-bold transition hover:bg-primary-tint">
        <span>{title}</span>{extra}
        <ChevronDown size={15} className={`ms-auto shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-border p-3">{children}</div>}
    </div>
  );
}

/** Central-bank decisions and speeches: no forecast vs actual figure, so the lean never scores them. */
const DECISION = new Set(["FOMC", "FOMC Minutes", "Powell", "ECB", "BoE", "BoJ", "BoC", "RBA", "RBNZ", "SNB"]);

/** One big release's last saved releases (newest first): forecast, actual, previous and our lean with its result. */
function MoverHistory({ evKey, list, callOf, LL }: { evKey: string; list: { time: string; actual?: string | null; forecast?: string | null; previous?: string | null }[]; callOf: Map<string, Call>; LL: (x: L3) => string }) {
  const days = new Set<string>();
  const rows = [...list].sort((a, b) => b.time.localeCompare(a.time))
    .filter((r) => { const d = r.time.slice(0, 10); if (days.has(d)) return false; days.add(d); return true; }).slice(0, 10);
  if (!rows.length) return <p className="border-t border-border px-3 py-2.5 text-xs text-muted">{LL(TX.histNone)}</p>;
  return (
    <div className="border-t border-border px-3 py-2.5">
      <p className="mb-1.5 text-xs font-bold text-muted">{LL(TX.histTitle)}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-[11px] text-muted">
            {[TX.histDate, TX.histF, TX.histA, TX.histP, TX.histLean].map((h, i) => <th key={i} className="py-1 pe-3 text-start font-semibold">{LL(h)}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const day = r.time.slice(0, 10), c = callOf.get(`${evKey}|${day}`);
              const a = num(r.actual ?? ""), f = num(r.forecast ?? ""), inLine = !isNaN(a) && !isNaN(f) && a === f;
              return (
                <tr key={r.time}>
                  <td className="tnum py-1.5 pe-3 text-muted">{day}</td>
                  <td className="tnum py-1.5 pe-3"><span dir="ltr">{r.forecast || "—"}</span></td>
                  <td className="tnum py-1.5 pe-3 font-semibold"><span dir="ltr">{r.actual || "—"}</span></td>
                  <td className="tnum py-1.5 pe-3 text-muted"><span dir="ltr">{r.previous || "—"}</span></td>
                  <td className="py-1.5 pe-3">
                    {c ? <span className="inline-flex items-center gap-1 font-semibold" style={{ color: c.hit ? "var(--profit)" : "var(--loss)" }}>
                          {c.currency} {c.dir === "up" ? "▲" : "▼"}{c.hit ? <Check size={13} strokeWidth={3} /> : <XCircle size={13} />}
                        </span>
                      : <span className="text-muted">{inLine ? LL(TX.histInLine) : "—"}</span>}
                  </td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** "How accurate is our lean" (its own tab beside Holidays): a region filter, the overall numbers, the big releases as a
 *  compact table, and folding blocks for the rest. */
function AccuracyCard({ calls: allCalls, learner, LL, since }: { calls: Call[]; learner: Learner; LL: (x: L3) => string; since?: string | null }) {
  const [region, setRegion] = useState<string>(() => { try { return localStorage.getItem(REGION_KEY) ?? "all"; } catch { return "all"; } });
  const pick = (r: string) => { setRegion(r); try { localStorage.setItem(REGION_KEY, r); } catch { /* not kept */ } };
  const inRegion = (cur: string) => !REGION_CUR[region] || REGION_CUR[region]!.includes(cur.toUpperCase());
  const calls = useMemo(() => allCalls.filter((c) => inRegion(c.currency)), [allCalls, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = useMemo(() => summarize(calls), [calls]);
  const allMovers = useMemo(() => moverReport(learner, num), [learner]);
  // the big releases: the ones we have called first, the rest after (faded)
  const movers = useMemo(() => {
    const m = allMovers.filter((x) => inRegion(x.currency));
    return [...m.filter((x) => x.calls.n > 0), ...m.filter((x) => x.calls.n === 0)];
  }, [allMovers, region]); // eslint-disable-line react-hooks/exhaustive-deps
  // two views in the panel: the summary, and the big releases on their own (the last one picked is kept)
  const [histOpen, setHistOpen] = useState<string | null>(null); // the big release whose last releases are shown
  const callOf = useMemo(() => { const m = new Map<string, Call>(); for (const c of allCalls) m.set(`${c.key}|${c.day}`, c); return m; }, [allCalls]);
  const [view, setView] = useState<"sum" | "big">(() => { try { return localStorage.getItem(VIEW_KEY) === "big" ? "big" : "sum"; } catch { return "sum"; } });
  const pickView = (v: "sum" | "big") => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* not kept */ } };
  const bar = (t: Tally, w = "w-full") => (
    <div dir="ltr" className={`h-1.5 overflow-hidden rounded-full ${w}`} style={{ background: "var(--gauge-track)" }}>
      <div className="h-full rounded-full" style={{ width: `${pct(t)}%`, background: pctColor(t) }} />
    </div>
  );
  const tile = (label: string, t: Tally) => (
    <div className="rounded-xl border border-border p-3">
      <div className="text-[11px] font-semibold text-muted">{label}</div>
      <div className="tnum text-2xl font-black" style={{ color: t.n ? pctColor(t) : undefined }}>{t.n ? `${pct(t)}%` : "—"}</div>
      <div className="mb-1 text-[11px] text-muted">{fill(LL(TX.accHits), { h: t.hits, n: t.n })}</div>
      {bar(t)}
    </div>
  );
  const evRow = (x: { label: string; currency: string; tally: Tally }) => (
    <li key={x.currency + x.label} className="flex items-center justify-between gap-2 text-xs">
      <span className="min-w-0 truncate"><b>{x.currency}</b> {x.label}</span>
      <span className="shrink-0 font-bold" style={{ color: pctColor(x.tally) }}>{fill(LL(TX.accHits), { h: x.tally.hits, n: x.tally.n })} <span className="font-normal text-muted">· {pct(x.tally)}%</span></span>
    </li>
  );
  // why a call missed: each signal it leaned on, and how often that signal had been right before
  const why = (c: Call) => (c.uses ?? []).map((u) => fill(LL(u.flipped ? TX.missFlip : TX.missOk), {
    s: LL(u.sig === "forecast" ? TX.sigF : TX.sigH), r: Math.round((u.flipped ? 1 - u.rate : u.rate) * 100),
  })).join(" · ");
  // each event in one list only: the best four, then the weakest of the rest
  const best = s.byEvent.slice(0, 4), worst = s.byEvent.slice(4).reverse().slice(0, 4);
  const regions: [string, L3, string | null][] = [["all", TX.rAll, null], ["us", TX.rUs, "USD"], ["eu", TX.rEu, "EUR"], ["asia", TX.rAsia, "JPY"], ["ca", TX.rCa, "CAD"]];
  return (
    <div className="space-y-3">
      {/* region filter */}
      <div role="radiogroup" aria-label={LL(TX.rLabel)} className="flex flex-wrap items-center gap-1.5">
        {regions.map(([id, label, flag]) => (
          <button key={id} type="button" role="radio" aria-checked={region === id} onClick={() => pick(id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${region === id ? "border-icon bg-primary-tint text-icon" : "border-border text-muted hover:text-text"}`}>{flag && <Flag cur={flag} />}{LL(label)}</button>
        ))}
      </div>

      {/* view switch */}
      <div role="tablist" className="inline-flex rounded-xl border border-border p-0.5">
        {([["sum", TX.vSum, LayoutGrid], ["big", TX.bigTitle, Flame]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => pickView(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${view === id ? "bg-primary-tint text-text" : "text-muted hover:text-text"}`}>
            <Icon size={14} />{LL(label)}{id === "big" && <span className="tnum text-[10px] text-muted">{movers.length}</span>}
          </button>
        ))}
      </div>

      {view === "sum" && (
        <>
      {/* headline + the three tiles */}
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Target size={18} className="shrink-0 text-muted" />
          <span className="font-semibold">{LL(TX.acc)}</span>
          {s.all.n > 0
            ? <><span className="tnum text-lg font-black" style={{ color: pctColor(s.all) }}>{pct(s.all)}%</span>
                <span className="text-xs text-muted">{fill(LL(TX.accSub), { h: s.all.hits, n: s.all.n })}</span>
                {(() => { const d = pct(s.all) - 50; return d !== 0 && (
                  <span className="rounded-full border px-2 py-0.5 text-[11px] font-semibold" style={{ borderColor: `color-mix(in srgb, ${d > 0 ? "var(--profit)" : "var(--loss)"} 45%, transparent)`, color: d > 0 ? "var(--profit)" : "var(--loss)" }}>
                    {fill(LL(d > 0 ? TX.vsUp : TX.vsDown), { d: Math.abs(d) })}
                  </span>); })()}</>
            : <span className="text-xs text-muted">{LL(TX.accNone)}</span>}
        </div>
        {s.all.n > 0 && <div className="grid grid-cols-3 gap-2">{tile(LL(TX.accAll), s.all)}{tile(LL(TX.accStrong), s.strong)}{tile(LL(TX.accWeak), s.weak)}</div>}
      </div>

      {/* the rest, folded */}
      {s.all.n > 0 && (
        <>
          {(best.length > 0 || worst.length > 0) && (
            <Fold title={`${LL(TX.accBest)} / ${LL(TX.accWorst)}`}>
              <div className="grid gap-4 md:grid-cols-2">
                <div><p className="mb-2 text-xs font-bold text-muted">{LL(TX.accBest)}</p><ul className="space-y-1.5">{best.map(evRow)}</ul></div>
                {worst.length > 0 && <div><p className="mb-2 text-xs font-bold text-muted">{LL(TX.accWorst)}</p><ul className="space-y-1.5">{worst.map(evRow)}</ul></div>}
              </div>
            </Fold>
          )}
          <Fold title={LL(TX.accCur)}>
            <div className="flex flex-wrap gap-1.5">{s.byCurrency.map((c) => (
              <span key={c.currency} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs">
                <Flag cur={c.currency} /><b>{c.currency}</b><span style={{ color: pctColor(c.tally) }}>{fill(LL(TX.accHits), { h: c.tally.hits, n: c.tally.n })}</span>
              </span>))}</div>
          </Fold>
          {s.misses.length > 0 && (
            <Fold title={LL(TX.accMiss)} extra={<span className="rounded-full border border-border px-1.5 text-[10px] text-muted">{s.misses.length}</span>}>
              <ul className="space-y-1.5">{s.misses.map((c) => (
                <li key={c.key + c.day} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <XCircle size={13} className="shrink-0 text-[var(--loss)]" />
                  <span className="tnum text-muted">{c.day}</span>
                  <b>{c.currency}</b><span dir="auto">{c.tag ?? c.title}</span>
                  <span className="text-muted">· {why(c)}</span>
                </li>))}</ul>
            </Fold>
          )}
        </>
      )}
        </>
      )}
      {/* the big releases, on their own: name and score on the first line, the counts under it, the bar across */}
      {view === "big" && (movers.length === 0
        ? <p className="text-sm text-muted">{LL(TX.accNone)}</p>
        : <ul className="grid gap-2 lg:grid-cols-2">
            {movers.map((m) => {
              const id = m.currency + "|" + m.tag, open = histOpen === id, decision = DECISION.has(m.tag) && m.calls.n === 0;
              return (
              <li key={id} className={`rounded-xl border bg-surface ${open ? "border-icon lg:col-span-2" : "border-border"} ${m.calls.n || open ? "" : "opacity-60"}`}>
                <button type="button" onClick={() => setHistOpen(open ? null : id)} aria-expanded={open} title={LL(TX.histOpen)} className="w-full rounded-xl px-3 py-2.5 text-start transition hover:bg-primary-tint">
                  <div className="flex items-center gap-2 text-sm">
                    <Flag cur={m.currency} /><b>{m.currency}</b><MoverTag tag={m.tag} color="var(--impact-high)" />
                    {m.calls.n > 0 && m.calls.n < 6 && <span title={LL(TX.bigFewTip)} aria-label={LL(TX.bigFew)} className="text-muted"><Info size={13} /></span>}
                    <span className="ms-auto text-end font-bold" style={{ color: m.calls.n ? pctColor(m.calls) : "var(--muted)" }}>
                      {m.calls.n ? <span className="whitespace-nowrap">{fill(LL(TX.accHits), { h: m.calls.hits, n: m.calls.n })} <span className="tnum">· {pct(m.calls)}%</span></span> : <span className="text-xs font-semibold">{LL(decision ? TX.bigDecision : TX.bigNone)}</span>}
                    </span>
                    <ChevronDown size={14} className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">{fill(LL(TX.bigReleases), { n: m.releases })}{!decision && m.inLine > 0 && <> · {fill(LL(TX.bigInLine), { n: m.inLine })}</>}{!decision && m.noData > 0 && <> · {fill(LL(TX.bigNoData), { n: m.noData })}</>}</div>
                  {m.calls.n > 0 && <div className="mt-2">{bar(m.calls)}</div>}
                </button>
                {open && <MoverHistory evKey={`${m.currency}|#${m.tag.toLowerCase()}`} list={learner.seen.get(`${m.currency}|#${m.tag.toLowerCase()}`) ?? []} callOf={callOf} LL={LL} />}
              </li>); })}
          </ul>)}

      <p className="text-[11px] text-muted">{since ? fill(LL(TX.accNote5), { d: since }) : LL(TX.accNote)}</p>
    </div>
  );
}

/** The countdown to the next high-impact release in your currencies, with your own record on that event. */
function NextBigCard({ e, now, traded, learner, rec, openN, money, LL, dateCell }: {
  e: Ev | null; now: number; traded: string[]; learner: Learner; rec?: EventRecord; openN: number; money: (v: number) => string; LL: (x: L3) => string; dateCell: (e: Ev) => string;
}) {
  if (!e) return <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted">{LL(TX.noNext)}</p>;
  const ms = Math.max(0, Date.parse(e.time) - now), d = Math.floor(ms / 864e5);
  const hh = String(Math.floor((ms % 864e5) / 36e5)).padStart(2, "0"), mm = String(Math.floor((ms % 36e5) / 6e4)).padStart(2, "0"), ss = String(Math.floor((ms % 6e4) / 1e3)).padStart(2, "0");
  const soon = ms < 30 * 60_000;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:p-5">
      {/* a thin line in the impact colour along the top */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: "var(--impact-high)" }} />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--impact-high)" }} />{LL(TX.next)}
          </div>
          <div className="flex items-center gap-2 text-lg font-bold"><Flag cur={e.currency} /><span>{e.currency}</span>{(() => { const m = marketMoverTag(e.title, e.currency); return m ? <MoverTag tag={m} color="var(--impact-high)" big /> : null; })()}<span dir="auto" className="truncate">{e.title}</span></div>
          <div className="tnum mt-0.5 text-xs text-muted">{dateCell(e)} · {fill(LL(TX.fp), { f: iso(e.forecast || "—"), p: iso(e.previous || "—") })}</div>
        </div>
        <div className="flex items-center gap-2" dir="ltr">
          <Timer size={22} style={{ color: soon ? "var(--impact-high)" : "var(--muted)" }} />
          <span className={`tnum text-3xl font-black ${soon ? "animate-pulse" : ""}`} style={{ color: soon ? "var(--impact-high)" : "var(--text)" }}>
            {d > 0 && <span className="me-3">{d}<bdi>{LL(["d", "ي", " j"])}</bdi></span>}{hh}:{mm}:{ss}
          </span>
        </div>
        <div className="flex basis-full flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg/40 px-2.5 py-1">
            <History size={13} className="text-muted" />
            {rec ? LL(recLine(rec.trades, Math.round(rec.winRate), money(rec.net))) : LL(TX.recNone)}
          </span>
          {openN > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold" style={{ borderColor: "color-mix(in srgb, var(--impact-medium) 50%, transparent)", color: "var(--impact-medium)" }}>
              <AlertTriangle size={13} />{LL(openLine(openN, e.currency))}
            </span>
          )}
        </div>
        <div className="basis-full"><Reaction e={e} traded={traded} learner={learner} LL={LL} compact /></div>
      </div>
    </div>
  );
}
