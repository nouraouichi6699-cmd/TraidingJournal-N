// Who made Gloria: a small parchment-and-gold plaque beside the adventure map (wide screens only, where there is
// room next to the map), with the creator's name set apart in gold.
import type { Lang } from "../../types";

const TEXT: Record<Lang, { pitch: string; idea: string; by: string }> = {
  ar: {
    pitch: "تحوّل يوميات تداولك إلى مغامرة: انضباطك يصبح بطلاً، تحدياتك تصبح وحوشاً، وتقدّمك يصبح خريطة.",
    idea: "فكرة جديدة في منصات التداول.",
    by: "فكرة وتصميم وبناء",
  },
  en: {
    pitch: "turns your trading journal into an adventure: your discipline becomes a hero, your challenges become bosses, and your progress becomes a map.",
    idea: "A new idea in trading platforms.",
    by: "Idea, design and build by",
  },
  fr: {
    pitch: "transforme votre journal de trading en aventure : votre discipline devient un héros, vos défis deviennent des monstres, et votre progression devient une carte.",
    idea: "Une idée nouvelle dans les plateformes de trading.",
    by: "Idée, conception et réalisation :",
  },
};

/** The creator's mark in the corner under the plaque: "by Nour Aouichi" in a signature face, his signature below. */
export function GloriaSignature() {
  return (
    <div dir="ltr" aria-label="by Nour Aouichi" className="pointer-events-none absolute bottom-5 end-8 hidden select-none flex-col items-center xl:flex">
      <span className="gz-sign-by leading-none">by Nour Aouichi</span>
      <img src="/signature-nour.png" alt="" aria-hidden="true" draggable={false} className="gz-sign-img mt-1 h-20 w-auto" />
    </div>
  );
}

export default function GloriaCredit({ lang }: { lang: Lang }) {
  const t = TEXT[lang], ar = lang === "ar";
  return (
    <aside dir={ar ? "rtl" : "ltr"} className="gz-credit pointer-events-none absolute end-6 top-16 hidden w-[300px] rounded-xl p-5 text-[13px] leading-relaxed xl:block">
      <p className="text-stone-300">
        <b className="gz-credit-gloria">Gloria</b> {t.pitch}
      </p>
      <div className="gz-credit-rule my-3.5" aria-hidden="true" />
      <p className="text-stone-400">{t.idea}</p>
      <p className="mt-1 text-stone-400">
        {t.by} <span className="gz-credit-name">{ar ? "نور عويشي" : "Nour Aouichi"}</span>
      </p>
    </aside>
  );
}
