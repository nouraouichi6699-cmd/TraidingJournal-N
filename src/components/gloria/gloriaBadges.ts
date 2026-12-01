// GLORIA_RPG: the zones' badges -- each zone's reward (gloria_zones.reward in the DB seed: "Habit Tracker badge",
// "Fear Ward badge", ...), won by beating its boss. Owning one needs no table of its own: a badge is earned exactly
// when its zone's boss is defeated. What IS remembered (in this browser) is whether the player has opened the
// zone's treasure chest yet -- purely cosmetic: it decides whether the chest stands closed, waiting, or open.
import type { Lang } from "../../types";
import type { MapZone } from "./gloriaZones";

export interface GloriaBadge {
  zoneId: string;
  name: Record<Lang, string>;
  icon: string;
}

/** Keyed by gloria_zones.id; names follow the seed's `reward` text. */
const BADGES: Record<string, Omit<GloriaBadge, "zoneId">> = {
  forest_of_habits: { icon: "📜", name: { en: "Habit Tracker", ar: "متتبّع العادات", fr: "Gardien des habitudes" } },
  swamp_of_fear: { icon: "🛡️", name: { en: "Fear Ward", ar: "تعويذة الخوف", fr: "Garde contre la peur" } },
  desert_of_discipline: { icon: "🔱", name: { en: "Discipline Sigil", ar: "ختم الانضباط", fr: "Sceau de discipline" } },
  mountains_of_risk: { icon: "🪨", name: { en: "Risk Shield", ar: "درع المخاطرة", fr: "Bouclier du risque" } },
  storm_coast: { icon: "🧭", name: { en: "Storm Compass", ar: "بوصلة العاصفة", fr: "Boussole de la tempête" } },
  volcano_of_greed: { icon: "🔥", name: { en: "Ember of Restraint", ar: "جمرة الاعتدال", fr: "Braise de la retenue" } },
  sanctuary_of_mastery: { icon: "👑", name: { en: "Elf Crown", ar: "تاج الإلف", fr: "Couronne elfique" } },
};

/** The badge a zone awards, or null for a zone without one (or not loaded yet). */
export function badgeOf(mz: MapZone): GloriaBadge | null {
  const id = mz.zone?.id;
  const b = id ? BADGES[id] : undefined;
  return id && b ? { zoneId: id, ...b } : null;
}

/** The whole collection, in zone order: every zone's badge and whether it has been earned yet. */
export function badgeCollection(zones: MapZone[]): { badge: GloriaBadge; earned: boolean }[] {
  return zones.flatMap((z) => {
    const b = badgeOf(z);
    return b ? [{ badge: b, earned: z.bossDefeated }] : [];
  });
}

/** Every badge the player has earned: one per zone whose boss is defeated, in zone order. */
export function earnedBadges(zones: MapZone[]): GloriaBadge[] {
  return zones.filter((z) => z.bossDefeated).map(badgeOf).filter((b): b is GloriaBadge => !!b);
}

const chestKey = (zoneId: string) => `gloria.chestOpened.${zoneId}`;

/** Whether this zone's treasure chest has been opened (in this browser). Storage can be blocked: then "no". */
export function isChestOpened(zoneId: string): boolean {
  try {
    return localStorage.getItem(chestKey(zoneId)) === "1";
  } catch {
    return false;
  }
}

export function markChestOpened(zoneId: string): void {
  try {
    localStorage.setItem(chestKey(zoneId), "1");
  } catch {
    /* storage full or blocked: the chest just shows closed again next time */
  }
}
