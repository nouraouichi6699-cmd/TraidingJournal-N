// GLORIA_RPG: the guide -- a FULL-SCREEN takeover of the game area (it used to be a side drawer), so the character
// artwork gets room to breathe. Three tabs along the top: the hero roster and per-character pages, the zone's
// challenges + boss, and the game rules. GloriaPage owns whether it is open and which tab / character it opens on
// (the HUD's hero avatar opens it on that hero's page; the land's guide button and the boss gate open Challenges).
// It covers the whole game screen (absolute, inside GloriaPage's fixed container) above the map/land and HUD but
// under the hero reveal (z-60). Escape closes it (capture phase, so GloriaPage's own Escape handler does not also
// leave the land), unless a poster viewer is open on top, which takes the Escape first. Colours are explicit
// light-on-dark because game mode is always a dark screen.
import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import type { Lang } from "../../types";
import type { GloriaCharacterId } from "../../services/gloriaCharacterService";
import type { MapZone } from "./gloriaZones";
import { gt } from "./gloriaText";
import CharactersTab, { type GloriaHeroPanelData } from "./GloriaCharactersTab";
import GloriaQuestBoard from "./GloriaQuestBoard";
import GloriaRulesTome, { type GloriaTomePlayer } from "./GloriaRulesTome";

type L = Record<Lang, string>;
export type GuideTab = "challenges" | "rules" | "characters";
type Tab = GuideTab;
const TABS: Tab[] = ["characters", "challenges", "rules"];

const TAB_TEXT: Record<Tab, L> = {
  challenges: { en: "Challenges", ar: "التحديات", fr: "Défis" },
  rules: { en: "Rules", ar: "القواعد", fr: "Règles" },
  characters: { en: "Characters", ar: "الشخصيات", fr: "Personnages" },
};

const TEXT = {
  guide: { en: "Guide", ar: "دليل", fr: "Guide" },
  close: { en: "Close guide", ar: "إغلاق الدليل", fr: "Fermer le guide" },
  progress: { en: "challenges", ar: "تحديات", fr: "défis" },
  xp: { en: "XP", ar: "XP", fr: "XP" },
} satisfies Record<string, L>;


// ── Rules ────────────────────────────────────────────────────────────────────────────────────────────

// ── Panel ────────────────────────────────────────────────────────────────────────────────────────────

interface Props {
  /** The zone whose challenges the Challenges tab shows (null: none known yet). */
  mz: MapZone | null;
  lang: Lang;
  onClose: () => void;
  /** The selected tab (owned by GloriaPage). */
  tab: GuideTab;
  onTabChange: (tab: GuideTab) => void;
  /** The persisted hero + live stats for the Characters tab. */
  heroData: GloriaHeroPanelData;
  /** Open the Characters tab on this character's page instead of the roster. */
  initialCharacter?: GloriaCharacterId | null;
  /** The player's own state for the Rules tab's pictures (rank, lands, Elf Meter, hero). */
  player: GloriaTomePlayer;
}

/** Arrow keys the walking hero listens for on window; swallowed while the guide covers the land. */
const HERO_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

export default function GloriaGuidePanel({ mz, lang, onClose, tab, onTabChange: setTab, heroData, initialCharacter, player }: Props) {
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ challenges: null, rules: null, characters: null });
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const baseId = useId();
  const rtl = lang === "ar";

  // Focus moves into the guide on open and back to whatever opened it (the HUD avatar / the guide button) on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus?.({ preventScroll: true });
    };
  }, []);

  // Escape closes the guide. A poster viewer (data-gz-modal) opened from inside it handles its own Escape first.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[data-gz-modal]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // Arrow keys move between tabs (the WAI-ARIA tabs pattern); arrows follow reading direction.
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + (rtl ? -step : step) + TABS.length) % TABS.length];
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TEXT.guide[lang]}
      dir={rtl ? "rtl" : "ltr"}
      // the hero walks on arrow keys (a window listener); keep them for scrolling / tabs while the guide is up
      onKeyDown={(e) => {
        if (HERO_KEYS.has(e.key)) e.stopPropagation();
      }}
      className="gz-guide-screen absolute inset-0 z-[55] flex flex-col bg-gray-950/[0.985] text-stone-100 backdrop-blur-md"
    >
      {/* tabs + close, aligned with the content column below */}
      <div className="shrink-0 border-b border-amber-500/15 bg-black/30">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-2 sm:px-4">
          <div role="tablist" aria-label={TEXT.guide[lang]} className="flex min-w-0 flex-1">
            {TABS.map((k) => {
              const active = tab === k;
              return (
                <button
                  key={k}
                  ref={(el) => {
                    tabRefs.current[k] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${k}`}
                  aria-selected={active}
                  aria-controls={`${baseId}-panel-${k}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTab(k)}
                  onKeyDown={onTabKey}
                  className={`-mb-px truncate border-b-2 px-3 py-3.5 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-400 sm:px-5 ${
                    active ? "border-amber-400 text-amber-300" : "border-transparent text-amber-200/50 hover:text-amber-200/80"
                  }`}
                >
                  {TAB_TEXT[k][lang]}
                </button>
              );
            })}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={TEXT.close[lang]}
            title={`${TEXT.close[lang]} (Esc)`}
            className="shrink-0 rounded-full p-2 text-amber-200/60 transition hover:bg-white/5 hover:text-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* tab content: one centred column; the scroll lives here so the tab bar stays put */}
      <div
        role="tabpanel"
        id={`${baseId}-panel-${tab}`}
        aria-labelledby={`${baseId}-tab-${tab}`}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-none"
      >
        <div className="mx-auto w-full max-w-6xl p-4 pb-10 sm:p-6">
          {tab === "challenges" && (
            <div className="mx-auto max-w-2xl">
              {mz ? <ChallengesTab mz={mz} lang={lang} /> : <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-stone-400">{gt(lang)("noChallenges")}</p>}
            </div>
          )}
          {tab === "rules" && (
            <div className="mx-auto max-w-2xl">
              <GloriaRulesTome lang={lang} player={player} />
            </div>
          )}
          {tab === "characters" && <CharactersTab lang={lang} data={heroData} initialCharacter={initialCharacter} />}
        </div>
      </div>
    </div>
  );
}

function ChallengesTab({ mz, lang }: { mz: MapZone; lang: Lang }) {
  return <GloriaQuestBoard mz={mz} lang={lang} />;
}

