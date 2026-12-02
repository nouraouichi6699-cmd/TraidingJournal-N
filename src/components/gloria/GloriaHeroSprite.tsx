// GLORIA_RPG: the player's own character on the land, moved with the arrow keys -- unlike GloriaLandSprites'
// ambient farmers/guard/horse/boss, this one isn't in a land's `sprites` list and has no fixed patrol.
//
// It reuses the same look-up/mirroring machinery GloriaLandSprites built for the guard and farmer (planWalkTable,
// facingOf): a sheet only has the walk directions PixelLab drew (here, just west, like the guard's own sheet --
// east is mirrored from it), and a direction with no walk frames shows its idle pose with a one-pixel step bob
// instead. Movement reads the live set of held arrow keys every rAF tick and steps the hero at HERO_SPEED painting
// px/sec along the resulting (normalized, so diagonals aren't faster) direction, clamped to the image's edges and
// stopped by the active land's `obstacles`; releasing every movement key settles it back to idle facing whichever
// way it last moved.
//
// Entry and exit gates are trigger zones (gloriaGateTriggers): when the hero's feet come within a gate's radius the
// hero fades out and either reappears at the inside spawn (entry) or hands over to `onGateReach` (exit, which
// opens the world map). A gate that is a scene portal (`to`) fades the hero out and hands over to `onSceneChange`
// instead: the land view swaps in the next scene, whose hero mounts fresh (`arrive` fades it in). A fired gate stays disarmed until the hero has walked clear of it, and every transition
// locks the controls until it is over, so neither can loop.
import { useEffect, useMemo, useRef, useState } from "react";
import GloriaSprite, { preloadSpriteFrames } from "./GloriaSprite";
import { prefersReducedMotion } from "./GloriaCloudTransition";
import { facingOf, idleFrames, numbered, planWalkTable, type PatrolPlan, type SpriteSheet } from "./GloriaLandSprites";
import type { GloriaCharacterId } from "../../services/gloriaCharacterService";
import type { LandObstacle, LandSceneId, SceneTransition, SpriteDirection } from "./gloriaLands";
import { GATE_REARM_FACTOR, inGateZone, type TriggerGateId } from "./gloriaGateTriggers";

/** A hero sheet (public/sprites/<id>/): eight 48x48 idle rotations and east/north/south walk loops of 8 frames each,
 *  so west mirrors east and the diagonals fall back to the north/south loops in planWalkTable (flipped for the
 *  west-leaning ones). The walk frames are the same art at the same pixel scale, just on a larger canvas (60-68px,
 *  depending on the class and direction): GloriaSprite sizes frames by natural width and centres every frame on the
 *  same 48px core box, so idle and walk neither change size nor shift when the hero starts or stops. Don't give the
 *  walk frames their own coreSize. Mage's and Rogue's walk frames are a slightly more teal design than their idles
 *  -- accepted as generated. The attack / death frames next to them are not read here (nothing plays them yet). */
const heroSheet = (id: GloriaCharacterId): SpriteSheet => ({
  idle: idleFrames(id),
  animations: {
    walk: {
      east: numbered(`/sprites/${id}/walk-e`, 8),
      north: numbered(`/sprites/${id}/walk-n`, 8),
      south: numbered(`/sprites/${id}/walk-s`, 8),
    },
  },
});

/** The player classes that have a hero sheet, keyed by GloriaCharacterId. A class with no sheet yet (and a player
 *  with no class at all) plays as the Warrior. Exported so the sheet test can check every entry. */
export const HERO_SHEETS: Partial<Record<GloriaCharacterId, SpriteSheet>> = Object.fromEntries(
  (["warrior", "savage", "rogue", "tank", "sniper", "elf", "mage", "assassin", "healer"] as const).map((id) => [id, heroSheet(id)]),
);

/** Each class's combat frames next to its sheet (public/sprites/<id>/): the attack is drawn facing north and south
 *  (attack-n-*, attack-s-*), the death facing south only (death-*). A class without one of them simply skips that
 *  moment: no attack sprite, or the plain fade-out. Savage has no attack ON PURPOSE (by the story he already lost
 *  his fight with the boss) -- don't add one. Elf and Tank have no death set yet. */
const ATTACK_FRAME_COUNT: Partial<Record<GloriaCharacterId, number>> = {
  warrior: 13, healer: 13, rogue: 9, assassin: 9, tank: 9, sniper: 9, elf: 9, mage: 9,
};
const HAS_DEATH: ReadonlySet<GloriaCharacterId> = new Set(["warrior", "sniper", "assassin", "rogue", "savage", "healer", "mage", "elf", "tank"]);

interface HeroCombat {
  attack: { north: string[]; south: string[] } | null;
  death: string[] | null;
}

/** Exported for the sheet test, which checks every frame named here exists on disk. */
export function heroCombatFor(character?: GloriaCharacterId | null): HeroCombat {
  const id: GloriaCharacterId = character && HERO_SHEETS[character] ? character : "warrior";
  const n = ATTACK_FRAME_COUNT[id];
  return {
    attack: n ? { north: numbered(`/sprites/${id}/attack-n`, n), south: numbered(`/sprites/${id}/attack-s`, n) } : null,
    death: HAS_DEATH.has(id) ? numbered(`/sprites/${id}/death`, 7) : null,
  };
}

/** If the boss's blow never lands after the hero touched it (the boss went away mid-swing), the controls come back
 *  after this long anyway. */
const CONTACT_UNLOCK_MS = 2500;

/** Milliseconds per attack / death frame: the same pace as the bosses' own strike and fall. */
const ACTION_FRAME_MS = 90;

interface HeroAction {
  frames: string[];
  /** bumps per action, so two attacks in a row restart from the first frame */
  key: number;
  onEnd: () => void;
}

interface HeroLook {
  /** one table covers both looks per facing: `.idle` doesn't depend on the animation key, only `.walk` does */
  plan: PatrolPlan | null;
  allFrames: string[];
}

function buildLook(sheet: SpriteSheet): HeroLook {
  return {
    plan: planWalkTable(sheet, "walk"),
    allFrames: [
      ...Object.values(sheet.idle),
      ...Object.values(sheet.animations.walk ?? {}).flatMap((f) => f ?? []),
    ],
  };
}

const HERO_LOOKS: Partial<Record<GloriaCharacterId, HeroLook>> = Object.fromEntries(
  Object.entries(HERO_SHEETS).map(([id, sheet]) => [id, buildLook(sheet)]),
);
const DEFAULT_HERO_LOOK = HERO_LOOKS.warrior!;

const heroLookFor = (character?: GloriaCharacterId | null): HeroLook =>
  (character && HERO_LOOKS[character]) || DEFAULT_HERO_LOOK;

const HERO_SPEED = 90; // painting px/sec -- the player's primary control, so it should feel brisk and immediate
const HERO_SCALE = 1.4; // the same size as the zones' people (NPCs are drawn at ~1.4 too), so the player never looks smaller than them

const ARROW_TO_AXIS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

// The hero collides with its feet only, so it can stand right in front of a wall with its head overlapping it
const FOOT_HALF_W = 7; // painting px either side of the feet
const FOOT_DEPTH = 6; // painting px the footprint reaches up from the feet

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** True when the hero's footprint, with its feet at (x, y) in image percentages, overlaps any obstacle. */
export function footprintBlocked(
  x: number, y: number, obstacles: readonly LandObstacle[], landWidth: number, landHeight: number,
): boolean {
  const hw = (FOOT_HALF_W / landWidth) * 100;
  const depth = (FOOT_DEPTH / landHeight) * 100;
  return obstacles.some((o) => x + hw > o.x && x - hw < o.x + o.w && y > o.y && y - depth < o.y + o.h);
}

/**
 * One movement step from (x, y) by (dx, dy), all in image percentages: X and Y are tried separately, so pushing
 * diagonally into a wall still slides along it. A hero already overlapping an obstacle (spawned or resized into
 * one) moves freely until it is out, rather than being stuck there.
 */
export function stepHero(
  x: number, y: number, dx: number, dy: number, obstacles: readonly LandObstacle[], landWidth: number, landHeight: number,
): HeroPoint {
  const free = (px: number, py: number) =>
    !footprintBlocked(px, py, obstacles, landWidth, landHeight) || footprintBlocked(x, y, obstacles, landWidth, landHeight);
  const nx = clamp(x + dx, 0, 100);
  if (free(nx, y)) x = nx;
  const ny = clamp(y + dy, 0, 100);
  if (free(x, ny)) y = ny;
  return { x, y };
}

/** True while the event's target is a place the arrow keys should type instead of move the hero. */
function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
}

export interface HeroPoint {
  x: number;
  y: number;
}

interface LiveHero {
  x: number;
  y: number;
  facing: SpriteDirection;
}

interface HeroFrame extends LiveHero {
  moving: boolean;
  /** rAF timestamp of this position, for the idle step bob while walking a direction with no walk sheet. */
  now: number;
}

/** An entry/exit gate as a trigger zone: its marker position (image percentages) and whether it is locked. */
export interface HeroGateZone {
  id: TriggerGateId;
  x: number;
  y: number;
  /** A locked gate still reports the hero's arrival (so the caller can say why) but does no fade. */
  locked?: boolean;
  /** A scene portal: reaching it fades the hero out and calls `onSceneChange` instead of respawning. */
  to?: SceneTransition;
}

const FADE_MS = 350;
/** After an exit fades the hero out it stays hidden for the land swap; if the swap never comes it returns. */
const EXIT_RECOVER_MS = 3000;

interface Props {
  /** Where the hero starts standing, in image percentages (just outside the entry gate). */
  start: HeroPoint;
  landWidth: number;
  landHeight: number;
  /** The active land's solid scenery. */
  obstacles?: readonly LandObstacle[];
  /** The land's entry/exit trigger zones; none means the hero just walks past gates. */
  gates?: readonly HeroGateZone[];
  /** Where the hero reappears after the entry gate (image percentages, inside the city). */
  insideSpawn?: HeroPoint;
  /** The hero reached a gate: right away for a locked gate, after the fade-out for an unlocked exit, and after the
   *  respawn for the entry. */
  onGateReach?: (gate: TriggerGateId) => void;
  /** The hero walked into a scene portal; the caller swaps the land to that scene (and this hero is replaced). */
  onSceneChange?: (scene: LandSceneId) => void;
  /** The hero fades in on mount: it has just arrived from another scene. */
  arrive?: boolean;
  /** The player's class, picking the hero's sheet; unset or a class without a sheet yet plays as the Warrior. */
  character?: GloriaCharacterId | null;
  /** A one-shot teleport (fade out, jump, fade in), e.g. the boss "respawns you in the green zone" after it lands
   *  a hit. Bump `nonce` to trigger it again from the same point; undefined does nothing. With `die`, the class
   *  first plays its death animation where it stands (when it has one, and motion isn't reduced). */
  respawn?: { x: number; y: number; nonce: number; die?: boolean };
  /** A one-shot attack: the class plays its own attack animation in place, facing `toward` (north or south of the
   *  hero), with the controls locked until it ends. Bump `nonce` to play it again; a class with no attack frames
   *  (or reduced motion) ignores it. Cosmetic only, like the rest of the encounter. */
  attack?: { nonce: number; toward: HeroPoint };
  /** The undefeated boss's own position (image percentages): getting within touching distance of it fires
   *  `onBossContact`, once per approach (it re-arms once the hero has stepped back out). Omit it (the parent does,
   *  once the boss is mid-animation, defeated, or gone) to suspend the check entirely. */
  dangerZone?: { x: number; y: number };
  onBossContact?: () => void;
  /** The guide's position (image percentages): `onTalkChange(true)` fires when the hero comes within talking
   *  distance of it and `onTalkChange(false)` when it walks away again. Omit it to switch the check off. */
  talkZone?: { x: number; y: number };
  onTalkChange?: (near: boolean) => void;
  /** A closed treasure chest (image percentages): `onChestReach` fires once the hero walks up to it. */
  chestZone?: { x: number; y: number };
  onChestReach?: () => void;
}

/** How close (painting px) the hero has to get to a closed chest to open it. */
const CHEST_RADIUS_PX = 40;

/** How close (painting px, feet to feet) the hero has to be to the guide for him to start talking. */
const TALK_RADIUS_PX = 70;

const NO_OBSTACLES: readonly LandObstacle[] = [];
const NO_GATES: readonly HeroGateZone[] = [];

export default function GloriaHeroSprite({
  start, landWidth, landHeight, obstacles = NO_OBSTACLES, gates = NO_GATES, insideSpawn, onGateReach, onSceneChange,
  arrive = false, character, respawn, attack, dangerZone, onBossContact, talkZone, onTalkChange, chestZone, onChestReach,
}: Props) {
  const heroLook = heroLookFor(character);
  const combat = useMemo(() => heroCombatFor(character), [character]);
  // an attack or death playing in place; while it does, the arrow keys are ignored (locked, read by the loop below)
  const [action, setAction] = useState<HeroAction | null>(null);
  const actionRef = useRef<HeroAction | null>(null);
  actionRef.current = action;
  const locked = useRef(false);
  const actionTimers = useRef<number[]>([]);
  // the movement loop's per-gate armed flags (see below), shared so a respawn can disarm the gate it lands on
  const armedRef = useRef<Map<TriggerGateId, boolean>>(new Map());
  const talkCheckRef = useRef<() => void>(() => {});
  useEffect(() => () => actionTimers.current.forEach((t) => window.clearTimeout(t)), []);
  const live = useRef<LiveHero>({ x: start.x, y: start.y, facing: "north" });
  const [frame, setFrame] = useState<HeroFrame>({ ...live.current, moving: false, now: 0 });
  const [fade, setFade] = useState<{ opacity: number; ms: number }>({ opacity: arrive ? 0 : 1, ms: 0 });
  const keysDown = useRef<Set<string>>(new Set());
  // the latest gate props, read by the long-lived movement loop below without re-subscribing it on every render
  const gateProps = useRef({ gates, insideSpawn, onGateReach, onSceneChange, dangerZone, onBossContact, talkZone, onTalkChange, chestZone, onChestReach });
  gateProps.current = { gates, insideSpawn, onGateReach, onSceneChange, dangerZone, onBossContact, talkZone, onTalkChange, chestZone, onChestReach };

  useEffect(() => {
    void preloadSpriteFrames([
      ...heroLook.allFrames,
      ...(combat.attack ? [...combat.attack.north, ...combat.attack.south] : []),
      ...(combat.death ?? []),
    ]);
  }, [heroLook, combat]);

  // Arriving from another scene: appear with a fade instead of popping in.
  useEffect(() => {
    if (!arrive) return;
    const id = requestAnimationFrame(() => setFade({ opacity: 1, ms: prefersReducedMotion() ? 0 : FADE_MS }));
    return () => cancelAnimationFrame(id);
  }, [arrive]);

  // The boss knocks the hero back to the green zone (cosmetic -- see GloriaLandCanvas): fade out, jump straight
  // there (no walk), fade back in. `live.current` is the same object the movement loop below closes over, so
  // writing through it here lands the hero at the new spot for every effect that reads it after this.
  useEffect(() => {
    if (!respawn) return;
    const reduced = prefersReducedMotion();
    const ms = reduced ? 0 : FADE_MS;
    keysDown.current.clear();
    const fadeAndJump = () => {
      setFade({ opacity: 0, ms });
      actionTimers.current.push(window.setTimeout(() => {
        live.current.x = respawn.x;
        live.current.y = respawn.y;
        live.current.facing = "north";
        // landing on a gate's trigger (the start point often sits on the entry ring) must not fire it: it stays
        // disarmed until the hero walks clear, same as arriving there in the first place
        for (const g of gateProps.current.gates) {
          if (inGateZone(live.current, g, { w: landWidth, h: landHeight })) armedRef.current.set(g.id, false);
        }
        setAction(null);
        locked.current = false;
        talkCheckRef.current();
        setFrame({ ...live.current, moving: false, now: performance.now() });
        setFade({ opacity: 1, ms });
      }, ms));
    };
    if (respawn.die && combat.death && !reduced) {
      // fall where the hit landed, hold the last frame (the sprite keeps it), then fade out from there
      locked.current = true;
      setAction({ frames: combat.death, key: respawn.nonce, onEnd: fadeAndJump });
    } else {
      fadeAndJump();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respawn?.nonce]);

  // The class's own attack, played in place facing the target (cosmetic -- see GloriaLandCanvas).
  useEffect(() => {
    if (!attack || !combat.attack || prefersReducedMotion() || locked.current) return;
    keysDown.current.clear();
    locked.current = true;
    const north = attack.toward.y < live.current.y;
    live.current.facing = north ? "north" : "south";
    setFrame({ ...live.current, moving: false, now: performance.now() });
    setAction({
      frames: north ? combat.attack.north : combat.attack.south,
      key: attack.nonce,
      onEnd: () => {
        setAction(null);
        locked.current = false;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attack?.nonce]);

  // Track the held arrow keys and drive the hero from them. The rAF loop only runs while a key is actually held --
  // it sleeps as soon as the last one releases instead of re-rendering forever at rest -- and a keydown wakes it
  // back up. A typing field (search boxes, etc. elsewhere on the page) keeps its own arrow handling instead of the
  // hero stealing it. Losing focus (alt-tab, devtools) clears every held key and lets the loop settle to idle.
  useEffect(() => {
    const p = live.current;
    let raf = 0;
    let running = false;
    let last: number | null = null;

    // Gate zones: a gate fires once per approach (disarmed until the hero is clear of it) and a transition locks the
    // controls until it has finished. The hero starts disarmed on any gate it already stands in.
    const size = { w: landWidth, h: landHeight };
    const armed = new Map<TriggerGateId, boolean>();
    for (const g of gateProps.current.gates) armed.set(g.id, !inGateZone(p, g, size));
    armedRef.current = armed; // the respawn (above) disarms whatever gate it lands the hero on
    // Boss contact: a plain radius check against gateProps.current.dangerZone, re-read every tick so the parent
    // can turn it on/off (armed only while the boss is actually idle and undefeated) without resubscribing this
    // effect. Distinct from gate zones: no fade/lock of its own -- onBossContact just starts the boss's attack,
    // and the hero's knock-back is a separate `respawn` trigger the parent fires once that finishes.
    const BOSS_RADIUS_FRAC = 0.06;
    const bossDist = () => {
      const { dangerZone: z } = gateProps.current;
      if (!z) return Infinity;
      return Math.hypot(((p.x - z.x) / 100) * landWidth, ((p.y - z.y) / 100) * landHeight);
    };
    const bossRadiusPx = Math.min(landWidth, landHeight) * BOSS_RADIUS_FRAC;
    let dangerInside = bossDist() <= bossRadiusPx;
    // The guide: same transition-only check, reported both ways (near / not near any more).
    const talkDist = () => {
      const { talkZone: z } = gateProps.current;
      if (!z) return Infinity;
      return Math.hypot(((p.x - z.x) / 100) * landWidth, ((p.y - z.y) / 100) * landHeight);
    };
    let talkNear = talkDist() <= TALK_RADIUS_PX;
    if (talkNear) gateProps.current.onTalkChange?.(true);
    const checkTalk = () => {
      const near = talkDist() <= TALK_RADIUS_PX;
      if (near !== talkNear) gateProps.current.onTalkChange?.(near);
      talkNear = near;
    };
    talkCheckRef.current = checkTalk; // also run after a teleport (gate spawn, respawn), not only while walking
    // The chest: reaching it fires once (the parent opens it and then drops chestZone).
    const checkChest = () => {
      const { chestZone: z } = gateProps.current;
      if (!z) return;
      if (Math.hypot(((p.x - z.x) / 100) * landWidth, ((p.y - z.y) / 100) * landHeight) <= CHEST_RADIUS_PX) gateProps.current.onChestReach?.();
    };
    const checkBoss = () => {
      const inside = bossDist() <= bossRadiusPx;
      if (inside && !dangerInside) {
        // the boss strikes at once: the hero stops dead (keys dropped, controls locked) and falls when the blow
        // lands -- the parent's `respawn` (die) unlocks it. A safety unlock covers a strike that never lands.
        keysDown.current.clear();
        locked.current = true;
        setFrame({ ...p, moving: false, now: performance.now() });
        actionTimers.current.push(window.setTimeout(() => {
          if (locked.current && !actionRef.current) locked.current = false;
        }, CONTACT_UNLOCK_MS));
        gateProps.current.onBossContact?.();
      }
      dangerInside = inside;
    };

    let busy = false;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => {
      if (ms <= 0) fn();
      else timers.push(window.setTimeout(fn, ms));
    };
    const settle = () => {
      busy = false;
      // keys held through the transition get the hero moving again
      if (keysDown.current.size > 0) wake();
    };

    /** Fires the first armed gate the hero stands in; returns true when a fade-out transition took over. */
    const checkGates = (): boolean => {
      for (const g of gateProps.current.gates) {
        if (!inGateZone(p, g, size)) {
          if (armed.get(g.id) !== true && !inGateZone(p, g, size, GATE_REARM_FACTOR)) armed.set(g.id, true);
          continue;
        }
        if (armed.get(g.id) === false) continue;
        armed.set(g.id, false);
        const { insideSpawn: spawn, onGateReach: reach } = gateProps.current;
        if (g.locked) {
          reach?.(g.id);
          continue;
        }
        const ms = prefersReducedMotion() ? 0 : FADE_MS;
        busy = true;
        keysDown.current.clear();
        setFade({ opacity: 0, ms });
        if (g.to) {
          const scene = g.to.scene;
          later(() => {
            gateProps.current.onSceneChange?.(scene);
            // the land view is about to swap this hero for the next scene's; only if it isn't does the hero come back
            later(() => {
              setFade({ opacity: 1, ms });
              later(settle, ms);
            }, EXIT_RECOVER_MS);
          }, ms);
        } else if (g.id === "entry") {
          later(() => {
            if (spawn) {
              p.x = spawn.x;
              p.y = spawn.y;
              p.facing = "north";
            }
            setFrame({ ...p, moving: false, now: performance.now() });
            setFade({ opacity: 1, ms });
            checkTalk();
            reach?.("entry");
            later(settle, ms);
          }, ms);
        } else {
          later(() => {
            reach?.("exit");
            // the land view is about to be swapped for the world map; only if it isn't does the hero come back
            later(() => {
              setFade({ opacity: 1, ms });
              later(settle, ms);
            }, EXIT_RECOVER_MS);
          }, ms);
        }
        return true;
      }
      return false;
    };

    const tick = (now: number) => {
      if (busy || locked.current) {
        running = false;
        return;
      }
      const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      let vx = 0;
      let vy = 0;
      for (const key of keysDown.current) {
        const [ax, ay] = ARROW_TO_AXIS[key];
        vx += ax;
        vy += ay;
      }
      if (vx === 0 && vy === 0) {
        setFrame({ ...p, moving: false, now });
        running = false; // nothing held: stop the loop until the next keydown wakes it
        return;
      }
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      p.facing = facingOf(vx, vy);
      const budget = HERO_SPEED * dt;
      const next = stepHero(p.x, p.y, ((vx * budget) / landWidth) * 100, ((vy * budget) / landHeight) * 100,
        obstacles, landWidth, landHeight);
      p.x = next.x;
      p.y = next.y;
      checkBoss();
      checkTalk();
      checkChest();
      if (locked.current) {
        // the boss's touch just froze the hero: stand still from this very frame
        setFrame({ ...p, moving: false, now });
        running = false;
        return;
      }
      if (checkGates()) {
        setFrame({ ...p, moving: false, now });
        running = false;
        return;
      }
      setFrame({ ...p, moving: true, now });
      raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (running || busy) return;
      running = true;
      last = null;
      raf = requestAnimationFrame(tick);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.key in ARROW_TO_AXIS) || isTypingTarget(e.target)) return;
      e.preventDefault();
      if (locked.current) return; // mid attack / death: the hero stays put
      keysDown.current.add(e.key);
      wake();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!(e.key in ARROW_TO_AXIS)) return;
      keysDown.current.delete(e.key);
    };
    const onBlur = () => keysDown.current.clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      keysDown.current.clear();
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [landWidth, landHeight, obstacles]);

  if (action) {
    return (
      <GloriaSprite key={action.key} x={frame.x} y={frame.y} scale={HERO_SCALE} coreSize={48} landWidth={landWidth}
        frames={action.frames} frameDuration={ACTION_FRAME_MS} loop={false} onAnimationEnd={action.onEnd}
        opacity={fade.opacity} fadeMs={fade.ms} />
    );
  }

  const look = heroLook.plan?.[frame.facing];
  if (!look) return null;

  if (frame.moving && look.walk) {
    return (
      <GloriaSprite x={frame.x} y={frame.y} scale={HERO_SCALE} coreSize={48} landWidth={landWidth}
        frames={look.walk.value} frameDuration={150} flipX={look.walk.flipX} opacity={fade.opacity} fadeMs={fade.ms} />
    );
  }
  // standing still, or moving a direction with no walk sheet: idle pose, bobbing a pixel every other step
  const bob = frame.moving ? (Math.floor(frame.now / 300) % 2) * 0.9 : 0;
  return (
    <GloriaSprite x={frame.x} y={frame.y - (bob / landHeight) * 100} scale={HERO_SCALE} coreSize={48} landWidth={landWidth}
      frames={look.idle.value} flipX={look.idle.flipX} opacity={fade.opacity} fadeMs={fade.ms} />
  );
}
