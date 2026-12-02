// GLORIA_RPG: what the wise old sage (each land's guide, see GloriaLandCanvas) tells the player when they walk up to
// him. Built from the zone's live state, never made up: a greeting, the challenge to work on next with how far
// along it is (or what to do once they're all done), and how much strength the boss has left.
import type { Lang } from "../../types";
import { challengeText, type MapZone } from "./gloriaZones";

type L = Record<Lang, string>;
const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

const TEXT = {
  greet: {
    ar: "أهلاً بك في {zone}، أيها المحارب.",
    en: "Welcome to {zone}, traveller.",
    fr: "Bienvenue à {zone}, voyageur.",
  },
  task: {
    ar: "مهمتك الآن: «{name}» — أنجزت منها {pct}%.",
    en: "Your task now: “{name}” — {pct}% done.",
    fr: "Ta mission : « {name} » — {pct} % accompli.",
  },
  allDone: {
    ar: "أنجزت كل التحديات هنا! {boss} ينتظرك في ساحة المعركة.",
    en: "Every challenge here is done! {boss} awaits you in the arena.",
    fr: "Tous les défis sont relevés ! {boss} t'attend dans l'arène.",
  },
  locked: {
    ar: "تحديات هذه الأرض لم تُفتح بعد. أكمل الأرض السابقة أولاً.",
    en: "This land's challenges aren't open yet. Clear the previous land first.",
    fr: "Les défis de cette terre ne sont pas encore ouverts. Termine d'abord la précédente.",
  },
  bossLeft: {
    ar: "{boss}: بقيت له {hp}% من قوته.",
    en: "{boss} has {hp}% of his strength left.",
    fr: "{boss} a encore {hp} % de sa force.",
  },
  chest: {
    ar: "لقد خبّأ كنزه في مكان ما من هذه الأرض. ابحث عن البريق الذهبي وافتحه!",
    en: "He hid his treasure somewhere in this land. Look for the golden glint and open it!",
    fr: "Il a caché son trésor quelque part sur cette terre. Cherche l'éclat doré et ouvre-le !",
  },
  defeated: {
    ar: "لقد هزمت {boss}! هذه الأرض صارت آمنة بفضلك.",
    en: "You defeated {boss}! This land is safe thanks to you.",
    fr: "Tu as vaincu {boss} ! Cette terre est sûre grâce à toi.",
  },
} satisfies Record<string, L>;

/** The sage's lines for this zone, in the player's language (French falls back to the English challenge names). */
export function guideLines(mz: MapZone, lang: Lang, chestWaiting = false): string[] {
  const { zone, visual } = mz;
  const t = (k: keyof typeof TEXT, vars: Record<string, string | number> = {}) => fill(TEXT[k][lang], vars);
  const boss = visual.boss[lang];
  const lines = [t("greet", { zone: visual.name[lang] })];

  if (mz.bossDefeated) {
    lines.push(t("defeated", { boss }));
    if (chestWaiting) lines.push(t("chest"));
    return lines;
  }

  const regular = mz.challenges.filter((c) => !c.challenge.isBossChallenge);
  const next = regular.find((c) => c.status === "active");
  if (next) {
    const raw = lang === "ar" ? next.challenge.nameAr : next.challenge.name;
    const pct = Math.round(Math.max(0, Math.min(100, next.live ?? 0)));
    lines.push(t("task", { name: challengeText(raw, zone, visual, lang), pct }));
  } else if (regular.length > 0 && regular.every((c) => c.status === "completed")) {
    lines.push(t("allDone", { boss }));
  } else {
    lines.push(t("locked"));
  }
  if (boss && mz.bossHealth != null) lines.push(t("bossLeft", { boss, hp: mz.bossHealth }));
  return lines;
}
