import { tickerOf, barsOf, priceAt, grade, tally, type Res } from "./grade.ts";
import { AI_SYSTEM, aiPrompt, parseAi, parseAiTr, type AiAsset, type Trs } from "./ai.ts";
// Supabase Edge Function "news": aggregates public RSS feeds from several outlets.
// Returns headline + short snippet + link to the original (never full articles).

type Cat = "forex" | "crypto" | "geopolitics" | "economy";
/** `urls`: tried in order until one answers (feeds move); `bank`: an official source and the currency it speaks for. */
interface Feed { source: string; urls: string[]; cat: Cat; bank?: string }
type Dir = "up" | "down" | "flat";
export interface Asset { sym: string; dir: Dir }
export interface Impact { level: "high" | "medium" | "low"; assets: Asset[]; shock?: boolean }
export interface Item { id: string; title: string; summary: string; url: string; sources: string[]; category: Cat; date: string; image?: string; impact: Impact; ai?: AiAsset[]; trs?: Trs; move?: { sym: string; pct: number } }

const FEEDS: Feed[] = [
  // fast market news
  { source: "investingLive", urls: ["https://investinglive.com/feed/news", "https://investinglive.com/feed", "https://www.forexlive.com/feed/news"], cat: "forex" },
  { source: "FXStreet", urls: ["https://www.fxstreet.com/rss/news", "https://xml.fxstreet.com/news/forex-news/index.xml", "https://www.fxstreet.com/rss"], cat: "forex" },
  { source: "Cointelegraph", urls: ["https://cointelegraph.com/rss"], cat: "crypto" },
  { source: "CoinDesk", urls: ["https://www.coindesk.com/arc/outboundfeeds/rss/"], cat: "crypto" },
  { source: "Al Jazeera", urls: ["https://www.aljazeera.com/xml/rss/all.xml"], cat: "geopolitics" },
  { source: "BBC News", urls: ["https://feeds.bbci.co.uk/news/world/rss.xml"], cat: "geopolitics" },
  // official sources: the releases and decisions themselves
  { source: "Federal Reserve", urls: ["https://www.federalreserve.gov/feeds/press_all.xml"], cat: "economy", bank: "USD" },
  { source: "ECB", urls: ["https://www.ecb.europa.eu/rss/press.xml"], cat: "economy", bank: "EUR" },
  { source: "Bank of England", urls: ["https://www.bankofengland.co.uk/rss/news"], cat: "economy", bank: "GBP" },
  { source: "Bank of Japan", urls: ["https://www.boj.or.jp/en/rss/whatsnew.xml"], cat: "economy", bank: "JPY" },
  { source: "Reserve Bank of Australia", urls: ["https://www.rba.gov.au/rss/rss-cb-media-releases.xml"], cat: "economy", bank: "AUD" },
  { source: "Bank of Canada", urls: ["https://www.bankofcanada.ca/content_type/press-releases/feed/", "https://www.bankofcanada.ca/feed/"], cat: "economy", bank: "CAD" },
  { source: "Reserve Bank of New Zealand", urls: ["https://www.rbnz.govt.nz/feeds/news"], cat: "economy", bank: "NZD" },
  { source: "Swiss National Bank", urls: ["https://www.snb.ch/public/rss/en/news", "https://www.snb.ch/public/rss/en/speeches"], cat: "economy", bank: "CHF" },
  { source: "US BEA", urls: ["https://apps.bea.gov/rss/rss.xml"], cat: "economy", bank: "USD" },
  // markets and commodities
  { source: "CNBC", urls: ["https://www.cnbc.com/id/100003114/device/rss/rss.html"], cat: "economy" },
  { source: "Kitco", urls: ["https://www.kitco.com/rss/KitcoNews.xml", "https://www.kitco.com/news/rss", "https://news.goldseek.com/newsRSS.xml"], cat: "economy" },
  { source: "OilPrice", urls: ["https://oilprice.com/rss/main"], cat: "economy" },
  // crypto
  { source: "Decrypt", urls: ["https://decrypt.co/feed"], cat: "crypto" },
  { source: "The Block", urls: ["https://www.theblock.co/rss.xml"], cat: "crypto" },
  // Arabic
  { source: "Asharq Business", urls: ["https://asharqbusiness.com/rss.xml"], cat: "economy" },
  { source: "Al Jazeera Arabic", urls: ["https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9", "https://www.aljazeera.net/rss"], cat: "geopolitics" },
  { source: "Sky News Arabia", urls: ["https://www.skynewsarabia.com/rss/business.xml", "https://www.skynewsarabia.com/web/rss/business.xml", "https://www.skynewsarabia.com/rss"], cat: "economy" },
  { source: "CNN Arabic", urls: ["https://arabic.cnn.com/api/v1/rss/business/rss.xml", "https://arabic.cnn.com/api/v1/rss/rss.xml"], cat: "economy" },
];

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

const ents = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, "&");

// Feeds often entity-encode their HTML: unwrap CDATA, decode, strip tags, decode again.
const decode = (s: string) =>
  ents(ents(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : "";
};


// ---------- Automatic impact estimate (keyword rules, NOT a trading signal) ----------
const UP = /\b(rises?|rising|rose|climb\w*|gain\w*|rall(?:y|ies|ied)|surg\w*|jump\w*|soar\w*|advanc\w*|rebound\w*|record high|higher|strengthen\w*|bullish|recover\w*|inflows?|approv\w*|spik\w*|extends? gains)\b/i;
const DOWN = /\b(falls?|fell|fallen|drop\w*|slid\w*|slip\w*|declin\w*|tumbl\w*|plung\w*|sink\w*|slump\w*|lower|weaken\w*|bearish|retreat\w*|loses?|lost|losses|crash\w*|dips?|dipped|hack\w*|ban(?:s|ned)?|outflows?|sell-?off)\b/i;

const count = (re: RegExp, t: string) => (t.match(new RegExp(re.source, "gi")) ?? []).length;
const sentiment = (t: string): Dir => {
  const u = count(UP, t), d = count(DOWN, t);
  return u > d ? "up" : d > u ? "down" : "flat";
};
/** Sentiment of the words right around a mention; falls back to the whole headline. */
const near = (text: string, re: RegExp, fallback: string): Dir => {
  const m = re.exec(text);
  if (!m) return sentiment(fallback);
  const after = text.slice(m.index, m.index + m[0].length + 34);
  const d = sentiment(after);
  return d !== "flat" ? d : sentiment(fallback);
};

const CCY: [RegExp, string][] = [
  [/\b(aussie|australian dollar|aud)\b/i, "AUD"], [/\b(euro|eur)\b/i, "EUR"], [/\b(sterling|pound|gbp|cable)\b/i, "GBP"],
  [/\b(yen|jpy)\b/i, "JPY"], [/\b(loonie|canadian dollar|cad)\b/i, "CAD"], [/\b(swiss franc|chf)\b/i, "CHF"],
  [/\b(kiwi|nzd)\b/i, "NZD"], [/\b(yuan|renminbi|cny)\b/i, "CNY"],
];
const ISO = new Set("USD EUR GBP JPY AUD CAD CHF NZD CNY".split(" "));

const HIGH = /\b(war|invasion|invad\w+|missiles?|airstrikes?|nuclear|sanctions?|embargo|default|bankrupt\w*|collapse[sd]?|flash crash|emergency|exploit(?:ed)?|hack(?:ed|s)?|rate (?:hike|cut)s?|(?:raises?|cuts?|hikes?|slash\w*) (?:interest )?rates?|fomc|interest rate decision|monetary policy decision|blockade|hormuz|coup|escalat\w+|liquidations?|tariffs?|market turmoil)\b/i;
const MEDIUM = /\b(inflation|cpi|ppi|payrolls?|nfp|jobs report|unemployment|gdp|pmi|retail sales|yields?|opec|oil|crude|etf|sec|regulat\w+|central bank|fed|ecb|boj|boe|powell|lagarde|treasury|ceasefire|talks|summit|election|bitcoin|ethereum|gold)\b/i;

const US_DATA = /\b(payrolls?|nonfarm|non-farm|jobs (?:report|market|data|growth)|job (?:gains|growth|losses)|jobless|unemployment rate|cpi|inflation|pce|gdp|retail sales|ism)\b/i;
const DATA_WEAK = /\b(disappoint\w*|miss(?:es|ed)?|weak(?:er|ens?)?|slump\w*|cool(?:s|ed|ing)?|soft(?:er|ens?)?|brakes|drop\w*|fall(?:s|en)?|fell|decline\w*|contract\w*|slow\w*)\b/i;
const DATA_STRONG = /\b(beat(?:s|en)?|strong(?:er)?|hot(?:ter)?|surg\w*|jump\w*|accelerat\w*|robust|blowout|tops? (?:estimates|forecasts?))\b/i;
const ESCALATE = /\b(war|missiles?|airstrikes?|attack\w*|escalat\w+|tensions?|conflict|invasion|strikes?|blockade|hormuz|sanctions?)\b/i;
const PEACE = /\b(ceasefire|cease-fire|peace deal|truce|de-escalat\w+|talks resume|agreement reached)\b/i;
const HAWK = /\b(hike|hikes|hiking|hawkish|higher for longer|strong jobs|hot inflation|stronger dollar|yields? (?:rise|jump|climb)\w*|raises? rates?)\b/i;
const DOVE = /\b(rate cuts?|cuts? rates?|dovish|pause|paus\w+|weak jobs|softer inflation|cooling inflation|weaker dollar|easing|slash\w* rates?)\b/i;
const MACRO_CTX = /\b(fed|federal reserve|fomc|powell|ecb|lagarde|boe|boj|central banks?|interest rates?|rate decision|inflation|yields?|treasur(?:y|ies))\b/i;
const MIDEAST = /\b(iran|iraq|israel|gaza|hormuz|saudi|houthi|red sea|russia|ukraine|opec)\b/i;

// ---------- Arabic headlines (no \b for Arabic script: words are matched between spaces / edges) ----------
const AR = /[\u0600-\u06FF]/;
const arWord = (alts: string) => new RegExp(`(?:^|[\\s،.:؛"'«(])(?:${alts})(?=$|[\\s،.:؛"'»)])`);
const AR_UP = arWord("يرتفع|ترتفع|ارتفع|ارتفعت|ارتفاع|صعود|يصعد|تصعد|يقفز|تقفز|قفز|قفزت|مكاسب|يربح|تربح|يتعافى|تتعافى|مستوى قياسي|أعلى مستوى");
const AR_DOWN = arWord("يتراجع|تتراجع|تراجع|تراجعت|انخفاض|انخفض|انخفضت|ينخفض|تنخفض|هبوط|يهبط|تهبط|هبط|هبطت|خسائر|يخسر|تخسر|تهاوى|تهاوت|أدنى مستوى");
// A world shock: news that can throw every market at once (war breaking out, a crash, a coup, a default...).
// Read from the headline only; the page puts a confirmed one in a banner above the top stories.
export const SHOCK = /\b(declares? war|declaration of war|war (?:breaks out|erupts|begins)|outbreak of war|full-scale (?:war|invasion)|invasion of|invades?|invaded|nuclear (?:strike|attack|launch|detonation)|assassinat\w+|coup|martial law|state of emergency|market crash|stocks? (?:crash|plunge|plummet)\w*|crash(?:es|ed)? \d+%|circuit breakers?|trading (?:halted|suspended)|bank (?:collapse|run|failure)s?|sovereign default|defaults? on (?:its )?debt|emergency (?:rate cut|rate hike|meeting)|(?:closes?|closure of|blocks?) (?:the )?strait|hormuz (?:closed|closure|blocked)|terror(?:ist)? attack|pandemic|nationwide lockdown|(?:massive|deadly|devastating) earthquake|tsunami)\b/i;
export const SHOCK_AR = /(إعلان الحرب|يعلن الحرب|اندلاع حرب|اندلاع الحرب|اجتياح|غزو|ضربة نووية|هجوم نووي|اغتيال|انقلاب|الأحكام العرفية|حالة الطوارئ|انهيار البورصة|انهيار الأسواق|انهيار بنك|إفلاس بنك|التخلف عن السداد|خفض طارئ|رفع طارئ|اجتماع طارئ|إغلاق مضيق|هجوم إرهابي|جائحة|زلزال مدمر|تسونامي)/;
const AR_HIGH = arWord("حرب|الحرب|عقوبات|هجوم|ضربة|تصعيد|رفع الفائدة|خفض الفائدة|يرفع الفائدة|يخفض الفائدة|أسعار الفائدة|انهيار");
const AR_MED = arWord("التضخم|الفيدرالي|الاحتياطي الفيدرالي|المركزي|البنك المركزي|الوظائف|البطالة|الناتج المحلي|أوبك|النفط|الذهب|الدولار|بيتكوين|البيتكوين");
// "دولار" / "يورو" alone are usually units ("100 ألف دولار"): only the definite forms name the currency
const AR_ASSETS: [RegExp, string][] = [
  [arWord("الذهب|ذهب|المعدن الأصفر"), "XAU"], [arWord("النفط|نفط|برنت|الخام"), "OIL"],
  [arWord("الدولار|الدولار الأمريكي|الفيدرالي|الاحتياطي الفيدرالي|باول|الوظائف الأمريكية|الاقتصاد الأمريكي|التضخم الأمريكي|التضخم في أمريكا"), "USD"],
  [arWord("اليورو|المركزي الأوروبي|لاغارد"), "EUR"], [arWord("الين|الين الياباني|بنك اليابان"), "JPY"],
  [arWord("الإسترليني|الجنيه الإسترليني|بنك إنجلترا"), "GBP"], [arWord("بيتكوين|البيتكوين"), "BTC"], [arWord("إيثريوم|الإيثريوم"), "ETH"],
];
const AR_HAWK = arWord("يرفع الفائدة|رفع الفائدة|رفع أسعار الفائدة|يرفع أسعار الفائدة|تشديد");
const AR_DOVE = arWord("يخفض الفائدة|خفض الفائدة|خفض أسعار الفائدة|يخفض أسعار الفائدة|تيسير");
const CB_AR = /الفيدرالي|المركزي|بنك اليابان|بنك إنجلترا|باول|لاغارد/;
/** The direction word closest to a mention (Arabic puts the verb before or after the noun), within a short window. */
function arDirAt(text: string, at: number, len: number): Dir {
  let best: { d: number; dir: Dir } | null = null;
  for (const [re, dir] of [[AR_UP, "up"], [AR_DOWN, "down"]] as const) {
    const g = new RegExp(re.source, "g");
    for (const m of text.matchAll(g)) {
      const i = m.index ?? 0, d = i < at ? at - (i + m[0].length) : i - (at + len);
      if (d <= 24 && (!best || d < best.d)) best = { d, dir };
    }
  }
  return best?.dir ?? "flat";
}
function analyzeAr(text: string, bank?: string): Impact {
  const hawk = AR_HAWK.test(text), dove = AR_DOVE.test(text);
  const assets: Asset[] = [];
  for (const [re, sym] of AR_ASSETS) {
    const m = re.exec(text);
    if (!m || assets.some((a) => a.sym === sym)) continue;
    // a central bank's own currency moves with its rate decision; otherwise with the nearest up / down word
    const cb = CB_AR.test(m[0]) && (hawk !== dove);
    assets.push({ sym, dir: cb ? (hawk ? "up" : "down") : arDirAt(text, m.index ?? 0, m[0].length) });
  }
  if (bank && !assets.some((a) => a.sym === bank)) assets.push({ sym: bank, dir: hawk && !dove ? "up" : dove && !hawk ? "down" : "flat" });
  const shock = SHOCK_AR.test(text.split(". ")[0]);
  let level: Impact["level"] = shock || AR_HIGH.test(text) ? "high" : AR_MED.test(text) ? "medium" : "low";
  if (level === "high" && assets.length === 0 && !shock) level = "medium";
  return { level, assets: assets.slice(0, 4), ...(shock ? { shock } : {}) };
}

export function analyze(title: string, summary: string, source: string, bank?: string): Impact {
  const text = `${title}. ${summary}`;
  if (AR.test(title)) return analyzeAr(text, bank);
  const assets: Asset[] = [];
  const add = (sym: string, dir: Dir) => { if (!assets.some((a) => a.sym === sym)) assets.push({ sym, dir }); };

  // explicit pairs like EUR/USD
  for (const m of title.matchAll(/\b([A-Z]{3})\/([A-Z]{3})\b/g)) if (ISO.has(m[1]) && ISO.has(m[2])) add(`${m[1]}/${m[2]}`, near(title, new RegExp(m[0]), text));
  if (/\b(bitcoin|btc)\b/i.test(text)) add("BTC", near(title, /\b(bitcoin|btc)\b/i, text));
  if (/\b(ethereum|ether|eth)\b/i.test(text)) add("ETH", near(title, /\b(ethereum|ether|eth)\b/i, text));
  if (assets.length === 0 && /\b(crypto|altcoins?|stablecoins?|defi)\b/i.test(text)) add("Crypto", near(title, /\b(crypto|altcoins?|stablecoins?|defi)\b/i, text));
  if (/\b(gold|xau|bullion)\b/i.test(text)) add("XAU", near(title, /\b(gold|xau|bullion)\b/i, text));
  if (/\b(oil|crude|brent|wti)\b/i.test(text)) add("OIL", near(title, /\b(oil|crude|brent|wti)\b/i, text));
  // energy: gas and LNG trade with oil
  if (/\b(lng|natural gas|gas prices?)\b/i.test(text)) add("OIL", near(title, /\b(lng|natural gas|gas prices?)\b/i, text));

  // US data releases speak for the dollar even when the headline never says "dollar". The data's own tone decides
  // (a miss / weak / cooling print = down, a beat / strong / hot one = up); else the headline's words, unless they
  // already belong to another asset ("gold rebounds…"). Rising unemployment / jobless claims read the other way round.
  if (US_DATA.test(text) && /\b(us|u\.s\.|american|nonfarm|non-farm|payrolls?|fed)\b/i.test(text) && !assets.some((a) => a.sym.includes("USD"))) {
    const weak = DATA_WEAK.test(text), strong = DATA_STRONG.test(text);
    let d: Dir = weak && !strong ? "down" : strong && !weak ? "up" : assets.length ? "flat" : sentiment(title);
    if (!weak && !strong && /\b(unemployment|jobless)\b/i.test(title) && !/\b(payrolls?|jobs)\b/i.test(title) && d !== "flat") d = d === "up" ? "down" : "up";
    add("USD", d);
  }
  const macroHawk = HAWK.test(text), macroDove = DOVE.test(text);
  if (/\b(fed|federal reserve|fomc|powell|dollar|usd|greenback|treasury)\b/i.test(text) && !assets.some((a) => a.sym.includes("USD"))) {
    const d: Dir = macroHawk && !macroDove ? "up" : macroDove && !macroHawk ? "down" : near(title, /\b(dollar|usd|greenback)\b/i, "");
    add("USD", d);
  }
  for (const [re, sym] of CCY) if (re.test(text) && !assets.some((a) => a.sym.includes(sym))) add(sym, near(title, re, text));

  // Implicit effects of big macro / geopolitical stories (only when not already named). Gold is read in only when
  // the headline itself is about conflict, or the story is about rates (a "pause" in AI research is not a Fed pause).
  const escalate = ESCALATE.test(title), peace = PEACE.test(title);
  const rates = MACRO_CTX.test(text), hawk = rates && macroHawk, dove = rates && macroDove;
  if (!assets.some((a) => a.sym === "XAU") && (escalate || peace || hawk || dove)) {
    const up = (escalate && !peace) || (dove && !hawk);
    const down = peace || (hawk && !dove);
    if (up !== down) add("XAU", up ? "up" : "down");
  }
  if (!assets.some((a) => a.sym === "OIL") && MIDEAST.test(text) && (escalate || peace)) add("OIL", peace && !escalate ? "down" : "up");

  let level: Impact["level"] = HIGH.test(text) ? "high" : MEDIUM.test(text) ? "medium" : "low";
  // an official source speaks for its currency even when the headline does not name it
  if (bank && !assets.some((a) => a.sym.includes(bank))) assets.push({ sym: bank, dir: macroHawk && !macroDove ? "up" : macroDove && !macroHawk ? "down" : "flat" });
  if (bank && level === "low") level = "medium";
  void source;
  const shock = SHOCK.test(title);
  if (shock) level = "high";
  if (level === "high" && assets.length === 0 && !shock) level = "medium";
  return { level, assets: assets.slice(0, 4), ...(shock ? { shock } : {}) };
}

const imageOf = (b: string, base: string): string | undefined => {
  const raw =
    b.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ??
    b.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1] ??
    b.match(/<enclosure[^>]+type=["']image\/[^"']*["'][^>]*url=["']([^"']+)["']/i)?.[1] ??
    b.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\//i)?.[1] ??
    b.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ??
    b.match(/&lt;img[^&]+src=["']([^"']+)["']/i)?.[1];
  if (!raw) return undefined;
  try {
    const u = new URL(raw.replace(/&amp;/g, "&"), base).href;
    return u.startsWith("https://") ? u : undefined;
  } catch {
    return undefined;
  }
};

export function parseRss(xml: string, feed: Feed): Item[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  const out: Item[] = [];
  for (const b of blocks.slice(0, 30)) {
    const title = decode(tag(b, "title"));
    let link = decode(tag(b, "link")) || (b.match(/<link[^>]+href="([^"]+)"/i)?.[1] ?? "");
    if (link.startsWith("/")) link = new URL(link, feed.urls[0]).href;
    const d = new Date(decode(tag(b, "pubDate")) || decode(tag(b, "updated")) || decode(tag(b, "dc:date")));
    if (!title || !/^https?:\/\//.test(link) || isNaN(+d)) continue;
    const summary = decode(tag(b, "description") || tag(b, "summary")).slice(0, 240);
    // drop empty teasers ("Read more on https://...") and summaries that only repeat the title
    const sm = summary === title || /^read more( on)?\b/i.test(summary) ? "" : summary;
    out.push({ id: link, title, summary: sm, url: link, sources: [feed.source], category: feed.cat, date: d.toISOString(), image: imageOf(b, feed.urls[0]), impact: analyze(title, sm, feed.source, feed.bank) });
  }
  return out;
}

const STOP = new Set("the a an of to in on for and as at by with from is are be its it after over says say new".split(" "));
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
const sim = (a: Set<string>, b: Set<string>) => {
  let i = 0;
  for (const w of a) if (b.has(w)) i++;
  return i / Math.max(1, Math.min(a.size, b.size));
};

/** Merge near-duplicate stories from different outlets, listing every source that reported it. */
export function merge(items: Item[]): Item[] {
  const sorted = [...items].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const out: { it: Item; w: Set<string> }[] = [];
  for (const it of sorted) {
    const w = words(it.title);
    const hit = out.find((o) => o.it.category === it.category && w.size >= 4 && sim(w, o.w) >= 0.7 && Math.abs(+new Date(o.it.date) - +new Date(it.date)) < 36e5 * 36);
    if (hit) {
      for (const s of it.sources) if (!hit.it.sources.includes(s)) hit.it.sources.push(s);
      if (!hit.it.image && it.image) hit.it.image = it.image;
      if (it.impact.shock && !hit.it.impact.shock) hit.it.impact = { ...hit.it.impact, shock: true, level: "high" };
    } else out.push({ it, w });
  }
  return out.map((o) => o.it);
}


// ---------- direction calls checked against real prices ----------
// Every story that calls an asset up or down is written to news_calls; once 4 h have passed, the price 1 h and 4 h
// after the story (Yahoo Finance 15-minute bars) says whether the call was right. The page shows the hit rate.
const rest = (path: string, init: RequestInit = {}) => {
  const SB = Deno.env.get("SUPABASE_URL") ?? "", SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!SB || !SR) return Promise.resolve(null);
  return fetch(`${SB}/rest/v1/${path}`, {
    ...init,
    headers: { "content-type": "application/json", authorization: `Bearer ${SR}`, apikey: SR, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10000),
  }).catch((err) => { console.error(`news_calls ${path.split("?")[0]}: ${err instanceof Error ? err.message : err}`); return null; });
};

/** Stories of the last 5 days with an up/down call on a priceable asset (Yahoo keeps 15-minute bars that long),
 *  once for the word rules and once for the AI reading, so both are graded the same way. */
async function recordCalls(items: Item[]): Promise<void> {
  const since = Date.now() - 5 * 864e5;
  const rows = items.flatMap((i) => {
    if (+new Date(i.date) < since) return [];
    const base = { item_id: i.id, title: i.title.slice(0, 300), source: i.sources[0], published: i.date, level: i.impact.level };
    const rules = i.impact.assets.filter((a) => a.dir !== "flat" && tickerOf(a.sym)).map((a) => ({ ...base, sym: a.sym, dir: a.dir, method: "rules" }));
    const ai = (i.ai ?? []).filter((a) => tickerOf(a.sym)).map((a) => ({ ...base, sym: a.sym, dir: a.dir, method: "ai" }));
    return [...rules, ...ai];
  });
  if (!rows.length) return;
  const r = await rest("news_calls?on_conflict=item_id,sym,method", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(rows) });
  if (r && !r.ok) console.error(`news_calls insert: ${r.status} ${(await r.text()).slice(0, 200)}`);
}

// ---------- the AI reading (Groq free tier; key in the GROQ_API_KEY secret) ----------
// Each story is read once and remembered in news_ai. At most 3 batches of 25 per refresh, so the free daily quota
// lasts; with no key, or when the quota is used up, the page simply keeps the word rules.
export let aiStats: { on: boolean; read: number; model?: string; error?: string } = { on: false, read: 0 };
async function aiRead(items: Item[]): Promise<void> {
  const KEY = Deno.env.get("GROQ_API_KEY") ?? "";
  aiStats = { on: !!KEY, read: 0 };
  const since = new Date(Date.now() - 6 * 864e5).toISOString();
  const r = await rest(`news_ai?select=item_id,assets,trs&created_at=gt.${since}&limit=5000`);
  const known = new Map<string, { assets: AiAsset[]; trs: Trs | null }>();
  // without the remembered readings every refresh would read everything again and burn the free quota: stop
  if (!r || !r.ok) { aiStats.error = `news_ai read failed${r ? ` (${r.status})` : ""}`; return; }
  for (const x of (await r.json()) as { item_id: string; assets: AiAsset[]; trs: Trs | null }[]) known.set(x.item_id, x);
  for (const i of items) { const k = known.get(i.id); if (k) { i.ai = k.assets; if (k.trs) i.trs = k.trs; } }
  if (!KEY) return;
  // the strongest stories first (they lead the page), then the newest; the rest are read on the next refreshes
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const fresh = items
    // not read yet, or read before the three-language translations existed
    .filter((i) => !known.get(i.id)?.trs && Date.now() - +new Date(i.date) < 2 * 864e5)
    .sort((a, b) => rank[a.impact.level] - rank[b.impact.level] || +new Date(b.date) - +new Date(a.date))
    .slice(0, 60);
  // Groq retires models often (llama-3.3-70b-versatile was shut down in 2026): GROQ_MODEL overrides, else the
  // first of these that answers.
  const models = [Deno.env.get("GROQ_MODEL"), "openai/gpt-oss-120b", "openai/gpt-oss-20b"].filter(Boolean) as string[];
  let model = models[0];
  const ask = (m: string, batch: Item[]) => fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` },
    body: JSON.stringify({
      model: m, temperature: 0, response_format: { type: "json_object" },
      ...(m.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: [{ role: "system", content: AI_SYSTEM }, { role: "user", content: aiPrompt(batch) }],
    }),
    signal: AbortSignal.timeout(25000),
  });
  // 15 a call: three translations per headline make long answers
  for (let k = 0; k < fresh.length; k += 15) {
    const batch = fresh.slice(k, k + 15);
    try {
      let res = await ask(model, batch);
      // a retired or unknown model: try the next one
      while (!res.ok && (res.status === 400 || res.status === 404) && models.indexOf(model) < models.length - 1) {
        const body = await res.text();
        if (!/model/i.test(body)) { aiStats.error = `${res.status} ${body.slice(0, 160)}`; break; }
        model = models[models.indexOf(model) + 1];
        res = await ask(model, batch);
      }
      if (!res.ok) { aiStats.error ??= `${res.status} ${(await res.text()).slice(0, 160)}`; break; }
      const content = ((await res.json()) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content ?? "";
      const out = parseAi(content, batch.length);
      const tr = parseAiTr(content, batch.length);
      batch.forEach((i, n) => { i.ai = out[n]; if (Object.keys(tr[n]).length) i.trs = tr[n]; });
      const w = await rest("news_ai?on_conflict=item_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(batch.map((i, n) => ({ item_id: i.id, assets: out[n], trs: Object.keys(tr[n]).length ? tr[n] : null, model }))) });
      if (w && !w.ok) console.error(`news_ai write: ${w.status}`);
      aiStats.read += batch.length;
      aiStats.model = model;
    } catch (err) { aiStats.error = err instanceof Error ? err.message : String(err); break; }
  }
}

// 15-minute bars per ticker, kept 5 minutes (grading and "since the story" moves share them)
const barsKept = new Map<string, { at: number; bars: ReturnType<typeof barsOf> }>();
async function barsFor(t: string): Promise<ReturnType<typeof barsOf> | null> {
  const k = barsKept.get(t);
  if (k && Date.now() - k.at < 5 * 60_000) return k.bars;
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}?interval=15m&range=7d`, { headers: { "User-Agent": PAGE_HEADERS["User-Agent"] }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const bars = barsOf(await res.json());
    barsKept.set(t, { at: Date.now(), bars });
    return bars;
  } catch { return null; }
}

/** How the story's main asset has moved since it came out (last 2 days), from the asset's side (yen up = USD/JPY down). */
async function addMoves(items: Item[]): Promise<void> {
  const recent = items.filter((i) => Date.now() - +new Date(i.date) < 2 * 864e5);
  const pick = (i: Item) => i.impact.assets.find((a) => tickerOf(a.sym));
  const tickers = [...new Set(recent.map((i) => { const a = pick(i); return a ? tickerOf(a.sym)!.t : null; }).filter(Boolean))] as string[];
  const got = new Map<string, ReturnType<typeof barsOf>>();
  await Promise.all(tickers.map(async (t) => { const b = await barsFor(t); if (b?.length) got.set(t, b); }));
  for (const i of recent) {
    const a = pick(i); if (!a) continue;
    const tk = tickerOf(a.sym)!, b = got.get(tk.t); if (!b) continue;
    const t0 = +new Date(i.date), last = b[b.length - 1];
    // no trading since the story (market closed: weekend, night): no move to show yet
    if (!last || last.t <= t0 + 15 * 60_000) continue;
    const p0 = priceAt(b, t0), p1 = last.c;
    if (!p0 || !p1) continue;
    const pct = ((p1 - p0) / p0) * 100 * (tk.inv ? -1 : 1);
    i.move = { sym: a.sym, pct: Math.round(pct * 100) / 100 };
  }
}

let gradedAt = 0;
export let gradeStats: { pending: number; graded: number; failedTickers: string[] } = { pending: 0, graded: 0, failedTickers: [] };
type CallRow = { item_id: string; sym: string; method: string; title: string; source: string | null; published: string; level: string; dir: "up" | "down"; move_1h: number | null; move_4h: number | null; res_1h: string | null; res_4h: string | null; graded_at: string | null };
/** Grades calls older than 4 h (at most every 10 minutes, 200 at a time). */
async function gradeCalls(): Promise<void> {
  if (Date.now() - gradedAt < 10 * 60_000) return;
  gradedAt = Date.now();
  const before = new Date(Date.now() - 4.25 * 3_600_000).toISOString(), after = new Date(Date.now() - 6 * 864e5).toISOString();
  const r = await rest(`news_calls?select=*&graded_at=is.null&published=lt.${before}&published=gt.${after}&order=published.asc&limit=200`);
  if (!r || !r.ok) return;
  const rows = (await r.json()) as CallRow[];
  gradeStats = { pending: rows.length, graded: 0, failedTickers: [] };
  if (!rows.length) return;
  const tickers = [...new Set(rows.map((x) => tickerOf(x.sym)?.t).filter(Boolean))] as string[];
  const bars = new Map<string, ReturnType<typeof barsOf>>();
  await Promise.all(tickers.map(async (t) => {
    const b = await barsFor(t);
    if (b) bars.set(t, b); else gradeStats.failedTickers.push(t);
  }));
  const done: CallRow[] = [];
  for (const row of rows) {
    const tk = tickerOf(row.sym);
    const b = tk && bars.get(tk.t);
    if (!tk || !b) continue;
    const at = +new Date(row.published);
    const p0 = priceAt(b, at), p1 = priceAt(b, at + 3_600_000), p4 = priceAt(b, at + 4 * 3_600_000);
    const one = p0 && p1 ? grade(row.dir, p0, p1, tk.inv, tk.noise) : null;
    const four = p0 && p4 ? grade(row.dir, p0, p4, tk.inv, tk.noise) : null;
    // markets closed at the time (weekend, holiday): give up after 2 days, else try again later
    if (!four && Date.now() - at < 2 * 864e5) continue;
    done.push({ ...row, move_1h: one?.move ?? null, res_1h: one?.res ?? "nodata", move_4h: four?.move ?? null, res_4h: four?.res ?? "nodata", graded_at: new Date().toISOString() });
  }
  if (!done.length) return;
  const w = await rest("news_calls?on_conflict=item_id,sym,method", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(done) });
  if (w && !w.ok) console.error(`news_calls grade: ${w.status} ${(await w.text()).slice(0, 200)}`);
  else gradeStats.graded = done.length;
}

let accCache: { at: number; body: unknown } | null = null;
/** Hit rates of the last 90 days, at 4 h and 1 h, overall and per asset. */
async function accuracy(): Promise<unknown> {
  if (accCache && Date.now() - accCache.at < 10 * 60_000) return accCache.body;
  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const r = await rest(`news_calls?select=sym,method,res_1h,res_4h&graded_at=not.is.null&published=gt.${since}&limit=20000`);
  if (!r || !r.ok) return { h4: tally([]), h1: tally([]) };
  const rows = (await r.json()) as { sym: string; method: string; res_1h: Res | null; res_4h: Res | null }[];
  const of = (m: string) => { const x = rows.filter((y) => (y.method ?? "rules") === m); return { h4: tally(x.map((y) => ({ sym: y.sym, res: y.res_4h }))), h1: tally(x.map((y) => ({ sym: y.sym, res: y.res_1h }))) }; };
  // h4 / h1 stay the word rules (what the page shows today); ai is the AI reading, graded the same way
  const body = { ...of("rules"), ai: of("ai"), since };
  accCache = { at: Date.now(), body };
  return body;
}

// ---------- Economic calendar (public weekly JSON feed) ----------
export interface CalEvent { id: string; time: string; currency: string; title: string; impact: "high" | "medium" | "low" | "none" | "holiday"; previous: string; forecast: string; actual: string }
const CAL_URLS = ["https://nfs.faireconomy.media/ff_calendar_thisweek.json", "https://nfs.faireconomy.media/ff_calendar_nextweek.json"];
let calCache: { at: number; events: CalEvent[]; ok: boolean } | null = null;

// Only high/medium/low carry a dot on the calendar; "none" and "holiday" are never shown, so they are not worth a row.
async function upsertCalEvents(events: CalEvent[]): Promise<void> {
  const SB = Deno.env.get("SUPABASE_URL") ?? "";
  const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const rows = events
    .filter((e): e is CalEvent & { impact: "high" | "medium" | "low" } => e.impact === "high" || e.impact === "medium" || e.impact === "low")
    .map((e) => ({ id: e.id, time: e.time, currency: e.currency, title: e.title, impact: e.impact, previous: e.previous, forecast: e.forecast, actual: e.actual, updated_at: new Date().toISOString() }));
  if (!SB || !SR || !rows.length) return;
  try {
    const res = await fetch(`${SB}/rest/v1/econ_events?on_conflict=id`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": `Bearer ${SR}`,
        "apikey": SR,
        "prefer": "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error(`econ_events upsert failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  } catch (err) {
    console.error(`econ_events upsert error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function normalizeCal(rows: unknown): CalEvent[] {
  if (!Array.isArray(rows)) return [];
  const out: CalEvent[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const d = new Date(String(r.date ?? ""));
    const title = String(r.title ?? "").trim();
    const cur = String(r.country ?? "").trim().toUpperCase();
    if (!title || isNaN(+d) || !/^[A-Z]{2,4}$/.test(cur)) continue;
    const imp = String(r.impact ?? "").toLowerCase();
    const impact = imp === "high" || imp === "medium" || imp === "low" || imp === "holiday" ? imp : "none";
    out.push({
      id: `${d.toISOString()}|${cur}|${title}`, time: d.toISOString(), currency: cur, title, impact,
      previous: String(r.previous ?? ""), forecast: String(r.forecast ?? ""), actual: String(r.actual ?? ""),
    });
  }
  return out;
}

async function loadCalendar() {
  if (calCache && Date.now() - calCache.at < 15 * 60_000) return calCache;
  const parts = await Promise.all(
    CAL_URLS.map(async (u) => {
      try {
        const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MizanCalendar/1.0)" }, signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(String(r.status));
        return { ok: true, ev: normalizeCal(await r.json()) };
      } catch {
        return { ok: false, ev: [] as CalEvent[] };
      }
    }),
  );
  const events = parts.flatMap((p) => p.ev).sort((a, b) => +new Date(a.time) - +new Date(b.time));
  // Keep the last good data if a refresh fails entirely.
  calCache = events.length || !calCache ? { at: Date.now(), events, ok: parts.some((p) => p.ok) } : { ...calCache, at: Date.now() - 10 * 60_000 };
  // Awaited (not fire-and-forget): the edge runtime may tear down this request's
  // execution context right after the Response is returned, which would silently
  // kill an un-awaited background write before it reaches Postgres.
  if (events.length) await upsertCalEvents(events);
  return calCache;
}

// ---------- only what can move a market ----------
// Market sources (forex, crypto, commodities, central banks) always stay. Every other source (CNBC, Reuters-style
// business desks, Arabic business pages, general outlets) must name something traders watch: an asset, a market,
// rates and data, energy, trade, war and sanctions, or the big geopolitical players (countries and leaders).
// Lifestyle (parenting, health, careers, travel...) and sport never stay, from any source.
const MARKET_SOURCES = new Set([
  "investingLive", "FXStreet", "Cointelegraph", "CoinDesk", "Kitco", "OilPrice", "Decrypt", "The Block",
  "Federal Reserve", "ECB", "Bank of England", "Bank of Japan", "Reserve Bank of Australia", "Bank of Canada",
  "Reserve Bank of New Zealand", "Swiss National Bank", "US BEA",
]);
const SPORT = /\b(premier league|champions league|la liga|serie a|bundesliga|ligue 1|football|soccer|nba|nfl|nhl|tennis|wimbledon|formula (?:1|one)|grand prix|olympics?|world cup|cricket|golf|lineups?|kick-?off|transfer window)\b/i;
const SPORT_AR = /(كرة القدم|مباراة|مباريات|الدوري|كأس العالم|كأس ملك|ريال مدريد|برشلونة|ليفربول|تشيلسي|المنتخب|منتخب|لاعب|ركلات|البطولة)/;
const LIFESTYLE = /\b(parent\w*|kids|toddlers?|teens?|school stress|habits|dating|marriage|divorce|wellness|workouts?|diets?|recipes?|vacations?|travel tips|happiness|happier|burnout|productivity|morning routine|self-care|longevity|mindset|loneliness|celebrity|hollywood|netflix series|horoscope)\b|^i[’']?(?:ve|m)\b/i;
const LIFESTYLE_AR = /(تربية الأطفال|الأبوة|الأمومة|صحتك|رشاقة|وصفة|وصفات|نصائح للسفر|الزواج|العلاقات الزوجية|النوم الجيد|الحمية|أبراج|مشاهير)/;
const MARKET_WORDS = /\b(oil|crude|brent|wti|gas|lng|coal|opec|gold|silver|copper|metals?|commodit\w+|wheat|dollar|euro|yen|pound|sterling|yuan|franc|currenc\w+|forex|fx|bitcoin|ethereum|crypto\w*|stablecoins?|stocks?|shares|equit\w+|bonds?|yields?|treasur(?:y|ies)|markets?|wall street|nasdaq|s&p|dow|ftse|dax|nikkei|indexes|indices|investors?|traders?|trading|hedge funds?|etfs?|ipo|earnings|revenue|profits?|banks?|banking|economy|economic|inflation|deflation|recession|gdp|cpi|ppi|pmi|payrolls?|jobs report|unemployment|retail sales|interest rates?|rate (?:cut|hike|decision)s?|central banks?|federal reserve|fed|ecb|boe|boj|imf|debt|deficit|budget|tariffs?|trade (?:war|deal|talks)|exports?|imports?|sanctions?|war|ceasefire|missiles?|drones?|air ?strikes?|attacks?|blockade|shipping|red sea|hormuz|houthis?|nuclear|iran|iraq|israel|gaza|lebanon|syria|yemen|saudi|qatar|uae|russia|ukraine|china|taiwan|north korea|white house|trump|putin|xi|netanyahu|zelensky)\b/i;
const MARKET_WORDS_AR = /(نفط|النفط|خام|برنت|غاز|الغاز|أوبك|ذهب|الذهب|فضة|معادن|سلع|دولار|الدولار|يورو|اليورو|الين|الجنيه|عملة|عملات|العملات|بيتكوين|كريبتو|أسهم|الأسهم|سندات|عوائد|بورصة|البورصة|سوق|أسواق|الأسواق|مستثمر|المستثمرين|تداول|أرباح|إيرادات|بنك|بنوك|البنوك|مصرف|اقتصاد|الاقتصاد|اقتصادي|تضخم|التضخم|ركود|الناتج المحلي|البطالة|فائدة|الفائدة|البنك المركزي|الفيدرالي|المركزي الأوروبي|صندوق النقد|ديون|الديون|عجز|ميزانية|رسوم جمركية|الرسوم الجمركية|تجارة|التجارة|صادرات|واردات|عقوبات|العقوبات|حرب|الحرب|هدنة|وقف إطلاق النار|صواريخ|صاروخ|مسيرة|مسيّرة|غارة|غارات|هجوم|نووي|النووي|الشحن|البحر الأحمر|هرمز|الحوثي|الحوثيين|إيران|العراق|إسرائيل|غزة|لبنان|سوريا|اليمن|السعودية|قطر|الإمارات|روسيا|أوكرانيا|الصين|تايوان|كوريا الشمالية|البيت الأبيض|ترامب|بوتين|نتنياهو|زيلينسكي)/;
export function relevant(i: Item): boolean {
  const text = `${i.title} ${i.summary}`;
  if (SPORT.test(text) || SPORT_AR.test(text)) return false;
  if (LIFESTYLE.test(i.title) || LIFESTYLE_AR.test(i.title)) return false;
  if (i.sources.some((s) => MARKET_SOURCES.has(s))) return true;
  return MARKET_WORDS.test(i.title) || MARKET_WORDS_AR.test(i.title) || ((MARKET_WORDS.test(i.summary) || MARKET_WORDS_AR.test(i.summary)) && i.impact.assets.length > 0);
}

// ---------- covers for stories whose feed gives no picture ----------
// The article page's share picture (og:image / twitter:image: what a link preview shows), for the newest stories only,
// remembered per link so a page is read once.
const COVER_TRIES = 80, COVER_PARALLEL = 12;
const coverOf = new Map<string, string | null>();
const PAGE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,ar;q=0.8",
};
/** How the last round of cover look-ups went, per source: [found, tried] (sent along, to see who blocks). */
let coverStats: Record<string, [number, number]> = {};

/** The share picture named in an article page's <head>, or undefined. */
export function shareImage(html: string, base: string): string | undefined {
  const head = html.slice(0, 200_000);
  const m =
    head.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]*content=["']([^"']+)["']/i) ??
    head.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/i);
  if (!m) return undefined;
  try {
    const u = new URL(ents(m[1]), base).href;
    return u.startsWith("https://") ? u : undefined;
  } catch {
    return undefined;
  }
}

async function addCovers(items: Item[]) {
  // a source whose pages gave nothing last round (3 tries or more) is skipped: it blocks us, no time lost on it
  const blocked = new Set(Object.entries(coverStats).filter(([, [f, n]]) => f === 0 && n >= 3).map(([src]) => src));
  const todo = items.filter((i) => !i.image && !(blocked.has(i.sources[0]) && !coverOf.has(i.url))).slice(0, COVER_TRIES);
  const stats: Record<string, [number, number]> = {};
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const it = todo[next++];
      if (coverOf.has(it.url)) { it.image = coverOf.get(it.url) ?? undefined; continue; }
      let img: string | undefined;
      try {
        // asked like an ordinary browser would: several publishers turn away anything that looks like a script
        const r = await fetch(it.url, { headers: PAGE_HEADERS, redirect: "follow", signal: AbortSignal.timeout(4000) });
        if (r.ok && (r.headers.get("content-type") ?? "").includes("html")) img = shareImage(await r.text(), r.url || it.url);
      } catch { /* no cover */ }
      coverOf.set(it.url, img ?? null);
      if (img) it.image = img;
      const st = (stats[it.sources[0]] ??= [0, 0]);
      st[1]++; if (img) st[0]++;
    }
  };
  await Promise.all(Array.from({ length: COVER_PARALLEL }, worker));
  coverStats = stats;
  if (coverOf.size > 2000) for (const k of [...coverOf.keys()].slice(0, 1000)) coverOf.delete(k); // keep it small
}

let cache: { at: number; items: Item[]; failed: string[] } | null = null;

async function load() {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache;
  const failed: string[] = [];
  const results = await Promise.all(
    FEEDS.map(async (f) => {
      // each address in turn: the first that answers with items wins
      for (const url of f.urls) {
        try {
          const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MizanNews/1.0; +https://github.com/nouraouichi6699-cmd)", Accept: "application/rss+xml, application/xml, text/xml, */*" }, signal: AbortSignal.timeout(8000) });
          if (!r.ok) continue;
          const items = parseRss(await r.text(), f);
          if (items.length) return items;
        } catch { /* next address */ }
      }
      failed.push(f.source);
      return [];
    }),
  );
  const items = merge(results.flat().filter(relevant)).slice(0, 200);
  await addCovers(items);
  await aiRead(items);
  await recordCalls(items);
  cache = { at: Date.now(), items, failed };
  return cache;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let type = "news";
  try {
    if (req.method === "POST") type = (await req.json())?.type ?? "news";
  } catch { /* no body */ }
  if (type === "calendar") {
    const { events, ok, at } = await loadCalendar();
    return new Response(JSON.stringify({ events, ok, updated: new Date(at).toISOString() }), {
      headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
  }
  if (type === "accuracy") {
    return new Response(JSON.stringify(await accuracy()), { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=600" } });
  }
  const { items, failed, at } = await load();
  await Promise.all([gradeCalls(), addMoves(items)]);
  return new Response(JSON.stringify({ items, failed, updated: new Date(at).toISOString(), sources: FEEDS.map((f) => f.source), covers: coverStats, grading: gradeStats, ai: aiStats }), {
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
  });
});
