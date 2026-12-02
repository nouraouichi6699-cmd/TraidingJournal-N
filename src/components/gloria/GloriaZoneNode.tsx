// GLORIA_RPG: one zone's medallion on the world map -- mini-scene, progress ring, name ribbon, state effects
// (fog + lock / pulsing "play me" glow / conquered shine + check), the boss alarm, and a hover tooltip.
import { useId, type KeyboardEvent } from "react";
import type { Lang } from "../../types";
import { LockGlyph, Rays, SkullGlyph } from "./gloriaArt";
import type { MapZone, ZoneTheme } from "./gloriaZones";
import { gt, ZONE_STATE_TEXT } from "./gloriaText";

const R_SCENE = 34;
const R_RING = 40;
const RING_LEN = 2 * Math.PI * R_RING;

/** Each zone's medallion picture: its own land painting, cropped square on its landmark (public/gloria-medallions/,
 *  192px, made from the land images) -- so the map shows the very places the player walks in. */
const MEDALLION: Record<ZoneTheme, string> = {
  oasis: "/gloria-medallions/oasis.jpg",
  forest: "/gloria-medallions/forest.jpg",
  mountain: "/gloria-medallions/mountain.jpg",
  sea: "/gloria-medallions/sea.jpg",
  castle: "/gloria-medallions/castle.jpg",
  volcano: "/gloria-medallions/volcano.jpg",
  throne: "/gloria-medallions/throne.jpg",
};

/** The zone's miniature, drawn in a circle of radius 34 around (0, 0): its land painting, with a soft inner shade at
 *  the rim so it sits in the medallion's frame. Also used by the side panel. */
export function ZoneScene({ theme }: { theme: ZoneTheme }) {
  const uid = useId().replace(/:/g, "");
  const clip = `gz-scene-clip-${uid}`, shade = `gz-scene-shade-${uid}`;
  return (
    <g className="gz-scene">
      <defs>
        <clipPath id={clip}>
          <circle r={R_SCENE} />
        </clipPath>
        <radialGradient id={shade}>
          <stop offset="0.72" stopColor="#000" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={0.45} />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <image href={MEDALLION[theme]} x={-R_SCENE} y={-R_SCENE} width={R_SCENE * 2} height={R_SCENE * 2} preserveAspectRatio="xMidYMid slice" />
        <circle r={R_SCENE} fill={`url(#${shade})`} />
      </g>
    </g>
  );
}

interface Props {
  mz: MapZone;
  lang: Lang;
  /** Plays the one-shot "conquered" celebration. */
  celebrate?: boolean;
  /** This zone's land is open in the land view: draws a pulsing highlight ring. */
  active?: boolean;
  /** Mini-map mode: no name ribbon or tooltip, and a slightly larger medallion so it stays tappable. */
  mini?: boolean;
  onOpen: (mz: MapZone) => void;
}

export default function GloriaZoneNode({ mz, lang, celebrate, active, mini, onOpen }: Props) {
  const t = gt(lang);
  const { visual, state, done, total, bossReady } = mz;
  const { x, y } = visual.node;
  const name = visual.name[lang];
  const pct = total ? done / total : 0;
  const ringColor = state === "completed" ? "#facc15" : visual.color;
  const uid = useId().replace(/:/g, "");
  const shineClip = `gz-shine-${uid}`, fog = `gz-nfog-${uid}`;

  // Ribbon width follows the label; Arabic glyphs run a little narrower per character at this size.
  const ribbonW = Math.max(96, name.length * (lang === "ar" ? 7.2 : 7.6) + 30);
  const stateLabel = ZONE_STATE_TEXT[state][lang];
  const hint = state === "locked" ? t("explore") : bossReady ? t("bossAwaits") : t("enter");

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpen(mz);
    }
  };

  return (
    <g transform={`translate(${x} ${y})${mini ? " scale(1.6)" : ""}`}>
      <g
        className={`gz-node gz-node--${state}${active ? " gz-node--active" : ""} sfx-hover`}
        data-sfx="zone-hover"
        data-sfx-click="zone-open"
        role="button"
        tabIndex={0}
        aria-label={`${name}: ${stateLabel}, ${done}/${total} ${t("quests")}`}
        aria-current={active ? "location" : undefined}
        onClick={() => onOpen(mz)}
        onKeyDown={onKey}
      >
        <defs>
          <clipPath id={shineClip}>
            <circle r={R_SCENE} />
          </clipPath>
          <radialGradient id={fog}>
            <stop offset="0" stopColor="#e2e8f0" stopOpacity={0.75} />
            <stop offset="0.7" stopColor="#cbd5e1" stopOpacity={0.45} />
            <stop offset="1" stopColor="#94a3b8" stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* generous invisible hit target */}
        <circle r={56} fill="transparent" />

        {active && (
          <g pointerEvents="none">
            <circle r={58} fill={visual.color} opacity={0.22} className="gz-active-halo" />
            <circle r={56} fill="none" stroke="#fde68a" strokeWidth={4} className="gz-active-ring" />
            <circle r={56} fill="none" stroke="#fde68a" strokeWidth={4} className="gz-active-ring gz-active-ring-2" />
          </g>
        )}

        <g className="gz-node-body">
          {state === "active" && (
            <>
              <circle className="gz-pulse" r={46} fill="none" stroke={visual.color} strokeWidth={3} />
              <circle className="gz-pulse gz-pulse-2" r={46} fill="none" stroke={visual.color} strokeWidth={3} />
              <circle r={50} fill={visual.color} opacity={0.18} className="gz-glow" />
            </>
          )}
          {state === "completed" && <circle r={52} fill="#facc15" opacity={0.2} className="gz-glow" />}

          {/* medallion frame */}
          <circle r={46} fill="#1c1917" stroke={state === "locked" ? "#57534e" : "#ca8a04"} strokeWidth={2.5} />
          <circle className="gz-focus" r={50} fill="none" stroke="#f8fafc" strokeWidth={2} strokeDasharray="4 4" />
          <circle r={R_RING} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={5} />
          {total > 0 && (
            <circle
              r={R_RING}
              fill="none"
              stroke={ringColor}
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray={`${RING_LEN * pct} ${RING_LEN}`}
              transform="rotate(-90)"
              style={{ transition: "stroke-dasharray 1s ease" }}
            />
          )}

          <ZoneScene theme={visual.theme} />

          {state === "locked" && (
            <>
              <circle r={R_SCENE} fill={`url(#${fog})`} />
              <circle r={R_SCENE} fill="#0f172a" opacity={0.25} />
              <g transform="translate(0 -2) scale(1.5)">
                <LockGlyph />
              </g>
              <circle className="gz-twinkle" cx={-18} cy={-14} r={1.8} fill="#e0f2fe" />
              <circle className="gz-twinkle" style={{ animationDelay: "-1.3s" }} cx={20} cy={10} r={1.4} fill="#e0f2fe" />
            </>
          )}

          {state === "completed" && (
            <>
              <g clipPath={`url(#${shineClip})`}>
                <rect className="gz-shine" x={-8} y={-60} width={14} height={120} fill="#fff" opacity={0.35} />
              </g>
              <g transform="translate(31 -31)">
                <circle r={11} fill="#16a34a" stroke="#f0fdf4" strokeWidth={2} />
                <path d="M-5 0 L-1.5 3.5 L5.5 -4" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </>
          )}

          {bossReady && (
            <g transform="translate(-31 -31)">
              <circle className="gz-boss-ring" r={12} fill="none" stroke="#ef4444" strokeWidth={2} />
              <g className="gz-boss">
                <circle r={12} fill="#7f1d1d" stroke="#fca5a5" strokeWidth={1.5} />
                <SkullGlyph color="#fee2e2" />
              </g>
            </g>
          )}

          {state === "active" && (
            <g className="gz-marker">
              <g transform="translate(0 -64)">
                <path d="M0 -13 L10 0 L0 13 L-10 0 Z" fill="#facc15" stroke="#713f12" strokeWidth={1.5} />
                <text y={4.5} textAnchor="middle" fontSize={13} fontWeight={900} fill="#713f12">!</text>
              </g>
            </g>
          )}
        </g>

        {/* name ribbon + progress */}
        {!mini && (
        <g transform="translate(0 60)">
          <path
            d={`M${-ribbonW / 2 - 10} 2 L${-ribbonW / 2} -11 H${ribbonW / 2} L${ribbonW / 2 + 10} 2 L${ribbonW / 2} 13 H${-ribbonW / 2} Z`}
            fill={state === "locked" ? "#292524" : "#1c1917"}
            stroke={state === "locked" ? "#57534e" : "#ca8a04"}
            strokeWidth={1.5}
            opacity={0.95}
          />
          <text y={5.5} textAnchor="middle" fontSize={13} fontWeight={700} fill={state === "locked" ? "#a8a29e" : "#fef3c7"} style={{ letterSpacing: lang === "ar" ? 0 : "0.02em" }}>
            {name}
          </text>
          {total > 0 && (
            <g transform="translate(0 24)">
              <rect x={-20} y={-9} width={40} height={16} rx={8} fill="rgba(15,23,42,0.85)" stroke={ringColor} strokeWidth={1} />
              <text y={3} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#f8fafc" direction="ltr">
                {done}/{total}
              </text>
            </g>
          )}
        </g>
        )}

        {/* hover tooltip */}
        {/* CSS transforms replace an element's transform attribute, so every animated group is nested inside its positioned one. */}
        {!mini && (
        <g transform="translate(0 -122)">
          <g className="gz-tip">
          <rect x={-104} y={-30} width={208} height={58} rx={10} fill="rgba(15,23,42,0.94)" stroke={visual.color} strokeWidth={1.5} />
          <text y={-11} textAnchor="middle" fontSize={13} fontWeight={800} fill="#f8fafc">{name}</text>
          <text y={6} textAnchor="middle" fontSize={11} fill="#cbd5e1">
            {stateLabel} · {done}/{total} {t("quests")}
          </text>
          <text y={21} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={bossReady ? "#fca5a5" : "#facc15"}>{hint}</text>
          </g>
        </g>
        )}

        {celebrate && (
          <g pointerEvents="none">
            <circle className="gz-burst" r={50} fill="none" stroke="#facc15" strokeWidth={4} />
            <g className="gz-burst" style={{ animationDelay: "0.3s" }}>
              <Rays x={0} y={0} r={90} n={14} color="#fde047" opacity={0.55} />
            </g>
            <g transform="translate(0 -84)">
              <g className="gz-banner">
                <rect x={-62} y={-15} width={124} height={26} rx={13} fill="#facc15" stroke="#713f12" strokeWidth={1.5} />
                <text y={3.5} textAnchor="middle" fontSize={13} fontWeight={900} fill="#713f12">{t("conquered")}</text>
              </g>
            </g>
          </g>
        )}
      </g>
    </g>
  );
}
