// Run: npx tsx src/components/gloria/gloriaBadges.test.ts
// Checks gloriaBadges: one badge per zone, earned exactly when that zone's boss is defeated.
import assert from "node:assert/strict";
import { badgeCollection, badgeOf, earnedBadges } from "./gloriaBadges";
import type { MapZone } from "./gloriaZones";

let checks = 0;
const ok = (c: unknown, m: string) => { checks++; assert.ok(c, m); };
const zone = (id: string | null, defeated: boolean) => ({ zone: id ? { id } : null, bossDefeated: defeated } as unknown as MapZone);
const ids = ["forest_of_habits", "swamp_of_fear", "desert_of_discipline", "mountains_of_risk", "storm_coast", "volcano_of_greed", "sanctuary_of_mastery"];

for (const id of ids) {
  const b = badgeOf(zone(id, false));
  ok(b && b.name.en && b.name.ar && b.name.fr && b.icon, `${id} has a badge with en/ar/fr names and an icon`);
}
ok(badgeOf(zone(null, true)) === null, "a zone not loaded yet has no badge");
ok(badgeOf(zone("unknown_zone", true)) === null, "an unknown zone has no badge");
const zones = ids.map((id, i) => zone(id, i < 2));
ok(earnedBadges(zones).map((b) => b.zoneId).join() === "forest_of_habits,swamp_of_fear", "earned = the zones whose boss is beaten, in order");
const all = badgeCollection(zones);
ok(all.length === 7 && all.filter((b) => b.earned).length === 2, "the collection lists all seven, two earned");

console.log(`gloriaBadges.test: ${checks} checks passed`);
