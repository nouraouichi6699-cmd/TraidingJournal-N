// Reports > Trade outcomes: how trades went for each logged mood and each mistake tag, against the period's average.
import { useMemo, useState } from "react";
import { Brain } from "lucide-react";
import type { Lang, Trade } from "../types";
import { moodEmoji, moodName } from "../lib/dayNotes";
import { MISTAKES, readMistakes } from "../lib/tradeMistakes";
import { readMoods } from "../lib/tradeMood";
import { MIN_SAMPLE, mistakeStats, moodStats, type PsychRow } from "../lib/psychStats";
import { fmtMoney } from "../lib/money";
import { usePrivacy } from "../usePrivacy";
import { cardBg } from "./metricUi";
import { GREEN, RED } from "./dashWidgets";

type L3 = readonly [string, string, string];
const TX = {
  title: ["Psychology vs results", "النفسية مقابل النتائج", "Psychologie et résultats"],
  sub: ["How your trades went for each mood and each mistake you logged.", "كيف كانت صفقاتك حسب كل مزاج وكل خطأ سجّلته.", "Vos résultats selon chaque humeur et chaque erreur notée."],
  mood: ["Mood", "المزاج", "Humeur"],
  before: ["Before", "قبل", "Avant"],
  after: ["After", "بعد", "Après"],
  mistakes: ["Mistakes", "الأخطاء", "Erreurs"],
  clean: ["No mistake tagged", "بدون خطأ مسجّل", "Sans erreur notée"],
  trades: ["trades", "صفقات", "trades"],
  win: ["win", "ربح", "gain"],
  avg: ["All trades", "كل الصفقات", "Tous les trades"],
  few: ["few trades", "صفقات قليلة", "peu de trades"],
  logged: ["logged on {n} of {t} trades", "مسجّل في {n} من {t} صفقة", "noté sur {n} trades sur {t}"],
  noMood: ["No mood logged yet. Add one from a trade's replay (before / after).", "لم تسجّل أي مزاج بعد. أضفه من إعادة مشاهدة الصفقة (قبل / بعد).", "Aucune humeur notée. Ajoutez-la depuis le replay d'un trade (avant / après)."],
  noMistake: ["No mistake tagged yet. Tag them from a trade's replay.", "لم تسجّل أي خطأ بعد. سجّله من إعادة مشاهدة الصفقة.", "Aucune erreur notée. Ajoutez-les depuis le replay d'un trade."],
  worstMood: ["Hardest mood: {m}: {w}% win rate against {b}% overall.", "أصعب مزاج: {m}: نسبة ربح {w}% مقابل {b}% في المجمل.", "Humeur la plus difficile : {m} : {w} % de gains contre {b} % en tout."],
  worstMistake: ["Costliest mistake: {m}: {net} over {n} trades.", "أغلى خطأ: {m}: {net} على {n} صفقات.", "Erreur la plus coûteuse : {m} : {net} sur {n} trades."],
} satisfies Record<string, L3>;

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const pct = (v: number) => Math.round(v);

function Row({ label, r, base, money, lang, L }: { label: string; r: PsychRow<string>; base: number | null; money: (v: number) => string; lang: Lang; L: (x: L3) => string }) {
  const few = r.n < MIN_SAMPLE;
  return (
    <li className={`rounded-xl border border-border p-3 ${few ? "opacity-60" : ""}`} style={{ background: "color-mix(in srgb, var(--text) 4%, transparent)" }}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-semibold">{label}</span>
        <span dir="ltr" className="tnum shrink-0 text-sm font-bold" style={{ color: r.net > 0 ? GREEN : r.net < 0 ? RED : undefined }}>{money(r.net)}</span>
      </div>
      {/* Win rate against the period's average (the tick). */}
      <div dir="ltr" className="relative mt-2 h-1.5 rounded-full" style={{ background: "var(--gauge-track)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, r.winRate)}%`, background: base != null && r.winRate < base ? RED : GREEN }} />
        {base != null && <span aria-hidden="true" className="absolute -top-1 h-3.5 w-0.5 rounded-full" style={{ left: `calc(${base}% - 1px)`, background: "var(--text)" }} />}
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[11px] text-muted">
        <span className="tnum">{r.n} {L(TX.trades)}{few ? ` · ${L(TX.few)}` : ""}</span>
        <span className="tnum" dir={lang === "ar" ? "rtl" : "ltr"}>{pct(r.winRate)}% {L(TX.win)}</span>
      </div>
    </li>
  );
}

export default function PsychologySection({ lang, trades, currency = null }: { lang: Lang; trades: Trade[]; currency?: string | null }) {
  const L = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const { hidden } = usePrivacy();
  const money = (v: number) => (hidden ? "••••" : fmtMoney(v, { sign: true, currency }));
  const [when, setWhen] = useState<"before" | "after">("before");
  const ms = useMemo(() => moodStats(trades, readMoods(), when), [trades, when]);
  const mk = useMemo(() => mistakeStats(trades, readMistakes()), [trades]);
  if (!ms.total) return null;

  const tagName = (id: string) => MISTAKES.find((m) => m.id === id)?.label[lang] ?? id;
  const moodLabel = (id: string) => `${moodEmoji(id) ?? ""} ${moodName(id as never, lang)}`;
  const base = ms.base.winRate;
  // Findings only from rows with enough trades.
  const hard = ms.moods.filter((r) => r.n >= MIN_SAMPLE && base != null && r.winRate < base).sort((a, b) => a.winRate - b.winRate)[0];
  const cost = mk.mistakes.find((r) => r.n >= MIN_SAMPLE && r.net < 0);
  const tabBtn = (w: "before" | "after") => (
    <button key={w} type="button" role="radio" aria-checked={when === w} onClick={() => setWhen(w)}
      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${when === w ? "bg-primary-tint text-primary" : "text-muted hover:text-text"}`}>{L(TX[w])}</button>
  );

  return (
    <section className="rounded-2xl border border-border p-5" style={cardBg}>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-tint text-primary"><Brain size={18} /></span>
        <div><div className="font-heading text-sm font-semibold text-primary">{L(TX.title)}</div><div className="text-xs text-muted">{L(TX.sub)}</div></div>
      </div>

      {(hard || cost) && (
        <div className="mb-4 space-y-1 rounded-xl border p-3 text-sm" style={{ borderColor: "color-mix(in srgb, var(--loss) 40%, transparent)", background: "color-mix(in srgb, var(--loss) 6%, transparent)" }}>
          {hard && base != null && <p>{fill(L(TX.worstMood), { m: moodLabel(hard.id), w: pct(hard.winRate), b: pct(base) })}</p>}
          {cost && <p>{fill(L(TX.worstMistake), { m: tagName(cost.id), net: money(cost.net), n: cost.n })}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">{L(TX.mood)}</div>
              <div className="text-[11px] text-muted">{fill(L(TX.logged), { n: ms.tagged, t: ms.total })}</div>
            </div>
            <div role="radiogroup" aria-label={L(TX.mood)} className="flex gap-1 rounded-xl border border-border p-0.5">{tabBtn("before")}{tabBtn("after")}</div>
          </div>
          {ms.moods.length ? (
            <ul className="space-y-2">
              {ms.moods.map((r) => <Row key={r.id} label={moodLabel(r.id)} r={r} base={base} money={money} lang={lang} L={L} />)}
              <li className="px-1 pt-1 text-[11px] text-muted">▮ {L(TX.avg)}: <span className="tnum">{base != null ? pct(base) : "-"}% {L(TX.win)}</span></li>
            </ul>
          ) : <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">{L(TX.noMood)}</p>}
        </div>

        <div>
          <div className="mb-2">
            <div className="text-sm font-semibold">{L(TX.mistakes)}</div>
            <div className="text-[11px] text-muted">{fill(L(TX.logged), { n: mk.tagged, t: mk.total })}</div>
          </div>
          {mk.mistakes.length ? (
            <ul className="space-y-2">
              {mk.mistakes.map((r) => <Row key={r.id} label={tagName(r.id)} r={r} base={base} money={money} lang={lang} L={L} />)}
              {mk.clean && <Row label={`✓ ${L(TX.clean)}`} r={mk.clean} base={base} money={money} lang={lang} L={L} />}
            </ul>
          ) : <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">{L(TX.noMistake)}</p>}
        </div>
      </div>
    </section>
  );
}
