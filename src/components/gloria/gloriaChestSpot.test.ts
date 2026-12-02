// Run: NODE_OPTIONS="--import <css stub hook>" npx tsx src/components/gloria/gloriaChestSpot.test.ts
// For every land, in the scene where its boss stands: there are plenty of hiding spots, every one is on free ground,
// clear of the gates and away from the boss's spot, and a zone keeps the same spot once chosen.
import { getLandScene, getZoneLand, solidObstacles } from "./gloriaLands";
import type { ZoneTheme } from "./gloriaZones";
import { footprintBlocked } from "./GloriaHeroSprite";
import { distPx, gateRadiusPx } from "./gloriaGateTriggers";
import { CHEST_ART_BY_THEME, chestCandidates, chestSpotFor } from "./gloriaChestSpot";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };

let pass = 0, fail = 0;
const is = (name: string, ok: boolean, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + info}`); };

const THEMES: ZoneTheme[] = ["forest", "oasis", "sea", "mountain", "castle", "volcano", "throne"];
for (const t of THEMES) {
  const base = getZoneLand(t)!;
  const scenes = [getLandScene(base), ...Object.keys(base.scenes ?? {}).map((id) => getLandScene(base, id))];
  const land = scenes.find((s) => s.sprites?.some((sp) => sp.type.startsWith("boss-")));
  is(`${t}: a scene with the boss`, !!land);
  if (!land) continue;
  const boss = land.sprites!.find((sp) => sp.type.startsWith("boss-"))!;
  const spots = chestCandidates(land, boss);
  is(`${t}: at least 50 hiding spots`, spots.length >= 50, `got ${spots.length}`);
  const obs = solidObstacles(land), { w, h } = land.imageSize;
  is(`${t}: every spot on free ground`, spots.every((p) => !footprintBlocked(p.x, p.y, obs, w, h)));
  is(`${t}: every spot clear of the gates`, spots.every((p) => land.gates.every((g) => distPx(p, g, land.imageSize) > gateRadiusPx(land.imageSize) * 2)));
  is(`${t}: every spot away from the boss`, spots.every((p) => distPx(p, boss, land.imageSize) >= Math.min(w, h) * 0.18));
  is(`${t}: has a chest art`, !!CHEST_ART_BY_THEME[t]);
  const a = chestSpotFor(`z-${t}`, land, boss, () => 0.37), b = chestSpotFor(`z-${t}`, land, boss, () => 0.91);
  is(`${t}: the chosen spot is remembered`, a.x === b.x && a.y === b.y, `${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
  is(`${t}: the remembered spot is free`, !footprintBlocked(a.x, a.y, obs, w, h));
}
mem.set("gloria.chestSpot.bad", JSON.stringify({ x: -50, y: -50 }));
{
  const land = getLandScene(getZoneLand("forest")!), boss = land.sprites!.find((sp) => sp.type.startsWith("boss-"))!;
  const p = chestSpotFor("bad", land, boss, () => 0.5);
  is("an invalid remembered spot is replaced", p.x > 0 && p.y > 0 && mem.get("gloria.chestSpot.bad") === JSON.stringify(p));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
