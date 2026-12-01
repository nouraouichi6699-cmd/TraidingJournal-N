// GLORIA_RPG map: the visual identity of the seven zones and how a zone's map state is derived from quest progress.
//
// Map art is keyed by gloria_zones.order_index (1..7), not by zone id, so the map keeps working if the DB seed is
// renamed or reseeded. The display names below are the map's design names; the DB zone row still supplies the boss
// name, reward and (through its challenges) all progress. A missing DB row (migration not applied, offline) still
// renders its zone, as locked, so the world is never blank.
import type { GloriaChallenge, GloriaQuestProgress, GloriaQuestStatus, GloriaZone } from "../../types/gloria";
import type { Lang } from "../../types";

export type ZoneTheme = "oasis" | "forest" | "mountain" | "sea" | "castle" | "volcano" | "throne";
export type ZoneMapState = "locked" | "active" | "completed";

export interface ZoneVisual {
  order: number;
  theme: ZoneTheme;
  name: Record<Lang, string>;
  blurb: Record<Lang, string>;
  /** Welcome text shown when the player steps onto the land's entry gate; zoneFlavorText falls back to the blurb. */
  flavorText?: Record<Lang, string>;
  /** Where the zone's medallion sits on the 832×1248 portrait map, and where the journey path passes through. */
  node: { x: number; y: number };
  /** Main colour + accent, from the design palette. */
  color: string;
  accent: string;
}

// Zone positions are mapped to the 832×1248 portrait world-map image (`/gloria-map.jpg`).
// The journey goes bottom-to-top: Solmara (warm coast) → Verdantia (green towers) → Aurelia (golden temple)
// → Heartlands (central castle) → Drakemar (dark rocky village) → Frostfell (snowy mountains) → Throne (top).
export const ZONE_VISUALS: ZoneVisual[] = [
  {
    order: 1, theme: "oasis", node: { x: 416, y: 1060 }, color: "#4ade80", accent: "#38bdf8",
    name: { en: "Solmara", ar: "سولمارا", fr: "Solmara" },
    blurb: {
      en: "Every legend starts by the water. Build the habits that keep a trader alive.",
      ar: "كل أسطورة تبدأ عند الماء. ابنِ العادات التي تُبقي المتداول على قيد الحياة.",
      fr: "Toute légende commence près de l'eau. Forgez les habitudes qui gardent un trader en vie.",
    },
  },
  {
    order: 2, theme: "forest", node: { x: 365, y: 755 }, color: "#15803d", accent: "#166534",
    name: { en: "Verdantia", ar: "فيردانتيا", fr: "Verdantia" },
    blurb: {
      en: "The trees grow close and the path is easy to lose. Only the plan leads out.",
      ar: "الأشجار متلاصقة والطريق سهل الضياع. وحدها الخطة تقودك إلى الخارج.",
      fr: "Les arbres sont serrés et le chemin se perd vite. Seul le plan mène à la sortie.",
    },
    flavorText: {
      en: "Welcome to Verdantia, the fertile heartland. Master the discipline of consistent trading, like farmers who harvest only when the crop is ripe.",
      ar: "مرحباً بك في فيردانتيا، الأرض الخصبة. أتقن انضباط التداول المستمر، كالفلاحين الذين يحصدون فقط عندما ينضج المحصول.",
      fr: "Bienvenue à Verdantia, le cœur fertile du royaume. Maîtrisez la discipline d'un trading régulier, comme les fermiers qui ne récoltent que lorsque la moisson est mûre.",
    },
  },
  {
    order: 3, theme: "mountain", node: { x: 62, y: 460 }, color: "#78716c", accent: "#f5f5f4",
    name: { en: "Aurelia", ar: "أوريليا", fr: "Aurelia" },
    blurb: {
      en: "From the summit every chart looks clearer. The climb is paid for in data.",
      ar: "من القمة يبدو كل رسم بياني أوضح. ثمن الصعود يُدفع بالبيانات.",
      fr: "Du sommet, chaque graphique est plus clair. L'ascension se paie en données.",
    },
  },
  {
    order: 4, theme: "sea", node: { x: 400, y: 365 }, color: "#0ea5e9", accent: "#06b6d4",
    name: { en: "Heartlands", ar: "هارتلاندز", fr: "Heartlands" },
    blurb: {
      en: "Calm water hides deep currents. Size every voyage so one storm can't sink you.",
      ar: "المياه الهادئة تخفي تيارات عميقة. اضبط حجم كل رحلة كي لا تُغرقك عاصفة واحدة.",
      fr: "L'eau calme cache des courants profonds. Dimensionnez chaque voyage pour survivre à la tempête.",
    },
  },
  {
    order: 5, theme: "castle", node: { x: 735, y: 395 }, color: "#a8a29e", accent: "#eab308",
    name: { en: "Drakemar", ar: "دريكمار", fr: "Drakemar" },
    blurb: {
      en: "Walls are built one stone at a time. Here an edge becomes a system.",
      ar: "الأسوار تُبنى حجراً بعد حجر. هنا تتحول الميزة إلى نظام.",
      fr: "Les murs se bâtissent pierre après pierre. Ici, un avantage devient un système.",
    },
  },
  {
    order: 6, theme: "volcano", node: { x: 640, y: 150 }, color: "#ef4444", accent: "#f97316",
    name: { en: "Frostfell", ar: "فروستفيل", fr: "Frostfell" },
    blurb: {
      en: "Greed burns hotter than lava. Keep your head where the ground itself is on fire.",
      ar: "الطمع يحرق أكثر من الحمم. حافظ على هدوئك حيث تشتعل الأرض نفسها.",
      fr: "L'avidité brûle plus que la lave. Gardez la tête froide là où le sol lui-même brûle.",
    },
  },
  {
    order: 7, theme: "throne", node: { x: 416, y: 110 }, color: "#eab308", accent: "#fef08a",
    name: { en: "Throne of Gloria", ar: "عرش غلوريا", fr: "Trône de Gloria" },
    blurb: {
      en: "Edge, risk and emotion in perfect balance. Few have ever sat here.",
      ar: "الميزة والمخاطرة والعاطفة في توازن تام. قلة فقط جلسوا هنا.",
      fr: "Avantage, risque et émotion en équilibre parfait. Rares sont ceux qui s'y sont assis.",
    },
  },
];

/** Each zone theme's emoji, used on its land (name badge, welcome modal, "coming soon" placeholder). */
export const ZONE_ICON: Record<ZoneTheme, string> = {
  oasis: "🏝️",
  forest: "🌲",
  mountain: "⛰️",
  sea: "🌊",
  castle: "🏰",
  volcano: "🌋",
  throne: "👑",
};

/** The zone's welcome text, or its map blurb when it has none of its own yet. */
export function zoneFlavorText(visual: ZoneVisual, lang: Lang): string {
  return (visual.flavorText ?? visual.blurb)[lang];
}

export interface MapZone {
  visual: ZoneVisual;
  zone: GloriaZone | null;
  state: ZoneMapState;
  /** `live` is the challenge's granular 0-100 progress from this session's last evaluation (null until then). */
  challenges: { challenge: GloriaChallenge; progress: GloriaQuestProgress | null; status: GloriaQuestStatus; live: number | null }[];
  done: number;
  total: number;
  /** Every regular challenge is done and the boss is waiting to be fought. */
  bossReady: boolean;
  bossDefeated: boolean;
  /** The boss's remaining health, 0-100, or null for a zone with no boss challenge: what's left of the zone's
   *  regular challenges (every boss is "clear the zone"), so each one done -- and partial progress on the rest --
   *  wears it down. 0 once defeated. See bossHealth(). */
  bossHealth: number | null;
}

/**
 * The boss's health from its zone's regular challenges: 100 minus their average progress, where a completed one
 * counts 100, an active one its live 0-100 progress (the evaluator's own measure, already the right way round for
 * "at most" goals like drawdown), and a locked one -- or an active one not evaluated yet this session -- 0.
 */
export function bossHealth(
  regular: { challenge: GloriaChallenge; status: GloriaQuestStatus }[],
  defeated: boolean,
  liveProgress: Record<string, number>,
): number {
  if (defeated) return 0;
  if (!regular.length) return 100;
  const done = regular.map(({ challenge, status }) =>
    status === "completed" ? 100 : status === "active" ? Math.min(100, Math.max(0, liveProgress[challenge.id] ?? 0)) : 0,
  );
  return Math.round(100 - done.reduce((a, b) => a + b, 0) / regular.length);
}

/** Joins the seven visuals with the DB zones, challenges and the player's quest progress. */
export function buildMapZones(
  zones: GloriaZone[], challenges: GloriaChallenge[], progress: GloriaQuestProgress[], liveProgress: Record<string, number> = {},
): MapZone[] {
  const byOrder = new Map(zones.map((z) => [z.orderIndex, z]));
  const progressOf = new Map(progress.map((p) => [p.challengeId, p]));

  return ZONE_VISUALS.map((visual) => {
    const zone = byOrder.get(visual.order) ?? null;
    const list = zone
      ? challenges
          .filter((c) => c.zoneId === zone.id)
          // Regular challenges first (in their seeded id order), the boss last.
          .sort((a, b) => Number(a.isBossChallenge) - Number(b.isBossChallenge) || a.id.localeCompare(b.id, undefined, { numeric: true }))
          .map((challenge) => {
            const p = progressOf.get(challenge.id) ?? null;
            return { challenge, progress: p, status: (p?.status ?? "locked") as GloriaQuestStatus, live: liveProgress[challenge.id] ?? null };
          })
      : [];

    const total = list.length;
    const done = list.filter((c) => c.status === "completed").length;
    const boss = list.find((c) => c.challenge.isBossChallenge);
    const regular = list.filter((c) => !c.challenge.isBossChallenge);
    const regularDone = regular.length > 0 && regular.every((c) => c.status === "completed");
    const bossDefeated = boss?.status === "completed";
    const cleared = total > 0 && (boss ? bossDefeated : regularDone);
    const opened = list.some((c) => c.status !== "locked");

    let state: ZoneMapState = cleared ? "completed" : opened ? "active" : "locked";
    // Zone 1 is "Available from the start" by design (see gloria_zones.unlock_condition) -- it can never
    // genuinely be locked. A "locked" result for it only ever means we don't have enough joined data yet (the
    // zones/challenges reference tables haven't loaded, a fetch hiccuped, or quest rows haven't been seeded for
    // this user yet), never that it is actually gated. Covers the old, narrower "no progress rows at all yet"
    // case too, plus the case where progress loaded fine but the zones/challenges reference arrays didn't.
    if (visual.order === 1 && state === "locked") state = "active";

    return {
      visual, zone, state, challenges: list, done, total, bossReady: regularDone && !!boss && !bossDefeated, bossDefeated,
      bossHealth: boss ? bossHealth(regular, bossDefeated, liveProgress) : null,
    };
  });
}

/** Challenge copy names its zone by the DB seed's name; swap that for the map's name so the panel reads consistently. */
export function challengeText(text: string, zone: GloriaZone | null, visual: ZoneVisual, lang: Lang): string {
  if (!zone) return text;
  const from = lang === "ar" ? zone.nameAr : zone.name;
  return from ? text.split(from).join(visual.name[lang]) : text;
}
