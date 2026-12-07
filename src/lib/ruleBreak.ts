// Live check of an open trade against the rules the trader adopted in the Advisor (synced setting
// "mizan-advisor-rules"): which of them the entry already breaks, so the bell can say so while the trade is still open.
// Only what is known at the entry counts: the day, the hour, the market, the side, how many trades came before it that
// day, and the day's closed results before it (losses in a row, daily loss, daily gain). Stops and targets are left to
// the closed-trade review. Wall times (broker clock), read as UTC like everywhere in the journal.
import type { Lang, Trade } from "../types";
import type { Rules } from "./whatif";

export type RuleKey = "days" | "hours" | "symbols" | "side" | "maxDay" | "streak" | "dayLoss" | "dayGain";
export interface Broken { key: RuleKey; detail: string }

const ms = (w: string | null | undefined) => (w ? Date.parse(`${w.slice(0, 16).replace(" ", "T")}Z`) : NaN);
const dayOf = (w: string | null | undefined) => (w ?? "").slice(0, 10);
const hourOf = (w: string | null | undefined) => Number((w ?? "").slice(11, 13));
const weekday = (w: string) => (new Date(`${w.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
const inHours = (h: number, [from, to]: [number, number]) => (from < to ? h >= from && h < to : h >= from || h < to);
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

const W: Record<Lang, (d: number) => string> = {
  en: (d) => new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + d))),
  ar: (d) => new Intl.DateTimeFormat("ar", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + d))),
  fr: (d) => new Intl.DateTimeFormat("fr", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + d))),
};
const TXT: Record<RuleKey, Record<Lang, string>> = {
  days: { en: "no trades on {d}", ar: "لا تداول يوم {d}", fr: "pas de trade le {d}" },
  hours: { en: "no entries from {a} to {b}", ar: "لا دخول من {a} إلى {b}", fr: "pas d'entrée de {a} à {b}" },
  symbols: { en: "leave {s} aside", ar: "اترك {s} جانباً", fr: "{s} mis de côté" },
  side: { en: "{s} only", ar: "{s} فقط", fr: "seulement des {s}" },
  maxDay: { en: "at most {n} trades a day", ar: "{n} صفقات كحد أقصى في اليوم", fr: "au plus {n} trades par jour" },
  streak: { en: "stop after {n} losses in a row", ar: "توقّف بعد {n} خسائر متتالية", fr: "arrêt après {n} pertes d'affilée" },
  dayLoss: { en: "stop for the day once down {v}", ar: "توقّف عندما تخسر {v} في اليوم", fr: "arrêt dès {v} de perte du jour" },
  dayGain: { en: "stop for the day once up {v}", ar: "توقّف عندما تربح {v} في اليوم", fr: "arrêt dès {v} de gain du jour" },
};
const SIDE: Record<string, Record<Lang, string>> = { long: { en: "longs", ar: "الشراء", fr: "achats" }, short: { en: "shorts", ar: "البيع", fr: "ventes" } };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

/** The adopted rules `t` breaks at its entry. `same`: the account's other trades (any status). */
export function brokenAtEntry(t: Trade, same: Trade[], rules: Partial<Rules>, lang: Lang, money: (v: number) => string = String): Broken[] {
  const out: Broken[] = [];
  const at = t.entryTime;
  if (!at) return out;
  const L = (k: RuleKey, v: Record<string, string | number> = {}) => out.push({ key: k, detail: fill(TXT[k][lang], v) });
  if (rules.skipDays?.includes(weekday(at))) L("days", { d: W[lang](weekday(at)) });
  if (rules.hours && !inHours(hourOf(at), rules.hours)) L("hours", { a: hh(rules.hours[1]), b: hh(rules.hours[0]) }); // the rule keeps [from, to): the gap is [to, from)
  if (rules.skipSymbols?.includes(t.symbol)) L("symbols", { s: t.symbol });
  if (rules.side && rules.side !== "both" && t.side !== rules.side) L("side", { s: SIDE[rules.side][lang] });
  // the day so far: trades entered before this one, and the closed ones among them in closing order
  const day = dayOf(at), t0 = ms(at);
  const before = same.filter((x) => x.key !== t.key && x.accountId === t.accountId && dayOf(x.entryTime) === day && ms(x.entryTime) < t0);
  if (rules.maxDay != null && before.length >= rules.maxDay) L("maxDay", { n: rules.maxDay });
  const closed = before.filter((x) => x.status === "closed" && x.pnl != null && ms(x.exitTime) <= t0).sort((a, b) => ms(a.exitTime) - ms(b.exitTime));
  if (rules.streak != null) {
    let run = 0;
    for (const x of closed) run = (x.pnl as number) < 0 ? run + 1 : 0;
    if (run >= rules.streak) L("streak", { n: rules.streak });
  }
  const net = closed.reduce((s, x) => s + (x.pnl as number), 0);
  if (rules.dayLoss != null && closed.length && net <= -rules.dayLoss) L("dayLoss", { v: money(rules.dayLoss) });
  if (rules.dayGain != null && closed.length && net >= rules.dayGain) L("dayGain", { v: money(rules.dayGain) });
  return out;
}

/** The adopted rules as the Advisor keeps them (entries with a `rules` object). */
export function readAdoptedRules(): Partial<Rules>[] {
  try {
    const v = JSON.parse(localStorage.getItem("mizan-advisor-rules") ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.rules === "object").map((x) => x.rules as Partial<Rules>) : [];
  } catch {
    return [];
  }
}
