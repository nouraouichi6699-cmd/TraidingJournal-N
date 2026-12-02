// Where a beaten boss's treasure chest hides: a random spot on open ground of the boss's scene that the hero can
// walk to, away from the gates, the people and the boss's own spot. Chosen once per zone and remembered in this
// browser, so it does not jump around between visits.
import { footprintBlocked, stepHero } from "./GloriaHeroSprite";
import { distPx, gateRadiusPx, type Pt } from "./gloriaGateTriggers";
import { solidObstacles, type LandScene } from "./gloriaLands";

/** The three chest arts (public/sprites/chest/). */
export type ChestArt = "brown" | "gold" | "royal";
export const CHEST_ART_BY_THEME: Record<string, ChestArt> = {
  oasis: "brown", forest: "brown", mountain: "gold", sea: "gold", castle: "gold", volcano: "royal", throne: "royal",
};

const CELL = 6; // flood-fill step, painting px
const EDGE = 0.06; // keep this share of the image clear on every side
const AWAY_FROM_BOSS = 0.18; // at least this share of the image's shorter side from where the boss stood
const AWAY_FROM_PEOPLE = 70; // painting px

/** Every open, reachable spot (image %) of the scene where the chest may stand, walking from `from`. */
export function chestCandidates(land: Pick<LandScene, "imageSize" | "obstacles" | "sprites" | "gates">, from: Pt): Pt[] {
  const { w, h } = land.imageSize;
  const obstacles = solidObstacles(land);
  const dx = (CELL / w) * 100, dy = (CELL / h) * 100;
  const key = (p: Pt) => `${Math.round(((p.x / 100) * w) / CELL)},${Math.round(((p.y / 100) * h) / CELL)}`;
  const seen = new Set([key(from)]), queue: Pt[] = [from], reached: Pt[] = [from];
  while (queue.length) {
    const p = queue.pop()!;
    for (const [sx, sy] of [[dx, 0], [-dx, 0], [0, dy], [0, -dy]]) {
      const n = stepHero(p.x, p.y, sx, sy, obstacles, w, h);
      if (n.x === p.x && n.y === p.y) continue;
      const k = key(n);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(n);
      reached.push(n);
    }
  }
  const gateR = gateRadiusPx(land.imageSize) * 2.2;
  const people = (land.sprites ?? []).filter((s) => !s.type.startsWith("boss-"));
  const far = Math.min(w, h) * AWAY_FROM_BOSS;
  return reached.filter((p) =>
    p.x > EDGE * 100 && p.x < 100 - EDGE * 100 && p.y > EDGE * 100 && p.y < 100 - EDGE * 100
    // a whole footprint of free ground, so the chest never sits half inside a wall
    && !footprintBlocked(p.x, p.y, obstacles, w, h)
    && distPx(p, from, land.imageSize) >= far
    && land.gates.every((g) => distPx(p, g, land.imageSize) > gateR)
    && people.every((s) => distPx(p, s, land.imageSize) > AWAY_FROM_PEOPLE));
}

const storeKey = (zoneId: string) => `gloria.chestSpot.${zoneId}`;

/** The zone's chest spot: the remembered one while it is still valid, otherwise a new random pick (then remembered).
 *  `from` is where the boss stood. Falls back to `from` when the scene has no other valid spot. */
export function chestSpotFor(zoneId: string, land: Pick<LandScene, "imageSize" | "obstacles" | "sprites" | "gates">, from: Pt, rnd: () => number = Math.random): Pt {
  const spots = chestCandidates(land, from);
  if (!spots.length) return from;
  const near = (a: Pt, b: Pt) => distPx(a, b, land.imageSize) <= CELL;
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey(zoneId)) ?? "null") as Pt | null;
    if (saved && typeof saved.x === "number" && typeof saved.y === "number" && spots.some((s) => near(s, saved))) return saved;
  } catch { /* storage blocked or bad value: pick again */ }
  const pick = spots[Math.min(spots.length - 1, Math.floor(rnd() * spots.length))];
  const spot = { x: Math.round(pick.x * 100) / 100, y: Math.round(pick.y * 100) / 100 };
  try { localStorage.setItem(storeKey(zoneId), JSON.stringify(spot)); } catch { /* not remembered: a new spot next visit */ }
  return spot;
}
