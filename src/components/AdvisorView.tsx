import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, ChevronDown, ArrowUpDown, Check, Clock3, Coins, Crosshair, Eye, Flag, Flame, Info, MessagesSquare, Route, ScanSearch, ShieldCheck, FlaskConical, Scale, Star, Wrench, X as Drop, UserRound, Pencil, type LucideIcon } from "lucide-react";
import AdvisorChat, { dly, PERSONA, tint } from "./AdvisorChat";
import type { Mood } from "./Mascot";
import PlanCard from "./PlanCard";
import TradeCheck, { type CheckRule } from "./TradeCheck";
import type { Tone } from "./profileUi";
import { inputsFor, presetWhatIf } from "./WhatIfTab";
import { readPsych, psychOf, tradeInfo } from "../lib/advisorPsych";
import { readMoods, saveMood } from "../lib/tradeMood";
import { MISTAKES, readMistakes, toggleMistake } from "../lib/tradeMistakes";
import { MOODS, moodName } from "../lib/dayNotes";
import { ASK_ADVISOR, COACHES, cleanProfile, PROFILE, readProfile, readSteps, takePendingQuestion, type TraderProfile } from "../lib/advisorExtras";
import { advise, behaviourOf, weeksOf, journalContext, MIN_TRADES, progressOf, type Advice, type Plan, type Topic } from "../lib/advisor";
import { curves, NO_RULES, simulate, type Rules, type SimInput } from "../lib/whatif";
import { commonCurrency, fmtMoney, ltrNumbers } from "../lib/money";
import { useConverted } from "../useConverted";
import FxWarning from "./FxWarning";
import { fmtHold } from "../lib/stats";
import type { Account, Lang, Trade } from "../types";
import { useEconEvents } from "../useEconEvents";
import { useSettings } from "../useSettings";
import { dayKey, dayList } from "../lib/dayByDay";
import { classifyZone, type ZoneSettings } from "../lib/newsZones";
import { colon } from "../i18n";

type L = [string, string, string]; // en, ar, fr
const X = (en: string, ar: string, fr: string): L => [en, ar, fr];
const TXT = {
  title: X("Advisor", "المستشار", "Conseiller"),
  sub: X("What your trades say, and what to change first.", "ما تقوله صفقاتك، وما يجب تغييره أولاً.", "Ce que disent vos trades, et quoi changer en premier."),
  all: X("All accounts", "كل الحسابات", "Tous les comptes"),
  nav: X("Advisor sections", "أقسام المستشار", "Sections du conseiller"),
  tradesTile: X("Trades analysed", "صفقات محلَّلة", "Trades analysés"),
  analysed: X("{n} closed trades analysed", "تم تحليل {n} صفقة مغلقة", "{n} trades clôturés analysés"),
  yourPlan: X("Your plan", "خطتك", "Votre plan"),
  planCap: X("would have been added to your history by following these {n} rules together.", "كان سيُضاف إلى سجلك لو اتبعت هذه القواعد الـ{n} معاً.", "auraient été ajoutés à votre historique en suivant ces {n} règles ensemble."),
  planCap1: X("would have been added to your history by following this rule.", "كان سيُضاف إلى سجلك لو اتبعت هذه القاعدة.", "auraient été ajoutés à votre historique en suivant cette règle."),
  actual: X("Your result", "نتيجتك الفعلية", "Votre résultat"),
  withPlan: X("With the plan", "مع الخطة", "Avec le plan"),
  tryPlan: X("Try the plan in What if", "جرّب الخطة في «ماذا لو»", "Essayer le plan dans « Et si ? »"),
  tryOne: X("Try in What if", "جرّبها في «ماذا لو»", "Essayer dans « Et si ? »"),
  clean: X("No clear weakness in these trades. Keep going.", "لا يظهر ضعف واضح في هذه الصفقات. واصل.", "Aucune faiblesse nette dans ces trades. Continuez."),
  fix: X("To fix", "ما يجب إصلاحه", "À corriger"),
  watch: X("To watch", "للمتابعة", "À surveiller"),
  strength: X("What works for you", "ما ينجح معك", "Ce qui marche pour vous"),
  onHistory: X("on your history", "على سجلك", "sur votre historique"),
  strong: X("Strong evidence", "دليل قوي", "Preuve solide"),
  medium: X("Some evidence", "دليل متوسط", "Preuve moyenne"),
  weak: X("Weak evidence", "دليل ضعيف", "Preuve faible"),
  both: X("worked in both halves of your history", "نجحت في نصفي سجلك", "a marché sur les deux moitiés de votre historique"),
  oneHalf: X("worked in one half only", "نجحت في نصف واحد فقط", "n'a marché que sur une moitié"),
  half1: X("1st half", "النصف الأول", "1re moitié"),
  half2: X("2nd half", "النصف الثاني", "2e moitié"),
  askIt: X("Ask about it", "اسأل عنها", "En parler"),
  askQ: X("Explain my advice “{t}”: why it matters for me and how to apply it.", "اشرح لي نصيحة «{t}»: لماذا تهمّني وكيف أطبّقها؟", "Explique mon conseil « {t} » : pourquoi il compte pour moi et comment l'appliquer."),
  adopt: X("Adopt", "تبنّها", "Adopter"),
  adopted: X("Adopted", "متبنّاة", "Adoptée"),
  rules: X("My rules", "قواعدي", "Mes règles"),
  rulesSub: X("The rules you adopted, and how well you kept them since.", "القواعد التي تبنّيتها، ومدى التزامك بها منذ ذلك اليوم.", "Les règles adoptées, et comment vous les avez tenues depuis."),
  since: X("since {d}", "منذ {d}", "depuis le {d}"),
  kept: X("Kept in {k} of {n} trades", "التزمت بها في {k} من أصل {n}", "Tenue sur {k} des {n} trades"),
  noneSince: X("No trade since you adopted it.", "لا صفقات منذ تبنّيتها.", "Aucun trade depuis son adoption."),
  cost: X("Breaking it cost you {v}", "كسرُها كلّفك {v}", "L'enfreindre vous a coûté {v}"),
  saved: X("Breaking it still made you {v}", "كسرُها أربحك {v} هذه المرة", "L'enfreindre vous a quand même rapporté {v}"),
  perfect: X("Kept every time", "التزمت بها في كل مرة", "Tenue à chaque fois"),
  drop: X("Stop following", "توقف عن اتباعها", "Ne plus suivre"),
  caveat: X("Every figure is measured on your own past trades. A rule picked to fit the past usually helps less in the future: trust advice backed by many trades that worked in both halves of your history.", "كل رقم هنا مقاس على صفقاتك السابقة. القاعدة المختارة لتناسب الماضي تفيد عادةً أقل في المستقبل: ثق بالنصائح المدعومة بصفقات كثيرة والتي نجحت في نصفي سجلك.", "Chaque chiffre est mesuré sur vos propres trades passés. Une règle choisie pour coller au passé aide en général moins à l'avenir : fiez-vous aux conseils appuyés par beaucoup de trades et qui ont marché sur les deux moitiés de votre historique."),
  few: X("The advisor needs at least {n} closed trades (you have {m}).", "يحتاج المستشار {n} صفقات مغلقة على الأقل (لديك {m}).", "Le conseiller a besoin d'au moins {n} trades clôturés (vous en avez {m})."),
  exitsHint: X("Exit advice (stop loss, take profit) needs price paths: open Reports › Trade path once.", "نصائح الخروج (وقف الخسارة وجني الربح) تحتاج مسارات الأسعار: افتح «التقارير › مسار الصفقة» مرة واحدة.", "Les conseils de sortie (stop, take profit) demandent les parcours de prix : ouvrez une fois Rapports › Parcours du trade."),
  openPath: X("Open Trade path", "افتح «مسار الصفقة»", "Ouvrir Parcours du trade"),
  // the candle's mood, from your last trading day
  happy: X("Happy: your last trading day ({d}) closed {v}.", "سعيدة: آخر يوم تداول ({d}) أُغلق على {v}.", "Contente : votre dernier jour de trading ({d}) a fini à {v}."),
  sad: X("Sad: your last trading day ({d}) closed {v}.", "حزينة: آخر يوم تداول ({d}) أُغلق على {v}.", "Triste : votre dernier jour de trading ({d}) a fini à {v}."),
  noStop: X("Angry: on {d}, {n} without a stop loss.", "غاضبة: يوم {d}، {n} بلا وقف خسارة.", "En colère : le {d}, {n} sans stop loss."),
  broke: X("Angry: on {d}, you broke your rule “{r}”.", "غاضبة: يوم {d}، كسرت قاعدتك «{r}».", "En colère : le {d}, vous avez enfreint votre règle « {r} »."),
  jealous: X("Jealous: on {d}, your plan would have made {v} more.", "غيورة: يوم {d}، كانت خطتك ستربح {v} أكثر منك.", "Jalouse : le {d}, votre plan aurait gagné {v} de plus."),
  checkBtn: X("Check a trade", "افحص صفقة", "Vérifier un trade"),
  period: X("Period", "الفترة", "Période"),
  pAll: X("All time", "كل الفترة", "Depuis le début"),
  pMonth: X("This month", "هذا الشهر", "Ce mois-ci"),
  pWeek: X("This week", "هذا الأسبوع", "Cette semaine"),
  progress: X("Progress", "التقدّم", "Progrès"),
  thisMonth: X("This month", "هذا الشهر", "Ce mois-ci"),
  lastMonth: X("Last month", "الشهر الماضي", "Le mois dernier"),
  better: X("better", "أحسن", "mieux"),
  worse: X("worse", "أسوأ", "pire"),
  pRow: X("{nT}, {net}, {wr} won", "{nT}، {net}، ربحت {wr}", "{nT}, {net}, {wr} gagnants"),
  showAll: X("Show all ({n})", "شوف الكل ({n})", "Tout voir ({n})"),
  whyAngry: X("I'm angry: {t}", "أنا غاضب: {t}", "Je suis en colère : {t}"),
  whyAngry0: X("I'm calm: no rule to fix here.", "أنا هادئ: لا قاعدة لإصلاحها هنا.", "Je suis calme : aucune règle à corriger ici."),
  whySad: X("I'm sad: {n} losing trades cost you {m}.", "أنا حزين: {n} صفقة خاسرة كلّفتك {m}.", "Je suis triste : {n} trades perdants vous ont coûté {m}."),
  whySad0: X("I'm fine: no losing trade here.", "أنا بخير: لا صفقة خاسرة هنا.", "Ça va : aucun trade perdant ici."),
  whyJealous: X("I'm jealous: the plan would have added {m}.", "أنا أغار: الخطّة كانت ستضيف {m}.", "Je suis jaloux : le plan aurait ajouté {m}."),
  whyJealous0: X("I'm watching: no plan beats you yet.", "أنا أراقب: لا خطّة تتفوّق عليك بعد.", "Je surveille : aucun plan ne vous bat encore."),
  whyHappy: X("I'm happy: {t}", "أنا فرحان: {t}", "Je suis content : {t}"),
  whyHappy0: X("I'm happy you keep a journal. Keep going!", "أنا فرحان لأنك تكتب سجلّك. واصل!", "Je suis content que vous teniez un journal. Continuez !"),
  qWhy: { angry: X("Why are you angry?", "لماذا أنت غاضب؟", "Pourquoi es-tu en colère ?"), sad: X("Why are you sad?", "لماذا أنت حزين؟", "Pourquoi es-tu triste ?"),
    jealous: X("Why are you jealous?", "لماذا تغار؟", "Pourquoi es-tu jaloux ?"), happy: X("Why are you happy?", "لماذا أنت فرحان؟", "Pourquoi es-tu content ?") } as Record<Mood, L>,
  showWeak: X("Show weak ({n})", "أظهر الضعيفة ({n})", "Voir les faibles ({n})"),
  hideWeak: X("Hide weak", "أخفِ الضعيفة", "Masquer les faibles"),
  onlyWeak: X("Only weak evidence here: tap “Show weak” to see it.", "هنا أدلة ضعيفة فقط: اضغط «أظهر الضعيفة» لرؤيتها.", "Seulement des preuves faibles ici : touchez « Voir les faibles »."),
  sqAfterLoss: X("Why do I lose right after a loss? ({v} on {n} trades)", "لماذا أخسر مباشرة بعد خسارة؟ ({v} على {n} صفقة)", "Pourquoi je perds juste après une perte ? ({v} sur {n} trades)"),
  sqSizeUp: X("Why do I size up after a loss? ({v} on {n} trades)", "لماذا أكبّر الحجم بعد خسارة؟ ({v} على {n} صفقة)", "Pourquoi j'augmente la taille après une perte ? ({v} sur {n} trades)"),
  sqTwo: X("What should I do after two losses in a row? ({v})", "ماذا أفعل بعد خسارتين متتاليتين؟ ({v})", "Que faire après deux pertes d'affilée ? ({v})"),
  sqNoStop: X("What do my trades without a stop cost me? ({v} on {n} trades)", "كم تكلّفني صفقاتي بلا وقف خسارة؟ ({v} على {n} صفقة)", "Combien me coûtent mes trades sans stop ? ({v} sur {n} trades)"),
  sqOver: X("Am I overtrading? (days with 4+ trades: {v})", "هل أتداول أكثر من اللازم؟ (أيام فيها 4 صفقات أو أكثر: {v})", "Est-ce que je surtrade ? (jours à 4+ trades : {v})"),
  sqLater: X("Should I stop after my first trade of the day? (later trades: {v})", "هل أتوقف بعد أول صفقة في اليوم؟ (الصفقات بعدها: {v})", "Dois-je m'arrêter après le premier trade du jour ? (les suivants : {v})"),
  sqBadDay: X("How do I trade the day after a losing day? ({v})", "كيف أتداول في اليوم الذي يلي يوماً خاسراً؟ ({v})", "Comment trader le lendemain d'un jour perdant ? ({v})"),
  sqHold: X("Do I hold my losers too long? ({l} min against {w} min)", "هل أُبقي صفقاتي الخاسرة مفتوحة طويلاً؟ ({l} دقيقة مقابل {w})", "Est-ce que je garde mes pertes trop longtemps ? ({l} min contre {w} min)"),
  sqFix: X("Explain “{t}”: why would it add {v}?", "اشرح «{t}»: لماذا سيضيف {v}؟", "Explique « {t} » : pourquoi ajouterait-elle {v} ?"),
  qkWeek: X("Last week's review", "مراجعة الأسبوع الماضي", "Bilan de la semaine passée"),
  qkWeekQ: X("Write my review of last week (Monday to Sunday): my result against an average week, what got better, what got worse, the rules I kept or broke, and one goal for this week.", "اكتب مراجعتي للأسبوع الماضي (من الاثنين إلى الأحد): نتيجتي مقارنة بأسبوع عادي، ما تحسّن، ما ساء، القواعد التي احترمتها أو كسرتها، وهدفاً واحداً لهذا الأسبوع.", "Fais le bilan de ma semaine passée (lundi à dimanche) : mon résultat face à une semaine moyenne, ce qui s'est amélioré, ce qui s'est dégradé, les règles tenues ou enfreintes, et un objectif pour cette semaine."),
  qkDay: X("Last trading day", "آخر يوم تداول", "Dernier jour de trading"),
  qkDayQ: X("Review my last trading day, {d}: {n} trades, {v}. What did I do well and badly, trade by trade?", "راجع آخر يوم تداول لي، {d}: {n} صفقات، {v}. ما الذي فعلته جيداً وما الذي أسأت فيه، صفقة صفقة؟", "Analyse mon dernier jour de trading, {d} : {n} trades, {v}. Qu'ai-je bien et mal fait, trade par trade ?"),
  qkTrade: X("My last trade", "آخر صفقة", "Mon dernier trade"),
  qkTradeQ: X("Review my last trade: {d}, {s} {side}, {v}. Was it a good trade whatever the result, and what should I repeat or change?", "راجع آخر صفقة لي: {d}، {s} {side}، {v}. هل كانت صفقة جيدة بغض النظر عن النتيجة، وماذا أكرّر أو أغيّر؟", "Analyse mon dernier trade : {d}, {s} {side}, {v}. Était-ce un bon trade quel que soit le résultat, et que dois-je répéter ou changer ?"),
  tourTitle: X("A quick tour", "جولة سريعة", "Petite visite"),
  tourNext: X("Next", "التالي", "Suivant"), tourDone: X("Got it", "فهمت", "Compris"), tourSkip: X("Skip", "تخطَّ", "Passer"),
  sideAdvice: X("Advice", "النصائح", "Conseils"),
  sideMe: X("Me", "أنا", "Moi"),
  logTitle: X("Log your last trade", "سجّل آخر صفقة لك", "Notez votre dernier trade"),
  logHint: X("How you felt and what went wrong: the advisor learns from it.", "كيف كنت تشعر وما الذي حدث: المستشار يتعلّم منه.", "Votre humeur et ce qui a cloché : le conseiller en apprend."),
  logBefore: X("Before the trade I felt", "قبل الصفقة كنت", "Avant le trade, j'étais"),
  logMistakes: X("Mistakes (if any)", "الأخطاء (إن وُجدت)", "Erreurs (s'il y en a)"),
  logDone: X("Done", "تم", "Terminé"),
  logSkip: X("Skip", "تخطَّ", "Passer"),
  pf: X("My trader profile", "ملفّي كمتداول", "Mon profil de trader"),
  pfHint: X("Tell the advisor how you trade: its advice fits you better.", "عرّف المستشار بطريقة تداولك: تصبح نصائحه على مقاسك.", "Dites au conseiller comment vous tradez : ses conseils vous iront mieux."),
  pfEdit: X("Edit", "تعديل", "Modifier"), pfDone: X("Done", "تم", "OK"),
  pfStyle: X("Style", "الأسلوب", "Style"), pfMarkets: X("Markets", "الأسواق", "Marchés"), pfRisk: X("Risk per trade (%)", "المخاطرة في الصفقة (%)", "Risque par trade (%)"),
  pfCoaches: X("Coaches I follow", "الكوتشات الذين أتابعهم", "Les coachs que je suis"),
  pfGoal: X("Monthly goal", "هدف الشهر", "Objectif du mois"), pfMax: X("Max trades a day", "أقصى عدد صفقات في اليوم", "Trades max par jour"), pfImprove: X("What I want to improve", "ما أريد تحسينه", "Ce que je veux améliorer"),
  styles: { scalping: X("Scalping", "سكالبينغ", "Scalping"), day: X("Day trading", "تداول يومي", "Day trading"), swing: X("Swing", "سوينغ", "Swing"), position: X("Position", "طويل المدى", "Position") } as Record<NonNullable<TraderProfile["style"]>, L>,
  wMaxKept: X("Max {m} trades a day: kept {k} / {n} days", "أقصى {m} صفقات في اليوم: احترمتها {k} / {n} أيام", "Max {m} trades par jour : tenu {k} / {n} jours"),
  wGoal: X("Monthly goal", "هدف الشهر", "Objectif du mois"),
  week: X("This week", "هذا الأسبوع", "Cette semaine"),
  wTrades: X("Trades", "الصفقات", "Trades"),
  wNet: X("Result", "النتيجة", "Résultat"),
  wWon: X("Won", "الرابحة", "Gagnants"),
  wPrevWeek: X("Last week", "الأسبوع الماضي", "Semaine dernière"),
  wKept: X("Rules kept", "القواعد المحترمة", "Règles tenues"),
  wStreak: X("{n} trading days in a row with your rules kept", "{n} أيام تداول متتالية احترمت فيها قواعدك", "{n} jours de trading d'affilée avec vos règles tenues"),
  wNoRules: X("Adopt a rule to follow it here.", "تبنَّ قاعدة لتتابعها هنا.", "Adoptez une règle pour la suivre ici."),
  wNone: X("No trade this week yet.", "لا صفقة هذا الأسبوع بعد.", "Aucun trade cette semaine."),
  showLess: X("Show less", "أقل", "Moins"),
  ofBal: X("{p} of your starting balance", "{p} من رأس مالك الأول", "{p} de votre capital de départ"),
  fewPeriod: X("Pick a longer period, or wait for more trades.", "اختر فترة أطول، أو انتظر صفقات أكثر.", "Choisissez une période plus longue, ou attendez plus de trades."),
};
/** Title, finding, advice per advice id. */
const COPY: Record<string, [L, L, L]> = {
  streak: [X("Stop after {nL}", "توقّف بعد {nL}", "Arrêtez après {nL}"), X("After {nL} the same day, your next trades averaged {avg} ({kT}).", "بعد {nL} في اليوم نفسه، كان متوسط الصفقات التالية {avg} ({kT}).", "Après {nL} dans la journée, les trades suivants ont fait en moyenne {avg} ({kT})."), X("End the day after {nL}.", "أنهِ يومك بعد {nL}.", "Arrêtez la journée après {nL}.")],
  maxDay: [X("At most {nT} a day", "{nT} كحد أقصى في اليوم", "Au plus {nT} par jour"), X("Trades after {firstN} of the day averaged {avg} ({kT}).", "الصفقات بعد {firstN} في اليوم كان متوسطها {avg} ({kT}).", "Les trades après {firstN} de la journée ont fait en moyenne {avg} ({kT})."), X("Stop after {nT} a day.", "توقّف بعد {nT} في اليوم.", "Arrêtez après {nT} par jour.")],
  dayLoss: [X("Daily loss limit: {v}", "حد الخسارة اليومي: {v}", "Perte maximale par jour : {v}"), X("Once a day was down {v}, the trades that followed averaged {avg} ({kT}).", "حين كان اليوم خاسراً {v}، كان متوسط الصفقات التالية {avg} ({kT}).", "Une fois la journée à {v} de perte, les trades suivants ont fait en moyenne {avg} ({kT})."), X("Stop for the day once you are down {v}.", "توقّف لبقية اليوم عندما تخسر {v}.", "Arrêtez la journée dès {v} de perte.")],
  dayGain: [X("Lock in a good day at {v}", "احفظ يومك الرابح عند {v}", "Sécurisez une bonne journée à {v}"), X("After a day reached {v} of profit, the trades that followed averaged {avg} ({kT}).", "بعد أن بلغ ربح اليوم {v}، كان متوسط الصفقات التالية {avg} ({kT}).", "Après {v} de gain dans la journée, les trades suivants ont fait en moyenne {avg} ({kT})."), X("Stop for the day once you are up {v}.", "توقّف لبقية اليوم عندما تربح {v}.", "Arrêtez la journée dès {v} de gain.")],
  weekday: [X("Skip {day}", "تجنّب يوم {day}", "Évitez le {day}"), X("On {day}: {nT}, {net}, {wr} won.", "يوم {day}: {nT}، {net}، ربحت {wr} منها.", "Le {day} : {nT}, {net}, {wr} gagnants."), X("Don't trade on {day}, or trade it smaller.", "لا تتداول يوم {day}، أو تداول بحجم أصغر.", "Ne tradez pas le {day}, ou en plus petit.")],
  hours: [X("Avoid {range}", "تجنّب {range}", "Évitez {range}"), X("Entries from {a} to {b}: {nT}, {net}, {wr} won.", "الدخول من {a} إلى {b}: {nT}، {net}، ربحت {wr} منها.", "Entrées de {a} à {b} : {nT}, {net}, {wr} gagnants."), X("Don't open trades from {a} to {b} (your broker's clock).", "لا تفتح صفقات من {a} إلى {b} (بتوقيت الوسيط).", "N'ouvrez pas de trades de {a} à {b} (heure du courtier).")],
  symbol: [X("Leave {s} aside", "اترك {s} جانباً", "Mettez {s} de côté"), X("{s}: {nT}, {net}, {wr} won.", "{s}: {nT}، {net}، ربحت {wr} منها.", "{s} : {nT}, {net}, {wr} gagnants."), X("Stop trading {s} until you find what works on it.", "توقّف عن تداول {s} حتى تجد ما ينجح معه.", "Arrêtez {s} jusqu'à trouver ce qui marche dessus.")],
  side: [X("Focus on {other}", "ركّز على {other}", "Concentrez-vous sur les {other}"), X("Your {side}: {nT}, {net}, {wr} won.", "صفقات {side}: {nT}، {net}، ربحت {wr} منها.", "Vos {side} : {nT}, {net}, {wr} gagnants."), X("Take only {other} until your {side} improve.", "اكتفِ بصفقات {other} حتى تتحسّن صفقات {side}.", "Ne prenez que des {other} tant que vos {side} ne s'améliorent pas.")],
  stop: [X("Stop loss at {v}", "وقف خسارة عند {v}", "Stop loss à {v}"), X("{kT} went {v} or more against you before you closed them.", "{kT} تحرّكت ضدك {v} أو أكثر قبل أن تغلقها.", "{kT} sont allés à {v} ou plus contre vous avant clôture."), X("Place a stop at {v} on every trade.", "ضع وقف خسارة عند {v} في كل صفقة.", "Placez un stop à {v} sur chaque trade.")],
  target: [X("Take profit at {v}", "جني الربح عند {v}", "Take profit à {v}"), X("{kT} reached {v} of profit; taking it there beats your exits.", "{kT} بلغت ربح {v}، وكان الخروج عنده أفضل من خروجك.", "{kT} ont atteint {v} de gain ; sortir là fait mieux que vos sorties."), X("Take profit at {v}.", "اجنِ الربح عند {v}.", "Prenez vos gains à {v}.")],
  revenge: [X("Keep your size after a loss", "حافظ على حجمك بعد الخسارة", "Gardez votre taille après une perte"), X("After a loss you traded {x} your usual size: {nT}, {net}.", "بعد الخسارة تداولت بـ{x} حجمك المعتاد: {nT}، {net}.", "Après une perte, vous avez tradé {x} votre taille habituelle : {nT}, {net}."), X("Use your normal size on the trade after a loss.", "استخدم حجمك المعتاد في الصفقة التي تلي الخسارة.", "Gardez votre taille normale sur le trade qui suit une perte.")],
  rush: [X("Pause after a loss", "خذ استراحة بعد الخسارة", "Faites une pause après une perte"), X("Trades opened within {m} minutes of a loss: {nT}, {net}, {wr} won.", "صفقات فُتحت خلال {m} دقائق من خسارة: {nT}، {net}، ربحت {wr} منها.", "Trades ouverts moins de {m} minutes après une perte : {nT}, {net}, {wr} gagnants."), X("Wait at least 15 minutes after a losing trade.", "انتظر 15 دقيقة على الأقل بعد كل صفقة خاسرة.", "Attendez au moins 15 minutes après un trade perdant.")],
  holdLosers: [X("You hold losers longer", "تحتفظ بالصفقات الخاسرة أطول", "Vous gardez les pertes plus longtemps"), X("Losing trades last {ll} on average, winners {lw}: {x} longer.", "تدوم الصفقة الخاسرة {ll} في المتوسط والرابحة {lw}، أي أطول بـ{x}.", "Les pertes durent {ll} en moyenne, les gains {lw} : {x} plus long."), X("Decide your exit before you enter, and close when it is hit.", "حدّد خروجك قبل الدخول، وأغلق عند بلوغه.", "Décidez votre sortie avant d'entrer, et respectez-la.")],
  noStop: [X("Trades without a stop loss", "صفقات بلا وقف خسارة", "Trades sans stop loss"), X("{p} of your trades have no stop loss. Their average loss is {a}{vs}.", "{p} من صفقاتك بلا وقف خسارة، ومتوسط خسارتها {a}{vs}.", "{p} de vos trades n'ont pas de stop : perte moyenne {a}{vs}."), X("Set a stop loss on every trade before you enter.", "ضع وقف خسارة لكل صفقة قبل الدخول.", "Placez un stop loss sur chaque trade avant d'entrer.")],
  bestSymbol: [X("{s} is your best market", "{s} أفضل سوق لك", "{s} est votre meilleur marché"), X("{nT}, {net}, {wr} won.", "{nT}، {net}، ربحت {wr} منها.", "{nT}, {net}, {wr} gagnants."), X("Keep it as your main market.", "اجعله سوقك الأساسي.", "Gardez-le comme marché principal.")],
  bestDay: [X("{day} works for you", "يوم {day} يناسبك", "Le {day} vous réussit"), X("{nT}, {net}, {wr} won.", "{nT}، {net}، ربحت {wr} منها.", "{nT}, {net}, {wr} gagnants."), X("Be fully prepared for {day}.", "كن مستعداً تماماً ليوم {day}.", "Soyez prêt pour le {day}.")],
  bestHours: [X("Your best hours: {range}", "أفضل ساعاتك: {range}", "Vos meilleures heures : {range}"), X("{nT}, {net}, {wr} won.", "{nT}، {net}، ربحت {wr} منها.", "{nT}, {net}, {wr} gagnants."), X("Plan your main trades in this window.", "خطّط لصفقاتك الأساسية في هذه الفترة.", "Placez vos trades principaux sur ce créneau.")],
  news: [X("Stay out around big releases", "ابتعد عن الأخبار الكبيرة", "Restez à l'écart des grosses annonces"), X("Trades entered just before or at a high-impact release, or held through it: {nT}, {net}, {wr} won{calm}.", "صفقات دخلتها قبل خبر قوي بقليل أو وقت صدوره، أو بقيت مفتوحة خلاله: {nT}، {net}، ربحت {wr} منها{calm}.", "Trades ouverts juste avant ou pendant une annonce forte, ou gardés pendant : {nT}, {net}, {wr} gagnants{calm}."), X("Check the calendar before you enter: no new trade from {w} before a high-impact release to 15 minutes after it, and close or protect open trades before it.", "راجع التقويم قبل الدخول: لا صفقة جديدة من {w} قبل الخبر القوي حتى 15 دقيقة بعده، وأغلق أو احمِ الصفقات المفتوحة قبله.", "Regardez le calendrier avant d'entrer : pas de nouveau trade de {w} avant une annonce forte à 15 minutes après, et fermez ou protégez les trades ouverts avant.")],
  bigRisk: [X("Risk per trade too high", "مخاطرة كبيرة في الصفقة", "Risque par trade trop élevé"), X("{kT} of {nT} with a stop risked more than {lim} of the balance (usual {med}, up to {mx}). Together they made {net}.", "{kT} من {nT} بوقف خسارة خاطرت بأكثر من {lim} من الرصيد (المعتاد {med}، وحتى {mx}). مجموعها {net}.", "{kT} sur {nT} avec stop ont risqué plus de {lim} du solde (habituel {med}, jusqu'à {mx}). Ensemble : {net}."), X("Size each trade so the stop costs at most {lim} of the balance.", "اختر حجم كل صفقة بحيث لا يكلّف الوقف أكثر من {lim} من الرصيد.", "Dimensionnez chaque trade pour que le stop coûte au plus {lim} du solde.")],
  riskSwing: [X("Your risk swings a lot", "مخاطرتك تتقلّب كثيراً", "Votre risque varie beaucoup"), X("Most trades risk between {lo} and {hi} of the balance: {x} apart.", "أغلب الصفقات تخاطر بين {lo} و{hi} من الرصيد: فرق {x}.", "La plupart des trades risquent entre {lo} et {hi} du solde : {x} d'écart.")
    , X("Pick one risk per trade (for example 1%) and size every trade to it.", "اختر مخاطرة واحدة لكل صفقة (مثلاً 1%) واحسب حجم كل صفقة عليها.", "Choisissez un risque par trade (par exemple 1 %) et dimensionnez chaque trade dessus.")],
  mainSymbol: [X("{s} is your main market", "{s} سوقك الأساسي", "{s} est votre marché principal"), X("{s} is {p} of your trades: {nT}, {net}, {wr} won.", "{s} يمثّل {p} من صفقاتك: {nT}، {net}، ربحت {wr} منها.", "{s} fait {p} de vos trades : {nT}, {net}, {wr} gagnants."), X("Don't drop it: your entries on it from {a} to {b} made {bnet} ({bnT}). Trade it mainly there.", "لا تتركه: صفقاتك عليه من {a} إلى {b} ربحت {bnet} ({bnT}). تداوله أساساً في هذه الفترة.", "Ne l'abandonnez pas : vos entrées de {a} à {b} ont fait {bnet} ({bnT}). Tradez-le surtout là.")],
  mainSymbol0: [X("{s} is your main market", "{s} سوقك الأساسي", "{s} est votre marché principal"), X("{s} is {p} of your trades: {nT}, {net}, {wr} won.", "{s} يمثّل {p} من صفقاتك: {nT}، {net}، ربحت {wr} منها.", "{s} fait {p} de vos trades : {nT}, {net}, {wr} gagnants."), X("Don't drop it: find what works on it (hours, direction, exits) before trading it the same way again.", "لا تتركه: ابحث عمّا ينجح فيه (الساعات، الاتجاه، الخروج) قبل أن تتداوله بالطريقة نفسها.", "Ne l'abandonnez pas : cherchez ce qui marche dessus (heures, sens, sorties) avant de le trader pareil.")],
  bestSide: [X("Your {side} work", "صفقات {side} تنجح معك", "Vos {side} marchent"), X("{nT}, {net}, {wr} won.", "{nT}، {net}، ربحت {wr} منها.", "{nT}, {net}, {wr} gagnants."), X("Look for {side} setups first.", "ابحث عن فرص {side} أولاً.", "Cherchez d'abord des {side}.")],
};
const CALM = X(" (away from releases: {c} won)", " (بعيداً عن الأخبار: ربحت {c})", " (hors annonces : {c} gagnants)");
const WIN = X("{m} minutes", "{m} دقيقة", "{m} minutes");
const VS = X(", against {b} with a stop", " مقابل {b} مع الوقف", ", contre {b} avec stop");
const SIDE: Record<string, L> = { long: X("longs", "الشراء", "achats"), short: X("shorts", "البيع", "ventes") };
const ICON: Record<Topic, LucideIcon> = { discipline: ShieldCheck, timing: Clock3, symbols: Coins, direction: ArrowUpDown, exits: Crosshair, behaviour: Flame, risk: AlertTriangle };
/** One colour per kind of advice: its section, its cards, its tile in the bar and the plan's chips. */
const KIND: Record<Advice["kind"], { tone: Tone; icon: LucideIcon; title: L; id: string }> = {
  fix: { tone: "sky", icon: Wrench, title: TXT.fix, id: "adv-fix" },
  watch: { tone: "amber", icon: Eye, title: TXT.watch, id: "adv-watch" },
  strength: { tone: "emerald", icon: Star, title: TXT.strength, id: "adv-works" },
};

// ---- rules the trader adopted, kept (and synced) in "mizan-advisor-rules" ----
type Adopted = { id: string; topic: Topic; rules: Partial<Rules>; data: Advice["data"]; at: string }; // at: YYYY-MM-DD
const RULES = "mizan-advisor-rules";
const keyOf = (x: { id: string; rules: Partial<Rules> | null }) => `${x.id}|${JSON.stringify(x.rules)}`;
const readAdopted = (): Adopted[] => { try { const v = JSON.parse(localStorage.getItem(RULES) ?? "null"); return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && x.rules && typeof x.at === "string") : []; } catch { return []; } };
const dayOf = (t: Trade) => (t.exitTime ?? t.entryTime ?? "").slice(0, 10);
/** How a rule was kept since it was adopted: trades it would have skipped or closed differently count as broken. */
function keptSince(inputs: SimInput[], r: Adopted) {
  const since = inputs.filter((x) => (x.trade.entryTime ?? x.trade.exitTime ?? "").slice(0, 10) >= r.at);
  const s = simulate(since, { ...NO_RULES, ...r.rules });
  const broke = s.rows.filter((x) => x.skip || x.exit).length;
  return { n: s.rows.length, kept: s.rows.length - broke, cost: s.sim.net - s.actual.net };
}

const TOUR: { title: L; text: L }[] = [
  { title: X("Your plan", "خطّتك", "Votre plan"), text: X("The rules that would have changed your results most, the money they add, and how sure that is. Try them in What if.", "القواعد التي كانت ستغيّر نتائجك أكثر، وكم تضيف من المال، ومدى الثقة في ذلك. جرّبها في «ماذا لو».", "Les règles qui auraient le plus changé vos résultats, ce qu'elles ajoutent, et à quel point c'est sûr. Essayez-les dans « Et si ? ».") },
  { title: X("Your advisor", "مستشارك", "Votre conseiller"), text: X("Ask anything about your trading, or pick one of the four candles: each looks at you from its own side. It answers with your own numbers.", "اسأل أي شيء عن تداولك، أو اختر إحدى الشموع الأربع: كل واحدة تنظر إليك من زاويتها. يجيب بأرقامك أنت.", "Demandez ce que vous voulez sur votre trading, ou choisissez une des quatre bougies : chacune vous regarde sous son angle. Il répond avec vos chiffres.") },
  { title: X("Advice and you", "النصائح وأنت", "Conseils et vous"), text: X("What to fix, what to watch and what works; in Me, log how your last trade went and set your profile and goals.", "ما يجب إصلاحه وما يجب مراقبته وما ينجح؛ وفي «أنا» سجّل كيف كانت آخر صفقة وحدّد ملفك وأهدافك.", "Ce qu'il faut corriger, surveiller et ce qui marche ; dans « Moi », notez votre dernier trade et réglez profil et objectifs.") },
];

/** Trading days in a row, newest first, on which every rule adopted by then was kept (0 without adopted rules). */
function keptStreak(inputs: SimInput[], adopted: Adopted[]) {
  if (!adopted.length) return 0;
  const byDay = new Map<string, SimInput[]>();
  for (const x of inputs) { const d = dayOf(x.trade); byDay.set(d, [...(byDay.get(d) ?? []), x]); }
  let n = 0;
  for (const d of [...byDay.keys()].sort().reverse()) {
    const rules = adopted.filter((r) => r.at <= d);
    if (!rules.length) break;
    if (rules.some((r) => simulate(byDay.get(d) as SimInput[], { ...NO_RULES, ...r.rules }).rows.some((x) => x.skip || x.exit))) break;
    n++;
  }
  return n;
}

type MoodWhy = { mood: Mood; why: "none" | "day" | "noStop" | "broke" | "plan"; day?: string; v?: number; n?: number; rule?: Adopted };
/** The candle's mood from the last trading day: a trade without a stop or a broken adopted rule makes it angry, a
 *  losing day sad, a winning day the plan would have beaten jealous, any other winning day happy. */
function moodOf(inputs: SimInput[], plan: Plan["plan"], adopted: Adopted[]): MoodWhy {
  if (!inputs.length) return { mood: "happy", why: "none" };
  const day = inputs.map((x) => dayOf(x.trade)).sort().pop() as string;
  const today = inputs.filter((x) => dayOf(x.trade) === day);
  const net = today.reduce((s, x) => s + (x.trade.pnl as number), 0);
  const bare = today.filter((x) => !(x.trade.sl != null && x.trade.sl > 0)).length;
  if (bare) return { mood: "angry", why: "noStop", day, n: bare };
  for (const r of adopted) {
    if (day < r.at) continue;
    if (simulate(today, { ...NO_RULES, ...r.rules }).rows.some((x) => x.skip || x.exit)) return { mood: "angry", why: "broke", day, rule: r };
  }
  if (net < 0) return { mood: "sad", why: "day", day, v: net };
  if (plan) {
    const s = simulate(today, { ...NO_RULES, ...plan.rules }), gain = s.sim.net - s.actual.net;
    if (gain > 0.5) return { mood: "jealous", why: "plan", day, v: gain };
  }
  return { mood: "happy", why: "day", day, v: net };
}

/** Elements with .adv-reveal rise in the first time they scroll into view. */
function useReveal(dep: unknown) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = [...(root.current?.querySelectorAll<HTMLElement>(".adv-reveal:not([data-in])") ?? [])];
    if (!els.length) return;
    if (typeof IntersectionObserver === "undefined") { els.forEach((e) => { e.dataset.in = ""; }); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = ""; io.unobserve(e.target); } }), { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [dep]);
  return root;
}

export default function AdvisorView({ lang, accounts, trades, onWhatIf, onOpenPath }: { lang: Lang; accounts: Account[]; trades: Trade[]; onWhatIf: (acc: string | null) => void; onOpenPath: () => void }) {
  const k = lang === "en" ? 0 : lang === "ar" ? 1 : 2, T = (x: L) => x[k];
  const [acc, setAcc] = useState("all");
  const [adopted, setAdopted] = useState<Adopted[]>(readAdopted);
  const [request, setRequest] = useState<{ q: string; n: number } | null>(null);
  const [profile, setProfile] = useState<TraderProfile>(readProfile);
  // a question asked from another page (a trade's replay): asked as soon as the page is open
  useEffect(() => {
    const take = () => { const q = takePendingQuestion(); if (q) { setPersona(null); setRequest((r) => ({ q, n: (r?.n ?? 0) + 1 })); } };
    take();
    window.addEventListener(ASK_ADVISOR, take);
    return () => window.removeEventListener(ASK_ADVISOR, take);
  }, []);
  const [editPf, setEditPf] = useState(false);
  const setPf = (p: TraderProfile) => { const c = cleanProfile(p); setProfile(c); try { localStorage.setItem(PROFILE, JSON.stringify(c)); } catch { /* storage full or blocked */ } };
  const [more, setMore] = useState<string[]>([]);
  // a three-step tour on the first visit: the plan, the chat, the advice (never again once done or skipped)
  const [tour, setTour] = useState<number | null>(() => { try { return localStorage.getItem("mizan-adv-tour") ? null : 0; } catch { return null; } });
  const endTour = () => { setTour(null); try { localStorage.setItem("mizan-adv-tour", "1"); } catch { /* blocked */ } };
  const ring = (i: number) => (tour === i ? "ring-2 ring-[#d4a017] ring-offset-4 ring-offset-[var(--bg)] transition-shadow" : "");
  const [side, setSide] = useState<"advice" | "me">("advice"); // the right column: the advice, or the trader (profile, log, this week, rules)
  const [logTick, setLogTick] = useState(0); // redraws the log card after a mood or a mistake is saved
  const [logKey, setLogKey] = useState<string | null>(null); // the trade being logged (stays until Done or Skip) // the advice lists shown in full (else the first three)
  const [openRow, setOpenRow] = useState<string | null>(null); // the one piece of advice shown in full
  const [weak, setWeak] = useState(false); // weak evidence shown too
  const [checking, setChecking] = useState(false); // "Should I take this trade?" panel
  const [persona, setPersona] = useState<Mood | null>(null); // which candle answers in the chat
  const fx = useConverted(acc === "all", accounts, trades);
  const list = useMemo(() => (acc === "all" ? fx.trades : fx.trades.filter((t) => t.accountId === acc)), [fx.trades, acc]);
  // the advice can look at all the history, this month or this week (by the day the trade closed)
  const [period, setPeriodState] = useState<"all" | "month" | "week">(() => { try { const v = localStorage.getItem("mizan-adv-period"); return v === "month" || v === "week" ? v : "all"; } catch { return "all"; } });
  const setPeriod = (v: "all" | "month" | "week") => { setPeriodState(v); try { localStorage.setItem("mizan-adv-period", v); } catch { /* blocked */ } };
  const inPeriod = useMemo(() => {
    if (period === "all") return list;
    const now = new Date(), d = new Date(now.getFullYear(), now.getMonth(), period === "month" ? 1 : now.getDate() - ((now.getDay() + 6) % 7));
    const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return list.filter((t) => (t.exitTime ?? t.entryTime ?? "").slice(0, 10) >= from);
  }, [list, period]);
  const currency = commonCurrency(acc === "all" ? fx.accounts : fx.accounts.filter((a) => a.id === acc));
  // where each trade sat against the economic calendar (same zones and settings as Reports and Day by day)
  const settings = useSettings();
  const days = useMemo(() => dayList(inPeriod), [inPeriod]);
  const { allEventsByDay } = useEconEvents(days.length ? days[days.length - 1].day : null, days.length ? days[0].day : null);
  const zoneSettings: ZoneSettings = useMemo(() => ({ windowMin: settings.newsWindowMin, countMedium: settings.newsCountMedium, keyEventsOnly: settings.keyEventsOnly }), [settings.newsWindowMin, settings.newsCountMedium, settings.keyEventsOnly]);
  const newsZone = useMemo(() => (allEventsByDay.size
    ? (t: Trade) => classifyZone(t.symbol, t.entryTime, t.exitTime, allEventsByDay.get(dayKey(t))?.events ?? [], zoneSettings).zone
    : undefined), [allEventsByDay, zoneSettings]);
  const inputs = useMemo(() => inputsFor(inPeriod, trades, newsZone), [inPeriod, trades, newsZone]);
  // each account's starting balance, for the risk per trade
  const startOf = useMemo(() => { const m = new Map(fx.accounts.map((a) => [a.id, a.startBalance || 0])); return (id: string) => m.get(id) || null; }, [fx.accounts]);
  const res: Plan = useMemo(() => advise(inputs, true, newsZone, startOf), [inputs, newsZone, startOf]);
  const today = (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; })();
  const actual = useMemo(() => inputs.reduce((s, x) => s + (x.trade.pnl as number), 0), [inputs]);
  const losing = useMemo(() => inputs.filter((x) => (x.trade.pnl as number) < 0).length, [inputs]);
  // both running totals for the plan card: yours, and with the plan's rules (or yours alone when there is no plan)
  const curve = useMemo(() => {
    if (res.plan) { const c = curves(simulate(inputs, { ...NO_RULES, ...res.plan.rules })); return { a: c.a, b: c.b }; }
    const order = [...inputs].sort((x, y) => (x.trade.exitTime ?? "").localeCompare(y.trade.exitTime ?? "") || x.trade.no - y.trade.no);
    let run = 0;
    return { a: [0, ...order.map((x) => (run += x.trade.pnl as number))], b: null };
  }, [inputs, res]);
  const mood = useMemo(() => moodOf(inputs, res.plan, adopted), [inputs, res, adopted]);
  const streakKept = useMemo(() => keptStreak(inputs, adopted), [inputs, adopted]);
  const root = useReveal(res);
  useEffect(() => { try { localStorage.setItem(RULES, JSON.stringify(adopted)); } catch { /* storage full or blocked */ } }, [adopted]);

  const loc = lang === "ar" ? "ar-u-nu-latn" : lang;
  const money = (v: number, sign = false) => fmtMoney(v, { sign, currency });
  // amounts also as a share of the starting balance of the accounts in view (a $ figure alone says little)
  const startBal = (acc === "all" ? fx.accounts : fx.accounts.filter((a) => a.id === acc)).reduce((n, a) => n + (a.startBalance || 0), 0);
  const pctOf = (v: number) => { if (!(startBal > 0)) return null; const p = (v / startBal) * 100; return Math.abs(p) < 0.1 ? null : `${p > 0 ? "+" : ""}${p.toFixed(Math.abs(p) < 10 ? 1 : 0)}%`; };
  const dateOf = (d: string) => new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const wd = (d: number) => new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + d)));
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const nTrades = (n: number) => (k === 1 ? (n === 1 ? "صفقة واحدة" : n === 2 ? "صفقتان" : n <= 10 ? `${n} صفقات` : `${n} صفقة`) : `${n} ${n === 1 ? "trade" : "trades"}`);
  const nLosses = (n: number) => (k === 1 ? (n === 1 ? "خسارة واحدة" : n === 2 ? "خسارتين متتاليتين" : n <= 10 ? `${n} خسائر متتالية` : `${n} خسارة متتالية`) : k === 2 ? `${n} pertes d'affilée` : `${n} losses in a row`);
  const iso = (s: string) => `⁦${s}⁩`; // a value kept left to right inside Arabic text
  const firstN = (n: number) => (k === 1 ? (n === 1 ? "الصفقة الأولى" : n === 2 ? "أول صفقتين" : n <= 10 ? `أول ${n} صفقات` : `أول ${n} صفقة`) : k === 2 ? (n === 1 ? "votre premier trade" : `vos ${n} premiers trades`) : n === 1 ? "your first trade" : `your first ${n} trades`);
  const fill = (x: string, a: Pick<Advice, "id" | "data">) => {
    const d = a.data, lv = (v: number) => (d.unit === "R" ? `${v}R` : money(v));
    const map: Record<string, string> = {
      n: String(d.n ?? ""), k: String(d.k ?? ""), nT: nTrades(Number(d.n)), kT: nTrades(Number(d.k)), nL: nLosses(Number(d.n)), m: String(d.m ?? ""),
      avg: money(Number(d.avg), true), net: money(Number(d.net), true), wr: `${Number(d.wr).toFixed(0)}%`, p: `${Number(d.p).toFixed(0)}%`,
      v: d.v != null ? lv(Number(d.v)) : "", a: a.id === "noStop" ? money(Number(d.a)) : d.a != null ? hh(Number(d.a)) : "", b: a.id === "noStop" ? (d.b != null ? money(Number(d.b)) : "") : d.b != null ? hh(Number(d.b)) : "",
      vs: a.id === "noStop" && d.b != null ? T(VS).replace("{b}", money(Number(d.b))) : "",
      day: d.d != null ? wd(Number(d.d)) : "", firstN: firstN(Number(d.n)), range: d.a != null && d.b != null && a.id !== "noStop" ? iso(`${hh(Number(d.a))}–${hh(Number(d.b))}`) : "", s: String(d.s ?? ""), side: d.side ? T(SIDE[String(d.side)]) : "", other: d.other ? T(SIDE[String(d.other)]) : "",
      bnet: d.bnet != null ? money(Number(d.bnet), true) : "",
      lim: d.lim != null ? `${d.lim}%` : "", med: d.med != null ? `${Number(d.med).toFixed(1)}%` : "", mx: d.mx != null ? `${Number(d.mx).toFixed(1)}%` : "",
      lo: a.id === "riskSwing" ? `${Number(d.lo).toFixed(1)}%` : "", hi: a.id === "riskSwing" ? `${Number(d.hi).toFixed(1)}%` : "",
      calm: d.cwr != null ? T(CALM).replace("{c}", `${Number(d.cwr).toFixed(0)}%`) : "", w: T(WIN).replace("{m}", String(settings.newsWindowMin)), bnT: d.bn != null ? nTrades(Number(d.bn)) : "",
      x: `${Number(d.x).toFixed(1)}×`, lw: iso(fmtHold(Number(d.lw))), ll: iso(fmtHold(Number(d.ll))),
    };
    return ltrNumbers(x.replace(/\{(\w+)\}/g, (_, key: string) => map[key] ?? ""));
  };
  // an Arabic sentence that starts with a number or a symbol ("XAUUSD …", "26 صفقة …") is still laid out right to left
  const RLM = k === 1 ? "\u200F" : "";
  const text = (a: Pick<Advice, "id" | "data">, i: 0 | 1 | 2) => RLM + fill(T(COPY[a.id][i]), a);
  const plain = (s: string) => s.replace(/[⁦-⁩\u200F]/g, "");
  const tryRules = (r: Advice["rules"]) => { if (!r) return; presetWhatIf(r); onWhatIf(acc === "all" ? null : acc); }; // What if opens on the same account
  const askAbout = (a: Advice) => { setRequest((r) => ({ q: T(TXT.askQ).replace("{t}", plain(text(a, 0))), n: (r?.n ?? 0) + 1 })); };
  const isAdopted = (a: Advice) => adopted.some((x) => keyOf(x) === keyOf(a));
  const toggleAdopt = (a: Advice) => {
    if (!a.rules) return;
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    setAdopted((xs) => (xs.some((x) => keyOf(x) === keyOf(a)) ? xs.filter((x) => keyOf(x) !== keyOf(a)) : [...xs, { id: a.id, topic: a.topic, rules: a.rules as Partial<Rules>, data: a.data, at: today }]));
  };

  const byKind = (kind: Advice["kind"]) => res.advice.filter((a) => a.kind === kind);
  const planned = res.plan ? byKind("fix").filter((a) => res.plan!.ids.includes(a.id)) : [];
  const planRules = useMemo<CheckRule[]>(() => (res.plan ? res.advice.filter((a) => a.kind === "fix" && a.rules && res.plan!.ids.includes(a.id)).map((a) => ({ id: a.id, rules: a.rules as Partial<Rules>, data: a.data, topic: a.topic })) : []), [res]);

  // what each candle says when hovered: why it feels that way, from your numbers, and three questions to ask it
  const lossSum = inputs.reduce((n, x) => n + Math.min(0, x.trade.pnl as number), 0);
  const top = (xs: Advice[]) => xs.reduce<Advice | null>((b, a) => (b == null || (a.impact ?? 0) > (b.impact ?? 0) ? a : b), null);
  const topFix = top(byKind("fix")), topWin = top(byKind("strength"));
  const why: Record<Mood, string> = {
    angry: topFix ? T(TXT.whyAngry).replace("{t}", plain(text(topFix, 0))) : T(TXT.whyAngry0),
    sad: losing ? T(TXT.whySad).replace("{n}", String(losing)).replace("{m}", money(lossSum, true)) : T(TXT.whySad0),
    jealous: res.plan ? T(TXT.whyJealous).replace("{m}", money(res.plan.impact, true)) : T(TXT.whyJealous0),
    happy: topWin ? T(TXT.whyHappy).replace("{t}", plain(text(topWin, 0))) : T(TXT.whyHappy0),
  };
  const candleCard = (m: Mood) => ({ why: tint(RLM + ltrNumbers(plain(why[m]))), qs: [T(TXT.qWhy[m]), ...PERSONA[m].ask.slice(0, 2).map(T)] });

  const face = mood.mood;
  // starter questions written from the trader's own numbers: the costliest habits first
  const beh = useMemo(() => behaviourOf(inputs.map((x) => x.trade).filter((t) => t.status === "closed" && t.pnl != null).sort((a, b) => (a.exitTime ?? "").localeCompare(b.exitTime ?? ""))), [inputs]);
  const starters = (() => {
    const out: { q: string; w: number }[] = [], m = (v: number) => money(v, true);
    const add = (x: L, v: number, n: number, min = 5) => { if (n >= min && v < 0) out.push({ q: ltrNumbers(T(x).replace("{v}", m(v)).replace("{n}", String(n))), w: -v }); };
    add(TXT.sqAfterLoss, beh.tradeWithin30MinAfterLoss.net, beh.tradeWithin30MinAfterLoss.n);
    add(TXT.sqSizeUp, beh.biggerSizeRightAfterLoss.net, beh.biggerSizeRightAfterLoss.n, 3);
    add(TXT.sqTwo, beh.afterTwoLossesInARow.net, beh.afterTwoLossesInARow.n);
    add(TXT.sqNoStop, beh.withoutStopLoss.net, beh.withoutStopLoss.n);
    add(TXT.sqOver, beh.tradesPerDay.fourOrMore.net, beh.tradesPerDay.fourOrMore.days, 3);
    if (beh.firstTradeOfDay.net > 0) add(TXT.sqLater, beh.laterTradesOfDay.net, beh.laterTradesOfDay.n);
    add(TXT.sqBadDay, beh.dayAfterALosingDay.net, beh.dayAfterALosingDay.n);
    const { winners: w, losers: l } = beh.medianMinutesHeld;
    if (w != null && l != null && l >= w * 1.5 && l - w >= 10) out.push({ q: ltrNumbers(T(TXT.sqHold).replace("{l}", String(l)).replace("{w}", String(w))), w: 1 });
    const fix = byKind("fix")[0];
    if (fix?.impact) out.push({ q: ltrNumbers(T(TXT.sqFix).replace("{t}", plain(text(fix, 0))).replace("{v}", m(fix.impact))), w: fix.impact });
    return out.sort((a, b) => b.w - a.w).slice(0, 4).map((x) => plain(x.q));
  })();
  // one-tap reviews: last week (stands out on Mondays), the last trading day, the last trade
  const quick = (() => {
    const closed = inPeriod.filter((t) => t.status === "closed" && t.pnl != null).sort((a, b) => (a.exitTime ?? "").localeCompare(b.exitTime ?? ""));
    if (!closed.length) return [];
    const last = closed[closed.length - 1], day = dayOf(last), dayTs = closed.filter((t) => dayOf(t) === day), net = dayTs.reduce((n, t) => n + (t.pnl as number), 0);
    return [
      { label: T(TXT.qkWeek), q: T(TXT.qkWeekQ), hot: new Date().getDay() === 1 },
      { label: `${T(TXT.qkDay)} · ${dateOf(day)}`, q: plain(ltrNumbers(T(TXT.qkDayQ).replace("{d}", day).replace("{n}", String(dayTs.length)).replace("{v}", money(net, true)))) },
      { label: T(TXT.qkTrade), q: plain(ltrNumbers(T(TXT.qkTradeQ).replace("{d}", (last.exitTime ?? "").replace("T", " ").slice(0, 16)).replace("{s}", last.symbol).replace("{side}", last.side).replace("{v}", money(last.pnl as number, true)))) },
    ];
  })();
  // the last closed trade with nothing logged on it (no mood, no mistake, not skipped): one tap to log how it went
  const logNext = useMemo(() => {
    void logTick;
    const moods = readMoods(), mistakes = readMistakes();
    let skipped: string[] = [];
    try { skipped = JSON.parse(localStorage.getItem("mizan-adv-logskip") ?? "[]"); } catch { /* blocked */ }
    return [...inPeriod].filter((t) => t.status === "closed" && t.pnl != null).sort((a, b) => (b.exitTime ?? "").localeCompare(a.exitTime ?? "")).slice(0, 5)
      .find((t) => !moods[t.key]?.before && !moods[t.key]?.after && !mistakes[t.key]?.length && !skipped.includes(t.key)) ?? null;
  }, [inPeriod, logTick]);
  const logTrade = (logKey && inPeriod.find((t) => t.key === logKey)) || logNext;
  const logEl = logTrade ? (() => {
    const t = logTrade, m = readMoods()[t.key] ?? {}, tags = readMistakes()[t.key] ?? [];
    const skip = () => { try { const v = JSON.parse(localStorage.getItem("mizan-adv-logskip") ?? "[]"); localStorage.setItem("mizan-adv-logskip", JSON.stringify([...(Array.isArray(v) ? v : []), t.key].slice(-50))); } catch { /* blocked */ } setLogKey(null); setLogTick((n) => n + 1); };
    return (
      <section className="rounded-2xl border border-[#d4a017]/45 bg-[#d4a017]/5 p-4">
        <h2 className="text-sm font-semibold text-text">{T(TXT.logTitle)}</h2>
        <p className="mt-0.5 text-xs text-muted">{T(TXT.logHint)}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm"><bdi dir="ltr" className="font-semibold">{t.symbol}</bdi><span className="text-muted">{t.side}</span><span className="text-muted"><bdi dir="ltr">{(t.exitTime ?? "").replace("T", " ").slice(0, 16)}</bdi></span>
          <bdi dir="ltr" className="ms-auto font-bold tnum" style={{ color: (t.pnl as number) >= 0 ? "var(--profit)" : "var(--loss)" }}>{money(t.pnl as number, true)}</bdi></p>
        <p className="mt-3 text-xs text-muted">{T(TXT.logBefore)}</p>
        <div className="mt-1 flex gap-1.5">
          {MOODS.map((x) => (
            <button key={x.id} type="button" aria-pressed={m.before === x.id} title={moodName(x.id, lang)} aria-label={moodName(x.id, lang)} onClick={() => { setLogKey(t.key); saveMood(t.key, "before", m.before === x.id ? null : x.id); setLogTick((n) => n + 1); }}
              className={`grid h-10 w-10 place-items-center rounded-xl border text-lg ${m.before === x.id ? "border-[#d4a017] bg-[#d4a017]/15" : "border-border hover:border-[#d4a017]/60"}`}>{x.emoji}</button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">{T(TXT.logMistakes)}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {MISTAKES.map((x) => { const on = tags.includes(x.id); return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => { setLogKey(t.key); toggleMistake(t.key, x.id); setLogTick((n) => n + 1); }}
              className={`min-h-[32px] rounded-full border px-2.5 text-xs font-semibold ${on ? "border-[var(--loss)] bg-[var(--loss)]/10 text-[var(--loss)]" : "border-border text-muted hover:text-text"}`}>{x.label[lang]}</button>); })}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={skip} className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-muted hover:text-text">{T(m.before || tags.length ? TXT.logDone : TXT.logSkip)}</button>
        </div>
      </section>
    );
  })() : null;
  // what the chat sends: the journal summary, with what the trader logged (moods, mistakes, notes, strategies) and how
  // things stand right now (for the coach's first line)
  const chatContext = () => {
    const psych = readPsych(), closed = inPeriod.filter((t) => t.status === "closed" && t.pnl != null).sort((a, b) => (a.exitTime ?? "").localeCompare(b.exitTime ?? ""));
    let lossesNow = 0;
    for (let i = closed.length - 1; i >= 0 && (closed[i].pnl as number) < 0; i--) lossesNow++;
    const lastDay = mood.day ? closed.filter((t) => dayOf(t) === mood.day) : [];
    const moment = {
      today, lastTradingDay: mood.day ?? null, lastDayResult: lastDay.length ? Math.round(lastDay.reduce((n, t) => n + (t.pnl as number), 0) * 100) / 100 : null,
      lastDayNote: mood.why === "noStop" ? `${mood.n} trade(s) without a stop loss` : mood.why === "broke" && mood.rule ? `broke the adopted rule: ${plain(fill(COPY[mood.rule.id][0][0], mood.rule))}` : mood.why === "plan" ? "the plan would have done better" : null,
      lossesInARowNow: lossesNow, tradingDaysInARowWithRulesKept: streakKept, rulesAdopted: adopted.length,
    };
    return journalContext(inPeriod, res, currency, {
      title: (a) => plain(fill(COPY[a.id][0][0], a)), rules: myRules.map(({ r, s }) => ({ rule: plain(fill(COPY[r.id][0][0], r)), since: r.at, kept: s.kept, of: s.n })),
      weeks: weeksOf(list.filter((t) => t.status === "closed" && t.pnl != null).sort((a, b) => (a.exitTime ?? "").localeCompare(b.exitTime ?? ""))),
      info: (t) => tradeInfo(t, psych), psych: psychOf(closed, psych), moment, profile: { ...profile }, commitments: readSteps(),
    });
  };
  // a rule the chat proposed: the finding with the same rules, if there is one, can be adopted from the answer
  const sameRules = (a: Partial<Rules>, b: Partial<Rules>) => {
    const norm = (r: Partial<Rules>) => JSON.stringify(Object.keys(r).sort().map((k) => [k, Array.isArray(r[k as keyof Rules]) ? [...(r[k as keyof Rules] as unknown[])].sort() : r[k as keyof Rules]]));
    return norm(a) === norm(b);
  };
  const adoptFor = (r: Partial<Rules>) => { const a = res.advice.find((x) => x.rules && x.kind !== "strength" && sameRules(x.rules, r)); return a ? { on: isAdopted(a), toggle: () => toggleAdopt(a) } : null; };

  // one line per piece of advice: icon, title, the money, evidence as three dots; a tap opens the rest under it
  const card = (a: Advice) => {
    const Icon = a.kind === "strength" ? Star : ICON[a.topic];
    const both = !!a.halves && a.halves[0] > 0 && a.halves[1] > 0;
    const lvl = a.proof === "strong" ? 3 : a.proof === "medium" ? 2 : 1, on = isAdopted(a), id = `${a.kind}:${a.id}`, isOpen = openRow === id;
    const pg = isOpen ? progressOf(a, list, today, newsZone) : null;
    const pRow = (x: { n: number; net: number; wr: number }) => (x.n ? tint(RLM + ltrNumbers(T(TXT.pRow).replace("{nT}", nTrades(x.n)).replace("{net}", money(x.net, true)).replace("{wr}", `${x.wr.toFixed(0)}%`))) : "—");
    const quiet = "inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text hover:bg-[color-mix(in_srgb,var(--text)_6%,transparent)]";
    return (
      <li key={id} data-advice={a.id} className={`border-t border-border first:border-t-0 ${isOpen ? "bg-[color-mix(in_srgb,var(--text)_4%,transparent)]" : ""}`}>
        <button type="button" aria-expanded={isOpen} onClick={() => setOpenRow(isOpen ? null : id)} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-[color-mix(in_srgb,var(--text)_3%,transparent)]">
          <Icon size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-text">{text(a, 0)}</span>
          {a.impact != null && <bdi dir="ltr" className="shrink-0 text-sm font-bold tnum" style={{ color: "var(--profit)" }}>{money(a.impact, true)}</bdi>}
          <span aria-label={T(TXT[a.proof])} title={T(TXT[a.proof])} className="flex shrink-0 gap-0.5">
            {[0, 1, 2].map((j) => <span key={j} className="h-1.5 w-1.5 rounded-full" style={{ background: j < lvl ? "#d4a017" : "var(--border)" }} />)}
          </span>
          <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
        {isOpen && (
          <div className="space-y-2.5 px-4 pb-4 ps-11 text-sm">
            <p className="text-muted">{tint(text(a, 1))}</p>
            <p className="flex items-start gap-2 font-medium text-text"><ArrowRight size={15} className="mt-0.5 shrink-0 text-[#d4a017] rtl:-scale-x-100" />{tint(text(a, 2))}</p>
            {(a.halves || (a.impact != null && pctOf(a.impact))) && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                {a.halves && <span>{T(both ? TXT.both : TXT.oneHalf)}{colon(lang)} <bdi dir="ltr" className={a.halves[0] > 0 ? "adv-up" : "adv-down"}>{money(a.halves[0], true)}</bdi> · <bdi dir="ltr" className={a.halves[1] > 0 ? "adv-up" : "adv-down"}>{money(a.halves[1], true)}</bdi></span>}
                {a.impact != null && pctOf(a.impact) && <span>{T(TXT.ofBal).replace("{p}", pctOf(a.impact) as string)}</span>}
              </p>
            )}
            {pg && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>{T(TXT.lastMonth)}{colon(lang)} <span className="text-text">{pRow(pg.prev)}</span></span>
                <span>{T(TXT.thisMonth)}{colon(lang)} <span className="text-text">{pRow(pg.cur)}</span></span>
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {a.rules && a.kind === "fix" && (
                <button type="button" aria-pressed={on} onClick={() => toggleAdopt(a)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${on ? "border-[#d4a017] bg-[#d4a017] text-black" : "border-[#d4a017]/60 text-[#d4a017] hover:bg-[#d4a017]/10"}`}>
                  {on ? <Check size={13} /> : <Flag size={13} />}{T(on ? TXT.adopted : TXT.adopt)}
                </button>
              )}
              {a.rules && <button type="button" onClick={() => tryRules(a.rules)} className={quiet}><FlaskConical size={13} />{T(TXT.tryOne)}</button>}
              <button type="button" onClick={() => askAbout(a)} className={quiet}><MessagesSquare size={13} />{T(TXT.askIt)}</button>
            </div>
          </div>
        )}
      </li>
    );
  };
  // this week (from Monday) against last week, and the adopted rules kept this week
  const weekEl = (() => {
    const d = new Date(), wd = (d.getDay() + 6) % 7, iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd), prevMon = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 7);
    const from = iso(mon), prevFrom = iso(prevMon);
    const closed = list.filter((t) => t.status === "closed" && t.pnl != null);
    const cur = closed.filter((t) => dayOf(t) >= from), prev = closed.filter((t) => dayOf(t) >= prevFrom && dayOf(t) < from);
    const net = (ts: Trade[]) => ts.reduce((n, t) => n + (t.pnl as number), 0);
    const won = cur.length ? Math.round((cur.filter((t) => (t.pnl as number) > 0).length / cur.length) * 100) : 0;
    const wk = inputs.filter((x) => dayOf(x.trade) >= from);
    const kept = adopted.map((r) => keptSince(wk, { ...r, at: r.at > from ? r.at : from })).reduce((a, x) => ({ n: a.n + x.n, k: a.k + x.kept }), { n: 0, k: 0 });
    const stat = (label: string, v: ReactNode) => <div className="min-w-0"><p className="text-xs text-muted">{label}</p><p className="truncate text-base font-bold text-text">{v}</p></div>;
    const signed = (v: number) => <bdi dir="ltr" className="tnum" style={{ color: v > 0 ? "var(--profit)" : v < 0 ? "var(--loss)" : undefined }}>{money(v, true)}</bdi>;
    return (
      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-text">{T(TXT.week)}</h2>
        {cur.length ? (
          <div className="mt-3 grid grid-cols-3 gap-3">
            {stat(T(TXT.wTrades), <bdi dir="ltr" className="tnum">{cur.length}</bdi>)}
            {stat(T(TXT.wNet), signed(net(cur)))}
            {stat(T(TXT.wWon), <bdi dir="ltr" className="tnum">{won}%</bdi>)}
          </div>
        ) : <p className="mt-2 text-xs text-muted">{T(TXT.wNone)}</p>}
        <div className="mt-3 space-y-1.5 border-t border-border pt-3 text-xs">
          <p className="flex justify-between gap-2"><span className="text-muted">{T(TXT.wPrevWeek)}</span>{prev.length ? signed(net(prev)) : <span className="text-muted">—</span>}</p>
          <p className="flex justify-between gap-2"><span className="text-muted">{T(TXT.wKept)}</span>
            {kept.n ? <bdi dir="ltr" className="font-semibold tnum text-[#d4a017]">{kept.k} / {kept.n}</bdi> : <span className="text-end text-muted">{adopted.length ? "—" : T(TXT.wNoRules)}</span>}</p>
          {profile.maxDay != null && (() => {
            const byDay = new Map<string, number>();
            for (const t of cur) byDay.set(dayOf(t), (byDay.get(dayOf(t)) ?? 0) + 1);
            const n = byDay.size, k = [...byDay.values()].filter((c) => c <= (profile.maxDay as number)).length;
            return n ? <p className="flex justify-between gap-2"><span className="text-muted">{ltrNumbers(T(TXT.wMaxKept).replace("{m}", String(profile.maxDay)).replace("{k}", String(k)).replace("{n}", String(n)))}</span><span className={k === n ? "text-[var(--profit)]" : "text-[var(--loss)]"}>{k === n ? "✓" : "✗"}</span></p> : null;
          })()}
          {profile.monthGoal != null && (() => {
            const m = today.slice(0, 7), got = closed.filter((t) => dayOf(t).slice(0, 7) === m).reduce((x, t) => x + (t.pnl as number), 0), pct = Math.max(0, Math.min(100, (got / (profile.monthGoal as number)) * 100));
            return (
              <div className="space-y-1">
                <p className="flex justify-between gap-2"><span className="text-muted">{T(TXT.wGoal)}</span><bdi dir="ltr" className="tnum">{money(got, true)} / {money(profile.monthGoal as number)}</bdi></p>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border)]"><div className="h-full rounded-full bg-[#d4a017]" style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })()}
          {streakKept >= 2 && <p className="flex items-center gap-1.5 rounded-lg bg-[#d4a017]/10 px-2.5 py-1.5 font-semibold text-[#d4a017]"><Flame size={13} />{ltrNumbers(T(TXT.wStreak).replace("{n}", String(streakKept)))}</p>}
        </div>
      </section>
    );
  })();
  const myRules = adopted.map((r) => ({ r, s: keptSince(inputs, r) }));
  let rulesEl: ReactNode = null;
  if (myRules.length) rulesEl = (
    <section id="adv-rules" className="p-4">
      <p className="text-xs text-muted">{T(TXT.rulesSub)}</p>
      <div className="mt-3 grid gap-3">
        {myRules.map(({ r, s }, i) => {
          const Icon = ICON[r.topic], pct = s.n ? (s.kept / s.n) * 100 : 0, tone: Tone = !s.n ? "slate" : pct >= 80 ? "emerald" : pct >= 50 ? "amber" : "rose";
          return (
            <div key={keyOf(r)} className="adv-pop rounded-xl border border-border bg-[var(--bg)] p-3.5" style={dly(i * 80)}>
              <div className="flex items-start gap-3">
                <span className="tone-tile h-9 w-9 rounded-lg"><Icon size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-text">{text(r, 0)}</p>
                  <p className="text-xs text-muted">{T(TXT.since).replace("{d}", dateOf(r.at))}</p>
                </div>
                <button type="button" onClick={() => setAdopted((xs) => xs.filter((x) => keyOf(x) !== keyOf(r)))} title={T(TXT.drop)} aria-label={T(TXT.drop)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-[var(--surface)] hover:text-text"><Drop size={15} /></button>
              </div>
              {s.n ? (
                <div className={`tone-${tone} mt-3 space-y-1.5`}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-text">{ltrNumbers(T(TXT.kept).replace("{k}", String(s.kept)).replace("{n}", String(s.n)))}</span>
                    <bdi dir="ltr" className="tone-text font-bold tnum">{Math.round(pct)}%</bdi>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--tone) 15%, var(--border))" }}>
                    <div className="adv-grow h-full rounded-full" style={{ width: `${Math.max(3, pct)}%`, background: "var(--tone)" }} />
                  </div>
                  <p className="text-xs">
                    {s.kept === s.n ? <span className="tone-emerald tone-text font-semibold">{T(TXT.perfect)}</span>
                      : s.cost > 0.5 ? <span className="text-muted">{tint(ltrNumbers(T(TXT.cost).replace("{v}", money(-s.cost, true))))}</span>
                        : s.cost < -0.5 ? <span className="text-muted">{tint(ltrNumbers(T(TXT.saved).replace("{v}", money(-s.cost, true))))}</span> : null}
                  </p>
                </div>
              ) : <p className="mt-3 text-xs text-muted">{T(TXT.noneSince)}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div ref={root} className="w-full space-y-6 pb-24 pt-2 sm:space-y-8 sm:p-4 sm:pb-24 md:p-6 md:pb-24">
      <FxWarning codes={fx.missing} lang={lang} />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-bold text-text">{T(TXT.title)}</h1>
          <p className="text-sm text-muted">{T(TXT.sub)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {res.trades >= MIN_TRADES && <button type="button" onClick={() => setChecking(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#d4a017]/60 px-3.5 py-2 text-sm font-semibold text-[#d4a017] hover:bg-[#d4a017]/10"><ScanSearch size={15} />{T(TXT.checkBtn)}</button>}
          <select className="field !w-auto" value={period} onChange={(e) => setPeriod(e.target.value as "all" | "month" | "week")} aria-label={T(TXT.period)}>
            <option value="all">{T(TXT.pAll)}</option>
            <option value="month">{T(TXT.pMonth)}</option>
            <option value="week">{T(TXT.pWeek)}</option>
          </select>
          {accounts.length > 1 && (
            <select className="field !w-auto" value={acc} onChange={(e) => setAcc(e.target.value)}>
              {[{ value: "all", label: T(TXT.all) }, ...accounts.map((a) => ({ value: a.id, label: a.name }))].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      </header>

      {res.trades < MIN_TRADES ? (
        <div className="tone-sky tone-panel adv-pop rounded-3xl p-8 text-center">
          <span className="tone-tile mx-auto h-14 w-14 rounded-2xl"><Scale size={24} className="adv-twinkle" /></span>
          <p className="mx-auto mt-4 max-w-md font-heading text-lg font-semibold text-text">{ltrNumbers(T(TXT.few).replace("{n}", String(MIN_TRADES)).replace("{m}", String(res.trades)))}</p>
          <div className="mx-auto mt-5 h-2 max-w-xs overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--tone) 15%, var(--border))" }}>
            <div className="adv-grow h-full rounded-full" style={{ width: `${Math.min(100, (res.trades / MIN_TRADES) * 100)}%`, background: "var(--tone)" }} />
          </div>
          <p dir="ltr" className="tone-text mt-2 text-xs font-semibold tnum">{res.trades} / {MIN_TRADES}</p>
          {period !== "all" && <p className="mt-3 text-sm text-muted">{T(TXT.fewPeriod)}</p>}
        </div>
      ) : (
        <>
          {tour != null && (
            <div role="dialog" aria-label={T(TXT.tourTitle)} className="adv-pop mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[#d4a017] bg-[#d4a017]/10 px-4 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#d4a017] text-sm font-extrabold text-black">{tour + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-text">{T(TOUR[tour].title)}</p>
                <p className="text-sm text-muted">{T(TOUR[tour].text)}</p>
              </div>
              <span dir="ltr" className="inline-block text-xs text-muted tnum">{`${tour + 1} / ${TOUR.length}`}</span>
              <button type="button" onClick={endTour} className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-muted hover:text-text">{T(TXT.tourSkip)}</button>
              <button type="button" onClick={() => (tour + 1 < TOUR.length ? setTour(tour + 1) : endTour())} className="min-h-[40px] rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-black hover:brightness-110">{T(tour + 1 < TOUR.length ? TXT.tourNext : TXT.tourDone)}</button>
            </div>
          )}
          <div className="flex flex-wrap items-start gap-5">
            <div className={`w-full rounded-3xl lg:w-[340px] lg:shrink-0 ${ring(0)}`}>
              <PlanCard lang={lang} currency={currency} trades={res.trades} test={res.test} share={res.plan ? pctOf(res.plan.impact) : null} shareTip={res.plan && pctOf(res.plan.impact) ? T(TXT.ofBal).replace("{p}", pctOf(res.plan.impact) as string) : undefined} impact={res.plan?.impact ?? null} actual={actual} curve={curve}
                steps={planned.map((a) => ({ key: a.id, title: text(a, 0), icon: ICON[a.topic], impact: a.impact }))} onTry={() => tryRules(res.plan?.rules ?? null)} />
            </div>
            <div className={`flex min-w-0 flex-[999_1_480px] rounded-3xl ${ring(1)}`}>
              <AdvisorChat inline lang={lang} mood={face} open onOpen={() => {}} onClose={() => {}} request={request} context={chatContext} persona={persona} onPersona={setPersona} card={candleCard} fab={false} starters={starters} quick={quick} onTryRule={(r) => tryRules(r)} adoptFor={adoptFor} money={(v) => money(v, true)} />
            </div>
            <div className={`w-full rounded-2xl xl:w-[380px] xl:shrink-0 ${ring(2)}`}>
          {/* the advice in one column: each kind with its first three, then this week, then the notes */}
          {(() => {
            const kinds = (["fix", "watch", "strength"] as const).filter((x) => byKind(x).length);
            const hiddenN = res.advice.filter((a) => a.proof === "weak").length;
            const head = (title: string, n: number) => (
              <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
                <h2 className="text-sm font-semibold text-text">{title}</h2>
                <span className="tnum rounded-full bg-[color-mix(in_srgb,var(--text)_8%,transparent)] px-1.5 text-xs text-muted">{n}</span>
              </div>
            );
            return (
              <div className="flex flex-col gap-4">
                <div className="flex gap-1 rounded-2xl border border-border bg-surface p-1" role="tablist">
                  {(["advice", "me"] as const).map((x) => (
                    <button key={x} type="button" role="tab" aria-selected={side === x} onClick={() => setSide(x)}
                      className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ${side === x ? "bg-[#d4a017]/15 text-[#d4a017]" : "text-muted hover:text-text"}`}>
                      {x === "advice" ? <><Wrench size={14} />{T(TXT.sideAdvice)}<span className="tnum text-xs opacity-70">{res.advice.filter((a) => a.proof !== "weak").length}</span></> : <><UserRound size={14} />{T(TXT.sideMe)}{logTrade && <span className="h-2 w-2 rounded-full bg-[#d4a017]" aria-hidden="true" />}</>}
                    </button>
                  ))}
                </div>
                {side === "advice" ? <>
                {kinds.map((x) => {
                  const all = byKind(x), shown = weak ? all : all.filter((a) => a.proof !== "weak"), full = more.includes(x), rows = full ? shown : shown.slice(0, 3);
                  return (
                    <section key={x} id={KIND[x].id} className="overflow-hidden rounded-2xl border border-border bg-surface">
                      {head(T(KIND[x].title), all.length)}
                      {rows.length ? <ul>{rows.map(card)}</ul> : <p className="px-4 py-3 text-xs text-muted">{T(TXT.onlyWeak)}</p>}
                      {shown.length > 3 && (
                        <button type="button" onClick={() => setMore((m) => (full ? m.filter((y) => y !== x) : [...m, x]))} className="w-full border-t border-border px-4 py-2 text-start text-xs font-semibold text-[#d4a017] hover:bg-[#d4a017]/5">
                          {full ? T(TXT.showLess) : ltrNumbers(T(TXT.showAll).replace("{n}", String(shown.length)))}
                        </button>
                      )}
                    </section>
                  );
                })}
                {hiddenN > 0 && (
                  <button type="button" onClick={() => setWeak(!weak)} className="self-start px-1 text-xs text-muted hover:text-text">
                    {weak ? T(TXT.hideWeak) : ltrNumbers(T(TXT.showWeak).replace("{n}", String(hiddenN)))}
                  </button>
                )}
                <div className="space-y-2 px-1 text-xs leading-relaxed text-muted">
                  {res.exitsCovered < MIN_TRADES && (
                    <p>{T(TXT.exitsHint)} <button type="button" onClick={onOpenPath} className="inline-flex items-center gap-1 font-semibold text-[#d4a017] hover:underline"><Route size={12} />{T(TXT.openPath)}</button></p>
                  )}
                  <p className="flex gap-1.5"><Info size={12} className="mt-0.5 shrink-0" />{T(TXT.caveat)}</p>
                </div>
                </> : <>
                {logEl}
                <section className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <UserRound size={15} className="text-[#d4a017]" /><h2 className="flex-1 text-sm font-semibold text-text">{T(TXT.pf)}</h2>
                    <button type="button" onClick={() => setEditPf(!editPf)} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#d4a017] hover:bg-[#d4a017]/10">{editPf ? <Check size={13} /> : <Pencil size={13} />}{T(editPf ? TXT.pfDone : TXT.pfEdit)}</button>
                  </div>
                  {editPf ? (
                    <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                      <label className="col-span-2 flex flex-col gap-1 text-muted">{T(TXT.pfStyle)}
                        <select className="field" value={profile.style ?? ""} onChange={(e) => setPf({ ...profile, style: (e.target.value || undefined) as TraderProfile["style"] })}>
                          <option value="">—</option>
                          {(["scalping", "day", "swing", "position"] as const).map((x) => <option key={x} value={x}>{T(TXT.styles[x])}</option>)}
                        </select>
                      </label>
                      <label className="col-span-2 flex flex-col gap-1 text-muted">{T(TXT.pfMarkets)}<input className="field" value={profile.markets ?? ""} maxLength={80} placeholder="XAUUSD, NAS100" onChange={(e) => setPf({ ...profile, markets: e.target.value })} /></label>
                      <label className="flex flex-col gap-1 text-muted">{T(TXT.pfRisk)}<input className="field" type="number" min={0.1} max={100} step={0.1} value={profile.riskPct ?? ""} onChange={(e) => setPf({ ...profile, riskPct: e.target.value ? Number(e.target.value) : undefined })} /></label>
                      <label className="flex flex-col gap-1 text-muted">{T(TXT.pfMax)}<input className="field" type="number" min={1} max={50} step={1} value={profile.maxDay ?? ""} onChange={(e) => setPf({ ...profile, maxDay: e.target.value ? Number(e.target.value) : undefined })} /></label>
                      <label className="col-span-2 flex flex-col gap-1 text-muted">{T(TXT.pfGoal)}<input className="field" type="number" min={1} step={1} value={profile.monthGoal ?? ""} onChange={(e) => setPf({ ...profile, monthGoal: e.target.value ? Number(e.target.value) : undefined })} /></label>
                      <div className="col-span-2 flex flex-col gap-1 text-muted">{T(TXT.pfCoaches)}
                        {(["ar", "fr", "en"] as const).map((g) => (
                        <div key={g} className="flex flex-wrap items-center gap-1.5">
                          <span className="w-full text-xs font-semibold uppercase tracking-wide text-muted">{g === "ar" ? "العربية" : g === "fr" ? "Français" : "English"}</span>
                          {COACHES.filter((c) => c.group === g).map((c) => { const on = !!profile.coaches?.includes(c.id); return (
                            <button key={c.id} type="button" aria-pressed={on} onClick={() => setPf({ ...profile, coaches: on ? profile.coaches?.filter((x) => x !== c.id) : [...(profile.coaches ?? []), c.id] })}
                              className={`min-h-[32px] rounded-full border px-2.5 text-xs font-semibold ${on ? "border-[#d4a017] bg-[#d4a017]/15 text-[#d4a017]" : "border-border text-muted hover:text-text"}`}>{c.name}</button>); })}
                        </div>
                        ))}
                      </div>
                      <label className="col-span-2 flex flex-col gap-1 text-muted">{T(TXT.pfImprove)}<textarea className="field min-h-[60px]" maxLength={200} value={profile.improve ?? ""} onChange={(e) => setPf({ ...profile, improve: e.target.value })} /></label>
                    </div>
                  ) : Object.keys(profile).length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      {profile.style && <span className="rounded-full border border-border px-2 py-0.5 text-text">{T(TXT.styles[profile.style])}</span>}
                      {profile.markets && <span dir="ltr" className="rounded-full border border-border px-2 py-0.5 text-text">{profile.markets}</span>}
                      {profile.riskPct != null && <span className="rounded-full border border-border px-2 py-0.5 text-text"><bdi dir="ltr">{profile.riskPct}%</bdi></span>}
                      {profile.maxDay != null && <span className="rounded-full border border-border px-2 py-0.5 text-text">{T(TXT.pfMax)}{colon(lang)} <bdi dir="ltr">{profile.maxDay}</bdi></span>}
                      {profile.coaches?.map((id) => { const c = COACHES.find((x) => x.id === id); return c ? <span key={id} className="rounded-full border border-[#d4a017]/50 px-2 py-0.5 text-[#d4a017]">🎥 {c.name}</span> : null; })}
                      {profile.improve && <p dir="auto" className="w-full text-muted">{profile.improve}</p>}
                    </div>
                  ) : <p className="mt-1.5 text-xs text-muted">{T(TXT.pfHint)}</p>}
                </section>
                {weekEl}
                {myRules.length > 0 && <section className="overflow-hidden rounded-2xl border border-border bg-surface">{head(T(TXT.rules), myRules.length)}{rulesEl}</section>}
                </>}
              </div>
            );
          })()}
            </div>
          </div>

        </>
      )}
      {/* "Should I take this trade?" in a side panel, over the page */}
      {checking && res.trades >= MIN_TRADES && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setChecking(false)}>
          <div role="dialog" aria-modal="true" aria-label={T(TXT.checkBtn)} className="adv-shown h-full w-full max-w-3xl overflow-y-auto bg-bg p-3 shadow-2xl sm:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex justify-end"><button type="button" onClick={() => setChecking(false)} aria-label="close" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-[var(--surface)] hover:text-text"><Drop size={18} /></button></div>
            <TradeCheck lang={lang} accounts={accounts} acc={acc} trades={list} currency={currency} adopted={adopted} plan={planRules} titleOf={(r) => text(r, 0)} />
          </div>
        </div>
      )}
    </div>
  );
}
