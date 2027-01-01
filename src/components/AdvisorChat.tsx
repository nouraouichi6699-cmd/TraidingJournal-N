// The advisor's chat: a floating button (the candle mascot) that opens a side panel. The AI's answers are laid out in
// coloured sections and typed in; each ends with follow-up questions; the conversation is kept (and synced) in
// "mizan-advisor-chat". Also the number helpers shared with the Advisor page.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowRight, FlaskConical, Lightbulb, BookOpen, Youtube, Check, Maximize2, Minimize2, Mic, MicOff, Volume2, VolumeX, Clock3, Coins, CornerDownRight, Flag, Flame, Footprints, Layers, Lock, RotateCcw, SendHorizontal, ThumbsDown, ThumbsUp, TrendingUp, X as Close, type LucideIcon } from "lucide-react";
import Mascot, { type Mood } from "./Mascot";
import type { Tone } from "./profileUi";
import { cachedAnswer, countToday, DAILY_LIMIT, fingerprint, keepAnswer, keepStep, keepTaste, nextStepOf, readTaste } from "../lib/advisorExtras";
import { glossParts, type Term } from "../lib/glossary";
import { askAdvisor, COACHES, coachLink, LIBRARY, splitExtras, type CoachId, type AskError, type ChartKey, type LearnId, type Turn } from "../lib/advisorChat";
import { ltrNumbers } from "../lib/money";
import type { Rules } from "../lib/whatif";
import type { Lang } from "../types";

type L = [string, string, string]; // en, ar, fr
const X = (en: string, ar: string, fr: string): L => [en, ar, fr];
const TXT = {
  chat: X("Ask your advisor", "اسأل مستشارك", "Demandez à votre conseiller"),
  chatSub: X("Answers by a free AI (Google Gemini), from a summary of your trades.", "يجيب ذكاء اصطناعي مجاني (Google Gemini) انطلاقاً من ملخّص صفقاتك.", "Réponses d'une IA gratuite (Google Gemini), à partir d'un résumé de vos trades."),
  me: X("Mizan advisor", "مستشار ميزان", "Conseiller Mizan"),
  hello: X("I have read your trades. Ask me what you want to improve.", "قرأتُ صفقاتك. اسألني عمّا تريد تحسينه.", "J'ai lu vos trades. Demandez-moi ce que vous voulez améliorer."),
  thinking: X("Reading your trades…", "يقرأ صفقاتك…", "Lecture de vos trades…"),
  next: X("Ask next", "اسأل بعدها", "Ensuite"),
  placeholder: X("Ask about your trading…", "اسأل عن تداولك…", "Posez une question sur votre trading…"),
  send: X("Send", "إرسال", "Envoyer"),
  restart: X("New conversation", "محادثة جديدة", "Nouvelle conversation"),
  close: X("Close", "إغلاق", "Fermer"),
  privacy: X("Your question and a summary of your trades (no account numbers) are sent to an AI provider (Groq, or Google Gemini) to write the answer. On free tiers the provider may keep them and use them to improve its service. This is not financial advice.", "يُرسَل سؤالك وملخّص لصفقاتك (بلا أرقام حسابات) إلى مزوّد ذكاء اصطناعي (Groq أو Google Gemini) لكتابة الجواب. في المستوى المجاني قد يحتفظ المزوّد بها ويستعملها لتحسين خدمته. هذا ليس نصيحة مالية.", "Votre question et un résumé de vos trades (sans numéros de compte) sont envoyés à un fournisseur d'IA (Groq ou Google Gemini) pour écrire la réponse. En offre gratuite, le fournisseur peut les conserver et s'en servir pour améliorer son service. Ce n'est pas un conseil financier."),
  notDeployed: X("The chat is not set up yet: deploy the \"advisor\" function in Supabase and add a free Gemini API key (GEMINI_API_KEY).", "المحادثة غير مفعّلة بعد: انشر الدالة advisor في Supabase وأضف مفتاح Gemini API المجاني باسم GEMINI_API_KEY.", "Le chat n'est pas encore installé : déployez la fonction « advisor » dans Supabase et ajoutez une clé API Gemini gratuite (GEMINI_API_KEY)."),
  noKey: X("Add a free AI key in Supabase › Edge Functions › Secrets: GROQ_API_KEY (console.groq.com) or GEMINI_API_KEY.", "أضف مفتاح ذكاء اصطناعي مجانياً في Supabase › Edge Functions › Secrets: ‏GROQ_API_KEY (console.groq.com) أو GEMINI_API_KEY.", "Ajoutez une clé d'IA gratuite dans Supabase › Edge Functions › Secrets : GROQ_API_KEY (console.groq.com) ou GEMINI_API_KEY."),
  busy: X("The free AI quota is used up for now. Try again in a minute; if it keeps happening, tomorrow.", "انتهت حصة الذكاء الاصطناعي المجانية مؤقتاً. حاول بعد دقيقة، وإن تكرّر ذلك فغداً.", "Le quota gratuit de l'IA est épuisé pour l'instant. Réessayez dans une minute ; si cela continue, demain."),
  tooBig: X("This question plus your journal is too long for the free AI. Start a new conversation or pick a shorter period.", "هذا السؤال مع سجلك طويل جداً على الذكاء الاصطناعي المجاني. ابدأ محادثة جديدة أو اختر فترة أقصر.", "Cette question avec votre journal est trop longue pour l'IA gratuite. Démarrez une nouvelle conversation ou choisissez une période plus courte."),
  signIn: X("Sign in to use the chat.", "سجّل الدخول لاستخدام المحادثة.", "Connectez-vous pour utiliser le chat."),
  hi: X("Got a question? Ask me", "عندك سؤال؟ اسألني", "Une question ? Demandez-moi"),
  drag: X("Drag me anywhere", "اسحبني إلى أي مكان", "Déplacez-moi où vous voulez"),
  everyone: X("All four", "الأربعة معاً", "Les quatre"),
  basis: X("Written from your {n} closed trades, {a} → {b}. The AI can make mistakes: check the key figures in your reports.", "مكتوب من صفقاتك المغلقة الـ{n}، {a} ← {b}. قد يخطئ الذكاء الاصطناعي: تحقّق من الأرقام المهمة في تقاريرك.", "Écrit à partir de vos {n} trades clôturés, {a} → {b}. L'IA peut se tromper : vérifiez les chiffres clés dans vos rapports."),
  full: X("Chat full screen", "المحادثة بملء الشاشة", "Chat en plein écran"),
  fullOff: X("Exit full screen", "الخروج من ملء الشاشة", "Quitter le plein écran"),
  notUnderstood: X("Sorry, I did not understand. I can only help with your trading: ask me a question about it.", "عذراً، لم أفهم. أستطيع مساعدتك في تداولك فقط: اسألني سؤالاً عنه.", "Désolé, je n'ai pas compris. Je ne peux vous aider que sur votre trading : posez-moi une question à ce sujet."),
  limit: X("You have asked {n} questions today, the daily limit of the free AI. Come back tomorrow.", "طرحت {n} سؤالاً اليوم، وهو الحد اليومي للذكاء الاصطناعي المجاني. عد غداً.", "Vous avez posé {n} questions aujourd'hui, la limite du jour de l'IA gratuite. Revenez demain."),
  retrying: X("The free AI is busy. Trying again in 20 seconds…", "الذكاء الاصطناعي المجاني مشغول. سأحاول مجدداً بعد 20 ثانية…", "L'IA gratuite est occupée. Nouvel essai dans 20 secondes…"),
  mic: X("Speak your question", "قل سؤالك بصوتك", "Dites votre question"),
  micStop: X("Stop listening", "أوقف الاستماع", "Arrêter l'écoute"),
  listen: X("Read aloud", "اقرأ بصوت عالٍ", "Lire à voix haute"),
  listenStop: X("Stop reading", "أوقف القراءة", "Arrêter la lecture"),
  coach: X("A coach on this topic", "كوتش يتحدث عن هذا الموضوع", "Un coach sur ce sujet"),
  coachNote: X("Not an endorsement: check any course or signal before paying.", "ليس توصية: تحقّق من أي دورة أو إشارات قبل الدفع.", "Pas une recommandation : vérifiez toute formation ou signal avant de payer."),
  learn: X("To learn more", "لتتعلّم أكثر", "Pour aller plus loin"),
  tryRule: X("Try this rule in What if", "جرّب القاعدة في «ماذا لو»", "Essayer la règle dans « Et si ? »"),
  adoptRule: X("Adopt this rule", "تبنَّ هذه القاعدة", "Adopter cette règle"),
  adoptedRule: X("Rule adopted", "القاعدة متبنّاة", "Règle adoptée"),
  deeper: X("Go deeper", "تعمّق أكثر", "Approfondir"),
  simpler: X("Simpler", "بسّطها", "Plus simple"),
  deeperQ: X("Go deeper on your last answer: more evidence from my journal and the next level of the problem.", "تعمّق أكثر في جوابك الأخير: أدلّة أكثر من سجلي والمستوى التالي من المشكلة.", "Approfondis ta dernière réponse : plus de preuves tirées de mon journal et le niveau suivant du problème."),
  simplerQ: X("Explain your last answer more simply, in three short lines.", "اشرح جوابك الأخير ببساطة، في ثلاثة أسطر قصيرة.", "Explique ta dernière réponse plus simplement, en trois lignes courtes."),
  retryQ: X("That answer did not help me. Look at my journal from another angle.", "هذا الجواب لم يفدني. انظر إلى سجلي من زاوية أخرى.", "Cette réponse ne m'a pas aidé. Regarde mon journal sous un autre angle."),
  good: X("Helpful", "مفيد", "Utile"),
  bad: X("Not helpful: try another angle", "غير مفيد: جرّب زاوية أخرى", "Pas utile : un autre angle"),
  chart: { bySession: X("By session (UTC)", "حسب الجلسة (UTC)", "Par session (UTC)"), byEntryHour: X("By entry hour", "حسب ساعة الدخول", "Par heure d'entrée"), byWeekday: X("By weekday", "حسب اليوم", "Par jour"),
    bySymbol: X("By market", "حسب السوق", "Par marché"), bySide: X("By side", "حسب الاتجاه", "Par sens"), byMonth: X("By month", "حسب الشهر", "Par mois") } as Record<ChartKey, L>,
  failed: X("The advisor could not answer right now. Try again in a moment.", "تعذّر على المستشار الإجابة الآن. حاول بعد قليل.", "Le conseiller n'a pas pu répondre. Réessayez dans un instant."),
};
/** Starter questions, each with its own colour. */
const ASK: { q: L; tone: Tone; icon: LucideIcon }[] = [
  { q: X("What is my costliest habit?", "ما أكثر عادة تكلّفني؟", "Quelle habitude me coûte le plus ?"), tone: "rose", icon: Flame },
  { q: X("When should I stop trading in a day?", "متى يجب أن أتوقف عن التداول في اليوم؟", "Quand dois-je arrêter de trader dans la journée ?"), tone: "sky", icon: Clock3 },
  { q: X("Which market should I focus on?", "على أي سوق يجب أن أركّز؟", "Sur quel marché me concentrer ?"), tone: "amber", icon: Coins },
  { q: X("What changed in my last month?", "ما الذي تغيّر في شهري الأخير؟", "Qu'est-ce qui a changé le mois dernier ?"), tone: "emerald", icon: TrendingUp },
];
/** Topics to browse questions by, each with three questions. */
const TOPICS: { id: string; name: L; qs: L[] }[] = [
  { id: "risk", name: X("Risk", "المخاطرة", "Risque"), qs: [X("Is my risk per trade right for my account?", "هل مخاطرتي في كل صفقة مناسبة لحسابي؟", "Mon risque par trade est-il adapté à mon compte ?"), X("How big is my worst losing streak in money?", "كم كلّفتني أسوأ سلسلة خسائر؟", "Combien m'a coûté ma pire série de pertes ?"), X("Do I size up after losses?", "هل أكبّر الحجم بعد الخسائر؟", "Est-ce que j'augmente la taille après des pertes ?")] },
  { id: "timing", name: X("Timing", "التوقيت", "Timing"), qs: [X("Which hours and days should I avoid?", "ما الساعات والأيام التي يجب أن أتجنّبها؟", "Quelles heures et quels jours éviter ?"), X("Which session suits me best?", "أي جلسة تناسبني أكثر؟", "Quelle session me convient le mieux ?"), X("Do I trade worse late in the day?", "هل أتداول أسوأ في آخر اليوم؟", "Est-ce que je trade moins bien en fin de journée ?")] },
  { id: "mind", name: X("Psychology", "النفسية", "Psychologie"), qs: [X("Am I revenge trading?", "هل أقوم بصفقات انتقام؟", "Est-ce que je fais du revenge trading ?"), X("How do my moods change my results?", "كيف تؤثّر حالتي النفسية على نتائجي؟", "Comment mon humeur change-t-elle mes résultats ?"), X("Which mistake costs me the most?", "أي خطأ يكلّفني أكثر؟", "Quelle erreur me coûte le plus ?")] },
  { id: "exits", name: X("Exits", "الخروج", "Sorties"), qs: [X("Do I cut winners too early?", "هل أغلق الرابحة مبكراً؟", "Est-ce que je coupe mes gains trop tôt ?"), X("Do I hold losers too long?", "هل أُبقي الخاسرة طويلاً؟", "Est-ce que je garde mes pertes trop longtemps ?"), X("What do trades without a stop cost me?", "كم تكلّفني الصفقات بلا وقف خسارة؟", "Combien me coûtent les trades sans stop ?")] },
];

/** The four candles as advisors: a name, what they look at, and their own starter questions. */
export const PERSONA: Record<Mood, { short: L; name: L; sub: L; ask: L[] }> = {
  angry: { short: X("Strict coach", "الصارم", "Coach strict"), name: X("The strict coach", "المدرّب الصارم", "Le coach strict"), sub: X("Discipline and rules", "الانضباط والقواعد", "Discipline et règles"),
    ask: [X("Which rule do I break the most?", "ما القاعدة التي أكسرها أكثر؟", "Quelle règle j'enfreins le plus ?"), X("Am I overtrading?", "هل أتداول أكثر من اللازم؟", "Est-ce que je surtrade ?"), X("What does trading without a stop cost me?", "كم يكلّفني التداول بلا وقف خسارة؟", "Combien me coûte trader sans stop ?")] },
  sad: { short: X("Loss doctor", "طبيب الخسائر", "Médecin"), name: X("The loss doctor", "طبيب الخسائر", "Le médecin des pertes"), sub: X("Where and why you lose", "أين ولماذا تخسر", "Où et pourquoi vous perdez"),
    ask: [X("Where do most of my losses come from?", "من أين تأتي أغلب خسائري؟", "D'où viennent la plupart de mes pertes ?"), X("Why are my long trades losing?", "لماذا تخسر صفقات الشراء عندي؟", "Pourquoi mes achats perdent-ils ?"), X("How do I recover after a bad day?", "كيف أتعافى بعد يوم سيّئ؟", "Comment me remettre d'une mauvaise journée ?")] },
  jealous: { short: X("Plan watcher", "حارس الخطّة", "Gardien"), name: X("The plan watcher", "حارس الخطّة", "Le gardien du plan"), sub: X("What the plan would have changed", "ما كانت الخطّة ستغيّره", "Ce que le plan aurait changé"),
    ask: [X("How much did ignoring my plan cost me?", "كم كلّفني تجاهل خطّتي؟", "Combien m'a coûté d'ignorer mon plan ?"), X("Which rule would help me most?", "أي قاعدة ستفيدني أكثر؟", "Quelle règle m'aiderait le plus ?"), X("What did I miss last month?", "ماذا فاتني الشهر الماضي؟", "Qu'ai-je manqué le mois dernier ?")] },
  happy: { short: X("Strength coach", "مدرّب القوّة", "Coach forces"), name: X("The strength coach", "مدرّب نقاط القوّة", "Le coach des forces"), sub: X("What works for you", "ما ينجح معك", "Ce qui marche pour vous"),
    ask: [X("What am I doing well?", "ما الذي أفعله جيّداً؟", "Qu'est-ce que je fais bien ?"), X("What are my best trading hours?", "ما أفضل ساعات تداولي؟", "Quelles sont mes meilleures heures ?"), X("How can I do more of what works?", "كيف أكرّر ما ينجح معي أكثر؟", "Comment faire plus de ce qui marche ?")] },
};
export const STARTERS = ASK;
export const dly = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- numbers: kept left to right inside any text (Arabic included); signed money is green or red ----
const NUM = /(?<![⁦\w.,+\-−])[+\-−]?\d(?:[\d.,:/-]*\d)?(?: [A-Z]{2,}(?![A-Za-z])|[$€£¥₹₩₺₽₪₦₱₴₫₮%Rh](?![A-Za-z]))?/g;
const numCls = (tok: string) => {
  const money = /(?:[$€£¥₹₩₺₽₪₦₱₴₫₮R]| [A-Z]{2,})$/.test(tok);
  if (money && tok.startsWith("+")) return "adv-up";
  if (money && /^[-−]/.test(tok)) return "adv-down";
  return money || tok.endsWith("%") ? "adv-num" : undefined;
};
function nums(s: string, k: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0, i = 0;
  for (const m of s.matchAll(NUM)) {
    const x = m.index ?? 0;
    if (x > at) out.push(s.slice(at, x));
    out.push(<bdi key={`${k}~${i++}`} dir="ltr" className={numCls(m[0])}>{m[0]}</bdi>);
    at = x + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}
/** The same for the advisor's own texts, whose values ltrNumbers already wrapped in U+2066…U+2069. */
export const tint = (s: string): ReactNode[] => s.split(/⁦([^⁩]*)⁩/).map((p, i) => (i % 2 ? <bdi key={i} dir="ltr" className={numCls(p)}>{p}</bdi> : p));

// ---- the AI's answer: sections (a "## …" line or a line all in bold opens one), lists, and the closing next step ----
const INL = /(\*\*[^*]+\*\*|`[^`]+`|(?<![\w*])\*[^*\s][^*]*\*(?![\w*]))/;
/** A glossary word in an answer: dotted underline; a tap shows its definition in a small box (Esc or a tap away closes it). */
function GlossTerm({ text, term, lang }: { text: string; term: Term; lang: 0 | 1 | 2 }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} onBlur={() => setOpen(false)} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        className="cursor-help underline decoration-[#d4a017] decoration-dotted underline-offset-4 hover:text-[#d4a017]">{text}</button>
      {open && <span role="tooltip" dir="auto" className="absolute start-0 top-full z-20 mt-1 block w-64 rounded-xl border border-[#d4a017]/50 bg-[#15130f] p-3 text-xs font-normal leading-relaxed text-[#e8e2d2] shadow-xl">{term.def[lang]}</span>}
    </span>
  );
}
type Gloss = { seen: Set<string>; lang: 0 | 1 | 2 };
/** Plain text with its numbers coloured and, when `g` is given, the first use of each glossary word made tappable. */
function words(p: string, key: string, g?: Gloss): ReactNode[] {
  if (!g) return nums(p, key);
  return glossParts(p, g.seen).flatMap((x, j): ReactNode[] => ("term" in x ? [<GlossTerm key={`${key}~g${j}`} text={x.t} term={x.term} lang={g.lang} />] : nums(x.t, `${key}~${j}`)));
}
function inline(s: string, k: string, g?: Gloss): ReactNode[] {
  return s.split(INL).filter((p) => p !== "").map((p, i) => {
    const key = `${k}.${i}`;
    if (p.length > 4 && p.startsWith("**") && p.endsWith("**")) return <strong key={key} className="font-semibold text-text">{nums(p.slice(2, -2), key)}</strong>;
    if (p.length > 2 && p.startsWith("`") && p.endsWith("`")) return <code key={key} className="adv-code">{p.slice(1, -1)}</code>;
    if (p.length > 2 && p.startsWith("*") && p.endsWith("*")) return <em key={key} className="font-medium not-italic text-text">{nums(p.slice(1, -1), key)}</em>;
    return <span key={key}>{words(p, key, g)}</span>;
  });
}
type ListBlock = { t: "ul" | "ol"; items: string[] };
type Block = { t: "p"; s: string } | ListBlock | { t: "next"; label: string; s: string };
type Sec = { title: string | null; blocks: Block[] };
const NEXT = /^(?:your |one |the )?(?:next (?:step|move)|action(?: step| plan)?|what to do(?: next)?|try this)\b|الخطوة (?:التالية|القادمة|الأولى)|خطوتك (?:التالية|القادمة)|ما (?:يجب|عليك) فعله|prochaine étape|étape suivante|première étape|à faire|plan d'action/i;
const label = (s: string) => s.replace(/^\*\*|\*\*$/g, "").replace(/\s*[:：]\s*$/, "").trim();
function parse(text: string): Sec[] {
  const secs: Sec[] = [{ title: null, blocks: [] }];
  let list: ListBlock | null = null;
  const add = (b: Block) => secs[secs.length - 1].blocks.push(b);
  const flush = () => { if (list) add(list); list = null; };
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l || /^([-*_])\1{2,}$/.test(l)) { flush(); continue; }
    const head = /^#{1,6}\s+(.+?)\s*#*$/.exec(l)?.[1] ?? /^\*\*([^*]+)\*\*\s*[:：]?$/.exec(l)?.[1];
    if (head) { flush(); secs.push({ title: label(head), blocks: [] }); continue; }
    const li = /^(?:([-•*])|\d+[.)])\s+(.*)$/.exec(l);
    if (li) {
      const t = li[1] ? "ul" : "ol";
      if (!list || list.t !== t) { flush(); list = { t, items: [] }; }
      list.items.push(li[2]);
      continue;
    }
    flush();
    const lead = /^\*\*([^*]+?)\*\*\s*[:：]?\s*(.+)$/.exec(l);
    if (lead && NEXT.test(label(lead[1]))) secs.push({ title: null, blocks: [{ t: "next", label: label(lead[1]), s: lead[2] }] }); // full width, out of the section above
    else add({ t: "p", s: l });
  }
  flush();
  return secs.filter((s) => s.title || s.blocks.length);
}
const ANS: Tone[] = ["violet", "sky", "amber", "emerald", "indigo"];
function NextStep({ name, style, children }: { name: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div dir="auto" className={`tone-gold adv-next flex items-start gap-3 rounded-xl p-3.5 ${style ? "adv-pop" : ""}`} style={style}>
      <span className="tone-tile h-9 w-9 rounded-lg"><Footprints size={16} /></span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="tone-text text-xs font-bold">{name}</p>
        {children}
      </div>
    </div>
  );
}
/** `calm`: no rise-in per block (the answer is being typed in, which is its own motion). */
function Answer({ text, calm, lang }: { text: string; calm?: boolean; /** set: glossary words become tappable */ lang?: 0 | 1 | 2 }) {
  const secs = useMemo(() => parse(text), [text]);
  const g: Gloss | undefined = lang == null ? undefined : { seen: new Set(), lang };
  let n = 0, h = 0;
  const d = () => (calm ? undefined : dly(Math.min(n++, 14) * 65));
  const pop = calm ? "" : "adv-pop";
  const body = (b: Block, k: string): ReactNode => {
    if (b.t === "p") return <p key={k} dir="auto" className={`${pop} adv-p`} style={d()}>{inline(b.s, k, g)}</p>;
    if (b.t === "next") return <NextStep key={k} name={b.label} style={d()}><p className="font-medium leading-7 text-text">{inline(b.s, k)}</p></NextStep>;
    const List = b.t;
    return (
      <List key={k} className="space-y-2">
        {b.items.map((it, i) => (
          <li key={i} dir="auto" className={`${pop} flex items-start gap-2.5`} style={d()}>
            {b.t === "ol" ? <span className="tone-chip mt-[3px] grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold">{i + 1}</span> : <span aria-hidden="true" className="adv-bullet" />}
            <span className="adv-p min-w-0">{inline(it, `${k}.${i}`, g)}</span>
          </li>
        ))}
      </List>
    );
  };
  return (
    <div className="space-y-5 text-[15px]">
      {secs.map((s, si) => {
        const k = `s${si}`;
        if (s.title && NEXT.test(s.title)) return <NextStep key={k} name={s.title} style={d()}>{s.blocks.map((b, bi) => body(b, `${k}.${bi}`))}</NextStep>;
        const tone = s.title ? ANS[h++ % ANS.length] : "violet";
        return (
          <section key={k} className={`tone-${tone} space-y-2.5`}>
            {s.title && <h4 dir="auto" className={`tone-text ${pop} flex items-center gap-2.5 font-heading font-semibold`} style={d()}><span aria-hidden="true" className="adv-h-bar" />{inline(s.title, k)}</h4>}
            {s.blocks.length > 0 && <div className={`space-y-2.5 ${s.title ? "adv-sec" : ""}`}>{s.blocks.map((b, bi) => body(b, `${k}.${bi}`))}</div>}
          </section>
        );
      })}
    </div>
  );
}
/** A new answer appears word by word (at once for reduced-motion users). */
function Typed({ text, onDone }: { text: string; onDone: () => void }) {
  const [n, setN] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (still()) { setN(text.length); done.current(); return; }
    const dur = Math.min(3600, Math.max(1200, text.length * 5)), t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      let k = Math.floor(text.length * p);
      if (p < 1) { const sp = text.indexOf(" ", k); k = sp < 0 ? text.length : sp; }
      setN(k);
      if (p < 1) raf = requestAnimationFrame(step); else done.current();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <div aria-busy={n < text.length}><Answer text={text.slice(0, n)} calm />{n < text.length && <span aria-hidden="true" className="adv-caret" />}</div>;
}

type ChartRow = { k: string; n: number; net: number };
export type ChatTurn = Turn & { followups?: string[]; persona?: Mood;
  /** the chart the answer asked for, from the trader's own numbers at the time */ chart?: { key: ChartKey; rows: ChartRow[] };
  /** the rule the answer proposed, in What-if terms */ rule?: Partial<Rules>; rating?: 1 | -1;
  /** books or courses from the library the answer pointed to */ learn?: LearnId[];
  /** a social-media coach who teaches on the answer's topic */ coach?: { id: CoachId; topic: string };
  /** written by the app itself (no AI): no actions under it */ local?: true;
  /** the data the answer was written from: closed trades, first and last close day */ basis?: { n: number; from: string | null; to: string | null } };
/** The breakdown an answer asked for, out of the journal summary sent with the question. */
function chartOf(ctx: unknown, key: ChartKey | null): ChatTurn["chart"] {
  if (!key || !ctx || typeof ctx !== "object") return undefined;
  const c = ctx as Record<string, unknown>, src = key === "bySession" ? (c.behaviour as Record<string, unknown> | undefined)?.bySessionUtc : c[key];
  if (!Array.isArray(src)) return undefined;
  const rows = src.filter((x) => x && typeof x.k === "string" && Number.isFinite(x.net) && Number.isFinite(x.n)).slice(0, 24).map((x) => ({ k: x.k as string, n: x.n as number, net: x.net as number }));
  return rows.length > 1 ? { key, rows } : undefined;
}
/** What an answer was written from, out of the journal summary sent with the question. */
function basisOf(ctx: unknown): { basis?: ChatTurn["basis"] } {
  const c = ctx as { trades?: unknown; from?: unknown; to?: unknown } | null;
  return c && typeof c.trades === "number" ? { basis: { n: c.trades, from: typeof c.from === "string" ? c.from : null, to: typeof c.to === "string" ? c.to : null } } : {};
}
/** A small bar chart of the trader's own results: one bar per group, gains up in green, losses down in red. */
function MiniChart({ rows, title, money }: { rows: ChartRow[]; title: string; money: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  return (
    <figure className="mt-4 rounded-xl border border-border bg-[var(--bg)] p-3">
      <figcaption className="mb-2 text-xs font-semibold text-muted">{title}</figcaption>
      <div dir="ltr" className="flex h-28 items-stretch gap-1" role="img" aria-label={rows.map((r) => `${r.k}: ${money(r.net)}`).join(", ")}>
        {rows.map((r) => (
          <div key={r.k} className="flex min-w-0 flex-1 flex-col items-center" title={`${r.k}: ${money(r.net)} (${r.n})`}>
            <div className="flex w-full flex-1 flex-col justify-end">{r.net > 0 && <div className="mx-auto w-full max-w-[22px] rounded-t" style={{ height: `${(r.net / max) * 100}%`, background: "var(--profit)" }} />}</div>
            <div className="h-px w-full bg-[var(--border)]" />
            <div className="flex w-full flex-1 flex-col">{r.net < 0 && <div className="mx-auto w-full max-w-[22px] rounded-b" style={{ height: `${(-r.net / max) * 100}%`, background: "var(--loss)" }} />}</div>
            <span className="mt-1 w-full truncate text-center text-[10.5px] text-muted">{r.k}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
const STORE = "mizan-advisor-chat"; // { v: 1, turns }: the conversation, synced like the other settings
const readChat = (): ChatTurn[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "null");
    return (Array.isArray(v?.turns) ? v.turns : []).filter((m: ChatTurn) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string").slice(-24);
  } catch { return []; }
};
// what the advisor said lately (the gist of its last answers, kept across new chats), so it does not repeat itself
const SAID = "mizan-adv-said";
const readSaid = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SAID) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(-8) : []; } catch { return []; } };
const keepSaid = (answer: string) => {
  const gist = answer.replace(/\*\*|##|`/g, "").replace(/\s+/g, " ").trim().slice(0, 220);
  try { localStorage.setItem(SAID, JSON.stringify([...readSaid(), gist].slice(-8))); } catch { /* storage full or blocked */ }
};
const writeChat = (turns: ChatTurn[]) => { try { localStorage.setItem(STORE, JSON.stringify({ v: 1, turns: turns.slice(-24) })); } catch { /* storage full or blocked */ } };

/** The floating button and the side panel. `request` asks a question from elsewhere on the page (n makes each one new). */
export default function AdvisorChat({ lang, mood: pageMood, open, onOpen, onClose, request, context, persona = null, onPersona, fab: showFab = true, inline = false, card, starters, quick, onTryRule, adoptFor, money = (v: number) => `${v > 0 ? "+" : ""}${v}` }: { lang: Lang; mood: Mood; open: boolean; onOpen: () => void; onClose: () => void; request: { q: string; n: number } | null; context: () => unknown;
  /** which candle answers (null: the advisor as a whole, shown as the logo) */ persona?: Mood | null; onPersona?: (p: Mood | null) => void;
  /** the floating button (off where the page has its own buttons) */ fab?: boolean;
  /** in the page instead of a side panel (no button, no overlay, always open) */ inline?: boolean;
  /** each candle's own line (why it feels so, from your numbers) and questions, for the empty chat */ card?: (m: Mood) => { why: ReactNode; qs: string[] };
  /** questions written from the trader's own numbers (with what each costs), for the empty chat */ starters?: string[];
  /** one-tap reviews (last week, last trading day, last trade): a label and the question it sends; `hot` stands out */ quick?: { label: string; q: string; hot?: boolean }[];
  /** a proposed rule: replay it in What if; and, when it is one of the advisor's findings, adopt it */ onTryRule?: (r: Partial<Rules>) => void;
  adoptFor?: (r: Partial<Rules>) => { on: boolean; toggle: () => void } | null; money?: (v: number) => string }) {
  const k = lang === "en" ? 0 : lang === "ar" ? 1 : 2, T = (x: L) => x[k];
  const shown = (s: string) => (lang === "ar" ? ltrNumbers(s) : s); // numbers keep their sign and "$" on the right side inside Arabic text
  const P = persona ? PERSONA[persona] : null;
  const [topic, setTopic] = useState<string | null>(null);
  // the floating button: dragged anywhere (kept), else it strolls along the bottom now and then; a hello bubble the first time
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => { try { const v = JSON.parse(localStorage.getItem("mizan-adv-fab") ?? "null"); return v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : null; } catch { return null; } });
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const [hi, setHi] = useState(false);
  const [walk, setWalk] = useState(false);
  useEffect(() => {
    let seen = true;
    try { seen = !!localStorage.getItem("mizan-adv-hi"); } catch { /* blocked */ }
    if (seen) return;
    const a = setTimeout(() => setHi(true), 1200), b = setTimeout(() => { setHi(false); try { localStorage.setItem("mizan-adv-hi", "1"); } catch { /* blocked */ } }, 7200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  useEffect(() => {
    if (pos || still()) return;
    const id = setInterval(() => { setWalk(true); setTimeout(() => setWalk(false), 4200); }, 35000);
    return () => clearInterval(id);
  }, [pos]);
  const clamp = (x: number, y: number) => {
    const w = fab.current?.offsetWidth ?? 64, h = fab.current?.offsetHeight ?? 64;
    return { x: Math.min(Math.max(8, x), window.innerWidth - w - 8), y: Math.min(Math.max(8, y), window.innerHeight - h - 8) };
  };
  // a smaller window keeps the dragged button on screen
  useEffect(() => {
    if (!pos) return;
    const fit = () => setPos((p) => (p ? clamp(p.x, p.y) : p));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [!!pos]); // eslint-disable-line react-hooks/exhaustive-deps
  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (!d.moved && Math.hypot(e.clientX - (r.left + d.dx), e.clientY - (r.top + d.dy)) < 6) return;
    d.moved = true;
    setPos(clamp(e.clientX - d.dx, e.clientY - d.dy));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) { try { localStorage.setItem("mizan-adv-fab", JSON.stringify(pos)); } catch { /* blocked */ } return; }
    setHi(false); try { localStorage.setItem("mizan-adv-hi", "1"); } catch { /* blocked */ }
    onOpen();
  };
  const [turns, setTurns] = useState<ChatTurn[]>(readChat);
  const [typing, setTyping] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  // voice: the browser's own speech recognition (question by voice) and speech synthesis (answer read aloud)
  const speechLang = lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-US";
  type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
  const RecCtor = typeof window !== "undefined" ? ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition) : undefined;
  const rec = useRef<Rec | null>(null);
  const [hearing, setHearing] = useState(false);
  // the chat alone on the whole screen (the browser's full screen on the chat; Esc leaves it too)
  const [full, setFull] = useState(false);
  useEffect(() => { const on = () => setFull(!!sec.current && document.fullscreenElement === sec.current); document.addEventListener("fullscreenchange", on); return () => document.removeEventListener("fullscreenchange", on); }, []);
  const canFull = inline && typeof document !== "undefined" && !!document.fullscreenEnabled;
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen?.(); else void sec.current?.requestFullscreen?.().catch(() => {}); };
  const hear = () => {
    if (!RecCtor) return;
    if (hearing) { rec.current?.stop(); return; }
    const r = new RecCtor();
    r.lang = speechLang; r.interimResults = true; r.continuous = false;
    const before = draft.trim();
    r.onresult = (e) => { const said = Array.from(e.results).map((x) => x[0].transcript).join(" "); setDraft(`${before ? `${before} ` : ""}${said}`.slice(0, 1000)); };
    r.onend = () => { setHearing(false); rec.current = null; };
    r.onerror = () => { setHearing(false); rec.current = null; };
    rec.current = r; setHearing(true);
    try { r.start(); } catch { setHearing(false); }
  };
  useEffect(() => () => rec.current?.stop(), []);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const [speaking, setSpeaking] = useState<number | null>(null);
  const speak = (i: number, text: string) => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    if (speaking === i) { setSpeaking(null); return; }
    const u = new SpeechSynthesisUtterance(text.replace(/\*\*|##|`|[_>]/g, "").replace(/\n+/g, ". ").slice(0, 3000));
    u.lang = speechLang;
    const v = window.speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(speechLang.slice(0, 2)));
    if (v) u.voice = v;
    u.onend = () => setSpeaking(null); u.onerror = () => setSpeaking(null);
    setSpeaking(i); window.speechSynthesis.speak(u);
  };
  useEffect(() => () => { if (canSpeak) window.speechSynthesis.cancel(); }, [canSpeak]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<AskError | null>(null);
  const [errDetail, setErrDetail] = useState<string | undefined>();
  const [retrying, setRetrying] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const sec = useRef<HTMLElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => writeChat(turns), [turns]);
  // a new answer is read from its first line; otherwise follow the end of the conversation
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!turns.length && !busy) { el.scrollTo({ top: 0 }); return; }
    const all = el.querySelectorAll<HTMLElement>("[data-turn]"), last = all[all.length - 1];
    const top = !busy && last && turns[turns.length - 1]?.role === "assistant" ? last.offsetTop - 12 : el.scrollHeight;
    el.scrollTo({ top, behavior: still() ? "auto" : "smooth" });
  }, [turns, busy]);
  useEffect(() => { const el = area.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; } }, [draft]);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || inline) return;
    const t = setTimeout(() => area.current?.focus({ preventScroll: true }), 380);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    window.addEventListener("keydown", key);
    return () => { clearTimeout(t); window.removeEventListener("keydown", key); };
  }, [open, inline]);
  /** `rate`: an answer marked unhelpful on the way (its index), kept with the new question */
  const ask = async (q: string, rate?: number) => {
    const question = q.trim();
    if (!question || busy) return;
    // nothing to read (no word at all: only symbols, digits or one letter): answered here, without asking the AI
    if (!/\p{L}{2,}/u.test(question)) {
      setTurns((t) => [...t, { role: "user", content: question }, { role: "assistant", content: T(TXT.notUnderstood), local: true }]); setDraft(""); setErr(null);
      return;
    }
    const history = rate == null ? turns : turns.map((x, j): ChatTurn => (j === rate ? { ...x, rating: -1 } : x));
    setTurns([...history, { role: "user", content: question }]); setDraft(""); setErr(null); setLimitHit(false); setBusy(true); setTyping(null);
    const ctx = context();
    // a fresh question already answered today on the same journal: the kept answer, no AI call
    const key = history.length ? null : fingerprint(JSON.stringify([lang, persona, question.toLowerCase(), ctx]));
    const hit = key ? cachedAnswer(key) : null;
    if (!hit && countToday() >= DAILY_LIMIT) { setBusy(false); setTurns((t) => t.slice(0, -1)); setDraft(question); setLimitHit(true); return; }
    let r = hit ?? await askAdvisor(question, lang, ctx, history, persona, readSaid(), readTaste());
    if (!hit) countToday(true);
    // the free quota is busy for the minute: one more try after 20 seconds
    if ("error" in r && r.error === "busy") { setRetrying(true); await new Promise((ok) => setTimeout(ok, 20000)); setRetrying(false); r = await askAdvisor(question, lang, ctx, history, persona, readSaid(), readTaste()); }
    if (key && !hit && "answer" in r) keepAnswer(key, r.answer, r.followups);
    setBusy(false);
    if ("answer" in r) {
      const ex = splitExtras(r.answer), chart = chartOf(ctx, ex.chart);
      keepSaid(ex.answer);
      const step = nextStepOf(ex.answer);
      if (step) keepStep(step, new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10));
      setTurns((t) => [...t, { role: "assistant", content: ex.answer, followups: r.followups, ...(persona ? { persona } : {}), ...(chart ? { chart } : {}), ...(ex.rule ? { rule: ex.rule } : {}), ...(ex.learn.length ? { learn: ex.learn } : {}), ...(ex.coach ? { coach: ex.coach } : {}), ...basisOf(ctx) }]);
      setTyping(history.length + 1);
    }
    else { setErr(r.error); setErrDetail("detail" in r ? r.detail : undefined); setTurns((t) => t.slice(0, -1)); setDraft(question); }
  };
  const asked = useRef(0);
  useEffect(() => { if (request && request.n !== asked.current) { asked.current = request.n; if (inline) sec.current?.scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" }); void ask(request.q); } }); // eslint-disable-line react-hooks/exhaustive-deps
  const errText = limitHit ? T(TXT.limit).replace("{n}", String(DAILY_LIMIT)) : err && T(err === "notDeployed" ? TXT.notDeployed : err === "noKey" ? TXT.noKey : err === "signIn" ? TXT.signIn : err === "busy" ? TXT.busy : err === "tooBig" ? TXT.tooBig : TXT.failed) + (errDetail ? ` (${errDetail})` : "");
  const last = turns[turns.length - 1];
  const follow = !busy && typing === null && last?.role === "assistant" ? last.followups ?? [] : [];
  // the advisor as a whole is Mizan's logo (the scales); each candle is itself
  const Logo = ({ className }: { className: string }) => (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-2 ring-[#d4a017] ${className}`}><img src="/logo.png" alt="" className="h-[82%] w-[82%] object-contain" /></span>
  );
  const avatar = (p: Mood | null | undefined) => <span className="tone-tile mt-0.5 h-9 w-9 overflow-visible rounded-xl max-sm:hidden">{p ? <Mascot mood={p} className="h-8 w-7" /> : <Logo className="h-8 w-8" />}</span>;

  const panel = (
    <>
{inline ? (<>
        <div className="flex items-stretch gap-1.5 border-b px-2.5 py-2" style={{ borderColor: "color-mix(in srgb, var(--tone) 22%, var(--border))" }}>
          <div className="grid min-w-0 flex-1 grid-cols-5 gap-1.5" role="radiogroup" aria-label={T(TXT.me)}>
          {([null, "angry", "sad", "jealous", "happy"] as const).map((m) => {
            const on = persona === m;
            return (
              <button key={m ?? "all"} type="button" role="radio" aria-checked={on} onClick={() => onPersona?.(m)} title={m ? T(PERSONA[m].name) : T(TXT.me)}
                className={`flex min-h-[44px] min-w-0 flex-col items-center gap-0.5 rounded-xl border px-1 py-1.5 text-xs font-semibold transition-colors ${on ? "border-[#d4a017] bg-[#d4a017]/10 text-text" : "border-transparent text-muted hover:text-text"}`}>
                {m ? <Mascot mood={m} bare className="h-11 w-10" /> : <Logo className="h-11 w-11" />}<span className="w-full text-center leading-tight">{m ? T(PERSONA[m].short) : T(TXT.me)}</span>
              </button>
            );
          })}
          </div>
          {turns.length > 0 && <button type="button" onClick={() => { setTurns([]); setErr(null); setTyping(null); }} title={T(TXT.restart)} aria-label={T(TXT.restart)} className="grid w-10 shrink-0 place-items-center rounded-lg text-muted hover:text-text"><RotateCcw size={15} /></button>}
          {canFull && <button type="button" onClick={toggleFull} aria-pressed={full} title={T(full ? TXT.fullOff : TXT.full)} aria-label={T(full ? TXT.fullOff : TXT.full)} className="grid w-10 shrink-0 place-items-center rounded-lg text-muted hover:text-[#d4a017]">{full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>}
        </div>
</>) : (<>
        <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: "color-mix(in srgb, var(--tone) 22%, var(--border))" }}>
          <span className="tone-tile h-11 w-11 overflow-visible rounded-xl">{persona ? <Mascot mood={persona} className="h-10 w-9" /> : <Logo className="h-10 w-10" />}</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-base font-semibold text-text">{P ? T(P.name) : T(TXT.me)}</h2>
            <p className="truncate text-xs text-muted">{P ? T(P.sub) : T(TXT.chatSub)}</p>
          </div>
          {onPersona && (
            <div className="flex items-center gap-0.5" role="radiogroup" aria-label={T(TXT.me)}>
              {(["angry", "sad", "jealous", "happy"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={persona === m} onClick={() => onPersona(persona === m ? null : m)} title={T(PERSONA[m].name)}
                  className={`grid h-8 w-7 place-items-center rounded-lg transition ${persona === m ? "bg-[var(--bg)] ring-1 ring-[var(--tone)]" : "opacity-50 hover:opacity-100"}`}>
                  <Mascot mood={m} bare className="h-7 w-6" />
                </button>
              ))}
            </div>
          )}
          {turns.length > 0 && <button type="button" onClick={() => { setTurns([]); setErr(null); setTyping(null); }} title={T(TXT.restart)} aria-label={T(TXT.restart)} className="tone-btn grid h-9 w-9 place-items-center rounded-lg"><RotateCcw size={15} /></button>}
          <button type="button" onClick={onClose} title={T(TXT.close)} aria-label={T(TXT.close)} className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-[var(--bg)] hover:text-text"><Close size={18} /></button>
        </div>

</>)}
        <div ref={box} className="adv-scroll relative flex-1 space-y-5 overflow-y-auto px-4 py-5">
          {turns.length === 0 && !busy && (
            <div className="space-y-5">
              <div className="adv-pop flex flex-col items-center text-center">
                {persona ? <Mascot mood={persona} className="h-28 w-24" /> : <Logo className="h-24 w-24" />}
                <p className="mt-3 max-w-xs font-heading text-base font-semibold text-text">{P ? `${T(P.name)}: ${T(P.sub)}` : T(TXT.hello)}</p>
                {persona && card && <p dir="auto" className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{card(persona).why}</p>}
              </div>
              {!persona && (quick?.length || 0) > 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {quick!.map((x) => (
                    <button key={x.label} type="button" onClick={() => void ask(x.q)} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${x.hot ? "border-[#d4a017] bg-[#d4a017] text-black" : "border-[#d4a017]/50 text-[#d4a017] hover:bg-[#d4a017]/10"}`}>{x.label}</button>
                  ))}
                </div>
              )}
              {!persona && (
                <div className="flex flex-wrap justify-center gap-1.5" role="tablist">
                  {TOPICS.map((tp) => (
                    <button key={tp.id} type="button" role="tab" aria-selected={topic === tp.id} onClick={() => setTopic(topic === tp.id ? null : tp.id)}
                      className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${topic === tp.id ? "border-[#d4a017] bg-[#d4a017]/15 text-[#d4a017]" : "border-border text-muted hover:text-text"}`}>{T(tp.name)}</button>
                  ))}
                </div>
              )}
              <div className="grid gap-2.5">
                {(persona && card ? card(persona).qs.map((q, i): { q: L; tone: Tone; icon: LucideIcon } => ({ q: [q, q, q], tone: ASK[i % ASK.length].tone, icon: ASK[i % ASK.length].icon }))
                  : P ? P.ask.map((q, i) => ({ q, tone: ASK[i % ASK.length].tone, icon: ASK[i % ASK.length].icon }))
                  : topic ? (TOPICS.find((tp) => tp.id === topic) as (typeof TOPICS)[number]).qs.map((q, i) => ({ q, tone: ASK[i % ASK.length].tone, icon: ASK[i % ASK.length].icon }))
                  : starters?.length ? starters.map((q, i): { q: L; tone: Tone; icon: LucideIcon } => ({ q: [q, q, q], tone: ASK[i % ASK.length].tone, icon: ASK[i % ASK.length].icon })) : ASK).map(({ q, tone, icon: Icon }, i) => (
                  <button key={q[0]} type="button" onClick={() => void ask(T(q))} className={`tone-${inline ? "gold" : tone} adv-pop adv-ask group flex items-center gap-3 rounded-xl px-3.5 py-3 text-start`} style={dly(120 + i * 70)}>
                    <span className="tone-tile h-8 w-8 rounded-lg"><Icon size={15} /></span>
                    <span className="min-w-0 flex-1 text-sm font-medium text-text">{shown(T(q))}</span>
                    <ArrowRight size={15} className="tone-text shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 rtl:-scale-x-100" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((m, i) => m.role === "user" ? (
            <div key={i} data-turn className="adv-msg flex justify-end">
              <div dir="auto" className="adv-user max-w-[85%] rounded-2xl rounded-ee-md px-4 py-2.5 text-sm leading-relaxed">{shown(m.content)}</div>
            </div>
          ) : (
            <div key={i} data-turn className="adv-msg flex items-start gap-3">
              {avatar(m.persona)}
              <div className="min-w-0 flex-1">
                <p className="tone-text mb-1.5 text-xs font-semibold">{m.persona ? T(PERSONA[m.persona].name) : T(TXT.me)}</p>
                <div className="adv-answer rounded-2xl rounded-ss-md p-3.5 sm:p-4">
                  {typing === i ? <Typed text={m.content} onDone={() => setTyping(null)} /> : <Answer text={m.content} calm lang={k} />}
                  {typing !== i && m.chart && <MiniChart rows={m.chart.rows} title={T(TXT.chart[m.chart.key])} money={money} />}
                  {typing !== i && m.coach && (() => { const c = COACHES.find((x) => x.id === m.coach?.id); return c ? (
                    <div className="mt-4 rounded-xl border border-border bg-[var(--bg)] p-3">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#d4a017]"><Youtube size={14} />{T(TXT.coach)}</p>
                      <a dir="ltr" href={coachLink(c, m.coach.topic)} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-text underline decoration-[#d4a017]/50 hover:text-[#d4a017]">{c.name}{m.coach.topic ? <span className="font-normal text-muted"> · {m.coach.topic}</span> : null}</a>
                      <span className="block text-xs text-muted">{c.about[k]}{c.langs ? <> · <span dir="ltr">{c.langs}</span></> : null}</span>
                      <span className="mt-1 block text-xs text-muted">{T(TXT.coachNote)}</span>
                    </div>
                  ) : null; })()}
                  {typing !== i && !!m.learn?.length && (
                    <div className="mt-4 rounded-xl border border-[#d4a017]/35 bg-[#d4a017]/5 p-3">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#d4a017]"><BookOpen size={14} />{T(TXT.learn)}</p>
                      <ul className="space-y-2">
                        {m.learn.map((id) => { const b = LIBRARY.find((x) => x.id === id); if (!b) return null; return (
                          <li key={id} className="text-sm leading-snug">
                            {"url" in b ? <a href={b.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-text underline decoration-[#d4a017]/50 hover:text-[#d4a017]">{b.title}</a> : <span dir="ltr" className="font-semibold text-text">{b.title}</span>}
                            <span className="text-muted"> · {b.by}</span>
                            <span dir="auto" className="block text-xs text-muted">{b.about[k]}</span>
                          </li>); })}
                      </ul>
                    </div>
                  )}
                  {typing !== i && m.rule && (onTryRule || adoptFor) && (() => {
                    const ad = adoptFor?.(m.rule);
                    return (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {onTryRule && <button type="button" onClick={() => onTryRule(m.rule as Partial<Rules>)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#d4a017] px-3.5 text-xs font-bold text-black hover:brightness-110"><FlaskConical size={14} />{T(TXT.tryRule)}</button>}
                        {ad && <button type="button" aria-pressed={ad.on} onClick={ad.toggle} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${ad.on ? "border-[#d4a017] bg-[#d4a017]/15 text-[#d4a017]" : "border-[#d4a017]/60 text-[#d4a017] hover:bg-[#d4a017]/10"}`}>{ad.on ? <Check size={14} /> : <Flag size={14} />}{T(ad.on ? TXT.adoptedRule : TXT.adoptRule)}</button>}
                      </div>
                    );
                  })()}
                </div>
                {typing !== i && m.basis && <p className="mt-1.5 text-xs leading-relaxed text-muted"><bdi>{T(TXT.basis).replace("{n}", String(m.basis.n)).replace("{a}", m.basis.from ?? "—").replace("{b}", m.basis.to ?? "—")}</bdi></p>}
                {typing !== i && !m.local && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {i === turns.length - 1 && !busy && <>
                      <button type="button" onClick={() => void ask(T(TXT.deeperQ))} className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:text-[#d4a017]"><Layers size={13} />{T(TXT.deeper)}</button>
                      <button type="button" onClick={() => void ask(T(TXT.simplerQ))} className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:text-[#d4a017]"><Lightbulb size={13} />{T(TXT.simpler)}</button>
                    </>}
                    <span className="ms-auto flex gap-0.5">
                      {canSpeak && <button type="button" aria-pressed={speaking === i} title={T(speaking === i ? TXT.listenStop : TXT.listen)} aria-label={T(speaking === i ? TXT.listenStop : TXT.listen)} onClick={() => speak(i, m.content)} className={`grid h-9 w-9 place-items-center rounded-lg ${speaking === i ? "text-[#d4a017]" : "text-muted hover:text-text"}`}>{speaking === i ? <VolumeX size={14} /> : <Volume2 size={14} />}</button>}
                      <button type="button" aria-pressed={m.rating === 1} title={T(TXT.good)} aria-label={T(TXT.good)} onClick={() => { keepTaste(m.content, m.rating === 1 ? null : 1); setTurns((t) => t.map((x, j) => (j === i ? { ...x, rating: x.rating === 1 ? undefined : 1 } : x))); }} className={`grid h-9 w-9 place-items-center rounded-lg ${m.rating === 1 ? "text-[#d4a017]" : "text-muted hover:text-text"}`}><ThumbsUp size={14} /></button>
                      <button type="button" aria-pressed={m.rating === -1} title={T(TXT.bad)} aria-label={T(TXT.bad)} disabled={busy} onClick={() => { keepTaste(m.content, m.rating === -1 ? null : -1); if (m.rating !== -1 && i === turns.length - 1) { void ask(T(TXT.retryQ), i); return; } setTurns((t) => t.map((x, j): ChatTurn => (j === i ? { ...x, rating: x.rating === -1 ? undefined : -1 } : x))); }} className={`grid h-9 w-9 place-items-center rounded-lg ${m.rating === -1 ? "text-[var(--loss)]" : "text-muted hover:text-text"}`}><ThumbsDown size={14} /></button>
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="adv-msg flex items-start gap-3">
              {avatar(persona)}
              <div className="adv-answer flex items-center gap-3 rounded-2xl rounded-ss-md px-4 py-3" role="status">
                <span className="flex gap-1" aria-hidden="true">{[0, 1, 2].map((j) => <span key={j} className="adv-dot h-1.5 w-1.5 rounded-full" style={{ background: "var(--tone)", animationDelay: `${j * 160}ms` }} />)}</span>
                <span className="adv-shimmer text-sm font-medium">{T(retrying ? TXT.retrying : TXT.thinking)}</span>
              </div>
            </div>
          )}
          {follow.length > 0 && (
            <div className="space-y-2 sm:ps-12">
              <p className="text-xs font-semibold text-muted">{T(TXT.next)}</p>
              {follow.map((q, i) => (
                <button key={q} type="button" onClick={() => void ask(q)} className={`tone-${inline ? "gold" : ANS[i % ANS.length]} adv-pop adv-ask flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start`} style={dly(i * 90)}>
                  <CornerDownRight size={15} className="tone-text shrink-0 rtl:-scale-x-100" />
                  <span dir="auto" className="min-w-0 flex-1 text-sm text-text">{shown(q)}</span>
                </button>
              ))}
            </div>
          )}
          {errText && (
            <p className="tone-red flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs text-text" style={{ border: "1px solid color-mix(in srgb, var(--tone) 45%, transparent)", background: "color-mix(in srgb, var(--tone) 9%, transparent)" }}>
              <AlertTriangle size={14} className="tone-text mt-px shrink-0" />{errText}
            </p>
          )}
        </div>

        <div className="border-t px-4 pb-4 pt-3" style={{ borderColor: "color-mix(in srgb, var(--tone) 22%, var(--border))" }}>
          <form className="adv-input flex items-end gap-2 rounded-2xl p-1.5" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
            <textarea ref={area} dir="auto" rows={1} value={draft} maxLength={1000} placeholder={T(TXT.placeholder)} aria-label={T(TXT.placeholder)} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(draft); } }}
              className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-text outline-none placeholder:text-muted" />
            {RecCtor && <button type="button" onClick={hear} aria-pressed={hearing} title={T(hearing ? TXT.micStop : TXT.mic)} aria-label={T(hearing ? TXT.micStop : TXT.mic)}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${hearing ? "animate-pulse bg-[var(--loss)] text-white" : "text-muted hover:text-[#d4a017]"}`}>{hearing ? <MicOff size={17} /> : <Mic size={17} />}</button>}
            <button type="submit" disabled={busy || !draft.trim()} aria-label={T(TXT.send)} className="tone-solid adv-send grid h-11 w-11 shrink-0 place-items-center rounded-xl disabled:opacity-40"><SendHorizontal size={17} className="rtl:-scale-x-100" /></button>
          </form>
          <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted"><Lock size={11} className="mt-0.5 shrink-0" />{T(TXT.privacy)}</p>
        </div>
    </>
  );
  if (inline) return (
    <section ref={sec} aria-label={T(TXT.chat)} className="tone-gold adv-inline flex h-[640px] w-full min-w-0 flex-col lg:h-[calc(100vh-15rem)] lg:min-h-[560px] overflow-hidden rounded-3xl border border-border bg-surface">
      {panel}
    </section>
  );

  // in <body>: the page sits in an animated (transformed) container, which would pin "fixed" to it instead of the screen
  return createPortal(
    <>
      {showFab && <button ref={fab} type="button" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
        aria-label={T(TXT.chat)} aria-expanded={open} title={T(TXT.drag)} dir="ltr" style={pos ? { left: pos.x, top: pos.y } : undefined}
        className={`adv-fab fixed z-40 flex touch-none select-none items-center gap-2 rounded-full py-1.5 pe-1.5 ps-1.5 sm:pe-5 ${pos ? "" : "bottom-5 right-5"} ${walk ? "adv-walk" : ""}`}>
        {hi && <span role="status" className="adv-hi absolute -top-12 right-2 whitespace-nowrap rounded-2xl rounded-ee-sm bg-[#d4a017] px-3 py-1.5 text-sm font-semibold text-black shadow-lg" dir="auto">{T(TXT.hi)}</span>}
        <span className="grid h-14 w-14 place-items-center rounded-full" style={{ background: "radial-gradient(circle at 50% 60%, color-mix(in srgb, var(--c-violet) 30%, transparent), transparent 72%)" }}><Mascot mood={pageMood} className="h-[54px] w-[46px]" /></span>
        <span className="text-sm font-semibold max-sm:hidden" dir="auto">{T(TXT.chat)}</span>
      </button>}
      <div className="adv-scrim fixed inset-0 z-40" data-open={open || undefined} onClick={onClose} aria-hidden="true" />
      {/* the panel slides in from the edge; this frame clips it so the page never scrolls sideways */}
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <aside role="dialog" aria-modal="true" aria-label={T(TXT.chat)} aria-hidden={!open} data-open={open || undefined} className="tone-violet adv-drawer pointer-events-auto absolute inset-y-0 right-0 flex w-full flex-col sm:w-[460px]">
        {panel}
      </aside>
      </div>
    </>,
    document.body,
  );
}
