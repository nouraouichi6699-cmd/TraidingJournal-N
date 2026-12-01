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
  /** The land's title after its name ("Oasis of Habits"): what it teaches. */
  epithet: Record<Lang, string>;
  /** The zone boss's name as the land shows it (matching its art), used everywhere instead of the DB seed's
   *  gloria_zones.boss_name, which predates the art. */
  boss: Record<Lang, string>;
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
// → Heartlands (river harbour city) → Drakemar (island fortress) → Embergold (molten gold temple) → Throne (top).
// Each land's name and boss match its painting, and its epithet names the trading lesson its challenges teach.
export const ZONE_VISUALS: ZoneVisual[] = [
  {
    order: 1, theme: "oasis", node: { x: 416, y: 1060 }, color: "#4ade80", accent: "#38bdf8",
    name: { en: "Solmara", ar: "سولمارا", fr: "Solmara" },
    epithet: { en: "Oasis of Habits", ar: "واحة العادات", fr: "Oasis des habitudes" },
    boss: { en: "The Masked Nomad", ar: "البدوي المقنّع", fr: "Le Nomade masqué" },
    blurb: {
      en: "Every legend starts by the water. Build the habits that keep a trader alive.",
      ar: "كل أسطورة تبدأ عند الماء. ابنِ العادات التي تُبقي المتداول على قيد الحياة.",
      fr: "Toute légende commence près de l'eau. Forgez les habitudes qui gardent un trader en vie.",
    },
  },
  {
    order: 2, theme: "forest", node: { x: 365, y: 755 }, color: "#15803d", accent: "#166534",
    name: { en: "Verdantia", ar: "فيردانتيا", fr: "Verdantia" },
    epithet: { en: "Village of Hesitation", ar: "قرية التردّد", fr: "Village de l'hésitation" },
    boss: { en: "The Thorn Warden", ar: "حارس الأشواك", fr: "Le Gardien des ronces" },
    blurb: {
      en: "Fear grows like thorns around a hesitant hand. Set your stop and take the trade.",
      ar: "الخوف ينمو كالأشواك حول اليد المترددة. ضع وقف خسارتك وادخل الصفقة.",
      fr: "La peur pousse comme des ronces autour d'une main hésitante. Placez votre stop et prenez le trade.",
    },
    flavorText: {
      en: "Welcome to Verdantia. The farmers here plant without fear and harvest when the crop is ripe: face the chart, set your stop, and act on your plan.",
      ar: "مرحباً بك في فيردانتيا. هنا يزرع الفلاحون بلا خوف ويحصدون عندما ينضج المحصول: واجه الرسم البياني، ضع وقف خسارتك، ونفّذ خطتك.",
      fr: "Bienvenue à Verdantia. Ici, les fermiers sèment sans peur et récoltent quand la moisson est mûre : affrontez le graphique, placez votre stop et suivez votre plan.",
    },
  },
  {
    order: 3, theme: "mountain", node: { x: 62, y: 460 }, color: "#78716c", accent: "#f5f5f4",
    name: { en: "Aurelia", ar: "أوريليا", fr: "Aurelia" },
    epithet: { en: "Temple of Discipline", ar: "معبد الانضباط", fr: "Temple de la discipline" },
    boss: { en: "The Undying Pharaoh", ar: "الفرعون الخالد", fr: "Le Pharaon éternel" },
    blurb: {
      en: "The old kings ruled by law, not mood. Plan every trade and never trade for revenge.",
      ar: "حكم الملوك القدامى بالقانون لا بالمزاج. خطّط لكل صفقة ولا تتداول انتقاماً أبداً.",
      fr: "Les anciens rois régnaient par la loi, pas par l'humeur. Planifiez chaque trade, jamais par vengeance.",
    },
  },
  {
    order: 4, theme: "sea", node: { x: 400, y: 365 }, color: "#0ea5e9", accent: "#06b6d4",
    name: { en: "Heartlands", ar: "هارتلاندز", fr: "Heartlands" },
    epithet: { en: "Harbor of Risk", ar: "ميناء المخاطرة", fr: "Port du risque" },
    boss: { en: "The Drowned Captain", ar: "القبطان الغريق", fr: "Le Capitaine noyé" },
    blurb: {
      en: "Calm water hides deep currents. Size every voyage so one storm can't sink you.",
      ar: "المياه الهادئة تخفي تيارات عميقة. اضبط حجم كل رحلة كي لا تُغرقك عاصفة واحدة.",
      fr: "L'eau calme cache des courants profonds. Dimensionnez chaque voyage pour survivre à la tempête.",
    },
  },
  {
    order: 5, theme: "castle", node: { x: 735, y: 395 }, color: "#a8a29e", accent: "#eab308",
    name: { en: "Drakemar", ar: "دريكمار", fr: "Drakemar" },
    epithet: { en: "Fortress of Storms", ar: "قلعة العاصفة", fr: "Forteresse des tempêtes" },
    boss: { en: "The Black Storm Knight", ar: "فارس العاصفة الأسود", fr: "Le Chevalier noir de la tempête" },
    blurb: {
      en: "Storms break on these walls every day. Stand firm through the news and keep your equity steady.",
      ar: "العواصف تتكسّر على هذه الأسوار كل يوم. اثبت أمام الأخبار وحافظ على استقرار رصيدك.",
      fr: "Chaque jour, les tempêtes se brisent sur ces murs. Tenez bon face aux news et gardez un capital stable.",
    },
  },
  {
    order: 6, theme: "volcano", node: { x: 640, y: 150 }, color: "#ef4444", accent: "#f97316",
    name: { en: "Embergold", ar: "إمبرغولد", fr: "Embergold" },
    epithet: { en: "Temple of Greed", ar: "معبد الطمع", fr: "Temple de l'avidité" },
    boss: { en: "The Golden Guardian", ar: "الحارس الذهبي", fr: "Le Gardien doré" },
    blurb: {
      en: "Greed burns hotter than lava. Keep your head where the ground itself is on fire.",
      ar: "الطمع يحرق أكثر من الحمم. حافظ على هدوئك حيث تشتعل الأرض نفسها.",
      fr: "L'avidité brûle plus que la lave. Gardez la tête froide là où le sol lui-même brûle.",
    },
  },
  {
    order: 7, theme: "throne", node: { x: 416, y: 110 }, color: "#eab308", accent: "#fef08a",
    name: { en: "Throne of Gloria", ar: "عرش غلوريا", fr: "Trône de Gloria" },
    epithet: { en: "Hall of Mastery", ar: "قاعة الاحتراف", fr: "Salle de la maîtrise" },
    boss: { en: "The Frozen King", ar: "الملك المتجمّد", fr: "Le Roi gelé" },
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

/**
 * Challenge copy names its zone and boss by the DB seed's names ("Clear every challenge in the Forest of Habits",
 * "Defeat the Impulse Wolf"), which predate the lands' art; swap both for the map's own so every screen reads the
 * same. Boss names are matched without their leading "The" so "Defeat the Impulse Wolf" works too.
 */
export function challengeText(text: string, zone: GloriaZone | null, visual: ZoneVisual, lang: Lang): string {
  if (!zone) return text;
  const ar = lang === "ar";
  const bare = (s: string) => s.replace(/^(the|le|la)\s+/i, "");
  const swaps: [string, string][] = [
    [ar ? zone.nameAr : zone.name, visual.name[lang]],
    // the seed text is English for "fr" too, so it keeps the English boss name (a French one would mix languages)
    [ar ? zone.bossNameAr : bare(zone.bossName), ar ? visual.boss.ar : bare(visual.boss.en)],
  ];
  let out = text;
  for (const [from, to] of swaps) if (from) out = out.split(from).join(to);
  // "in the Solmara" reads wrong once the zone name is a proper name: drop the article the seed put before it
  return lang === "ar" ? out : out.replace(new RegExp(`\\b(in|of|on) the ${visual.name[lang]}\\b`, "gi"), `$1 ${visual.name[lang]}`);
}
