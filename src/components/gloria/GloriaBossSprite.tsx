// GLORIA_RPG: the zone boss's own combat visuals, layered the same way the hero is (a child of GloriaLandSprites,
// not one of the land's plain `sprites`) so it can be driven by GloriaLandCanvas's encounter state instead of
// just looping its idle pose. Three moments, per the zone's own art (public/sprites/boss-<name>/):
//   - idle:   the standing pose, same as before this feature existed.
//   - attack: the boss's wind-up-and-strike flourish (south-facing only -- it only ever faces the player), played
//             once when the hero challenges it before the trading-challenge boss fight is won.
//   - death:  "Falling_Back_Death" -- played once the moment the real fight is won (gloriaZones' bossDefeated
//             flips true), after which the boss is gone from the scene for good. Every boss has its own set.
// None of this touches gloriaZones.bossDefeated itself -- that's still decided entirely by the trading challenge.
import { useEffect } from "react";
import GloriaSprite, { preloadSpriteFrames } from "./GloriaSprite";
import { numbered } from "./GloriaLandSprites";
import type { LandSprite } from "./gloriaLands";

export const BOSS_TYPES = [
  "boss-solmara",
  "boss-verdantia",
  "boss-aurelia",
  "boss-heartlands",
  "boss-drakemar",
  "boss-frostfell",
  "boss-throne",
] as const;
export type BossType = (typeof BOSS_TYPES)[number];

export function isBossType(type: string): type is BossType {
  return (BOSS_TYPES as readonly string[]).includes(type);
}

export type BossEncounterState = "idle" | "attack" | "death" | "gone";

interface BossSheet {
  idle: string;
  attack: string[];
  death: string[];
}

function sheetFor(type: BossType): BossSheet {
  return {
    idle: `/sprites/${type}/idle-south.png`,
    attack: numbered(`/sprites/${type}/attack`, 13),
    death: numbered(`/sprites/${type}/death`, 7),
  };
}

const BOSS_SHEETS = Object.fromEntries(BOSS_TYPES.map((t) => [t, sheetFor(t)])) as Record<BossType, BossSheet>;

interface Props {
  sprite: LandSprite;
  landWidth: number;
  state: BossEncounterState;
  /** The attack flourish finished playing. */
  onAttackEnd?: () => void;
  /** The death sequence finished. */
  onDeathEnd?: () => void;
}

export default function GloriaBossSprite({ sprite, landWidth, state, onAttackEnd, onDeathEnd }: Props) {
  const sheet = isBossType(sprite.type) ? BOSS_SHEETS[sprite.type] : undefined;

  useEffect(() => {
    if (sheet) void preloadSpriteFrames([sheet.idle, ...sheet.attack, ...sheet.death]);
  }, [sheet]);

  if (!sheet || state === "gone") return null;
  const common = {
    x: sprite.x,
    y: sprite.y,
    scale: sprite.scale ?? 1,
    coreSize: sprite.coreSize ?? 48,
    landWidth,
  };

  if (state === "attack") {
    return <GloriaSprite {...common} frames={sheet.attack} frameDuration={70} loop={false} onAnimationEnd={onAttackEnd} />;
  }
  if (state === "death") {
    return <GloriaSprite {...common} frames={sheet.death} frameDuration={90} loop={false} onAnimationEnd={onDeathEnd} />;
  }
  return <GloriaSprite {...common} frames={[sheet.idle]} />;
}
