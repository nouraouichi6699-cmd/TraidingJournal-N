// Run: NODE_OPTIONS="--import <file registering a module hook that returns an empty module for .css>" npx tsx src/components/gloria/gloriaHeroSheets.test.ts
// (GloriaHeroSprite pulls in a .css import, which plain Node cannot load; same setup as gloriaGateTriggers.test.ts.)
//
// Checks every hero sheet in HERO_SHEETS against the sprite files and the missing-direction fallback:
//  - every frame a sheet names exists on disk under public/sprites/<its own folder>/ (a sheet can never show
//    another character's art);
//  - each of the eight facings resolves to a plan: the facings that have walk frames walk with them, every other
//    facing falls back to THIS sheet's own idle pose (walk null -> idle + step bob);
//  - every hero walks on all eight facings from its east/north/south loops: west mirrors east, the diagonals reuse
//    north/south, and exactly the west-leaning facings are flipped.
import { existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { HERO_SHEETS, heroCombatFor } from "./GloriaHeroSprite";
import { planWalkTable } from "./GloriaLandSprites";
import type { SpriteDirection } from "./gloriaLands";
import type { GloriaCharacterId } from "../../services/gloriaCharacterService";

let checks = 0;
const ok = (c: unknown, m: string) => { checks++; assert.ok(c, m); };
const eq = <T,>(a: T, b: T, m: string) => { checks++; assert.deepEqual(a, b, m); };

const DIRS: SpriteDirection[] = ["south", "south-east", "east", "north-east", "north", "north-west", "west", "south-west"];
const PUBLIC = join(process.cwd(), "public");
// facing -> [which loop it walks with, flipped?]
const WALK_SOURCE: Record<SpriteDirection, [string, boolean]> = {
  south: ["walk-s", false], "south-east": ["walk-s", false], "south-west": ["walk-s", true],
  north: ["walk-n", false], "north-east": ["walk-n", false], "north-west": ["walk-n", true],
  east: ["walk-e", false], west: ["walk-e", true],
};

// the registry holds exactly the characters that have sheets (a player with no class, or a class not listed here,
// plays as the Warrior)
eq(
  Object.keys(HERO_SHEETS).sort(),
  ["assassin", "elf", "healer", "mage", "rogue", "sniper", "tank", "warrior", "savage"].sort(),
  "registry: warrior, savage, rogue, tank, sniper, elf, mage, assassin, healer",
);

for (const [id, sheet] of Object.entries(HERO_SHEETS) as [GloriaCharacterId, NonNullable<(typeof HERO_SHEETS)[GloriaCharacterId]>][]) {
  const own = `/sprites/${id}/`;
  const allFrames = [...Object.values(sheet.idle), ...Object.values(sheet.animations.walk ?? {}).flatMap((f) => f ?? [])];
  for (const f of allFrames) {
    ok(f.startsWith(own), `${id}: ${f} belongs to its own folder`);
    ok(existsSync(join(PUBLIC, f)), `${id}: ${f} exists on disk`);
  }
  eq(Object.keys(sheet.idle).sort(), [...DIRS].sort(), `${id}: all 8 idle rotations`);

  const plan = planWalkTable(sheet, "walk");
  ok(plan, `${id}: a plan is produced`);
  for (const d of DIRS) {
    const entry = plan![d];
    ok(entry.idle.value.length === 1 && entry.idle.value[0].startsWith(own), `${id}/${d}: idle fallback is this sheet's own pose`);
  }

  for (const d of DIRS) {
    const w = plan![d].walk;
    const [loop, flip] = WALK_SOURCE[d];
    ok(w && w.value.length === 8 && w.value.every((f) => f.startsWith(`${own}${loop}-`)), `${id}/${d}: walks with ${loop}`);
    ok(w!.flipX === flip, `${id}/${d}: ${flip ? "flipped" : "not flipped"}`);
  }
}

// combat frames: every attack / death frame a class names is its own and exists; the classes that ship them have them
for (const id of Object.keys(HERO_SHEETS) as GloriaCharacterId[]) {
  const c = heroCombatFor(id);
  const frames = [...(c.attack ? [...c.attack.north, ...c.attack.south] : []), ...(c.death ?? [])];
  for (const f of frames) {
    ok(f.startsWith(`/sprites/${id}/`), `${id}: combat frame ${f} belongs to its own folder`);
    ok(existsSync(join(PUBLIC, f)), `${id}: combat frame ${f} exists on disk`);
  }
  // nothing on disk is left unplayed: a class with attack-n-0 / death-0 files must use them
  eq(!!c.attack, existsSync(join(PUBLIC, `sprites/${id}/attack-n-0.png`)), `${id}: attack frames used iff shipped`);
  eq(!!c.death, existsSync(join(PUBLIC, `sprites/${id}/death-0.png`)), `${id}: death frames used iff shipped`);
  if (c.attack) ok(!existsSync(join(PUBLIC, `sprites/${id}/attack-n-${c.attack.north.length}.png`)), `${id}: attack frame count is the full set`);
}
eq(heroCombatFor(null).death, heroCombatFor("warrior").death, "no class plays as the Warrior in combat too");

console.log(`gloriaHeroSheets.test: ${checks} checks passed`);
