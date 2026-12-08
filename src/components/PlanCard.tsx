// The Advisor's plan, in the page's side column: the money the plan would have added (counting up), your result
// against the plan's, both equity curves, the rules with what each adds, and the honest check in one quiet line.
// Dark and gold in every theme (styles: index.css, .pc-*).
import { useEffect, useId, useState, type CSSProperties } from "react";
import { CircleCheck, Info, Sparkles, type LucideIcon } from "lucide-react";
import { fmtMoney, ltrNumbers } from "../lib/money";
import type { Lang } from "../types";

type L = [string, string, string]; // en, ar, fr
const X = (en: string, ar: string, fr: string): L => [en, ar, fr];
const TXT = {
  yourPlan: X("Your plan", "خطتك", "Votre plan"),
  analysed: X("{n} closed trades analysed", "تم تحليل {n} صفقة مغلقة", "{n} trades clôturés analysés"),
  planCap: X("would have been added to your history by following these {n} rules together.", "كان سيُضاف إلى سجلك لو اتبعت هذه القواعد الـ{n} معاً.", "auraient été ajoutés à votre historique en suivant ces {n} règles ensemble."),
  planCap1: X("would have been added to your history by following this rule.", "كان سيُضاف إلى سجلك لو اتبعت هذه القاعدة.", "auraient été ajoutés à votre historique en suivant cette règle."),
  actual: X("Your result", "نتيجتك", "Votre résultat"),
  withPlan: X("With the plan", "مع الخطة", "Avec le plan"),
  tryPlan: X("Try the plan in What if", "جرّب الخطة في «ماذا لو»", "Essayer le plan dans « Et si ? »"),
  clean: X("No clear weakness in these trades. Keep going.", "لا يظهر ضعف واضح في هذه الصفقات. واصل.", "Aucune faiblesse nette dans ces trades. Continuez."),
  board: X("Your curve vs. the plan", "منحناك مقابل الخطة", "Votre courbe face au plan"),
  boardSolo: X("Your curve", "منحناك", "Votre courbe"),
  testUp: X("Honest check: rules picked on your first {f} trades added {g} to the next {n}, which they never saw.", "اختبار صادق: قواعد اختيرت من أول {f} صفقة أضافت {g} على الـ{n} صفقة التالية التي لم ترها.", "Test honnête : des règles choisies sur vos {f} premiers trades ont ajouté {g} aux {n} suivants, qu'elles n'avaient jamais vus."),
  testShortUp: X("That is on your past trades. Tested on newer trades, the same rules still helped ({g}).", "هذا على صفقاتك الماضية. وعند تجربتها على صفقات أحدث، ما زالت القواعد نفسها تفيد ({g}).", "C'est sur vos trades passés. Testées sur des trades plus récents, les mêmes règles aident encore ({g})."),
  testShortDown: X("That is on your past trades. Tested on newer trades, the same rules did {g}: expect less from here.", "هذا على صفقاتك الماضية. وعند تجربتها على صفقات أحدث، أعطت القواعد نفسها {g}: توقّع أقل من الآن فصاعداً.", "C'est sur vos trades passés. Testées sur des trades plus récents, les mêmes règles ont fait {g} : attendez-vous à moins."),
  testDown: X("Honest check: rules picked on your first {f} trades changed the next {n} by {g}: on new trades, expect less than the figure above.", "اختبار صادق: قواعد اختيرت من أول {f} صفقة غيّرت الـ{n} صفقة التالية بـ{g}: على الصفقات الجديدة توقّع أقل من الرقم أعلاه.", "Test honnête : des règles choisies sur vos {f} premiers trades ont changé les {n} suivants de {g} : sur de nouveaux trades, attendez moins que le chiffre ci-dessus."),
};
const dly = (ms: number) => ({ "--d": `${ms}ms`, animationDelay: `${ms}ms` }) as CSSProperties;
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A figure that counts up to its value (at once for reduced-motion users). */
function useCount(target: number, ms = 1500) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (still()) { setV(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms); setV(target * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** The two running totals as SVG paths in a 600×150 box (at most ~240 points), the gap between them, and where each ends. */
function lines(a: number[], b: number[] | null) {
  const n = a.length, k = Math.max(1, Math.ceil(n / 240)), idx: number[] = [];
  for (let i = 0; i < n; i += k) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  const A = idx.map((i) => a[i]), B = b ? idx.map((i) => b[i]) : null, all = B ? [...A, ...B] : A;
  const lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = (hi - lo) * 0.1 || 1;
  const x = (i: number) => (i / Math.max(1, idx.length - 1)) * 600, y = (v: number) => 150 - ((v - lo + pad) / (hi - lo + 2 * pad)) * 150;
  const path = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const back = (arr: number[]) => arr.map((v, i) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).reverse().join(" ");
  return { a: path(A), b: B ? path(B) : null, gap: B ? `${path(B)} ${back(A)} Z` : null, zero: y(0), ya: y(A[A.length - 1]), yb: B ? y(B[B.length - 1]) : null };
}

export type PlanStep = { key: string; title: string; icon: LucideIcon; impact: number | null };
export default function PlanCard({ lang, currency, trades, impact, actual, steps, curve, onTry, test, share, shareTip }: {
  lang: Lang; currency: string | null; trades: number; impact: number | null; actual: number; steps: PlanStep[];
  /** the plan picked on the first half and replayed on the second (see advise) */ test?: { found: number; tested: number; gain: number } | null;
  /** the plan's figure as a share of the starting balance ("+24%"), and what that means */ share?: string | null; shareTip?: string;
  curve: { a: number[]; b: number[] | null }; onTry: () => void;
}) {
  const k = lang === "en" ? 0 : lang === "ar" ? 1 : 2, T = (x: L) => x[k];
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const money = (v: number, sign = false) => fmtMoney(v, { sign, currency });
  const shown = useCount(impact ?? 0);
  const withPlan = actual + (impact ?? 0);
  const c = lines(curve.a, impact != null ? curve.b : null);
  const nRules = steps.length;
  return (
    <section id="adv-plan" aria-label={T(TXT.yourPlan)} className="pc adv-pop relative h-full scroll-mt-28 overflow-hidden rounded-3xl p-5">
      <div aria-hidden="true" className="pc-grid pointer-events-none absolute inset-0" />
      <div className="relative flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pc-chip-gold inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"><Sparkles size={13} />{T(TXT.yourPlan)}</span>
          <span className="pc-muted text-xs">{ltrNumbers(T(TXT.analysed).replace("{n}", String(trades)))}</span>
        </div>
        {impact != null ? (
          <>
            <div>
              <div className="flex flex-wrap items-end gap-x-2.5 gap-y-1"><bdi dir="ltr" className="pc-big inline-block font-heading text-5xl font-bold leading-none tnum">{money(Math.round(shown), true)}</bdi>
                {share && <bdi dir="ltr" title={shareTip} className="pc-chip-gold mb-1 rounded-full px-2 py-0.5 text-xs font-bold tnum">{share}</bdi>}</div>
              <p className="pc-cap mt-2 text-[13px] leading-relaxed">{ltrNumbers((nRules > 1 ? T(TXT.planCap) : T(TXT.planCap1)).replace("{n}", String(nRules)))}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl px-3 py-2" style={{ background: "rgba(255, 255, 255, .05)", border: "1px solid rgba(255, 255, 255, .1)" }}>
                <p className="pc-muted text-xs">{T(TXT.actual)}</p><bdi dir="ltr" className="font-heading text-base font-bold tnum" style={{ color: "#c7c9d1" }}>{money(actual, true)}</bdi>
              </div>
              <div className="rounded-xl px-3 py-2" style={{ background: "rgba(245, 184, 61, .1)", border: "1px solid rgba(245, 184, 61, .4)" }}>
                <p className="pc-muted text-xs">{T(TXT.withPlan)}</p><bdi dir="ltr" className="font-heading text-base font-bold tnum" style={{ color: "#ffd36b" }}>{money(withPlan, true)}</bdi>
              </div>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl" style={{ color: "#f5b83d", background: "rgba(245, 184, 61, .14)" }}><CircleCheck size={20} /></span>
            <p className="font-heading text-base font-semibold">{T(TXT.clean)}</p>
          </div>
        )}
        <div dir="ltr" className="pc-board rounded-2xl p-2.5" title={T(c.b ? TXT.board : TXT.boardSolo)}>
          <svg viewBox="0 0 600 150" preserveAspectRatio="none" className="h-24 w-full overflow-visible" role="img" aria-label={T(c.b ? TXT.board : TXT.boardSolo)}>
            <defs><linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f5b83d" stopOpacity=".38" /><stop offset="1" stopColor="#f5b83d" stopOpacity=".03" /></linearGradient></defs>
            <path d={`M0 ${c.zero.toFixed(1)} H600`} stroke="rgba(255,255,255,.14)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
            {c.gap && <path className="pc-gap" d={c.gap} fill={`url(#${id}f)`} />}
            <path className="pc-draw" pathLength={1} d={c.a} fill="none" stroke={c.b ? "#8a8f9c" : "#ffd36b"} strokeWidth={2} vectorEffect="non-scaling-stroke" />
            {c.b && <path className="pc-draw" pathLength={1} d={c.b} fill="none" stroke="#ffd36b" strokeWidth={2.4} vectorEffect="non-scaling-stroke" />}
          </svg>
          <div className="pc-muted mt-1 flex gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-[3px] w-3.5 rounded" style={{ background: c.b ? "#8a8f9c" : "#f5b83d" }} />{T(TXT.actual)}</span>
            {c.b && <span className="inline-flex items-center gap-1.5"><i className="inline-block h-[3px] w-3.5 rounded" style={{ background: "#f5b83d" }} />{T(TXT.withPlan)}</span>}
          </div>
        </div>
        {impact != null && (
          <>
            <ol className="flex flex-col gap-2">
              {steps.map((st, i) => {
                const Icon = st.icon;
                return (
                  <li key={st.key} className="pc-step adv-pop flex items-center gap-2.5 rounded-xl py-2 pe-3 ps-2 text-sm font-semibold" style={dly(250 + i * 90)}>
                    <span className="pc-num grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-extrabold">{i + 1}</span>
                    <Icon size={14} className="shrink-0 opacity-70" />
                    <span className="min-w-0 flex-1">{st.title}</span>
                    {st.impact != null && <bdi dir="ltr" className="shrink-0 text-xs font-bold tnum" style={{ color: "var(--profit)" }}>{money(st.impact, true)}</bdi>}
                  </li>
                );
              })}
            </ol>
            {test && (
              <p className="pc-muted flex cursor-help items-start gap-1.5 text-xs leading-relaxed" title={ltrNumbers(T(test.gain > 0 ? TXT.testUp : TXT.testDown).replace("{f}", String(test.found)).replace("{n}", String(test.tested)).replace("{g}", money(test.gain, true)))}>
                <Info size={13} className="mt-0.5 shrink-0" />
                {ltrNumbers(T(test.gain > 0 ? TXT.testShortUp : TXT.testShortDown).replace("{g}", money(test.gain, true)))}
              </p>
            )}
            <button type="button" onClick={onTry} className="pc-cta inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold"><Sparkles size={16} />{T(TXT.tryPlan)}</button>
          </>
        )}
      </div>
    </section>
  );
}
