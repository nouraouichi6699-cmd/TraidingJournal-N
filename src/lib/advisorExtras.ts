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
/** The books and courses the advisor may point to (it names them by id on a "LEARN:" line, never by its own words, so it
 *  cannot invent a title). The same ids are listed in the "advisor" edge function's prompt. */
export const LIBRARY = [
  { id: "zone", title: "Trading in the Zone", by: "Mark Douglas", about: ["Thinking in probabilities, consistency", "التفكير بالاحتمالات والثبات", "Penser en probabilités, la constance"] },
  { id: "disciplined", title: "The Disciplined Trader", by: "Mark Douglas", about: ["Discipline and the trader's mindset", "الانضباط وعقلية المتداول", "La discipline et l'état d'esprit"] },
  { id: "bestloser", title: "Best Loser Wins", by: "Tom Hougaard", about: ["Taking losses, revenge trading", "تقبّل الخسارة وصفقات الانتقام", "Accepter les pertes, la revanche"] },
  { id: "mentalgame", title: "The Mental Game of Trading", by: "Jared Tendler", about: ["Tilt, fear, greed: fixing emotional mistakes", "الانفعال والخوف والطمع: إصلاح الأخطاء العاطفية", "Tilt, peur, avidité : corriger les erreurs émotionnelles"] },
  { id: "dailycoach", title: "The Daily Trading Coach", by: "Brett N. Steenbarger", about: ["Coaching yourself, building habits", "أن تدرّب نفسك وتبني عادات", "Se coacher, bâtir des habitudes"] },
  { id: "tharp", title: "Trade Your Way to Financial Freedom", by: "Van K. Tharp", about: ["Position sizing, R multiples, expectancy", "حجم الصفقة ومضاعفات R والتوقّع", "Taille de position, multiples de R, espérance"] },
  { id: "elder", title: "Trading for a Living", by: "Alexander Elder", about: ["Risk rules (2% and 6%), keeping records", "قواعد المخاطرة (2% و6%) وتدوين السجل", "Règles de risque (2 % et 6 %), tenir un journal"] },
  { id: "wizards", title: "Market Wizards", by: "Jack D. Schwager", about: ["How top traders handle risk and losing", "كيف يدير كبار المتداولين المخاطرة والخسارة", "Comment les meilleurs gèrent le risque et les pertes"] },
  { id: "kahneman", title: "Thinking, Fast and Slow", by: "Daniel Kahneman", about: ["The biases behind bad decisions", "الانحيازات وراء القرارات السيئة", "Les biais derrière les mauvaises décisions"] },
  { id: "babypips", title: "School of Pipsology (BabyPips, free)", by: "BabyPips.com", about: ["Free course: basics, risk management", "دورة مجانية: الأساسيات وإدارة المخاطرة", "Cours gratuit : bases, gestion du risque"], url: "https://www.babypips.com/learn/forex" },
] as const;
export type LearnId = (typeof LIBRARY)[number]["id"];

/** Trading coaches and YouTube trading educators (Arabic, French, English: `group`) the advisor may point to (by id on a "COACH:" line, so it cannot invent anyone). Only
 *  people checked to exist and to teach what is written here; the link is their official channel when the owner gave it,
 *  else a YouTube search of their name and the topic, so it never points at a wrong channel. The same ids are in the "advisor" edge function's prompt. Not an endorsement. */
export const COACHES = [
  { id: "chebbi", name: "Amine Chebbi", search: "Chebbi Trading", url: "https://www.youtube.com/@ChebbiTrading", group: "ar", langs: "AR · FR", about: ["Forex and gold: trades explained live, risk per trade (1% at most on low risk)", "الفوركس والذهب: صفقات مشروحة مباشرة، المخاطرة في الصفقة (1% كحد أقصى في المخاطرة المنخفضة)", "Forex et or : trades expliqués en direct, risque par trade (1 % max en risque faible)"] },
  { id: "enitrader", name: "EniTrader", search: "EniTrader", url: "https://www.youtube.com/@ENITrader", group: "ar", langs: "", about: ["Data and backtested strategies, capital preservation", "استراتيجيات مبنية على البيانات والاختبار التاريخي، حماية رأس المال", "Stratégies fondées sur les données et le backtest, préserver le capital"] },
  { id: "eplanet", name: "eplanet TV Arabia", search: "eplanet TV", url: "https://www.youtube.com/@eplanetTVarabia", group: "ar", langs: "AR", about: ["Arabic financial media: trading, markets, economic news explained", "إعلام مالي بالعربية: التداول والأسواق والأخبار الاقتصادية مشروحة", "Média financier en arabe : trading, marchés, actualité économique expliquée"] },
  { id: "theqa", name: "Theqa (ثقة)", search: "Theqa ثقة تداول", url: "https://www.youtube.com/channel/UC-uaWhKErTyT9IyCK7DKSgw", group: "ar", langs: "AR", about: ["Free trading lessons for every level, platform reviews", "دروس تداول مجانية لكل المستويات، ومراجعات المنصات", "Cours de trading gratuits pour tous niveaux, avis sur les plateformes"] },
  { id: "helmifx", name: "Helmi Fx", search: "Helmi Fx", url: "https://www.youtube.com/c/HelmiFx", group: "ar", langs: "AR", about: ["Forex education and analysis", "تعليم تداول الفوركس والتحليل", "Formation et analyse forex"] },
  { id: "arabictrader", name: "ArabicTrader (المتداول العربي)", search: "المتداول العربي ArabicTrader", url: "", group: "ar", langs: "AR", about: ["Forex and stock basics: orders, leverage, risk", "أساسيات الفوركس والأسهم: الأوامر والرافعة وإدارة المخاطر", "Bases forex et actions : ordres, levier, risque"] },
  { id: "forexalarabi", name: "Forex Al-Arabi (الفوركس العربي)", search: "الفوركس العربي دروس", url: "", group: "ar", langs: "AR", about: ["A large A-to-Z forex course library, weekly analysis", "مكتبة دروس فوركس كبيرة من الألف إلى الياء وتحليلات أسبوعية", "Grande bibliothèque de cours forex de A à Z, analyses hebdo"] },
  { id: "andlil", name: "Andlil (Benoist Rousseau)", search: "Andlil Benoist Rousseau", url: "", group: "fr", langs: "FR", about: ["Daily live show on markets and trading", "بث يومي مباشر عن الأسواق والتداول", "Émission quotidienne en direct sur la bourse et le trading"] },
  { id: "newtrading", name: "NewTrading", search: "NewTrading", url: "", group: "fr", langs: "FR", about: ["Technical indicators and chart reading for beginners", "المؤشرات الفنية وقراءة الرسم للمبتدئين", "Indicateurs techniques et analyse graphique pour débutants"] },
  { id: "tradosaure", name: "Tradosaure", search: "Tradosaure", url: "", group: "fr", langs: "FR", about: ["Daily chart analysis of indices (S&P 500, Nasdaq, CAC 40)", "تحليل يومي لرسوم المؤشرات (S&P 500، ناسداك، CAC 40)", "Analyse graphique quotidienne des indices (S&P 500, Nasdaq, CAC 40)"] },
  { id: "ict", name: "ICT (Inner Circle Trader)", search: "Inner Circle Trader", url: "https://www.youtube.com/@innercircletrader", group: "en", langs: "EN", about: ["Smart money concepts: liquidity, order blocks, fair value gaps, time windows (free mentorship series)", "مفاهيم الأموال الذكية: السيولة، كتل الأوامر، الفجوات السعرية، نوافذ الوقت (سلسلة مجانية)", "Smart money concepts : liquidité, order blocks, fair value gaps, fenêtres horaires (mentorat gratuit)"] },
  { id: "valentini", name: "Fabio Valentini", search: "Fabio Valentini", url: "", group: "en", langs: "EN · IT", about: ["Order-flow scalping (Nasdaq futures), risk per trade", "السكالبينغ بتحليل تدفّق الأوامر (عقود ناسداك)، المخاطرة في الصفقة", "Scalping au flux d'ordres (futures Nasdaq), risque par trade"] },
  { id: "cimi", name: "Andrea Cimi", search: "Andrea Cimi trading", url: "", group: "en", langs: "EN · IT", about: ["Order flow, price action, macro", "تدفّق الأوامر، حركة السعر، الاقتصاد الكلي", "Flux d'ordres, price action, macro"] },
  { id: "rayner", name: "Rayner Teo", search: "Rayner Teo", url: "https://www.youtube.com/@RaynerTeo", group: "en", langs: "EN", about: ["Price action, trend following, risk management for beginners", "حركة السعر وتتبّع الاتجاه وإدارة المخاطر للمبتدئين", "Price action, suivi de tendance, gestion du risque pour débutants"] },
  { id: "tradingchannel", name: "The Trading Channel", search: "The Trading Channel", url: "https://www.youtube.com/channel/UCGL9ubdGcvZh_dvSV2z1hoQ", group: "en", langs: "EN", about: ["Forex price action, pullbacks, psychology", "حركة السعر في الفوركس، الارتدادات، النفسية", "Price action forex, pullbacks, psychologie"] },
  { id: "urbanforex", name: "Urban Forex (Navin Prithyani)", search: "Urban Forex", url: "https://www.youtube.com/@UrbanForex", group: "en", langs: "EN", about: ["Forex market structure and price behaviour", "هيكل سوق الفوركس وسلوك السعر", "Structure du marché forex et comportement du prix"] },
  { id: "akil", name: "Akil Stokes", search: "Akil Stokes trading", url: "", group: "en", langs: "EN", about: ["Forex, technical analysis, trading psychology", "الفوركس والتحليل الفني ونفسية التداول", "Forex, analyse technique, psychologie du trading"] },
  { id: "smb", name: "SMB Capital", search: "SMB Capital", url: "https://www.youtube.com/@smbcapital", group: "en", langs: "EN", about: ["Day-trading education and trade reviews", "تعليم التداول اليومي ومراجعة الصفقات", "Formation au day trading et revues de trades"] },
  { id: "humbled", name: "Humbled Trader", search: "Humbled Trader", url: "https://www.youtube.com/@HumbledTraderOfficial", group: "en", langs: "EN", about: ["Day-trading lessons, psychology, beginners", "دروس التداول اليومي والنفسية للمبتدئين", "Leçons de day trading, psychologie, débutants"] },
  { id: "warrior", name: "Warrior Trading (Ross Cameron)", search: "Warrior Trading", url: "https://www.youtube.com/@DaytradeWarrior", group: "en", langs: "EN", about: ["Small-cap momentum day trading (stocks)", "التداول اليومي على زخم الأسهم الصغيرة", "Day trading momentum sur petites capitalisations"] },
  { id: "brooks", name: "Al Brooks", search: "Al Brooks price action", url: "", group: "en", langs: "EN", about: ["Price action, reading bars, trade management", "حركة السعر، قراءة الشموع، إدارة الصفقة", "Price action, lecture des barres, gestion du trade"] },
  { id: "cme", name: "CME Group", search: "CME Group", url: "https://www.youtube.com/@CMEGroup", group: "en", langs: "EN", about: ["Futures and options mechanics, market structure", "آليات العقود الآجلة والخيارات وهيكل السوق", "Mécanique des futures et options, structure de marché"] },
  { id: "tastylive", name: "tastylive", search: "tastylive", url: "https://www.youtube.com/@tastyliveshow", group: "en", langs: "EN", about: ["Options mechanics and market talk", "آليات الخيارات ونقاش السوق", "Mécanique des options et discussion de marché"] },
  { id: "steenbarger", name: "Brett Steenbarger", search: "Brett Steenbarger trading psychology", url: "", group: "en", langs: "EN", about: ["Trading psychology, self-coaching", "نفسية التداول، تدريب النفس", "Psychologie du trading, auto-coaching"] },
  { id: "tendler", name: "Jared Tendler", search: "Jared Tendler mental game trading", url: "", group: "en", langs: "EN", about: ["Tilt, fear and greed, the mental game", "الانفعال والخوف والطمع، اللعبة الذهنية", "Tilt, peur et avidité, le jeu mental"] },
  { id: "hougaard", name: "Tom Hougaard", search: "Tom Hougaard trading", url: "", group: "en", langs: "EN", about: ["Taking losses, scaling in, discipline", "تقبّل الخسارة، التدرّج في الدخول، الانضباط", "Accepter les pertes, renforcer, discipline"] },
  { id: "plainbagel", name: "The Plain Bagel", search: "The Plain Bagel", url: "https://www.youtube.com/@ThePlainBagel", group: "en", langs: "EN", about: ["Market ideas in plain words, checking claims", "مفاهيم السوق بكلمات بسيطة وفحص الادعاءات", "Notions de marché en clair, vérification des affirmations"] },
  { id: "patrickboyle", name: "Patrick Boyle", search: "Patrick Boyle", url: "https://www.youtube.com/@PatrickBoyle", group: "en", langs: "EN", about: ["Market events and financial history", "أحداث الأسواق والتاريخ المالي", "Événements de marché et histoire financière"] },
] as const;
export type CoachId = (typeof COACHES)[number]["id"];
/** Their official YouTube channel (searched for the topic, when given), else a YouTube search of their name and the topic. */
export const coachLink = (c: { search: string; url: string }, topic?: string) =>
  c.url ? `${c.url}${topic ? `/search?query=${encodeURIComponent(topic)}` : ""}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${c.search}${topic ? ` ${topic}` : ""}`)}`;

/** The answer without its CHART / RULE / LEARN lines, and what they asked for. */
export function splitExtras(raw: string): { answer: string; chart: ChartKey | null; rule: Partial<Rules> | null; learn: LearnId[]; coach: { id: CoachId; topic: string } | null } {
  let chart: ChartKey | null = null, rule: Partial<Rules> | null = null, learn: LearnId[] = [], coach: { id: CoachId; topic: string } | null = null;
  const answer = raw.split("\n").filter((line) => {
    const c = /^[ \t*_>-]*CHART\s*\**\s*:\s*\**\s*([A-Za-z]+)/.exec(line);
    if (c) { if ((CHART_KEYS as readonly string[]).includes(c[1])) chart = c[1] as ChartKey; return false; }
    const r = /^[ \t*_>-]*RULE\s*\**\s*:\s*\**\s*(\{.*\})/.exec(line);
    if (r) { try { rule = cleanRule(JSON.parse(r[1])); } catch { /* not JSON: no buttons */ } return false; }
    const co = /^[ \t*_>-]*COACH\s*\**\s*:\s*\**\s*([a-z]+)\s*(?:\|\s*(.{0,60}))?/.exec(line);
    if (co) { const c = COACHES.find((x) => x.id === co[1]); if (c) coach = { id: c.id, topic: (co[2] ?? "").replace(/[*_`]/g, "").trim() }; return false; }
    const l = /^[ \t*_>-]*LEARN\s*\**\s*:\s*\**\s*(.+)$/.exec(line);
    if (l) { learn = [...new Set(l[1].split(/[,\s]+/).map((x) => x.replace(/[^a-z]/g, "")).filter((x): x is LearnId => LIBRARY.some((b) => b.id === x)))].slice(0, 2); return false; }
    return true;
  }).join("\n").trim();
  return { answer, chart, rule, learn, coach };
}


/** The answer's "Next step" line (bold label, colon, the step), or null: the trader's commitment, asked about later. */
export function nextStepOf(answer: string): string | null {
  for (const line of answer.split("\n")) {
    const m = /^[ \t>*_-]*\*\*([^*:]{2,40})[:：]?\*\*\s*[:：]?\s*(.+)$/.exec(line);
    if (m && /next|الخطوة|خطوتك|étape|prochaine/i.test(m[1]) && m[2].trim().length > 3) return m[2].replace(/\*\*/g, "").trim().slice(0, 240);
  }
  return null;
}
export const STEPS = "mizan-adv-steps"; // [{ said, on }]: the last next steps the advisor gave, newest last
export function readSteps(): { said: string; on: string }[] {
  try { const v = JSON.parse(localStorage.getItem(STEPS) ?? "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.said === "string" && typeof x.on === "string").slice(-5) : []; } catch { return []; }
}
export function keepStep(said: string, on: string) {
  try { localStorage.setItem(STEPS, JSON.stringify([...readSteps().filter((x) => x.said !== said), { said, on }].slice(-5))); } catch { /* storage full or blocked */ }
}

/** The trader's own profile for the advisor, kept on the device ("mizan-adv-profile"). */
export interface TraderProfile { style?: "scalping" | "day" | "swing" | "position"; markets?: string; riskPct?: number; monthGoal?: number; maxDay?: number; improve?: string; /** coaches the trader follows (COACHES ids) */ coaches?: CoachId[] }
export const PROFILE = "mizan-adv-profile";
export function cleanProfile(v: unknown): TraderProfile {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>, p: TraderProfile = {};
  if (o.style === "scalping" || o.style === "day" || o.style === "swing" || o.style === "position") p.style = o.style;
  if (typeof o.markets === "string" && o.markets.trim()) p.markets = o.markets.trim().slice(0, 80);
  if (typeof o.riskPct === "number" && o.riskPct > 0 && o.riskPct <= 100) p.riskPct = Math.round(o.riskPct * 100) / 100;
  if (typeof o.monthGoal === "number" && o.monthGoal > 0) p.monthGoal = Math.round(o.monthGoal);
  if (typeof o.maxDay === "number" && Number.isInteger(o.maxDay) && o.maxDay > 0 && o.maxDay <= 50) p.maxDay = o.maxDay;
  if (typeof o.improve === "string" && o.improve.trim()) p.improve = o.improve.trim().slice(0, 200);
  if (Array.isArray(o.coaches)) { const c = [...new Set(o.coaches.filter((x): x is CoachId => COACHES.some((y) => y.id === x)))]; if (c.length) p.coaches = c; }
  return p;
}
export function readProfile(): TraderProfile { try { return cleanProfile(JSON.parse(localStorage.getItem(PROFILE) ?? "null")); } catch { return {}; } }

/** Asking the advisor from another page (a trade's replay): the question waits here, the app opens the Advisor page,
 *  and its chat asks it. */
export const ASK_ADVISOR = "mizan-ask-advisor";
const PENDING = "mizan-adv-pending";
export function askAdvisorAbout(q: string) {
  try { sessionStorage.setItem(PENDING, q.slice(0, 1000)); } catch { /* blocked */ }
  window.dispatchEvent(new Event(ASK_ADVISOR));
}
export function takePendingQuestion(): string | null {
  try { const q = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); return q; } catch { return null; }
}

/** What the trader thought of past answers (👍 / 👎): the gist and the length of each, last six of each kind, so the
 *  advisor keeps to the style they like. */
export const TASTE = "mizan-adv-taste";
export type Taste = { liked: { gist: string; words: number }[]; disliked: { gist: string; words: number }[] };
export function readTaste(): Taste {
  try {
    const v = JSON.parse(localStorage.getItem(TASTE) ?? "null"), ok = (x: unknown) => Array.isArray(x) ? x.filter((y) => y && typeof y.gist === "string" && typeof y.words === "number").slice(-6) : [];
    return { liked: ok(v?.liked), disliked: ok(v?.disliked) };
  } catch { return { liked: [], disliked: [] }; }
}
export function keepTaste(answer: string, rating: 1 | -1 | null) {
  const gist = answer.replace(/\*\*|##|`/g, "").replace(/\s+/g, " ").trim().slice(0, 160), words = answer.split(/\s+/).filter(Boolean).length;
  const t = readTaste(), drop = (l: Taste["liked"]) => l.filter((x) => x.gist !== gist);
  const next: Taste = { liked: drop(t.liked), disliked: drop(t.disliked) };
  if (rating === 1) next.liked = [...next.liked, { gist, words }].slice(-6);
  if (rating === -1) next.disliked = [...next.disliked, { gist, words }].slice(-6);
  try { localStorage.setItem(TASTE, JSON.stringify(next)); } catch { /* storage full or blocked */ }
}

/** Answers kept on the device for a day: the same fresh question (no conversation before it) on the same journal gets the
 *  same answer without calling the AI again, which saves the free quota. `key` is built by the chat. */
const CACHE = "mizan-adv-cache", DAY_MS = 864e5;
type Cached = { k: string; at: number; answer: string; followups: string[] };
const readCache = (): Cached[] => { try { const v = JSON.parse(localStorage.getItem(CACHE) ?? "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.k === "string" && typeof x.answer === "string") : []; } catch { return []; } };
export function cachedAnswer(key: string, now = Date.now()): { answer: string; followups: string[] } | null {
  const hit = readCache().find((x) => x.k === key && now - x.at < DAY_MS);
  return hit ? { answer: hit.answer, followups: Array.isArray(hit.followups) ? hit.followups : [] } : null;
}
export function keepAnswer(key: string, answer: string, followups: string[], now = Date.now()) {
  try { localStorage.setItem(CACHE, JSON.stringify([...readCache().filter((x) => x.k !== key && now - x.at < DAY_MS), { k: key, at: now, answer, followups }].slice(-30))); } catch { /* storage full or blocked */ }
}
/** A short, stable fingerprint of a text (for cache keys; not for security). */
export function fingerprint(s: string) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

/** Questions sent today (device-wide), so a runaway day cannot use up the shared free quota. */
export const DAILY_LIMIT = 40;
export function countToday(add = false, today = new Date().toISOString().slice(0, 10)): number {
  let n = 0;
  try { const v = JSON.parse(localStorage.getItem("mizan-adv-count") ?? "null"); if (v?.day === today && typeof v.n === "number") n = v.n; } catch { /* blocked */ }
  if (add) { n++; try { localStorage.setItem("mizan-adv-count", JSON.stringify({ day: today, n })); } catch { /* blocked */ } }
  return n;
}
