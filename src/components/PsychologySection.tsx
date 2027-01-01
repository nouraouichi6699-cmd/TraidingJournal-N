// Reports > Trade outcomes: how trades went for each logged mood and each mistake tag, against the period's average.
import { arCounts } from "../lib/arabicCount";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { AlertTriangle, Brain, ShieldCheck } from "lucide-react";
import { useReduceMotion } from "../useSettings";
import type { Lang, Trade } from "../types";
import { moodEmoji, moodName } from "../lib/dayNotes";
import { MISTAKES, readMistakes } from "../lib/tradeMistakes";
import { readMoods } from "../lib/tradeMood";
import { MIN_SAMPLE, mistakeStats, moodStats, type PsychRow } from "../lib/psychStats";
import { fmtMoney } from "../lib/money";
import { usePrivacy } from "../usePrivacy";
import { cardBg } from "./metricUi";
import { GREEN, RED } from "./dashWidgets";
import { colon } from "../i18n";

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
  hardMood: ["Hardest mood", "أصعب مزاج", "Humeur la plus difficile"],
  hardMoodSub: ["{w}% win rate against {b}% overall", "نسبة ربح {w}% مقابل {b}% في المجمل", "{w} % de gains contre {b} % en tout"],
  costMistake: ["Costliest mistake", "أغلى خطأ", "Erreur la plus coûteuse"],
  costMistakeSub: ["{net} over {n} trades", "{net} على {n} صفقات", "{net} sur {n} trades"],
  bestMood: ["Your best state", "أفضل حالة لك", "Votre meilleur état"],
  bestMoodSub: ["{w}% win rate, {avg} per trade", "نسبة ربح {w}%، {avg} للصفقة", "{w} % de gains, {avg} par trade"],
  pts: ["pts", "نقطة", "pts"],
  avgLine: ["average", "المعدّل", "moyenne"],
  cleanVs: ["Without a tagged mistake: {w}% win rate", "بدون خطأ مسجّل: نسبة ربح {w}%", "Sans erreur notée : {w} % de gains"],
} satisfies Record<string, L3>;

const fill = (s: string, v: Record<string, string | number>) => arCounts(s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")));
const pct = (v: number) => Math.round(v);
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

/** Win rate as a ring around the mood's emoji; the small notch marks the period's overall win rate. */
function Ring({ value, base, color, emoji, still }: { value: number; base: number | null; color: string; emoji: string; still: boolean }) {
  const R = 30, C = 2 * Math.PI * R;
  const notch = base == null ? null : (base / 100) * 2 * Math.PI - Math.PI / 2;
  return (
    <div className="relative h-[76px] w-[76px] shrink-0" dir="ltr">
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="38" cy="38" r={R} fill="none" stroke="var(--gauge-track)" strokeWidth="7" />
        <motion.circle cx="38" cy="38" r={R} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={C}
          initial={{ strokeDashoffset: still ? C * (1 - value / 100) : C }} animate={{ strokeDashoffset: C * (1 - Math.max(0.01, value / 100)) }}
          transition={{ duration: still ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }} style={{ filter: `drop-shadow(0 0 4px ${tint(color, 60)})` }} />
      </svg>
      {notch != null && (
        <span aria-hidden="true" className="absolute h-2.5 w-2.5 rounded-full border-2" style={{ left: 38 + R * Math.cos(notch) - 5, top: 38 + R * Math.sin(notch) - 5, background: "var(--text)", borderColor: "var(--gauge-bg)" }} />
      )}
      <span className="absolute inset-0 grid place-items-center text-[28px] leading-none">{emoji}</span>
    </div>
  );
}

/** "+12 pts" against the overall win rate. */
function Delta({ v, L, rtl }: { v: number; L: (x: L3) => string; rtl: boolean }) {
  const up = v >= 0, c = up ? GREEN : RED;
  return <span dir={rtl ? "rtl" : "ltr"} className="tnum rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ color: c, background: tint(c, 14), boxShadow: `inset 0 0 0 1px ${tint(c, 35)}` }}>{up ? "▲" : "▼"} {Math.abs(pct(v))} {L(TX.pts)}</span>;
}

function MoodTile({ r, base, money, label, emoji, L, i, still, rtl }: { rtl: boolean; r: PsychRow<string>; base: number | null; money: (v: number) => string; label: string; emoji: string; L: (x: L3) => string; i: number; still: boolean }) {
  const few = r.n < MIN_SAMPLE, good = base == null || r.winRate >= base, color = good ? GREEN : RED;
  return (
    <motion.li initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: few ? 0.6 : 1, y: 0 }} transition={{ delay: still ? 0 : 0.06 * i, duration: 0.35 }}
      className="group relative overflow-hidden rounded-2xl border p-3.5 transition-transform hover:-translate-y-0.5"
      style={{ borderColor: tint(color, 30), background: `radial-gradient(120% 90% at 0% 0%, ${tint(color, 14)}, transparent 60%), color-mix(in srgb, var(--text) 3%, transparent)` }}>
      <div className="flex items-center gap-3.5">
        <Ring value={r.winRate} base={base} color={color} emoji={emoji} still={still} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-heading text-[15px] font-bold">{label}</span>
            {base != null && <Delta v={r.winRate - base} L={L} rtl={rtl} />}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="tnum text-2xl font-black" dir="ltr" style={{ color }}>{pct(r.winRate)}%</span>
            <span className="text-[11px] text-muted">{L(TX.win)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted">
            <span className="tnum">{r.n} {L(TX.trades)}{few ? ` · ${L(TX.few)}` : ""}</span>
            <span dir="ltr" className="tnum text-[13px] font-bold" style={{ color: r.net > 0 ? GREEN : r.net < 0 ? RED : undefined }}>{money(r.net)}</span>
          </div>
        </div>
      </div>
    </motion.li>
  );
}

/** One mistake: rank, name, a bar sized by what it cost against the costliest one. */
function CostRow({ r, rank, max, money, label, L, i, still }: { r: PsychRow<string>; rank: number; max: number; money: (v: number) => string; label: string; L: (x: L3) => string; i: number; still: boolean }) {
  const few = r.n < MIN_SAMPLE, loss = r.net < 0, color = loss ? RED : GREEN, w = max ? Math.max(4, (Math.abs(r.net) / max) * 100) : 4;
  return (
    <motion.li initial={still ? false : { opacity: 0, x: 12 }} animate={{ opacity: few ? 0.6 : 1, x: 0 }} transition={{ delay: still ? 0 : 0.06 * i, duration: 0.35 }} className="flex items-center gap-3">
      <span className="tnum grid h-8 w-8 shrink-0 place-items-center rounded-xl text-sm font-black"
        style={rank === 1 && loss ? { background: RED, color: "#fff", boxShadow: `0 6px 16px -6px ${RED}` } : { background: tint(color, 14), color }}>{rank}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{label}</span>
          <span dir="ltr" className="tnum shrink-0 text-sm font-bold" style={{ color: r.net ? color : undefined }}>{money(r.net)}</span>
        </div>
        <div dir="ltr" className="mt-1.5 h-2.5 overflow-hidden rounded-full rtl:[transform:scaleX(-1)]" style={{ background: "var(--gauge-track)" }}>
          <motion.div className="h-full rounded-full" initial={{ width: still ? `${w}%` : 0 }} animate={{ width: `${w}%` }} transition={{ delay: still ? 0 : 0.1 + 0.06 * i, duration: still ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{ background: `linear-gradient(90deg, ${tint(color, 55)}, ${color})` }} />
        </div>
        <div className="mt-1 text-[11px] text-muted"><span className="tnum">{r.n} {L(TX.trades)} · {pct(r.winRate)}% {L(TX.win)}</span>{few ? ` · ${L(TX.few)}` : ""}</div>
      </div>
    </motion.li>
  );
}

/** A headline finding: icon, title, the big value and one line. */
function Insight({ icon, color, title, value, sub }: { icon: React.ReactNode; color: string; title: string; value: string; sub: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border p-4" style={{ borderColor: tint(color, 35), background: `linear-gradient(135deg, ${tint(color, 16)}, ${tint(color, 3)} 70%)` }}>
      <span aria-hidden="true" className="pointer-events-none absolute -end-6 -top-6 h-24 w-24 rounded-full blur-2xl" style={{ background: tint(color, 35) }} />
      <div className="relative flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: tint(color, 20), color, boxShadow: `inset 0 0 0 1px ${tint(color, 40)}` }}>{icon}</span>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color }}>{title}</div>
          <div className="truncate font-heading text-lg font-black">{value}</div>
          <div className="text-xs text-muted">{sub}</div>
        </div>
      </div>
    </div>
  );
}

export default function PsychologySection({ lang, trades, currency = null }: { lang: Lang; trades: Trade[]; currency?: string | null }) {
  const L = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const { hidden } = usePrivacy();
  const still = !!useReduceMotion();
  const money = (v: number) => (hidden ? "••••" : fmtMoney(v, { sign: true, currency }));
  const [when, setWhen] = useState<"before" | "after">("before");
  const ms = useMemo(() => moodStats(trades, readMoods(), when), [trades, when]);
  const mk = useMemo(() => mistakeStats(trades, readMistakes()), [trades]);
  if (!ms.total) return null;

  const tagName = (id: string) => MISTAKES.find((m) => m.id === id)?.label[lang] ?? id;
  const name = (id: string) => moodName(id as never, lang);
  const base = ms.base.winRate;
  // Findings only from rows with enough trades.
  const ok = ms.moods.filter((r) => r.n >= MIN_SAMPLE);
  const hard = ok.filter((r) => base != null && r.winRate < base).sort((a, b) => a.winRate - b.winRate)[0];
  const best = ok.filter((r) => base != null && r.winRate > base && r.id !== hard?.id).sort((a, b) => b.winRate - a.winRate)[0];
  const cost = mk.mistakes.find((r) => r.n >= MIN_SAMPLE && r.net < 0);
  const maxCost = Math.max(0, ...mk.mistakes.map((r) => Math.abs(r.net)));
  const tabBtn = (w: "before" | "after") => (
    <button key={w} type="button" role="radio" aria-checked={when === w} onClick={() => setWhen(w)}
      className={`relative rounded-lg px-3 py-1 text-xs font-semibold transition ${when === w ? "text-primary" : "text-muted hover:text-text"}`}>
      {when === w && <motion.span layoutId="psy-when" className="absolute inset-0 rounded-lg bg-primary-tint" transition={still ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />}
      <span className="relative">{L(TX[w])}</span>
    </button>
  );

  return (
    <section className="relative overflow-hidden rounded-2xl border border-border p-5" style={cardBg}>
      <span aria-hidden="true" className="pointer-events-none absolute -top-24 start-1/3 h-48 w-72 rounded-full blur-3xl" style={{ background: tint("var(--primary)", 12) }} />
      <div className="relative mb-5 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl text-primary" style={{ background: "linear-gradient(135deg, var(--primary-tint), transparent)", boxShadow: `inset 0 0 0 1px ${tint("var(--primary)", 35)}, 0 8px 22px -12px var(--primary)` }}><Brain size={22} /></span>
        <div><div className="font-heading text-base font-bold text-primary">{L(TX.title)}</div><div className="text-xs text-muted">{L(TX.sub)}</div></div>
      </div>

      {(hard || cost || best) && (
        <div className={`relative mb-5 grid grid-cols-1 gap-3 ${[hard, cost, best].filter(Boolean).length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {hard && base != null && <Insight icon={moodEmoji(hard.id)} color={RED} title={L(TX.hardMood)} value={name(hard.id)} sub={fill(L(TX.hardMoodSub), { w: pct(hard.winRate), b: pct(base) })} />}
          {cost && <Insight icon={<AlertTriangle size={22} />} color="#f59e0b" title={L(TX.costMistake)} value={tagName(cost.id)} sub={fill(L(TX.costMistakeSub), { net: money(cost.net), n: cost.n })} />}
          {best && <Insight icon={moodEmoji(best.id)} color={GREEN} title={L(TX.bestMood)} value={name(best.id)} sub={fill(L(TX.bestMoodSub), { w: pct(best.winRate), avg: money(best.avg) })} />}
        </div>
      )}

      <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <div className="font-heading text-sm font-bold">{L(TX.mood)}</div>
              <div className="text-[11px] text-muted">{fill(L(TX.logged), { n: ms.tagged, t: ms.total })}</div>
            </div>
            <div role="radiogroup" aria-label={L(TX.mood)} className="flex gap-0.5 rounded-xl border border-border p-0.5">{tabBtn("before")}{tabBtn("after")}</div>
          </div>
          {ms.moods.length ? (
            <>
              <ul key={when} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ms.moods.map((r, i) => <MoodTile key={r.id} rtl={lang === "ar"} r={r} base={base} money={money} label={name(r.id)} emoji={moodEmoji(r.id) ?? ""} L={L} i={i} still={still} />)}
              </ul>
              <div className="mt-2.5 flex items-center gap-2 text-[11px] text-muted">
                <span className="h-2.5 w-2.5 rounded-full border-2" style={{ background: "var(--text)", borderColor: "var(--gauge-bg)" }} />
                {L(TX.avgLine)} · {L(TX.avg)}{colon(lang)} <b className="tnum text-text">{base != null ? pct(base) : "-"}%</b> {L(TX.win)}
              </div>
            </>
          ) : <p className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted">{L(TX.noMood)}</p>}
        </div>

        <div>
          <div className="mb-3">
            <div className="font-heading text-sm font-bold">{L(TX.mistakes)}</div>
            <div className="text-[11px] text-muted">{fill(L(TX.logged), { n: mk.tagged, t: mk.total })}</div>
          </div>
          {mk.mistakes.length ? (
            <div className="rounded-2xl border border-border p-4" style={{ background: "color-mix(in srgb, var(--text) 3%, transparent)" }}>
              <ul className="space-y-3.5">
                {mk.mistakes.map((r, i) => <CostRow key={r.id} r={r} rank={i + 1} max={maxCost} money={money} label={tagName(r.id)} L={L} i={i} still={still} />)}
              </ul>
              {mk.clean && (
                <div className="mt-4 flex items-center gap-3 rounded-xl p-3" style={{ background: tint(GREEN, 9), boxShadow: `inset 0 0 0 1px ${tint(GREEN, 30)}` }}>
                  <ShieldCheck size={20} style={{ color: GREEN }} className="shrink-0" />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-semibold">{fill(L(TX.cleanVs), { w: pct(mk.clean.winRate) })}</div>
                    <div className="text-muted"><span className="tnum">{mk.clean.n} {L(TX.trades)}</span></div>
                  </div>
                  <span dir="ltr" className="tnum text-sm font-bold" style={{ color: mk.clean.net > 0 ? GREEN : mk.clean.net < 0 ? RED : undefined }}>{money(mk.clean.net)}</span>
                </div>
              )}
            </div>
          ) : <p className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted">{L(TX.noMistake)}</p>}
        </div>
      </div>
    </section>
  );
}
