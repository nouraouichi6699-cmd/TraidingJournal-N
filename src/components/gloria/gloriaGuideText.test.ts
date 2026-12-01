// Run: npx tsx src/components/gloria/gloriaGuideText.test.ts
// Checks guideLines (gloriaGuideText): the sage only ever says what the zone's live state says.
import assert from "node:assert/strict";
import { guideLines } from "./gloriaGuideText";
import type { MapZone } from "./gloriaZones";
import type { GloriaChallenge, GloriaQuestStatus } from "../../types/gloria";

let checks = 0;
const ok = (c: unknown, m: string) => { checks++; assert.ok(c, m); };
const ch = (id: string, boss = false) => ({ id, name: `Ch ${id}`, nameAr: `تحدي ${id}`, isBossChallenge: boss } as GloriaChallenge);
const mz = (st: GloriaQuestStatus[], live: Record<string, number> = {}, defeated = false, hp: number | null = 100): MapZone => ({
  visual: {
    name: { en: "Verdantia", ar: "فيردانتيا", fr: "Verdantia" },
    boss: { en: "The Thorn Warden", ar: "حارس الأشواك", fr: "Le Gardien des ronces" },
  } as MapZone["visual"],
  zone: { name: "Forest", nameAr: "الغابة", bossName: "The Impulse Wolf", bossNameAr: "ذئب الاندفاع" } as MapZone["zone"],
  state: "active",
  challenges: [...st.map((s, i) => ({ challenge: ch(`f${i + 1}`), progress: null, status: s, live: live[`f${i + 1}`] ?? null })),
    { challenge: ch("f5", true), progress: null, status: defeated ? "completed" : "locked", live: null }],
  done: 0, total: 5, bossReady: false, bossDefeated: defeated, bossHealth: hp,
});

let l = guideLines(mz(["completed", "active", "locked", "locked"], { f2: 42 }, false, 64), "en");
ok(l[0].includes("Verdantia"), "greets with the land's name");
ok(l[1].includes("Ch f2") && l[1].includes("42%"), "points at the first active challenge with its live progress");
ok(l[2].includes("Thorn Warden") && l[2].includes("64%"), "says how much strength the boss has left, by the land's own boss name");
l = guideLines(mz(["active", "locked", "locked", "locked"]), "ar");
ok(l[1].includes("تحدي f1") && l[1].includes("0%"), "Arabic names; not evaluated yet reads 0%");
l = guideLines(mz(["completed", "completed", "completed", "completed"], {}, false, 0), "en");
ok(l[1].includes("arena") && l[1].includes("Thorn Warden"), "all done: sends the player to the boss");
l = guideLines(mz(["locked", "locked", "locked", "locked"]), "fr");
ok(l[1].includes("pas encore"), "nothing open yet: says so");
l = guideLines(mz(["completed", "completed", "completed", "completed"], {}, true, 0), "en");
ok(l.length === 2 && l[1].includes("defeated"), "a beaten boss: congratulates, no health line");

console.log(`gloriaGuideText.test: ${checks} checks passed`);
