// GLORIA_RPG: the top HUD -- hero avatar, name + tier, XP bar toward the next rank, rank badge, Elf Meter gauge,
// and a tiny 7-axis radar of this month's trader stats (hover/focus it for the exact values).
import { useEffect, useRef, useState } from "react";
import { Crown, Lock, RefreshCw, Sparkles } from "lucide-react";
import type { Lang } from "../../types";
import type { GloriaRadarStats, GloriaRank, GloriaStatFocus } from "../../types/gloria";
import { GLORIA_RANK_THRESHOLDS } from "../../types/gloria";
import type { GloriaCharacterId } from "../../services/gloriaCharacterService";
import { CHARACTER_INFO, gt, LEVEL_TEXT, RANK_TEXT, STAT_TEXT } from "./gloriaText";
import { GloriaPortrait, TIER_STYLE } from "./gloriaCharacterUi";
import { HERO_TEXT } from "./gloriaHeroText";
import type { GloriaBadge } from "./gloriaBadges";
import "./gloria.css";

export const RANK_COLOR: Record<GloriaRank, string> = {
  beginner: "#a8a29e",
  intermediate: "#4ade80",
  advanced: "#38bdf8",
  expert: "#a78bfa",
  master: "#fb923c",
  legend: "#facc15",
};

const RANKS = (Object.entries(GLORIA_RANK_THRESHOLDS) as [GloriaRank, number][]).sort((a, b) => a[1] - b[1]);
const AXES: GloriaStatFocus[] = ["precision", "speed", "defense", "wisdom", "recovery", "intelligence", "power"];

function Radar({ radar, lang }: { radar: GloriaRadarStats; lang: Lang }) {
  const t = gt(lang);
  const R = 30;
  const pt = (i: number, v: number) => {
    const a = (i / AXES.length) * Math.PI * 2 - Math.PI / 2;
    return [Math.cos(a) * R * (v / 100), Math.sin(a) * R * (v / 100)] as const;
  };
  const ring = (v: number) => AXES.map((_, i) => pt(i, v).join(",")).join(" ");
  const shape = AXES.map((k, i) => pt(i, Math.max(4, radar[k] ?? 0)).join(",")).join(" ");
  return (
    <div className="group relative" tabIndex={0} aria-label={`${t("radar")}: ${AXES.map((k) => `${STAT_TEXT[k][lang]} ${Math.round(radar[k] ?? 0)}`).join(", ")}`}>
      <svg viewBox="-38 -38 76 76" className="h-16 w-16 text-amber-200/50" aria-hidden>
        {[33, 66, 100].map((v) => (
          <polygon key={v} points={ring(v)} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={0.7} />
        ))}
        {AXES.map((_, i) => {
          const [x, y] = pt(i, 100);
          return <line key={i} x1={0} y1={0} x2={x} y2={y} stroke="currentColor" strokeOpacity={0.2} strokeWidth={0.6} />;
        })}
        <polygon points={shape} fill="#8b5cf6" fillOpacity={0.35} stroke="#a78bfa" strokeWidth={1.6} strokeLinejoin="round" />
        {AXES.map((k, i) => {
          const [x, y] = pt(i, Math.max(4, radar[k] ?? 0));
          return <circle key={k} cx={x} cy={y} r={1.6} fill="#c4b5fd" />;
        })}
      </svg>
      <div className="pointer-events-none absolute end-0 top-full z-30 mt-2 hidden w-48 rounded-xl border border-border bg-surface p-3 text-xs shadow-xl group-hover:block group-focus:block">
        <div className="mb-1.5 font-bold text-text">{t("radar")}</div>
        {AXES.map((k) => (
          <div key={k} className="flex justify-between gap-2 py-0.5 text-muted">
            <span>{STAT_TEXT[k][lang]}</span>
            <span dir="ltr" className="font-mono font-semibold tabular-nums text-text">{Math.round(radar[k] ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ElfGauge({ value, lang }: { value: number; lang: Lang }) {
  const t = gt(lang);
  const v = Math.max(0, Math.min(100, value));
  const arc = "M-26 0 A26 26 0 0 1 26 0";
  const len = Math.PI * 26;
  return (
    <div className="flex flex-col items-center" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={t("elfMeter")}>
      <svg viewBox="-32 -30 64 36" className="h-10 w-[72px]" aria-hidden>
        <defs>
          <linearGradient id="gz-elf" x1="0" x2="1">
            <stop offset="0" stopColor="#22c55e" />
            <stop offset="1" stopColor="#facc15" />
          </linearGradient>
        </defs>
        <path d={arc} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth={6} strokeLinecap="round" />
        <path d={arc} fill="none" stroke="url(#gz-elf)" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${(len * v) / 100} ${len}`} style={{ transition: "stroke-dasharray 1s ease", filter: v >= 70 ? "drop-shadow(0 0 4px #facc15)" : undefined }} />
        <text y={-3} textAnchor="middle" fontSize={12} fontWeight={800} fill="#fef3c7" direction="ltr">
          {Math.round(v)}%
        </text>
      </svg>
      <span className="mt-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-200/60">
        <Sparkles size={10} className="text-amber-400" /> {t("elfMeter")}
      </span>
    </div>
  );
}

interface Props {
  lang: Lang;
  /** The persisted hero (see useGloriaHero); null only while it is still loading. */
  character: GloriaCharacterId | null;
  /** True while the hero is the free starter. */
  isStarter?: boolean;
  /** Click the hero: opens the full-screen guide on this hero's page. */
  onOpenHero?: () => void;
  totalXp: number;
  rank: GloriaRank;
  elfMeter: number;
  radar: GloriaRadarStats;
  evaluating: boolean;
  onRefresh: () => void;
  /** The zones' badges, earned or still to win (gloriaBadges.badgeCollection). */
  badges?: { badge: GloriaBadge; earned: boolean }[];
}

const BADGES_TEXT: Record<Lang, string> = { en: "Badges", ar: "الشارات", fr: "Badges" };
const LOCKED_BADGE_TEXT: Record<Lang, string> = { en: "Beat this land's boss to win it", ar: "اهزم زعيم هذه الأرض لتربحها", fr: "Battez le boss de cette terre pour le gagner" };

/** The badge collection: one medal per land, gold (with a glint passing over it) once its boss is beaten, an
 *  engraved empty socket until then. */
function BadgeStrip({ badges, lang }: { badges: { badge: GloriaBadge; earned: boolean }[]; lang: Lang }) {
  if (!badges.length) return null;
  const got = badges.filter((b) => b.earned).length;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/60">
        {BADGES_TEXT[lang]} <span dir="ltr" className="tabular-nums">{got}/{badges.length}</span>
      </span>
      <ul className="flex gap-1">
        {badges.map(({ badge, earned }) => (
          <li
            key={badge.zoneId}
            title={earned ? badge.name[lang] : LOCKED_BADGE_TEXT[lang]}
            aria-label={earned ? badge.name[lang] : LOCKED_BADGE_TEXT[lang]}
            className={`relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-full text-sm ${
              earned ? "gz-hud-medal border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-amber-700" : "gz-hud-socket"
            }`}
          >
            {earned ? <span aria-hidden>{badge.icon}</span> : <Lock size={11} className="text-stone-600" aria-hidden />}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function GloriaPlayerHUD({ lang, character, isStarter, onOpenHero, totalXp, rank, elfMeter, radar, evaluating, onRefresh, badges = [] }: Props) {
  const t = gt(lang);
  const info = character ? CHARACTER_INFO[character] : null;
  const tier = TIER_STYLE[info?.level ?? "none"];

  const idx = RANKS.findIndex(([r]) => r === rank);
  const cur = RANKS[idx]?.[1] ?? 0;
  const next = RANKS[idx + 1] ?? null;
  const pct = next ? Math.max(0, Math.min(100, ((totalXp - cur) / (next[1] - cur)) * 100)) : 100;
  const rankColor = RANK_COLOR[rank];

  // "+N XP" floats up from the bar whenever the total goes up while the HUD is on screen (not on first load)
  const prevXp = useRef<number | null>(null);
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null);
  useEffect(() => {
    if (prevXp.current != null && totalXp > prevXp.current) setGain({ n: totalXp - prevXp.current, key: Date.now() });
    prevXp.current = totalXp;
  }, [totalXp]);
  useEffect(() => {
    if (!gain) return;
    const id = window.setTimeout(() => setGain(null), 1800);
    return () => window.clearTimeout(id);
  }, [gain]);

  return (
    <div className="gz-root gz-hud relative flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-2xl px-4 py-3 text-stone-100">
      {/* a glint of light sweeping across the frame now and then */}
      <div className="gz-hud-glint pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-amber-200/10 to-transparent" aria-hidden />

      {/* hero */}
      <button
        type="button"
        onClick={onOpenHero}
        disabled={!onOpenHero}
        aria-label={`${info ? info.name[lang] : t("noHero")}: ${HERO_TEXT.openHero[lang]}`}
        title={HERO_TEXT.openHero[lang]}
        className="group -m-1 flex min-w-0 items-center gap-3 rounded-xl p-1 text-start transition enabled:cursor-pointer enabled:hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
      >
        <span className="relative inline-flex">
          <span className="gz-hud-halo absolute -inset-1.5 rounded-full" style={{ background: `conic-gradient(from 0deg, ${tier.ring}, transparent 30%, ${tier.ring}aa 50%, transparent 80%, ${tier.ring})` }} aria-hidden />
          <span className="relative rounded-full bg-[#140d07] p-0.5">
            <GloriaPortrait id={character} level={info?.level ?? null} size={56} glow={info?.level === "legendary"} />
          </span>
        </span>
        <div className="min-w-0">
          <div className="truncate font-heading text-lg font-black leading-tight text-amber-50 [text-shadow:0_1px_2px_#000]">{info ? info.name[lang] : t("noHero")}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            {info ? (
              <>
                <span className="rounded-full px-1.5 py-px font-bold" style={{ color: tier.ring, background: `${tier.ring}1f` }}>
                  {LEVEL_TEXT[info.level][lang]}
                </span>
                {isStarter && <span className="rounded-full bg-amber-400/15 px-1.5 py-px font-bold text-amber-400">{HERO_TEXT.freeStarter[lang]}</span>}
              </>
            ) : (
              <span className="text-stone-400">{t("noHeroHint")}</span>
            )}
          </div>
        </div>
      </button>

      {/* rank + xp */}
      <div className="flex min-w-[220px] flex-1 items-center gap-3">
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          <span
            className="gz-hud-crest flex h-11 w-10 items-center justify-center text-black/70"
            style={{ background: `linear-gradient(180deg, ${rankColor}, ${rankColor}99)`, filter: `drop-shadow(0 0 6px ${rankColor}88)` }}
            aria-hidden
          >
            <Crown size={18} />
          </span>
          <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: rankColor }}>{RANK_TEXT[rank][lang]}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 text-[11px] text-stone-400">
            <span dir="ltr" className="font-mono font-bold tabular-nums text-amber-100">
              {totalXp.toLocaleString("en-US")}
              {next && <span className="text-stone-400"> / {next[1].toLocaleString("en-US")}</span>} {t("xp")}
            </span>
            <span className="truncate">{next ? `${t("nextRank")} ${RANK_TEXT[next[0]][lang]}` : t("maxRank")}</span>
          </div>
          <div
            className="gz-hud-xpbar relative mt-1 h-3.5 rounded-full"
            role="progressbar"
            aria-valuemin={cur}
            aria-valuemax={next?.[1] ?? totalXp}
            aria-valuenow={totalXp}
            aria-label={t("xp")}
          >
            <div className="absolute inset-0 overflow-hidden rounded-full">
              <div className="relative h-full overflow-hidden rounded-full transition-[width] duration-1000" style={{ width: `${pct}%`, background: `linear-gradient(90deg, #7c3aed, #a855f7, ${rankColor})` }}>
                <div className="gz-xp-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
              </div>
              {/* notches every 10% */}
              <div className="gz-hud-ticks absolute inset-0" aria-hidden />
            </div>
            {/* a glowing spark at the tip of the fill */}
            {pct > 0 && pct < 100 && (
              <span className="gz-hud-tip absolute top-1/2 h-4 w-4 rounded-full" style={{ insetInlineStart: `${pct}%`, transition: "inset-inline-start 1000ms cubic-bezier(0.4, 0, 0.2, 1)", background: `radial-gradient(circle, #fff, ${rankColor} 45%, transparent 70%)` }} aria-hidden />
            )}
            {gain && (
              <span key={gain.key} dir="ltr" className="gz-hud-gain absolute -top-1 end-0 text-sm font-black text-amber-300 [text-shadow:0_1px_3px_#000]">
                +{gain.n} XP
              </span>
            )}
          </div>
        </div>
      </div>

      <BadgeStrip badges={badges} lang={lang} />
      <ElfGauge value={elfMeter} lang={lang} />
      <Radar radar={radar} lang={lang} />

      <button
        type="button"
        onClick={onRefresh}
        disabled={evaluating}
        className="gz-hud-btn flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-amber-100 transition disabled:opacity-60"
      >
        <RefreshCw size={14} className={evaluating ? "animate-spin" : ""} />
        {evaluating ? t("checking") : t("checkNow")}
      </button>
    </div>
  );
}
