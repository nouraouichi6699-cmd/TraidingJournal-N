// GLORIA_RPG: "Export my hero card" -- pick a period (week / month / quarter / year), check the name, choose whether
// to show a few numbers, see the card, download it as a PNG. The card itself is drawn by gloriaHeroCard.
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Lock, Star, X } from "lucide-react";
import type { Account, Lang, Trade } from "../../types";
import type { CashFlow } from "../../lib/cashflow";
import { CARD_H, CARD_PERIODS, CARD_STYLES, CARD_W, dmy, drawHeroCard, heroForPeriod, MIN_TRADES, PERIOD_STARS, PERIOD_TEXT, type CardPeriod, type CardStyle } from "./gloriaHeroCard";
import { CHARACTER_INFO } from "./gloriaText";
import { CARD_FONTS, loadCardFonts } from "./gloriaCardFonts";

type L = Record<Lang, string>;
const TEXT = {
  title: { en: "Export your hero card", ar: "صدّر بطاقة بطلك", fr: "Exporter votre carte de héros" },
  name: { en: "Name on the card", ar: "الاسم على البطاقة", fr: "Nom sur la carte" },
  stats: { en: "Show my numbers (win rate, average R, trades — never money)", ar: "أظهر أرقامي (نسبة الربح، متوسط R، عدد الصفقات — بدون أي مبالغ)", fr: "Afficher mes chiffres (réussite, R moyen, trades — jamais d'argent)" },
  download: { en: "Download PNG", ar: "تحميل PNG", fr: "Télécharger PNG" },
  close: { en: "Close", ar: "إغلاق", fr: "Fermer" },
  locked: {
    en: `No completed {period} with at least ${MIN_TRADES} closed trades yet. Keep trading: this card unlocks once one ends.`,
    ar: `لا يوجد بعد {period} مكتمل فيه ${MIN_TRADES} صفقات مغلقة على الأقل. واصل التداول: تُفتح هذه البطاقة عند انتهاء واحد.`,
    fr: `Pas encore de {period} complet avec au moins ${MIN_TRADES} trades clôturés. Continuez : cette carte se débloque à la fin d'un.`,
  },
  heroIs: { en: "Your hero for this period:", ar: "بطلك في هذه المدة:", fr: "Votre héros sur cette période :" },
  drawing: { en: "Drawing…", ar: "جارٍ الرسم…", fr: "Dessin…" },
  style: { en: "Style", ar: "التصميم", fr: "Style" },
  game: { en: "Game", ar: "ألعاب", fr: "Jeu" },
  classic: { en: "Classic", ar: "كلاسيكي", fr: "Classique" },
} satisfies Record<string, L>;

interface Props {
  lang: Lang;
  playerName: string;
  trades: Trade[];
  accounts: Account[];
  flows?: CashFlow[];
  onClose: () => void;
}

export default function GloriaHeroCardModal({ lang, playerName, trades, accounts, flows, onClose }: Props) {
  const ar = lang === "ar";
  const heroes = useMemo(
    () => Object.fromEntries(CARD_PERIODS.map((p) => [p, heroForPeriod(trades, accounts, p, new Date(), flows)])) as Record<CardPeriod, ReturnType<typeof heroForPeriod>>,
    [trades, accounts, flows],
  );
  const [period, setPeriod] = useState<CardPeriod>(() => CARD_PERIODS.find((p) => heroes[p]) ?? "week");
  const [name, setName] = useState(playerName);
  const [showStats, setShowStats] = useState(false);
  const [style, setStyle] = useState<CardStyle>("game");
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const hero = heroes[period];

  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // redraw the preview whenever the period, name or numbers toggle change
  useEffect(() => {
    if (!hero || !canvasRef.current) return;
    let alive = true;
    setBusy(true);
    loadCardFonts()
      .then(() => canvasRef.current && drawHeroCard(canvasRef.current, { hero, playerName: name, lang, showStats, fonts: CARD_FONTS, style }))
      .catch(() => undefined)
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [hero, name, lang, showStats, style]);

  const download = () => {
    const c = canvasRef.current;
    if (!c || !hero) return;
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mizan-hero-${period}-${hero.from}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  return (
    <div data-gz-modal className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3" role="dialog" aria-modal="true" aria-label={TEXT.title[lang]} onClick={onClose}>
      <div
        dir={ar ? "rtl" : "ltr"}
        className="gz-hud flex max-h-full w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-2xl p-4 text-stone-100 sm:flex-row sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* controls */}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-black text-amber-200">{TEXT.title[lang]}</h2>
            <button ref={closeRef} type="button" onClick={onClose} aria-label={TEXT.close[lang]} className="rounded-full p-1.5 text-stone-300 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400">
              <X size={18} />
            </button>
          </div>

          {/* period picker: stars per period */}
          <div className="grid grid-cols-2 gap-2" role="radiogroup">
            {CARD_PERIODS.map((p) => {
              const on = p === period;
              const has = !!heroes[p];
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPeriod(p)}
                  className={`flex flex-col items-start gap-1 rounded-xl px-3 py-2 text-start transition ${on ? "gz-hud-btn ring-2 ring-amber-400" : "bg-white/[0.04] ring-1 ring-white/10 hover:bg-white/[0.08]"} ${has ? "" : "opacity-60"}`}
                >
                  <span className="flex items-center gap-0.5 text-amber-300" aria-hidden>
                    {Array.from({ length: PERIOD_STARS[p] }, (_, i) => <Star key={i} size={13} fill="currentColor" />)}
                    {p === "year" && <span className="ms-0.5 text-xs">💎</span>}
                  </span>
                  <span className="flex items-center gap-1 text-sm font-bold">
                    {!has && <Lock size={12} className="text-stone-400" />}
                    {PERIOD_TEXT[p].name[lang]}
                  </span>
                  {heroes[p] && (
                    <span dir="ltr" className="text-[10px] text-stone-400">{dmy(heroes[p]!.from)} → {dmy(heroes[p]!.to)}</span>
                  )}
                </button>
              );
            })}
          </div>

          {hero ? (
            <p className="text-xs text-stone-300">
              {TEXT.heroIs[lang]} <b className="text-amber-200">{CHARACTER_INFO[hero.character].name[lang]}</b>
            </p>
          ) : (
            <p className="rounded-lg bg-black/30 p-3 text-xs leading-relaxed text-stone-300">
              {TEXT.locked[lang].replace("{period}", PERIOD_TEXT[period].name[lang].toLowerCase())}
            </p>
          )}

          <div className="flex flex-col gap-1 text-xs font-bold text-stone-300">
            {TEXT.style[lang]}
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={TEXT.style[lang]}>
              {CARD_STYLES.map((st) => (
                <button
                  key={st}
                  type="button"
                  role="radio"
                  aria-checked={style === st}
                  onClick={() => setStyle(st)}
                  className={`rounded-lg px-3 py-2 text-sm font-bold transition ${style === st ? "gz-hud-btn text-amber-100 ring-2 ring-amber-400" : "bg-white/[0.04] text-stone-300 ring-1 ring-white/10 hover:bg-white/[0.08]"}`}
                >
                  <span className={st === "game" ? "font-black tracking-wider text-amber-300" : ""}>{TEXT[st][lang]}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-stone-300">
            {TEXT.name[lang]}
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 28))}
              className="rounded-lg border border-amber-500/30 bg-black/40 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-amber-400"
            />
          </label>

          <label className="flex cursor-pointer items-start gap-2 text-xs text-stone-300">
            <input type="checkbox" checked={showStats} onChange={(e) => setShowStats(e.target.checked)} className="mt-0.5 accent-amber-500" />
            {TEXT.stats[lang]}
          </label>

          <button
            type="button"
            onClick={download}
            disabled={!hero || busy}
            className="mt-auto flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={16} /> {busy ? TEXT.drawing[lang] : TEXT.download[lang]}
          </button>
        </div>

        {/* the preview */}
        <div className="flex shrink-0 items-center justify-center sm:w-[300px]">
          {hero ? (
            <canvas ref={canvasRef} width={CARD_W} height={CARD_H} className="w-[260px] rounded-xl shadow-[0_10px_30px_rgba(0,0,0,.6)] sm:w-[300px]" aria-label={TEXT.title[lang]} />
          ) : (
            <div className="flex aspect-[1080/1350] w-[260px] items-center justify-center rounded-xl border-2 border-dashed border-white/15 text-stone-500 sm:w-[300px]">
              <Lock size={40} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
