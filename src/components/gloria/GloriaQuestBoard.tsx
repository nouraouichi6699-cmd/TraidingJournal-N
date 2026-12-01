// GLORIA_RPG: the guide's Challenges tab as a quest board. A banner with the land's own painting, its boss (gently
// floating, with its health bar) and one pip per challenge; then each challenge as a parchment quest card -- a wax
// seal stamped on the done ones, a glowing edge on the active one, chains over the locked ones -- sliding in one
// after another, with progress bars that fill and numbers that count up; and the boss's own card at the bottom.
// Every animation is CSS (gloria.css, "quest board"), switched off by reduced motion like the rest of the game.
import { useEffect, useState } from "react";
import { Check, Lock, Skull, Swords, X } from "lucide-react";
import type { Lang } from "../../types";
import type { GloriaQuestStatus } from "../../types/gloria";
import { getZoneLand } from "./gloriaLands";
import { isBossType } from "./GloriaBossSprite";
import { prefersReducedMotion } from "./GloriaCloudTransition";
import { num, zoneDetail } from "./gloriaChallengeUi";
import { gt, QUEST_STATUS_TEXT } from "./gloriaText";
import type { MapZone } from "./gloriaZones";
import "./gloria.css";

type L = Record<Lang, string>;
const TEXT = {
  challenges: { en: "challenges", ar: "تحديات", fr: "défis" },
  bossHp: { en: "Boss strength", ar: "قوة الزعيم", fr: "Force du boss" },
  defeated: { en: "Defeated", ar: "هُزم", fr: "Vaincu" },
  sealed: { en: "Done", ar: "تم", fr: "Fait" },
} satisfies Record<string, L>;

/** The land's first painting and its boss's sprite folder (the boss can stand in another scene than the first). */
function landArt(mz: MapZone): { image: string | null; boss: string | null } {
  const land = getZoneLand(mz.visual.theme);
  if (!land) return { image: null, boss: null };
  const all = [...(land.sprites ?? []), ...Object.values(land.scenes ?? {}).flatMap((s) => s.sprites ?? [])];
  return { image: land.image, boss: all.find((s) => isBossType(s.type))?.type ?? null };
}

/** Counts from 0 up to `to` over `ms` (eased), once per value; reduced motion shows the value at once. */
function useCountUp(to: number, ms = 900): number {
  const [v, setV] = useState(() => (prefersReducedMotion() ? to : 0));
  useEffect(() => {
    if (prefersReducedMotion()) {
      setV(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(to * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

/** A progress bar that fills from empty when it appears, with a moving sheen while the quest is live. */
function CrystalBar({ pct, tone, live, label }: { pct: number; tone: "gold" | "green" | "red"; live?: boolean; label?: string }) {
  const shown = useCountUp(pct);
  const fill = tone === "green" ? "linear-gradient(90deg,#15803d,#4ade80)" : tone === "red" ? "linear-gradient(90deg,#7f1d1d,#ef4444)" : "linear-gradient(90deg,#b45309,#fbbf24,#fde68a)";
  return (
    <div className="mt-2.5 flex items-center gap-2">
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-black/35 ring-1 ring-inset ring-black/40">
        <div className="relative h-full overflow-hidden rounded-full" style={{ width: `${shown}%`, background: fill }}>
          {live && <div className="gz-xp-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent" />}
        </div>
      </div>
      {label && (
        <span dir="ltr" className="shrink-0 font-mono text-[11px] font-bold tabular-nums opacity-75">
          {label}
        </span>
      )}
    </div>
  );
}

const STATUS_ICON: Record<GloriaQuestStatus, typeof Lock> = { locked: Lock, active: Swords, completed: Check, failed: X };

function QuestCard({
  name, description, xp, status, pct, label, index, lang,
}: {
  name: string; description: string; xp: number; status: GloriaQuestStatus; pct: number; label?: string; index: number; lang: Lang;
}) {
  const Icon = STATUS_ICON[status];
  return (
    <li
      className={`gz-qb-card gz-qb-in relative overflow-hidden rounded-xl px-4 py-3.5 text-[#3b2a17] ${status === "active" ? "gz-qb-card--active" : ""} ${status === "locked" ? "gz-qb-card--locked" : ""}`}
      style={{ animationDelay: `${index * 90}ms` }}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
            status === "completed" ? "border-emerald-800 bg-emerald-700 text-emerald-50"
              : status === "active" ? "border-amber-800 bg-amber-600 text-amber-50"
                : status === "failed" ? "border-red-900 bg-red-700 text-red-50"
                  : "border-stone-600 bg-stone-500 text-stone-200"
          }`}
          title={QUEST_STATUS_TEXT[status][lang]}
        >
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="font-heading text-[15px] font-bold leading-snug">{name}</div>
            <span dir="ltr" className="gz-qb-coin shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black">+{xp} XP</span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-[#5c4528]">{description}</p>
          <div className="mt-1 text-[10px] font-black uppercase tracking-[0.15em] opacity-70">{QUEST_STATUS_TEXT[status][lang]}</div>
          {status !== "locked" && (
            <CrystalBar pct={pct} tone={status === "completed" ? "green" : status === "failed" ? "red" : "gold"} live={status === "active"} label={label} />
          )}
        </div>
      </div>
      {status === "completed" && (
        <span className="gz-qb-seal absolute end-4 top-[46px] flex h-10 w-10 items-center justify-center rounded-full text-[9px] font-black uppercase text-red-50" style={{ animationDelay: `${index * 90 + 350}ms` }} aria-hidden>
          <Check size={18} strokeWidth={3} />
          <span className="sr-only">{TEXT.sealed[lang]}</span>
        </span>
      )}
      {status === "locked" && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="gz-qb-chain absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 -rotate-6" />
          <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-stone-700 bg-stone-800 text-stone-300 shadow-lg">
            <Lock size={16} />
          </span>
        </span>
      )}
    </li>
  );
}

export default function GloriaQuestBoard({ mz, lang }: { mz: MapZone; lang: Lang }) {
  const t = gt(lang);
  const { visual } = mz;
  const { regular, boss, text } = zoneDetail(mz, lang);
  const art = landArt(mz);
  const hp = mz.bossHealth ?? 100;
  const hpShown = Math.round(useCountUp(hp, 1100));
  const defeated = mz.bossDefeated;

  return (
    <div className="flex flex-col gap-4">
      {/* banner: the land's painting, its boss floating over it, and one pip per challenge */}
      <div className="gz-qb-in relative overflow-hidden rounded-2xl border border-amber-500/30 shadow-[0_10px_30px_rgba(0,0,0,.5)]">
        {art.image && <img src={art.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" aria-hidden />}
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/20 rtl:bg-gradient-to-l" aria-hidden />
        <div className="relative flex items-center gap-4 p-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="font-heading text-2xl font-black leading-tight text-amber-100 [text-shadow:0_2px_6px_#000]">{visual.name[lang]}</div>
            <div className="text-sm font-semibold text-amber-300/90">{visual.epithet[lang]}</div>
            <div className="mt-3 flex items-center gap-1.5">
              {mz.challenges.map(({ challenge, status }, i) => (
                <span
                  key={challenge.id}
                  className={`gz-qb-pip h-3 w-3 rotate-45 rounded-[2px] border ${
                    status === "completed" ? "border-amber-200 bg-amber-400 shadow-[0_0_8px_#fbbf24]" : status === "active" ? "border-amber-300/70 bg-amber-900/60" : "border-white/25 bg-black/40"
                  } ${challenge.isBossChallenge ? "h-3.5 w-3.5 border-red-400/80" : ""}`}
                  style={{ animationDelay: `${300 + i * 110}ms` }}
                  aria-hidden
                />
              ))}
              <span className="ms-2 text-xs font-bold text-amber-100/80">
                <span dir="ltr" className="font-mono tabular-nums">{mz.done}/{mz.total}</span> {TEXT.challenges[lang]}
              </span>
            </div>
          </div>
          {art.boss && (
            <div className="flex w-32 shrink-0 flex-col items-center sm:w-40">
              <div className="relative">
                {!defeated && <span className="gz-qb-aura absolute inset-0 -z-0 rounded-full" aria-hidden />}
                <img
                  src={`/sprites/${art.boss}/idle-south.png`}
                  alt={visual.boss[lang]}
                  className={`relative h-24 w-24 sm:h-28 sm:w-28 ${defeated ? "opacity-60 grayscale" : "gz-qb-float"}`}
                  style={{ imageRendering: "pixelated" }}
                />
                {defeated && (
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-12 rounded border-2 border-amber-400 bg-black/60 py-0.5 text-center text-[11px] font-black uppercase tracking-widest text-amber-400">
                    {TEXT.defeated[lang]}
                  </span>
                )}
              </div>
              <div className="mt-1 max-w-full truncate text-center text-[11px] font-bold text-red-100 [text-shadow:0_1px_2px_#000]">{visual.boss[lang]}</div>
              <div className="relative mt-1 h-3 w-full overflow-hidden rounded-full border border-black bg-stone-900/90" role="meter" aria-label={TEXT.bossHp[lang]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp}>
                <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${hpShown}%`, background: hp > 60 ? "#ef4444" : hp > 30 ? "#f97316" : "#facc15" }} />
                <span dir="ltr" className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white [text-shadow:0_1px_1px_#000]">{hpShown}%</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {mz.challenges.length === 0 && <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-stone-400">{t("noChallenges")}</p>}

      {/* the quests */}
      <ul className="flex flex-col gap-3">
        {regular.map(({ challenge: c, progress: p, status, live }, i) => {
          const ratio = p && p.targetValue > 0 ? (Math.min(p.currentValue, p.targetValue) / p.targetValue) * 100 : 0;
          const pct = status === "completed" ? 100 : live ?? ratio;
          return (
            <QuestCard
              key={c.id}
              index={i + 1}
              lang={lang}
              name={text(c.name, c.nameAr)}
              description={text(c.description, c.descriptionAr)}
              xp={c.xpReward}
              status={status}
              pct={Math.max(0, Math.min(100, pct))}
              label={p && p.targetValue > 0 ? `${num(Math.min(p.currentValue, p.targetValue))}/${num(p.targetValue)}` : undefined}
            />
          );
        })}
      </ul>

      {/* the boss's own card */}
      {boss && (
        <div
          className={`gz-qb-in relative overflow-hidden rounded-2xl border p-4 ${defeated ? "border-amber-400/40" : boss.status === "active" ? "gz-boss-card--active border-red-500/60" : "border-red-900/50"}`}
          style={{ animationDelay: `${(regular.length + 1) * 90}ms`, background: "radial-gradient(120% 90% at 50% 0%, rgba(127,29,29,0.65), rgba(20,16,14,0.96) 70%)" }}
        >
          <div className="flex items-center gap-4">
            <div className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 ${defeated ? "border-amber-400 bg-amber-400/10" : "border-red-500 bg-red-950"}`}>
              {!defeated && <span className="gz-qb-aura absolute inset-0 rounded-full" aria-hidden />}
              {art.boss ? (
                <img src={`/sprites/${art.boss}/idle-south.png`} alt="" className={`relative h-16 w-16 ${defeated ? "grayscale" : "gz-qb-float"}`} style={{ imageRendering: "pixelated" }} aria-hidden />
              ) : (
                <Skull size={34} className="text-red-300" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-red-300/80">{t("boss")}</div>
              <div className="font-heading text-lg font-black leading-tight text-red-50">{visual.boss[lang]}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-red-200/70">{text(boss.challenge.description, boss.challenge.descriptionAr)}</p>
            </div>
            <span dir="ltr" className="gz-qb-coin shrink-0 rounded-full px-2.5 py-1 text-xs font-black">+{boss.challenge.xpReward} XP</span>
          </div>
          {boss.status === "locked" && (
            <p className="mt-3 flex items-center gap-2 text-xs text-red-200/60">
              <Lock size={13} className="shrink-0" /> {t("bossLocked")}
            </p>
          )}
          {boss.status === "active" && <p className="mt-3 text-xs font-black uppercase tracking-wider text-red-400">{t("bossAwaits")}</p>}
          {defeated && (
            <div className="gz-qb-stamp absolute bottom-3 end-4 -rotate-12 rounded-md border-2 border-amber-400 px-2 py-0.5 text-xs font-black uppercase tracking-widest text-amber-400">
              {t("bossDefeated")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
