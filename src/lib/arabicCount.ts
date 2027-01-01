/**
 * Arabic nouns change with the number before them: "صفقة واحدة", "صفقتان", "5 صفقات", "12 صفقة"; "3 أيام", "14 يومًا".
 * The sentences keep one form ("{n} صفقة") and this puts the right one in, once the number is known. Other languages and
 * words pass through unchanged, and applying it twice changes nothing.
 */
type Forms = { one: string; two: string; twoAfter: string; few: string; many: string; hundred: string };
const NOUNS: Record<string, Forms> = {
  "صفقة": { one: "صفقة واحدة", two: "صفقتان", twoAfter: "صفقتين", few: "صفقات", many: "صفقة", hundred: "صفقة" },
  "يوم": { one: "يوم واحد", two: "يومان", twoAfter: "يومين", few: "أيام", many: "يومًا", hundred: "يوم" },
  "مقياس": { one: "مقياس واحد", two: "مقياسان", twoAfter: "مقياسين", few: "مقاييس", many: "مقياسًا", hundred: "مقياس" },
  "متداول": { one: "متداول واحد", two: "متداولان", twoAfter: "متداولين", few: "متداولين", many: "متداولًا", hundred: "متداول" },
};
// the number (maybe inside the isolates of ltrNumbers), a space, the noun, and the two words that change with it
const COUNT = /(?<![\d.,])(\u2066?)(\d[\d,]*)(\u2069?) (صفقة|يوم|مقياس|متداول)( مغلقة| تداول)?(?![\u0600-\u06FF])/g;

export const arCounts = (s: string): string =>
  s.replace(COUNT, (all: string, open: string, num: string, close: string, noun: string, tail = "", at: number) => {
    const n = Number(num.replace(/,/g, "")), f = NOUNS[noun], last = n % 100;
    const starts = at === 0 || /[·(:،.]\s*$/.test(s.slice(0, at)); // at the head of a phrase "صفقتان", after a word "صفقتين"
    if (n === 0) return all;
    if (n === 1) return tail ? `${noun}${tail} ${noun === "صفقة" ? "واحدة" : "واحد"}` : f.one;
    if (n === 2) {
      if (tail === " مغلقة") return starts ? `${f.two} مغلقتان` : `${f.twoAfter} مغلقتين`;
      if (tail === " تداول") return (starts ? f.two : f.twoAfter).slice(0, -1) + tail; // "يوما تداول", "يومي تداول"
      return starts ? f.two : f.twoAfter;
    }
    const form = last >= 3 && last <= 10 ? f.few : last < 3 ? f.hundred : tail === " تداول" ? noun : f.many;
    return `${open}${num}${close} ${form}${tail}`;
  });
