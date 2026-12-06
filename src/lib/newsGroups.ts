// Grouping helpers for the news list: time groups, related-story clusters and the Markets / World lanes.

export type Bucket = "hour" | "today" | "yesterday" | "twodays" | "older";

/** Which time group a story falls in: the last hour, earlier today, yesterday, two days ago, or older (local days). */
export function bucketOf(iso: string, now = new Date()): Bucket {
  const d = new Date(iso);
  if (+now - +d < 3_600_000) return "hour";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  return diff <= 0 ? "today" : diff === 1 ? "yesterday" : diff === 2 ? "twodays" : "older";
}

const STOP = new Set(
  "the a an and or but for with from into over after before about this that these those will would could should says said than then there their they them have has had been being were was are is its it's not new more most just also amid under while what when where which who why how first last says report reports year years week".split(" "),
);
const STOP_AR = new Set(["في", "من", "على", "إلى", "عن", "مع", "بعد", "قبل", "حول", "بين", "التي", "الذي", "هذا", "هذه", "ذلك", "تلك", "رغم", "عند", "منذ", "خلال", "أن", "إن", "قد", "لا", "ما", "كان", "يكون", "وسط"]);

/** The words of a title that carry its subject. `names` are the capitalised ones (people, firms, places). */
export function keyWords(title: string): { words: Set<string>; names: Set<string> } {
  const words = new Set<string>(), names = new Set<string>();
  const raw = title.replace(/[’']s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  raw.forEach((w) => {
    if (/[؀-ۿ]/.test(w)) {
      const s = w.replace(/^(و|ف|ب|ل)?ال/, "");
      if (s.length >= 3 && !STOP_AR.has(w)) words.add(s);
      return;
    }
    const low = w.toLowerCase();
    if (low.length < 3 || STOP.has(low) || /^\d+$/.test(low)) return;
    words.add(low);
    if (/^\p{Lu}/u.test(w) && low.length >= 3) names.add(low);
  });
  return { words, names };
}

/** Two titles tell the same story: 2+ shared subject words with a shared name, or 3+ when either title names no one
 *  (two titles naming different people or firms, like "Fed holds rates" and "ECB holds rates", never join). */
export function sameStory(a: string, b: string): boolean {
  const A = keyWords(a), B = keyWords(b);
  let shared = 0, name = false;
  for (const w of A.words) if (B.words.has(w)) { shared++; if (A.names.has(w) && B.names.has(w)) name = true; }
  if (name) return shared >= 2;
  return shared >= 3 && (A.names.size === 0 || B.names.size === 0);
}

/** Folds related stories under the newest one (input newest first; only within `windowMs` of each other). */
export function clusterSimilar<T extends { title: string; date: string }>(items: T[], windowMs = 24 * 3_600_000): { lead: T; more: T[] }[] {
  const out: { lead: T; more: T[] }[] = [];
  for (const i of items) {
    const home = out.find((c) => Math.abs(+new Date(c.lead.date) - +new Date(i.date)) <= windowMs && [c.lead, ...c.more].some((x) => sameStory(x.title, i.title)));
    if (home) home.more.push(i);
    else out.push({ lead: i, more: [] });
  }
  return out;
}

export type Lane = "markets" | "world";
/** Markets: anything tied to an asset or filed under forex, crypto or the economy. World: the rest (geopolitics). */
export function laneOf(i: { category: string; impact?: { assets?: unknown[] } }): Lane {
  return i.category !== "geopolitics" || (i.impact?.assets ?? []).length > 0 ? "markets" : "world";
}
