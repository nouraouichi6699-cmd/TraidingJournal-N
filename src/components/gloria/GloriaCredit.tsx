// Who made Gloria: a small parchment-and-gold plaque beside the adventure map (wide screens only, where there is
// room next to the map), with the creator's name set apart in gold; under it a second plaque says this is the first
// version and opens the feedback wall.
import { lazy, Suspense, useState } from "react";
import { MessageCircle } from "lucide-react";
import type { Lang } from "../../types";
const FeedbackPanel = lazy(() => import("../FeedbackPanel")); // the wall loads on first open

const TEXT: Record<Lang, { pitch: string; idea: string; by: string; first: string; share: string }> = {
  ar: {
    pitch: "تحوّل يوميات تداولك إلى مغامرة: انضباطك يصبح بطلاً، تحدياتك تصبح وحوشاً، وتقدّمك يصبح خريطة.",
    idea: "فكرة جديدة في منصات التداول.",
    by: "فكرة وتصميم وبناء",
    first: "رحلة Gloria بدأت للتو، وهذه نسختها الأولى، نتمنى أن تعجبك! صادفت مشكلة في طريقك أو خطرت لك فكرة لمهمة جديدة؟ أخبرنا من زر الآراء.",
    share: "شاركنا رأيك",
  },
  en: {
    pitch: "turns your trading journal into an adventure: your discipline becomes a hero, your challenges become bosses, and your progress becomes a map.",
    idea: "A new idea in trading platforms.",
    by: "Idea, design and build by",
    first: "Gloria's journey has only just begun: this is its first version, and we hope you enjoy it! Found a problem on your path, or have an idea for a new quest? Tell us with the feedback button.",
    share: "Share your feedback",
  },
  fr: {
    pitch: "transforme votre journal de trading en aventure : votre discipline devient un héros, vos défis deviennent des monstres, et votre progression devient une carte.",
    idea: "Une idée nouvelle dans les plateformes de trading.",
    by: "Idée, conception et réalisation :",
    first: "Le voyage de Gloria ne fait que commencer : voici sa première version, et nous espérons qu'elle vous plaira ! Un problème en chemin, ou une idée de nouvelle quête ? Dites-le-nous avec le bouton d'avis.",
    share: "Donner votre avis",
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

export default function GloriaCredit({ lang, userId, author }: { lang: Lang; userId?: string; author?: string }) {
  const t = TEXT[lang], ar = lang === "ar";
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside dir={ar ? "rtl" : "ltr"} className="absolute end-6 top-16 hidden w-[300px] flex-col gap-3 text-[13px] leading-relaxed xl:flex">
        <div className="gz-credit pointer-events-none rounded-xl p-5">
          <p className="text-stone-300">
            <b className="gz-credit-gloria">Gloria</b> {t.pitch}
          </p>
          <div className="gz-credit-rule my-3.5" aria-hidden="true" />
          <p className="text-stone-400">{t.idea}</p>
          <p className="mt-1 text-stone-400">
            {t.by} <span className="gz-credit-name">{ar ? "نور عويشي" : "Nour Aouichi"}</span>
          </p>
        </div>
        {/* first version: an invitation to report a problem or share an idea, straight to the feedback wall */}
        <div className="gz-credit rounded-xl p-5">
          <p className="text-[12.5px] text-stone-400">
            {t.first.split("Gloria").map((part, i) => <span key={i}>{i > 0 && <b className="gz-credit-gloria">Gloria</b>}{part}</span>)}
          </p>
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
            className="gz-credit-btn mt-3.5 inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold">
            <MessageCircle size={14} strokeWidth={2.2} />{t.share}
          </button>
        </div>
      </aside>
      {open && <Suspense fallback={null}><FeedbackPanel lang={lang} userId={userId} author={author ?? ""} onClose={() => setOpen(false)} place="top-16 end-[340px]" /></Suspense>}
    </>
  );
}
