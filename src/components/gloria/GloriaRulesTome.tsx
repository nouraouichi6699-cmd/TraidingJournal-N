// GLORIA_RPG: the guide's Rules tab as a "Book of Wisdom": the sage opens it, and each rule is a parchment chapter
// with a picture of the rule made from the player's own state -- how XP is earned (a little animated flow), the
// journey through the seven lands (beaten ones gold, the current one pulsing), the hero tiers with their portraits
// (the player's own hero ringed), the Elf Meter against its 70 mark, and the rank staircase with a bouncing
// "you are here" and the way to the next rank. Chapters slide in one after another; all motion is CSS
// ("rules tome" block in gloria.css) and off under reduced motion.
import { BookOpen, ChevronLeft, ChevronRight, Crown, Lock, Map as MapIcon, Sparkles, Swords, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { Lang } from "../../types";
import type { GloriaCharacterLevel, GloriaRank } from "../../types/gloria";
import { GLORIA_RANK_THRESHOLDS } from "../../types/gloria";
import type { GloriaCharacterId } from "../../services/gloriaCharacterService";
import { CHARACTER_INFO, LEVEL_TEXT, RANK_TEXT } from "./gloriaText";
import { GloriaPortrait, TIER_STYLE } from "./gloriaCharacterUi";
import { RANK_COLOR } from "./GloriaPlayerHUD";
import { badgeOf } from "./gloriaBadges";
import { ZONE_ICON, type MapZone } from "./gloriaZones";
import "./gloria.css";

type L = Record<Lang, string>;

const RULES: { title: L; body: L }[] = [
  {
    title: { en: "How to level up", ar: "كيف تتقدم", fr: "Comment progresser" },
    body: {
      en: "Complete trading challenges to earn XP. Every zone's challenges are checked against your real trading data.",
      ar: "أنجز تحديات التداول لتكسب نقاط الخبرة. تُقاس تحديات كل منطقة على بيانات تداولك الحقيقية.",
      fr: "Relevez des défis de trading pour gagner de l'XP. Les défis de chaque zone sont vérifiés sur vos vraies données de trading.",
    },
  },
  {
    title: { en: "Zones", ar: "المناطق", fr: "Zones" },
    body: {
      en: "Seven zones, from Solmara (beginner) to the Throne (legendary). Defeat a zone's boss to unlock the next one.",
      ar: "سبع مناطق، من سولمارا (للمبتدئين) حتى العرش (أسطوري). اهزم زعيم المنطقة لتفتح المنطقة التالية.",
      fr: "Sept zones, de Solmara (débutant) au Trône (légendaire). Battez le boss d'une zone pour débloquer la suivante.",
    },
  },
  {
    title: { en: "Characters", ar: "الشخصيات", fr: "Personnages" },
    body: {
      en: "Your hero is chosen from how you actually traded, and re-assessed every Saturday (after the trading week closes) and at the start of each month; it stays fixed in between. 9 characters across 4 tiers: Fallen, Neutral, Hero and Legendary. New players start as the free Savage.",
      ar: "يُختار بطلك حسب طريقة تداولك الفعلية، ويُعاد تقييمه كل سبت (بعد إغلاق أسبوع التداول) وعند بداية كل شهر، ويبقى ثابتاً بين التحديثين. 9 شخصيات في 4 مستويات: ساقط، محايد، بطل، وأسطوري. يبدأ اللاعبون الجدد بالهمجي المجاني.",
      fr: "Votre héros est choisi selon votre façon réelle de trader, puis réévalué chaque samedi (après la clôture de la semaine de trading) et au début de chaque mois ; il reste fixe entre-temps. 9 personnages sur 4 niveaux : Déchu, Neutre, Héros et Légendaire. Les nouveaux joueurs commencent avec le Sauvage gratuit.",
    },
  },
  {
    title: { en: "Elf Meter", ar: "مقياس الإلف", fr: "Jauge Elfe" },
    body: {
      en: "Tracks your overall evolution as a trader: the average of your seven trader stats. Good habits keep it high; push every stat above 70 to become the Elf.",
      ar: "يقيس تطورك العام كمتداول: متوسط إحصاءاتك السبع. العادات الجيدة تبقيه مرتفعاً؛ ارفع كل إحصائية فوق 70 لتصبح الإلف.",
      fr: "Mesure votre évolution globale de trader : la moyenne de vos sept stats. De bonnes habitudes la gardent haute ; dépassez 70 partout pour devenir l'Elfe.",
    },
  },
  {
    title: { en: "XP & ranks", ar: "الخبرة والرتب", fr: "XP et rangs" },
    body: {
      en: "Each completed challenge adds its XP reward. Your total XP sets your rank:",
      ar: "كل تحدٍّ مكتمل يضيف مكافأته من الخبرة. مجموع خبرتك يحدد رتبتك:",
      fr: "Chaque défi terminé ajoute sa récompense d'XP. Votre XP totale fixe votre rang :",
    },
  },
];

/** Rank ladder from the real thresholds, so the guide never drifts from what the HUD awards. */
const RANK_LADDER = (Object.entries(GLORIA_RANK_THRESHOLDS) as [GloriaRank, number][])
  .sort((a, b) => a[1] - b[1])
  .map(([rank, from], i, all) => ({ rank, from, to: all[i + 1]?.[1] ?? null }));


const TEXT = {
  book: { en: "Book of Wisdom", ar: "كتاب الحكمة", fr: "Livre de sagesse" },
  sage: {
    en: "Read well, traveller. Every rule here was written by traders who learned it the hard way.",
    ar: "اقرأ جيداً أيها المحارب. كل قاعدة هنا كتبها متداولون تعلّموها بالطريقة الصعبة.",
    fr: "Lis bien, voyageur. Chaque règle ici a été écrite par des traders qui l'ont apprise à leurs dépens.",
  },
  trade: { en: "Trade", ar: "تداول", fr: "Trade" },
  challenge: { en: "Challenge", ar: "تحدٍّ", fr: "Défi" },
  xp: { en: "+XP", ar: "+XP", fr: "+XP" },
  rankUp: { en: "Rank up", ar: "ترقية", fr: "Rang" },
  you: { en: "You are here", ar: "أنت هنا", fr: "Vous êtes ici" },
  toNext: { en: "to", ar: "إلى", fr: "vers" },
  yourHero: { en: "your hero", ar: "بطلك", fr: "votre héros" },
  elfMark: { en: "Elf", ar: "الإلف", fr: "Elfe" },
  yourMeter: { en: "Your meter", ar: "مقياسك", fr: "Votre jauge" },
} satisfies Record<string, L>;

const TIERS: { level: GloriaCharacterLevel; ids: GloriaCharacterId[] }[] = [
  { level: "negative", ids: ["savage"] },
  { level: "neutral", ids: ["rogue"] },
  { level: "positive", ids: ["warrior", "sniper", "tank", "healer", "mage", "assassin", "joker"] },
  { level: "legendary", ids: ["elf"] },
];

export interface GloriaTomePlayer {
  totalXp: number;
  rank: GloriaRank;
  elfMeter: number;
  zones: MapZone[];
  character: GloriaCharacterId | null;
}

/** One chapter: a parchment page with its medallion, title, text and picture. */
function Chapter({ icon, title, body, index, children }: { icon: ReactNode; title: string; body: string; index: number; children?: ReactNode }) {
  return (
    <section className="gz-qb-card gz-qb-in rounded-xl px-4 py-4 text-[#3b2a17]" style={{ animationDelay: `${index * 110}ms` }}>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-amber-800 bg-gradient-to-b from-amber-500 to-amber-700 text-amber-50 shadow">{icon}</span>
        <h3 className="font-heading text-base font-black text-[#3b2a17]">{title}</h3>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-[#5c4528]">{body}</p>
      {children && <div className="mt-3">{children}</div>}
    </section>
  );
}

/** Trade -> challenge -> XP -> rank, with arrows that pulse along. */
function LevelFlow({ lang }: { lang: Lang }) {
  const steps = [
    { icon: "📈", label: TEXT.trade[lang] },
    { icon: "⚔️", label: TEXT.challenge[lang] },
    { icon: "✨", label: TEXT.xp[lang] },
    { icon: "👑", label: TEXT.rankUp[lang] },
  ];
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      {steps.map((s, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span className="gz-tome-step flex flex-col items-center rounded-lg border border-amber-800/40 bg-amber-50/60 px-3 py-1.5" style={{ animationDelay: `${i * 0.35}s` }}>
            <span className="text-xl" aria-hidden>{s.icon}</span>
            <span className="text-[11px] font-bold">{s.label}</span>
          </span>
          {i < steps.length - 1 && (
            <span className="inline-flex" aria-hidden>
              {lang === "ar" ? (
                <ChevronLeft size={18} className="gz-tome-arrow gz-tome-arrow--rtl text-amber-800" style={{ animationDelay: `${i * 0.35}s` }} />
              ) : (
                <ChevronRight size={18} className="gz-tome-arrow text-amber-800" style={{ animationDelay: `${i * 0.35}s` }} />
              )}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/** The seven lands as a path: beaten ones gold (with their badge), the current one pulsing, the rest locked. */
function Journey({ zones, lang }: { zones: MapZone[]; lang: Lang }) {
  const current = zones.find((z) => z.state === "active" && !z.bossDefeated)?.visual.order;
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <ol className="relative flex min-w-[520px] items-start justify-between">
        <span className="absolute inset-x-6 top-5 h-1 rounded-full bg-amber-900/25" aria-hidden />
        {zones.map((z) => {
          const done = z.bossDefeated;
          const here = z.visual.order === current;
          const locked = !done && !here && z.state === "locked";
          return (
            <li key={z.visual.order} className="relative z-10 flex w-[72px] flex-col items-center text-center">
              <span
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 text-lg ${
                  done ? "border-amber-300 bg-gradient-to-b from-amber-400 to-amber-700 shadow-[0_0_10px_rgba(251,191,36,.6)]"
                    : here ? "border-amber-700 bg-amber-100" : "border-stone-500 bg-stone-300/70 grayscale"
                }`}
              >
                {here && <span className="gz-tome-here absolute inset-0 rounded-full border-2 border-amber-600" aria-hidden />}
                {locked ? <Lock size={15} className="text-stone-600" /> : <span aria-hidden>{(done && badgeOf(z)?.icon) || ZONE_ICON[z.visual.theme]}</span>}
              </span>
              <span className={`mt-1 text-[10px] font-bold leading-tight ${locked ? "text-stone-500" : ""}`}>{z.visual.name[lang]}</span>
              <span className="text-[9px] leading-tight opacity-70">{z.visual.epithet[lang]}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The four hero tiers with their portraits; the player's own hero is ringed. */
function Tiers({ lang, character }: { lang: Lang; character: GloriaCharacterId | null }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {TIERS.map(({ level, ids }) => (
        <div key={level} className="rounded-lg border border-amber-900/25 bg-amber-50/40 p-2">
          <div className="mb-1.5 text-center text-[10px] font-black uppercase tracking-wider" style={{ color: TIER_STYLE[level].ring === "#facc15" ? "#a16207" : TIER_STYLE[level].ring }}>
            {LEVEL_TEXT[level][lang]}
          </div>
          <div className="flex flex-wrap justify-center gap-1">
            {ids.map((id) => (
              <span key={id} title={CHARACTER_INFO[id].name[lang] + (id === character ? ` (${TEXT.yourHero[lang]})` : "")} className={`inline-flex rounded-full ${id === character ? "gz-tome-mine" : ""}`}>
                <GloriaPortrait id={id} level={level} size={id === character ? 40 : 34} glow={id === character} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The Elf Meter against its 70 mark. */
function ElfBar({ value, lang }: { value: number; lang: Lang }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-bold">
        <span>{TEXT.yourMeter[lang]}</span>
        <span dir="ltr" className="font-mono tabular-nums">{v}/100</span>
      </div>
      <div className="relative h-3.5 rounded-full bg-black/25 ring-1 ring-inset ring-black/30">
        <div className="gz-tome-fill h-full rounded-full bg-gradient-to-r from-emerald-700 via-emerald-400 to-amber-300" style={{ width: `${v}%` }} />
        <span className="absolute -top-1 bottom-[-4px] w-0.5 bg-amber-700" style={{ insetInlineStart: "70%" }} aria-hidden />
        <span className="absolute -top-5 -translate-x-1/2 text-[10px] font-black text-amber-800 rtl:translate-x-1/2" style={{ insetInlineStart: "70%" }}>
          {TEXT.elfMark[lang]} 70
        </span>
      </div>
    </div>
  );
}

/** The rank staircase: each rank a step, the player's own one lit with a bouncing marker, and the way to the next. */
function RankStairs({ totalXp, rank, lang }: { totalXp: number; rank: GloriaRank; lang: Lang }) {
  const idx = RANK_LADDER.findIndex((r) => r.rank === rank);
  const cur = RANK_LADDER[idx];
  const next = RANK_LADDER[idx + 1];
  const pct = cur && next ? Math.max(0, Math.min(100, ((totalXp - cur.from) / (next.from - cur.from)) * 100)) : 100;
  return (
    <div>
      <div className="flex items-end gap-1.5 pt-7">
        {RANK_LADDER.map((r, i) => {
          const mine = i === idx;
          const passed = i < idx;
          const color = RANK_COLOR[r.rank];
          return (
            <div key={r.rank} className="relative flex flex-1 flex-col items-center">
              {mine && (
                <span className="gz-tome-marker absolute -top-7 whitespace-nowrap rounded-full px-2 py-0.5 text-[9px] font-black text-white shadow" style={{ background: color }}>
                  {TEXT.you[lang]}
                </span>
              )}
              <div
                className={`gz-tome-stair w-full rounded-t-md border-x border-t ${mine ? "gz-tome-stair--mine" : ""}`}
                style={{
                  height: 22 + i * 14,
                  animationDelay: `${i * 90}ms`,
                  borderColor: passed || mine ? color : "rgba(120,80,30,.35)",
                  background: passed || mine ? `linear-gradient(180deg, ${color}, ${color}88)` : "rgba(120,80,30,.12)",
                }}
              >
                {r.rank === "legend" && <Crown size={14} className="mx-auto mt-1 text-amber-900/70" aria-hidden />}
              </div>
              <span className={`mt-1 text-center text-[10px] font-bold leading-tight ${mine ? "" : "opacity-70"}`}>{RANK_TEXT[r.rank][lang]}</span>
              <span dir="ltr" className="text-[9px] font-mono tabular-nums opacity-60">{r.from >= 1000 ? `${r.from / 1000}k` : r.from}</span>
            </div>
          );
        })}
      </div>
      {next && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[11px] font-bold">
            <span>{RANK_TEXT[rank][lang]} → {RANK_TEXT[next.rank][lang]}</span>
            <span dir="ltr" className="font-mono tabular-nums">{totalXp.toLocaleString("en-US")} / {next.from.toLocaleString("en-US")} XP</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-black/25 ring-1 ring-inset ring-black/30">
            <div className="gz-tome-fill relative h-full overflow-hidden rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, #a855f7, ${RANK_COLOR[rank]})` }}>
              <div className="gz-xp-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GloriaRulesTome({ lang, player }: { lang: Lang; player: GloriaTomePlayer }) {
  const [levelUp, zones, characters, elf, ranks] = RULES;
  return (
    <div className="flex flex-col gap-4">
      {/* the sage opens the book */}
      <div className="gz-qb-in flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-[#2a1a0c] to-[#120b05] p-3 shadow-[0_10px_30px_rgba(0,0,0,.5)]">
        <img src="/sprites/sage/talk-3.png" alt="" className="gz-qb-float h-16 w-16 shrink-0" style={{ imageRendering: "pixelated" }} aria-hidden />
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-heading text-lg font-black text-amber-200">
            <BookOpen size={18} aria-hidden /> {TEXT.book[lang]}
          </div>
          <p className="mt-0.5 text-xs italic leading-relaxed text-amber-100/75">“{TEXT.sage[lang]}”</p>
        </div>
      </div>

      <Chapter index={1} icon={<Swords size={17} />} title={levelUp.title[lang]} body={levelUp.body[lang]}>
        <LevelFlow lang={lang} />
      </Chapter>
      <Chapter index={2} icon={<MapIcon size={17} />} title={zones.title[lang]} body={zones.body[lang]}>
        <Journey zones={player.zones} lang={lang} />
      </Chapter>
      <Chapter index={3} icon={<Users size={17} />} title={characters.title[lang]} body={characters.body[lang]}>
        <Tiers lang={lang} character={player.character} />
      </Chapter>
      <Chapter index={4} icon={<Sparkles size={17} />} title={elf.title[lang]} body={elf.body[lang]}>
        <ElfBar value={player.elfMeter} lang={lang} />
      </Chapter>
      <Chapter index={5} icon={<Crown size={17} />} title={ranks.title[lang]} body={ranks.body[lang]}>
        <RankStairs totalXp={player.totalXp} rank={player.rank} lang={lang} />
      </Chapter>
    </div>
  );
}
