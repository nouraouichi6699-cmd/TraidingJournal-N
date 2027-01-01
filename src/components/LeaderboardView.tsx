import { Fragment, lazy, Suspense, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { BadgeCheck, BookOpen, ListChecks, MapPin, ArrowLeft, Medal as MedalIcon, TrendingUp, CalendarDays, Shield, Swords, Target, CandlestickChart, Check, History, PieChart, Wallet, X as Close, ChevronDown, ChevronUp, CloudRain, Crown, Flame, Minus, EyeOff, Info, Lock, Settings2, Share2, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { biggestClimber, biggestFaller, breaks, demoField, demoLastWeek, entryOf, historyOf, ligueOne, MOVE, timeLeft, movesOf, weekStart, type Move, KINDS, monthKey, pastPodiums, rank, RULES, SIZES, worst, type Asset, type Break, type Entry, type Hero, type Kind, type Ranked, type Size, type Tier } from "../lib/leaderboard";
import { joinLeague, realCount, leaveLeague, loadLeague, LEAGUE_MIN, type League } from "../lib/leagueApi";
import LeaderboardShare from "./LeaderboardShare";
const EntryScene = lazy(() => import("./EntryScene")); // the arena the board is entered through
import FireBorder from "./FireBorder";
import { SymbolDot } from "./SymbolIcon";
import { fmtMoney } from "../lib/money";
import { arCounts } from "../lib/arabicCount";
import StormBorder from "./StormBorder";
import { analyzeMonth } from "../services/gloriaCharacterService";
import type { Account, Lang, Trade } from "../types";
import type { CashFlow } from "../lib/cashflow";

type L = [string, string, string]; // en, ar, fr
const X = (en: string, ar: string, fr: string): L => [en, ar, fr];
const COLON = X(":", ":", "\u00a0:"); // French puts a no-break space before it
const TXT = {
  title: X("Leaderboard", "الترتيب", "Classement"),
  enter: X("Enter", "ادخل", "Entrer"),
  sub: X("{n} traders in this month's competition", "{n} متداول في مسابقة هذا الشهر", "{n} traders dans la compétition du mois"),
  daysLeft: X("{n} days left", "باقي {n} يوم", "{n} jours restants"),
  preview: X("Preview with sample traders: the live competition opens soon", "معاينة بمتداولين تجريبيين: المسابقة الحقيقية تفتح قريباً", "Aperçu avec des traders fictifs : la vraie compétition ouvre bientôt"),
  thisMonth: X("This month", "هذا الشهر", "Ce mois"),
  lastMonth: X("Last month", "الشهر الماضي", "Mois dernier"),
  legends: X("Legends", "الأساطير", "Légendes"),
  micro: X("Micro", "ميكرو", "Micro"), small: X("Small", "صغير", "Petit"), medium: X("Medium", "متوسط", "Moyen"),
  large: X("Large", "كبير", "Grand"), live: X("Live", "حقيقي", "Réel"), prop: X("Prop", "Prop", "Prop"), demo: X("Demo", "تجريبي", "Démo"),
  liveR: X("real accounts", "حسابات حقيقية", "comptes réels"),
  fTime: X("Time", "الوقت", "Période"), fKind: X("Account", "الحساب", "Compte"), fSize: X("Size", "الحجم", "Taille"), fView: X("View", "العرض", "Vue"),
  shareTitle: X("Share your place", "شارك بلاصتك", "Partager votre place"),
  download: X("Download", "تحميل", "Télécharger"),
  copyText: X("Copy text", "انسخ النص", "Copier le texte"),
  closeW: X("Close", "سكّر", "Fermer"),
  symbols: X("Symbols traded", "الرموز المتداولة", "Symboles tradés"),
  slotWin: X("Win", "نجاح", "Réuss."),
  winRate: X("Win rate", "نسبة الصفقات الرابحة", "Taux de réussite"), winShort: X("win", "نجاح", "réuss."),
  loot: X("Loot", "الغنيمة", "Butin"),
  daysW: X("Days", "أيّام", "Jours"),
  rareSlot: X("Strongest figure", "أقوى رقم", "Meilleur chiffre"),
  isNew: X("NEW", "جديد", "NOUV."),
  moveTip: X("Last week #{a} → now #{b}", "الجمعة اللي فاتت المرتبة {a} ← توّا المرتبة {b}", "Semaine dernière #{a} → maintenant #{b}"),
  climber: X("Biggest climber", "أكبر طالع", "Plus grosse montée"),
  faller: X("Biggest drop this week", "أكبر هابط في الجمعة", "Plus grosse chute de la semaine"),
  bottom3: X("Bottom 3", "آخر 3", "3 derniers"),
  myPlace: X("My place", "بلاصتي", "Ma place"),
  lg1: X("League 1", "الرابطة 1", "Ligue 1"), lg2: X("League 2", "الرابطة 2", "Ligue 2"), lgShort: X("L", "ر", "L"),
  zoneUp: X("Promotion · the podium goes up to League 1", "الصعود · البوديوم يطلع للرابطة 1", "Promotion · le podium monte en Ligue 1"),
  zoneDownL1: X("Relegation · down to League 2", "الهبوط · ينزلو للرابطة 2", "Relégation · descente en Ligue 2"),
  rwTitle: X("Season reward", "جايزة الموسم", "Récompense de la saison"), rwTap: X("Tap to reveal", "انزل باش تشوف", "Touchez pour révéler"),
  rw1: X("Gold skin · gold frame · certificate · 1 month Premium", "skin ذهبي · إطار ذهبي · شهادة · شهر Premium", "Skin doré · cadre or · certificat · 1 mois Premium"),
  rw2: X("Silver skin · silver frame · ½ month Premium", "skin فضّي · إطار فضّي · نص شهر Premium", "Skin argent · cadre argent · ½ mois Premium"),
  rw3: X("Bronze skin · bronze frame · ½ month Premium", "skin برونزي · إطار برونزي · نص شهر Premium", "Skin bronze · cadre bronze · ½ mois Premium"),
  rwRank: X(["Legendary", "Epic", "Rare"].join("|"), ["أسطوري", "ملحمي", "نادر"].join("|"), ["Légendaire", "Épique", "Rare"].join("|")),
  dTitle: X("Daily update", "تحديث يومي", "Mise à jour quotidienne"), dToday: X("Today", "اليوم", "Aujourd'hui"), dNext: X("Next", "الجاي", "Prochaine"), dNextAt: X("Next one at", "الجاي على", "Prochaine à"),
  pBack: X("Leaderboard", "الترتيب", "Classement"), pMonth: X("This month", "هذا الشهر", "Ce mois"), pHist: X("History", "التاريخ", "Historique"),
  pSyms: X("Symbols", "الرموز", "Symboles"), pBadges: X("Badges", "الشارات", "Badges"), pRank: X("Rank", "المركز", "Classement"),
  pReturn: X("Return", "العائد", "Retour"), pRules: X("Rules kept", "القواعد المحترمة", "Règles respectées"), pBest: X("Best place", "أحسن مركز", "Meilleur rang"),
  pSeasons: X("Seasons ranked", "مواسم في الترتيب", "Saisons classées"), pNot: X("Not ranked", "خارج الترتيب", "Non classé"),
  pBadgesSoon: X("Badges and rewards arrive with the Achievements page.", "الشارات و الجوائز يجيو مع صفحة الإنجازات.", "Les badges et récompenses arrivent avec la page Succès."),
  crowned: X("Last month's champion: wears the Elf this month", "بطل الشهر اللي فات: يلبس الـ Elf هالشهر", "Champion du mois dernier : porte l'Elfe ce mois-ci"),
  pOpen: X("Open profile", "افتح البروفايل", "Ouvrir le profil"), pBestTrade: X("Best trade share", "نصيب أحسن صفقة", "Part du meilleur trade"),
  pMaxRisk: X("Max risk", "أقصى مخاطرة", "Risque max"), pDays: X("Days", "أيّام", "Jours"),
  zoneTop: X("Top 10", "Top 10", "Top 10"), zoneDown: X("Relegation zone", "منطقة الهبوط", "Zone de relégation"),
  history: X("History", "التاريخ", "Historique"),
  vRanking: X("Ranking", "الترتيب", "Classement"), vPodium: X("Podium", "المنصّة", "Podium"), vWorst: X("Worst performance", "أسوأ أداء", "Pires performances"),
  podiumSub: X("2nd and 3rd place of the last months", "المرتبة 2 و 3 في الأشهر الماضية", "2e et 3e places des derniers mois"),
  second: X("Second place", "المرتبة الثانية", "Deuxième place"), third: X("Third place", "المرتبة الثالثة", "Troisième place"),
  worstSub: X("Worst results this month", "أسوأ النتائج في الشهر", "Pires résultats du mois"),
  stillRanked: X("Still within the rules", "مازال يحترم القواعد", "Toujours dans les règles"),
  outTag: {
    dd: X("Drawdown over 20%", "drawdown فوق 20%", "Drawdown > 20 %"), share: X("One-trade month", "شهر بصفقة وحدة", "Mois d'un seul trade"),
    risk: X("Risk over 10%", "مخاطرة فوق 10%", "Risque > 10 %"), trades: X("Too few trades", "صفقات قليلة", "Trop peu de trades"),
    days: X("Too few days", "أيّام قليلة", "Trop peu de jours"), verified: X("Not verified", "موش موثّق", "Non vérifié"),
  } as Record<Break, L>,
  mySettings: X("My settings", "إعداداتي", "Mes réglages"), account: X("Account", "الحساب", "Compte"),
  previewShort: X("Sample traders", "متداولين تجريبيين", "Traders fictifs"),
  otherDiv: X("You compete in {d}. Switch the filters to see your rank.", "أنت تتسابق في {d}. بدّل الفلاتر باش تشوف ترتيبك.", "Vous concourez en {d}. Changez les filtres pour voir votre rang."),
  microR: X("under $500", "أقل من 500$", "moins de 500 $"), smallR: X("$500 – 5k", "500$ – 5k", "500 $ – 5k"),
  mediumR: X("$5k – 50k", "5k – 50k$", "5k – 50k $"), largeR: X("over $50k", "أكثر من 50k$", "plus de 50k $"),
  propR: X("funded accounts", "حسابات ممولة", "comptes financés"), demoR: X("practice", "تدريب", "entraînement"),
  you: X("You", "أنت", "Vous"),
  join: X("Join the competition", "شارك في المسابقة", "Participer"),
  joined: X("You're in", "أنت مشارك", "Vous participez"),
  starts: X("The league starts at {m} traders: {n}/{m}", "الدوري يبدا كي يوصلو {m} متداولين: {n}/{m}", "La ligue démarre à {m} traders : {n}/{m}"),
  startsSub: X("Until then, sample traders fill the table.", "لين يوصلو، متداولين تجريبيين يعمّرو الجدول.", "D'ici là, des traders fictifs remplissent le tableau."),
  joinTitle: X("Join the league", "ادخل للدوري", "Rejoindre la ligue"),
  joinWhy: X("Your month is computed from your synced trades every night at 00:00. Others see your name, hero, country, city and percentages, never your balance or $.", "شهرك يتحسب من صفقاتك المتزامنة كل ليلة على 00:00. الناس يشوفو اسمك، البطل، البلاد، المدينة والنسب، عمرهم ما يشوفو رصيدك ولا الدولارات.", "Votre mois est calculé chaque nuit à 00:00 à partir de vos trades synchronisés. Les autres voient nom, héros, pays, ville et pourcentages, jamais votre solde ni vos $."),
  pseudo: X("League name (optional)", "اسم في الدوري (اختياري)", "Nom dans la ligue (facultatif)"),
  pseudoHint: X("Empty: your profile name", "فارغ: اسم البروفيل متاعك", "Vide : le nom de votre profil"),
  joinGo: X("Join", "ادخل", "Rejoindre"), leave: X("Leave the league", "اخرج من الدوري", "Quitter la ligue"),
  cancel: X("Cancel", "إلغاء", "Annuler"), failed: X("That did not work. Try again.", "ما نجحتش. عاود جرّب.", "Cela n'a pas marché. Réessayez."),
  noCity: X("Add your country and city in your profile so they show next to your name.", "زيد البلاد والمدينة في البروفيل باش يظهرو حذا اسمك.", "Ajoutez pays et ville dans votre profil pour qu'ils s'affichent près de votre nom."),
  notJoined: X("You're not in the competition. Join to see your rank.", "أنت موش مشارك. شارك باش تشوف ترتيبك.", "Vous ne participez pas. Rejoignez pour voir votre rang."),
  noAcc: X("Connect an MT5 account to take part.", "اربط حساب MT5 باش تشارك.", "Connectez un compte MT5 pour participer."),
  rankIs: X("#{n} in {d}", "#{n} في {d}", "#{n} en {d}"),
  notRanked: X("Not ranked yet", "مازلت ما دخلتش للترتيب", "Pas encore classé"),
  showMoney: X("Show my $ profit", "ورّي ربحي بالدولار", "Afficher mon gain en $"),
  isProp: X("Prop / funded account", "حساب Prop / ممول", "Compte prop / financé"),
  share: X("Share", "شارك", "Partager"),
  copied: X("Copied", "تنسخ", "Copié"),
  need: {
    trades: X("{n} more trades", "ناقصك {n} صفقات", "encore {n} trades"),
    days: X("{n} more trading days", "ناقصك {n} أيام تداول", "encore {n} jours de trading"),
    verified: X("an MT5-synced account (not typed by hand)", "حساب متزامن بـ MT5 (موش مكتوب باليد)", "un compte synchronisé MT5 (pas saisi à la main)"),
    dd: X("Out: drawdown {v}% (max {m}%)", "خارج: drawdown {v}% (الأقصى {m}%)", "Exclu : drawdown {v} % (max {m} %)"),
    share: X("Out: one trade made {v}% of the profit (max {m}%)", "خارج: صفقة وحدة جابت {v}% من الربح (الأقصى {m}%)", "Exclu : un trade a fait {v} % du gain (max {m} %)"),
    risk: X("Out: {v}% risked on one trade (max {m}%)", "خارج: خاطرت بـ {v}% في صفقة (الأقصى {m}%)", "Exclu : {v} % risqués sur un trade (max {m} %)"),
  },
  stillNeed: X("To get ranked you still need:", "باش تدخل للترتيب ناقصك:", "Pour être classé il vous faut encore :"),
  rank: X("#", "#", "#"), trader: X("Trader", "المتداول", "Trader"), ret: X("Return", "العائد", "Rendement"),
  dd: X("Max DD", "أقصى DD", "DD max"), win: X("Win rate", "نسبة الربح", "Réussite"), trades: X("Trades", "الصفقات", "Trades"),
  curve: X("Curve", "المنحنى", "Courbe"), profit: X("Profit", "الربح", "Gain"), badge: X("Badge", "الشارة", "Badge"),
  hidden: X("Hidden", "مخفي", "Masqué"),
  master: X("Master", "Master", "Master"), top3: X("Top 3", "Top 3", "Top 3"), top10: X("Top 10", "Top 10", "Top 10"), top50: X("Top 50", "Top 50", "Top 50"),
  rulesTab: X("Rules", "القواعد", "Règles"),
  youRet: X("Return", "العائد", "Retour"), youRules: X("Rules", "القواعد", "Règles"), youTrades: X("Trades", "صفقات", "Trades"),
  youOut: X("Not ranked", "خارج الترتيب", "Non classé"),
  youPreview: X("Preview", "معاينة", "Aperçu"),
  youPreviewWhy: X("A preview of your month: join the league to be ranked", "معاينة لشهرك: ادخل للدوري باش تترتّب", "Aperçu de votre mois : rejoignez la ligue pour être classé"),
  youOther: X("Your account plays in {k}", "حسابك يلعب في {k}", "Votre compte joue en {k}"), youAllOk: X("Every rule kept", "كل القواعد محترمة", "Toutes les règles respectées"),
  seeRules: X("See the rules", "شوف القواعد", "Voir les règles"),
  why: X("Why", "علاش", "Pourquoi"),
  example: X("Example", "مثال", "Exemple"),
  divT: X("Divisions", "الأقسام", "Divisions"),
  divSub: X("A division is a kind of account and a size: you race traders with the same kind and an account of your size (Prop Medium races Prop Medium). Each division has its own Top 50, Top 10, Top 3 and Master.", "القسم = نوع الحساب + الحجم: تتسابق مع متداولين عندهم نفس النوع و حساب قدّ حسابك (Prop متوسط مع Prop متوسط). كل قسم عندو Top 50 و Top 10 و Top 3 و Master متاعو.", "Une division = un type de compte et une taille : vous affrontez le même type et la même taille (Prop Moyen contre Prop Moyen). Chaque division a son Top 50, Top 10, Top 3 et Master."),
  privT: X("Privacy", "الخصوصية", "Confidentialité"),
  joinRule: X("Taking part is your choice: you can leave the competition at any time from your card.", "المشاركة بإختيارك: تنجّم تخرج من المسابقة وقت ما تحب من الكارت متاعك.", "Participer est votre choix : vous pouvez quitter la compétition à tout moment depuis votre carte."),
  w1: X("A deep drawdown means the account was gambled, even if it came back.", "drawdown كبير معناه الحساب تقامر بيه، حتى كان رجع.", "Un gros drawdown veut dire que le compte a été joué, même s'il est revenu."),
  e1: X("+30% with a 25% drop on the way: out.", "+30% أما طاح 25% في الطريق: خارج.", "+30 % avec une chute de 25 % en route : exclu."),
  w2: X("One lucky trade shouldn't win a whole month.", "صفقة وحدة بالحظ ما لازمهاش تربّح شهر كامل.", "Un seul trade chanceux ne doit pas gagner tout un mois."),
  e2: X("$60 of a $100 month from one trade = 60%: out.", "60$ من ربح 100$ جات من صفقة وحدة = 60%: خارج.", "60 $ d'un mois à 100 $ sur un trade = 60 % : exclu."),
  w3: X("Risking a big part of the account on one trade is a bet, not trading.", "تخاطر بجزء كبير من الحساب في صفقة وحدة، هذا رهان موش تداول.", "Risquer une grosse part du compte sur un trade, c'est un pari."),
  e3: X("$150 at risk on a $1,000 account = 15%: out.", "150$ في خطر على حساب 1,000$ = 15%: خارج.", "150 $ en risque sur un compte de 1 000 $ = 15 % : exclu."),
  w4: X("Enough trades and days to show real skill, not one good afternoon.", "صفقات و أيّام كافية باش تبان المهارة، موش عشية وحدة باهية.", "Assez de trades et de jours pour montrer un vrai savoir-faire."),
  e4: X("12 trades all on 3 days: not ranked yet.", "12 صفقة الكل في 3 أيّام: مازلت ما دخلتش.", "12 trades sur 3 jours : pas encore classé."),
  w5: X("Numbers come from the broker, so nobody can type a fake month.", "الأرقام جاية من الـ broker، يعني حتى حد ما ينجّم يكتب شهر مزوّر.", "Les chiffres viennent du courtier : personne ne peut inventer un mois."),
  e5: X("A hand-typed account can journal, but not compete.", "حساب مكتوب باليد ينجّم يستعمل الجورنال، أما ما يشاركش.", "Un compte saisi à la main peut tenir un journal, pas concourir."),
  w6: X("The same return with less risk is the better trading.", "نفس العائد بمخاطرة أقل، هذاكا التداول الأحسن.", "Le même rendement avec moins de risque, c'est mieux trader."),
  e6: X("Two at +12%: 3% DD beats 9% DD.", "زوز بـ +12%: اللي DD متاعو 3% يغلب اللي 9%.", "Deux à +12 % : 3 % de DD bat 9 %."),
  rulesT: X("How the ranking works", "كيفاش يتحسب الترتيب", "Comment marche le classement"),
  rulesSub: X("Ranked by return % on your balance, leverage plays no part. Trade as you like: these guards only keep gambling and cheating out.", "الترتيب بالعائد % على رصيدك، و الـ leverage ما يدخلش. تداول كيف تحب: الشروط هذي تمنع المقامرة و الغش برك.", "Classé au rendement % sur votre solde, sans effet de levier. Tradez comme vous voulez : ces règles écartent seulement le jeu et la triche."),
  r1: X("Max drawdown {m}% in the month", "أقصى drawdown {m}% في الشهر", "Drawdown max {m} % sur le mois"),
  r2: X("No single trade above {m}% of the month's profit", "حتى صفقة ما تفوت {m}% من ربح الشهر", "Aucun trade au-dessus de {m} % du gain du mois"),
  r3: X("No more than {m}% of the account risked on one trade", "ما تخاطرش بأكثر من {m}% من الحساب في صفقة", "Pas plus de {m} % du compte risqué sur un trade"),
  r4: X("At least {t} trades on {d} different days", "على الأقل {t} صفقات في {d} أيام مختلفة", "Au moins {t} trades sur {d} jours différents"),
  r5: X("MT5-synced accounts only, one per division", "حسابات MT5 متزامنة برك، واحد في كل قسم", "Comptes MT5 synchronisés seulement, un par division"),
  r6: X("A tie goes to the smaller drawdown", "كي يتعادلو، يغلب اللي الـ drawdown متاعو أقل", "En cas d'égalité, le plus petit drawdown gagne"),
  privacy: X("Pseudonyms only. Dollar amounts stay hidden unless the trader chooses to show them.", "أسماء مستعارة برك. المبالغ بالدولار مخفية كان ما اختارش المتداول يورّيها.", "Pseudonymes seulement. Les montants restent masqués sauf si le trader choisit de les montrer."),
  legendsSub: X("Last months' Masters", "Masters الأشهر الماضية", "Les Masters des derniers mois"),
  final: X("Final ranking", "الترتيب النهائي", "Classement final"),
  noOne: X("Nobody qualified", "حتى حد ما تأهّل", "Personne de qualifié"),
  verified: X("MT5 verified", "موثّق MT5", "Vérifié MT5"),
};

/** Places shown, like a league table: the podium (1-3), the middle, and the bottom three. */
const PLACES = 26, BOTTOM = 3;
const MEDAL: Record<1 | 2 | 3, string> = { 1: "#e6b84a", 2: "#c3cad4", 3: "#cd8a4b" };
const tierColor = (t: Tier) => (t === "master" ? MEDAL[1] : t === "top3" ? MEDAL[2] : t === "top10" ? "var(--primary)" : "var(--muted)");

const fill = (s: string, v: Record<string, string | number>) => arCounts(s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")));
const pct = (n: number, sign = true) => `${sign && n > 0 ? "+" : ""}${n.toFixed(2)}%`;
const store = (k: string, d: boolean) => { try { const v = localStorage.getItem(k); return v == null ? d : v === "1"; } catch { return d; } };
const keep = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? "1" : "0"); } catch { /* private mode */ } };

/** Where each hero's face sits in its picture (public/heroes, square, black background), as a share of it (x, y). */
const FACE: Record<Hero, [number, number]> = {
  assassin: [0.53, 0.17], elf: [0.5, 0.2], healer: [0.5, 0.17], mage: [0.45, 0.19], rogue: [0.5, 0.2],
  savage: [0.48, 0.18], sniper: [0.5, 0.17], tank: [0.45, 0.13], warrior: [0.55, 0.17], joker: [0.5, 0.2],
};
const PORTRAIT = (h: Hero) => `/heroes/${h}.jpg`;
/** The same hero cut out of its black (transparent WebP), so the card can take the theme's colour. */
/** Heroes drawn looking to the right, away from the data beside them on a podium card. */
const FACES_AWAY = new Set<Hero>(["tank", "assassin"]);
const CUTOUT = (h: Hero) => `/heroes/cut/${h}.webp`;
/** background-position that centres the point c when a fraction v of the picture shows */
const centre = (c: number, v: number) => `${Math.min(100, Math.max(0, ((c - v / 2) / (1 - v)) * 100))}%`;

/** Each hero's own colour, taken from its outfit: the ring round its face in the table. */
const HERO_COLOR: Record<Hero, string> = { assassin: "#dc2626", elf: "#facc15", healer: "#2dd4bf", mage: "#a855f7", rogue: "#6366f1",
  savage: "#f59e0b", sniper: "#22c55e", tank: "#94a3b8", warrior: "#f97316", joker: "#ec4899" };

function HeroAvatar({ hero, size = 40, ring, crowned }: { hero: Hero; size?: number; ring?: string; crowned?: boolean }) {
  const [x, y] = FACE[hero], v = 0.3; // under a third of the picture: the head and shoulders
  return (
    <span className={`lb-hero lb-hero-${hero} relative inline-block shrink-0 rounded-full`} role="img" aria-hidden="true"
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
        backgroundImage: `url(${CUTOUT(hero)})`, backgroundSize: `auto ${100 / v}%`, backgroundRepeat: "no-repeat",
        backgroundPosition: `${centre(x, v)} ${centre(y + 0.04, v)}` }}>
      {/* last month's champion: the Elf worn as a trophy, under a crown */}
      {crowned && <CrownIcon className="lb-crowned pointer-events-none absolute left-1/2 top-0 w-[46%] -translate-x-1/2 -translate-y-[62%] -rotate-12" />}
    </span>
  );
}

/** A gold, silver or bronze medal on its ribbon, the place struck in the middle. */
const METAL: Record<1 | 2 | 3, [string, string, string, string]> = { // light, base, dark, ribbon
  1: ["#fff3c4", "#e6b84a", "#8a6414", "#b3261e"],
  2: ["#ffffff", "#c3cad4", "#5f6875", "#1e4fb3"],
  3: ["#ffd9b0", "#cd8a4b", "#6e3f17", "#2d7a3a"],
};
/** The podium's award: a laurel wreath around the place and "Winner", three small stars under it, in gold, silver
 *  or bronze. Our own drawing, in the manner of classic award badges. */
function WinnerBadge({ n, lang, width = 96 }: { n: 1 | 2 | 3; lang: Lang; width?: number }) {
  const [hi, base, dark] = METAL[n], id = `lb-win-${n}`;
  const suffix = lang === "en" ? ["ST", "ND", "RD"][n - 1] : lang === "fr" ? (n === 1 ? "ER" : "E") : "";
  const word = lang === "ar" ? "الفائز" : lang === "fr" ? "GAGNANT" : "WINNER";
  // leaves in pairs along an arc round the text, from the bottom up the side; the other side is its mirror
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = ((102 + i * 15) * Math.PI) / 180;
    return { x: 60 + 47 * Math.cos(a), y: 50 + 44 * Math.sin(a), r: 102 + i * 15 + 90 };
  });
  const leaves = (flip: boolean) => (
    <g transform={flip ? "translate(120 0) scale(-1 1)" : undefined} fill={`url(#${id})`}>
      <path d={`M${pts[0].x} ${pts[0].y} ` + pts.slice(1).map((p) => `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")} stroke={`url(#${id})`} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.r})`}>
          <ellipse cx="-4.5" cy="-3.5" rx="3" ry="6.8" transform="rotate(-40)" />
          <ellipse cx="4.5" cy="-3.5" rx="3" ry="6.8" transform="rotate(40)" />
        </g>
      ))}
      <ellipse cx={pts[7].x + 1} cy={pts[7].y - 6} rx="2.4" ry="5.2" transform={`rotate(10 ${pts[7].x + 1} ${pts[7].y - 6})`} />
    </g>
  );
  return (
    <svg width={width} height={width * 0.85} viewBox="0 0 120 102" className={`lb-badge lb-badge-${n} overflow-visible`} role="img" aria-label={`#${n} ${word}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hi} /><stop offset="0.5" stopColor={base} /><stop offset="1" stopColor={dark} /></linearGradient>
      </defs>
      {leaves(false)}{leaves(true)}
      <text x="60" y="42" textAnchor="middle" fontSize="28" fontWeight="900" fill={`url(#${id})`} fontFamily="Inter, sans-serif">
        {n}{suffix && <tspan fontSize="11" dy="-14">{suffix}</tspan>}
      </text>
      <path d="M40 51 Q50 47 60 51 T80 51" stroke={`url(#${id})`} strokeWidth="1.4" fill="none" />
      <text x="60" y="67" textAnchor="middle" fontSize={lang === "ar" ? 13 : 11} fontWeight="800" fill={`url(#${id})`} fontFamily="Inter, 'IBM Plex Sans Arabic', sans-serif" letterSpacing={lang === "ar" ? 0 : 0.5}>{word}</text>
      {[52, 60, 68].map((x) => <path key={x} transform={`translate(${x} 78) scale(0.32)`} d="M0-10 L3-3 L10-3 L4 2 L6 9 L0 5 L-6 9 L-4 2 L-10-3 L-3-3Z" fill={`url(#${id})`} />)}
    </svg>
  );
}

/** The hall of legends' frame: the crowned laurel crest the user chose (public/heroes/legend-frame.webp, turned to
 *  gold on a clear background), round the month's Master. */
function LegendFrame({ children, width = 168 }: { children: ReactNode; width?: number }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width, height: width * 1.19 }}>
      <img src="/heroes/legend-frame.webp" alt="" aria-hidden="true" draggable={false} className="lb-badge pointer-events-none absolute inset-0 h-full w-full" />
      <span className="absolute left-1/2 top-[57%] -translate-x-1/2 -translate-y-1/2">{children}</span>
    </span>
  );
}

function Medal({ n, size = 30 }: { n: 1 | 2 | 3; size?: number }) {
  const [hi, base, dark, rib] = METAL[n], id = `lb-medal-${n}`;
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 32 40" role="img" aria-label={`#${n}`}>
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="75%"><stop offset="0" stopColor={hi} /><stop offset="0.55" stopColor={base} /><stop offset="1" stopColor={dark} /></radialGradient>
      </defs>
      <path d="M8 0 L14 0 L18 12 L12 14 Z" fill={rib} /><path d="M24 0 L18 0 L14 12 L20 14 Z" fill={rib} style={{ filter: "brightness(0.8)" }} />
      <circle cx="16" cy="25" r="13" fill={dark} />
      <circle cx="16" cy="25" r="11.6" fill={`url(#${id})`} />
      <circle cx="16" cy="25" r="9" fill="none" stroke={dark} strokeOpacity="0.45" strokeWidth="0.8" strokeDasharray="1.4 1.2" />
      <text x="16" y="29.5" textAnchor="middle" fontSize="12" fontWeight="800" fill={dark}>{n}</text>
    </svg>
  );
}

/** The podium's month curve: a fill fading under it (A), the ring's colours along the line (D), and a light running
 *  along it again and again (E). A losing month uses reds. */
function GlowCurve({ pts, w = 96, h = 20, comet = true, fluid = false }: { pts: number[]; w?: number; h?: number; comet?: boolean; fluid?: boolean }) {
  const id = useId();
  if (pts.length < 2) return null;
  const all = [0, ...pts], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const xy = all.map((v, i) => [(i / (all.length - 1)) * w, h - 2 - ((v - lo) / span) * (h - 4)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const up = pts[pts.length - 1] >= 0;
  const stops = up ? ["#22d3ee", "#4ade80", "#e879f9"] : ["#fb923c", "#f87171", "#e879f9"];
  return (
    <svg width={fluid ? "100%" : w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={fluid ? "none" : undefined} aria-hidden="true" className="lb-gcurve block overflow-visible">
      <defs>
        <linearGradient id={`${id}l`} x1="0" x2="1"><stop offset="0" stopColor={stops[0]} /><stop offset=".5" stopColor={stops[1]} /><stop offset="1" stopColor={stops[2]} /></linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={stops[1]} stopOpacity=".4" /><stop offset="1" stopColor={stops[1]} stopOpacity="0" /></linearGradient>
      </defs>
      <path d={`${d} L${w} ${h} L0 ${h}Z`} fill={`url(#${id}f)`} />
      <path className="lb-gcurve-line" d={d} pathLength={1} vectorEffect="non-scaling-stroke" stroke={`url(#${id}l)`} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {comet && <circle className="lb-gcurve-comet" r="2.6" fill="#fff">
        <animateMotion dur="2.4s" repeatCount="indefinite" path={d} />
      </circle>}
      <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r="2.6" fill={stops[2]} />
    </svg>
  );
}

/** The most traded symbol (badge and name), then "+n". Clicking it opens every symbol of the month: badge, name, trades and
 *  share. The list is placed on the page itself (fixed), so the row's clipping never cuts it. */
function Assets({ list, T, compact }: { list: Asset[]; T: (l: L) => string; compact?: boolean }) {
  const [at, setAt] = useState<{ x: number; y: number; up: boolean } | null>(null);
  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null), key = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", key); addEventListener("scroll", close, true); addEventListener("resize", close);
    return () => { removeEventListener("keydown", key); removeEventListener("scroll", close, true); removeEventListener("resize", close); };
  }, [at]);
  if (!list.length) return null;
  const main = list[0], more = list.length - 1;
  const total = list.reduce((a, b) => a + b.trades, 0) || 1;
  const open = (el: HTMLElement) => {
    const r = el.getBoundingClientRect(), up = r.bottom + 260 > innerHeight;
    setAt({ x: Math.min(r.left, innerWidth - 260), y: up ? r.top - 6 : r.bottom + 6, up });
  };
  return (
    <>
      <button type="button" onClick={(ev) => (at ? setAt(null) : open(ev.currentTarget))} aria-expanded={!!at} aria-label={T(TXT.symbols)}
        className="flex min-w-0 items-center gap-1.5 rounded-full py-0.5 pe-1 hover:bg-[color-mix(in_srgb,var(--text)_8%,transparent)]">
        {compact
          // only the icon: the symbols, their trades and shares are inside it (click); "+n" on its corner
          ? <span className="relative shrink-0" title={main.symbol}><SymbolDot symbol={main.symbol} size={20} />
              {more > 0 && <span dir="ltr" className="absolute -bottom-1 -end-2 grid h-[13px] min-w-[13px] place-items-center rounded-full bg-surface px-0.5 text-[8.5px] font-black text-text ring-1 ring-[color-mix(in_srgb,var(--text)_25%,transparent)]">+{more}</span>}</span>
          : <>
              <span className="shrink-0"><SymbolDot symbol={main.symbol} size={20} /></span>
              <bdi dir="ltr" className="lb-symname min-w-0 truncate text-xs font-semibold text-text">{main.symbol}</bdi>
              {more > 0 && <span dir="ltr" className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--text)_14%,transparent)] px-1 text-[10px] font-bold text-text">+{more}</span>}
            </>}
      </button>
      {at && <>
        <span className="fixed inset-0 z-40" onClick={() => setAt(null)} />
        <div role="dialog" aria-label={T(TXT.symbols)} className="fixed z-50 w-[250px] rounded-xl border border-border bg-surface p-2 shadow-2xl"
          style={{ left: at.x, top: at.up ? undefined : at.y, bottom: at.up ? innerHeight - at.y : undefined }}>
          <p className="px-1 pb-1.5 text-xs font-semibold text-muted">{T(TXT.symbols)} · <bdi dir="ltr">{list.length}</bdi> · <bdi dir="ltr" className="tnum">{total}</bdi> {T(TXT.trades).toLowerCase()}</p>
          <ul className="flex max-h-[220px] flex-col gap-1 overflow-y-auto">
            {list.map((a) => {
              const share = Math.round((a.trades / total) * 100);
              return (
                <li key={a.symbol} className="flex items-center gap-2 rounded-lg px-1 py-1">
                  <SymbolDot symbol={a.symbol} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <bdi dir="ltr" className="font-semibold text-text">{a.symbol}</bdi>
                      <span className="text-xs text-muted"><bdi dir="ltr" className="tnum">{a.trades}</bdi> · <bdi dir="ltr" className="tnum">{share}%</bdi></span>
                    </span>
                    <span className="mt-1 block h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--text)_10%,transparent)]">
                      <span className="block h-full rounded-full bg-[#e6b84a]" style={{ width: `${share}%` }} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </>}
    </>
  );
}

interface Props { lang: Lang; accounts: Account[]; trades: Trade[]; name: string; flows?: CashFlow[] }

/** What the side drawer shows: a page of the history, or the rules. This month's ranking never leaves the screen. */
type Panel = "last" | "legends" | "podium" | "worst" | "rules";
const HISTORY: Panel[] = ["last", "legends", "podium", "worst"];

export default function LeaderboardView({ lang, accounts, trades, name, flows }: Props) {
  const T = (l: L) => l[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const [panel, setPanel] = useState<Panel | null>(null);
  const [profile, setProfile] = useState<Entry | null>(null); // a trader whose profile page is open
  // the real league, from the database (null while loading, or when it cannot be reached: the example then stays)
  const [real, setReal] = useState<League | null>(null);
  const [reload, setReload] = useState(0);
  const [joining, setJoining] = useState(false);
  const [showMoney, setShowMoney] = useState(() => store("mizan-lb-money", false));
  const [localProp, setLocalProp] = useState(() => store("mizan-lb-prop", false));
  const joined = !!real?.me;
  const isProp = real?.me ? real.me.isProp : localProp;
  const [sharing, setSharing] = useState(false);
  const [entered, setEntered] = useState(false); // the arena entry comes first, every time the board is opened

  const now = new Date();
  const month = monthKey(now), lastMonth = monthKey(now, 1);
  const mt5 = accounts.filter((a) => a.platform === "mt5");
  const [accId, setAccId] = useState<string>(() => (mt5[0] ?? accounts[0])?.id ?? "");
  // once in the league, your entry is the account you joined with
  const acc = accounts.find((a) => a.id === (real?.me?.accountId ?? accId)) ?? mt5[0] ?? accounts[0];
  const pastMonths = useMemo(() => Array.from({ length: 6 }, (_, i) => monthKey(now, i + 1)), [month]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let on = true;
    loadLeague(month, pastMonths).then((l) => on && setReal(l)).catch(() => on && setReal(null));
    return () => { on = false; };
  }, [month, pastMonths, reload]);

  const hero = useMemo<Hero>(() => (analyzeMonth(trades, month, accounts, flows)?.primary as Hero | undefined) ?? "savage", [trades, month, accounts, flows]);
  const mine = useMemo<Entry | null>(() => (acc ? entryOf(acc, trades, month, { name: name || T(TXT.you), hero, showMoney, prop: isProp }) : null),
    [acc, trades, month, name, hero, showMoney, isProp]);

  const [kind, setKind] = useState<Kind>(() => mine?.kind ?? "live");
  const [size, setSize] = useState<Size>(() => mine?.size ?? "small");
  // The database's table for the kind: one per kind of account, no size split and no Ligue 1 / 2 yet. Until it has
  // LEAGUE_MIN real traders, sample traders fill it (the database drops them by itself at 4). With no database
  // (offline, or the SQL not run yet), the page's own example stays.
  const board = real?.board[kind] ?? [];
  const live = board.length > 0;
  const nReal = realCount(board);
  const open = nReal >= LEAGUE_MIN;
  const preview = !live; // in the example, your own month is shown among the sample traders, joined or not
  // the two leagues: this month's Ligue 1 is last month's top 26 of the division (your own month included)
  const l1 = useMemo(() => ligueOne(kind, size, month, preview && acc ? entryOf(acc, trades, lastMonth, { name: name || T(TXT.you), hero, showMoney, prop: isProp }) : null),
    [kind, size, month, joined, acc, trades, name, hero, showMoney, isProp]); // eslint-disable-line react-hooks/exhaustive-deps
  const myLeague: 1 | 2 = mine && l1.has(mine.id) ? 1 : 2;
  const [league, setLeague] = useState<1 | 2>(() => (mine ? myLeague : 1));
  const inLeague = (e: Entry) => live || (league === 1 ? l1.has(e.id) : !l1.has(e.id));
  const field = useMemo(() => {
    if (live) {
      const list = board.map((e) => (e.me ? { ...e, hero } : e)); // your own row wears your GLORIA hero
      // not in yet: your own month as a preview among the samples
      return !joined && !open && mine && mine.kind === kind ? [...list, { ...mine, profit: null }] : list;
    }
    const list = demoField(kind, size, month);
    return (preview && mine && mine.kind === kind && mine.size === size ? [...list, mine] : list).filter(inLeague);
  }, [kind, size, month, joined, mine, league, l1, live, board, open, hero]); // eslint-disable-line react-hooks/exhaustive-deps
  const ranked = useMemo(() => rank(field), [field]);
  // where the table stood when the week began
  const week = weekStart(now);
  const moves = useMemo(() => {
    // the real league: the database recomputes every trader's place as it stood 7 days ago
    if (live) return new Map<string, Move>(ranked.map((e) => [e.id, { from: e.prevRank ?? null, by: e.prevRank ? e.prevRank - e.rank : 0 }]));
    const before = demoLastWeek(demoField(kind, size, month), week);
    if (preview && acc && mine && mine.kind === kind && mine.size === size) before.push(entryOf(acc, trades, month, { name: mine.name, hero: mine.hero, showMoney, prop: isProp, until: week }));
    return movesOf(ranked, rank(before.filter(inLeague)));
  }, [kind, size, month, week, joined, acc, mine, ranked, trades, showMoney, isProp, live]); // eslint-disable-line react-hooks/exhaustive-deps
  const climber = useMemo(() => biggestClimber(moves, ranked.slice(0, PLACES).map((e) => e.id)), [moves, ranked]);
  const faller = useMemo(() => biggestFaller(moves, ranked.slice(0, PLACES).map((e) => e.id)), [moves, ranked]);
  const myRank = ranked.find((r) => r.me);
  const top = ranked.slice(0, 3);
  // Ligue 1's relegation zone: its last 3 ranked places (fewer than 26 are ranked when some break a rule)
  const downFrom = Math.max(4, Math.min(PLACES, ranked.length) - BOTTOM + 1);
  // Ligue 1 shows its 26 places; Ligue 2 shows everyone in it
  const lg: 0 | 1 | 2 = live ? 0 : league; // 0: one table, everyone in it
  const rows = lg === 1 ? ranked.slice(3, PLACES) : ranked.slice(3);
  if (lg === 1 && myRank && myRank.rank > PLACES) rows.push(myRank); // still shown when outside the table, under it
  const division = live ? T(TXT[kind]) : `${T(TXT[kind])} ${T(TXT[size])}`;

  // last month, for the history drawer: the final table, your own month included
  const lastRanked = useMemo(() => {
    if (panel !== "last") return [];
    if (live) return rank(real?.past[lastMonth]?.[kind] ?? []).slice(0, PLACES);
    const list = demoField(kind, size, lastMonth);
    if (preview && acc) {
      const m = entryOf(acc, trades, lastMonth, { name: name || T(TXT.you), hero, showMoney, prop: isProp });
      if (m.kind === kind && m.size === size) list.push(m);
    }
    return rank(list).slice(0, PLACES);
  }, [panel, kind, size, lastMonth, joined, acc, trades, name, hero, showMoney, isProp, live, real]); // eslint-disable-line react-hooks/exhaustive-deps

  const flip = (k: string, set: (v: boolean) => void) => (v: boolean) => { keep(k, v); set(v); };

  const shareText = myRank ? `${fill(T(TXT.rankIs), { n: myRank.rank, d: division })} · ${pct(myRank.returnPct)} · Mizan` : `${T(TXT.title)} · Mizan`;
  const monthName = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString(lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-US", { month: "long", year: "numeric" });
  const shareInfo = useMemo(() => mine && {
    name: mine.name, hero: mine.hero, rank: joined && myRank ? myRank.rank : null, division: `${T(TXT[mine.kind])} ${T(TXT[mine.size])}`, month: monthName,
    returnPct: mine.returnPct, maxDD: mine.maxDD, winRate: mine.winRate, trades: mine.trades, rtl: lang === "ar",
    labels: { title: T(TXT.title), notRanked: T(TXT.notRanked), dd: "DD", win: T(TXT.win), trades: T(TXT.trades) },
  }, [mine, myRank, joined, monthName, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!panel) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setPanel(null);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [panel]);

  const money = (e: Entry) => e.profit == null
    ? <span className="inline-flex items-center gap-1 text-xs text-muted"><Lock size={12} />{T(TXT.hidden)}</span>
    : <bdi dir="ltr" className="font-semibold tnum" style={{ color: e.profit >= 0 ? "var(--profit)" : "var(--loss)" }}>{fmtMoney(e.profit, { sign: true, cents: true, currency: "USD" })}</bdi>;

  // The way in: the GLORIA arena (its trailer full screen the first time, then in the page); the seal opens the board.
  if (!entered) return (
    <Suspense fallback={<div className="w-full rounded-3xl border border-border bg-black" style={{ height: "max(420px, calc(100dvh - 7.5rem))" }} />}>
      <EntryScene onEnter={() => setEntered(true)} />
    </Suspense>
  );

  const past = panel === "podium" || panel === "legends"
    ? live ? pastMonths.map((m) => ({ month: m, top: rank(real?.past[m]?.[kind] ?? []).slice(0, 3) })) : pastPodiums(kind, size, now) : [];
  // a trader's past seasons: the kept final tables in the real league
  const historyFor = (e: Entry) => live
    ? pastMonths.map((m) => { const r = rank(real?.past[m]?.[kind] ?? []), hit = r.find((x) => x.id === e.id); return { month: m, rank: hit?.rank ?? null, returnPct: hit?.returnPct ?? null, of: r.length }; })
    : historyOf(e.id, e.kind, e.size, now, 6, e.me && acc ? (m) => entryOf(acc, trades, m, { name: e.name, hero: e.hero, showMoney, prop: isProp }) : undefined);
  const histName = (p: Panel) => T(p === "last" ? TXT.lastMonth : p === "legends" ? TXT.legends : p === "podium" ? TXT.vPodium : p === "worst" ? TXT.vWorst : TXT.rulesTab);
  const inHistory = !!panel && panel !== "rules";

  return (
    <div className={`flex w-full flex-col gap-4 transition-[padding] duration-300 ${panel ? "lg:pe-[min(40vw,760px)]" : ""}`}>
      {sharing && shareInfo && <LeaderboardShare info={shareInfo} face={FACE[shareInfo.hero]} text={shareText} onClose={() => setSharing(false)}
        words={{ title: T(TXT.shareTitle), download: T(TXT.download), share: T(TXT.share), copy: T(TXT.copyText), copied: T(TXT.copied), close: T(TXT.closeW) }} />}
      {/* every filter in one bar */}
      <section className="flex flex-wrap items-center gap-2">
        {/* one command bar: the filters split by thin lines; a gold dot marks a filter moved off its default */}
        <div className="flex flex-wrap items-stretch rounded-2xl border border-border bg-surface [&>*+*]:border-s [&>*+*]:border-border [&>*:first-child>button]:rounded-s-2xl [&>*:last-child>button]:rounded-e-2xl">
          <Pick icon={<Wallet size={15} />} label={T(TXT.fKind)} value={kind} set={setKind} changed={kind !== (mine?.kind ?? "live")} options={KINDS.map((k) => [k, T(TXT[k]), T(TXT[`${k}R` as const]), mine?.kind === k] as const)} />
          {!live && <Pick icon={<PieChart size={15} />} label={T(TXT.fSize)} value={size} set={setSize} changed={size !== (mine?.size ?? "small")} options={SIZES.map((z) => [z, T(TXT[z]), T(TXT[`${z}R` as const]), mine?.size === z] as const)} />}
          <Pick icon={<History size={15} />} label={T(TXT.history)} value={(inHistory ? panel : "") as Panel | ""} set={(v) => v && setPanel(v)} changed={inHistory} empty="—"
            options={HISTORY.map((p) => [p, histName(p)] as const)} />
          <span className="relative flex">
            <button type="button" onClick={() => setPanel(panel === "rules" ? null : "rules")} aria-pressed={panel === "rules"}
              className="group/pick relative inline-flex min-h-[42px] items-center gap-2 px-4 text-sm transition-colors hover:bg-[color-mix(in_srgb,var(--text)_4%,transparent)]">
              {panel === "rules" ? <span className="h-[7px] w-[7px] rounded-full bg-[#e6b84a] shadow-[0_0_8px_#e6b84a]" /> : <BookOpen size={15} className="text-muted" />}
              <span className="font-semibold text-text">{T(TXT.rulesTab)}</span>
              <span className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#e6b84a] transition-opacity ${panel === "rules" ? "opacity-100" : "opacity-0 group-hover/pick:opacity-100"}`} />
            </button>
          </span>
        </div>
        {/* the two leagues; your own league is marked with a dot */}
        {!live && <div role="tablist" aria-label={`${T(TXT.lg1)} / ${T(TXT.lg2)}`} className="flex rounded-2xl border border-border bg-surface p-1">
          {([1, 2] as const).map((l) => (
            <button key={l} type="button" role="tab" aria-selected={league === l} onClick={() => { setLeague(l); setProfile(null); }}
              className={`lb-lg relative inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold transition ${league === l ? `lb-lg-on${l}` : "text-muted hover:text-text"}`}>
              {l === 1 && <span aria-hidden="true">♛</span>}{T(l === 1 ? TXT.lg1 : TXT.lg2)}
              {mine && myLeague === l && <span className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#4ade80] shadow-[0_0_6px_#4ade80]" title={T(TXT.you)} />}
            </button>
          ))}
        </div>}
        {/* the daily refresh, centred in the free space of the bar */}
        <span className="mx-auto hidden xl:flex"><DailyUpdate T={T} /></span>
        <span className="flex items-center gap-2">
          {mine && <YouCard e={live && joined ? myRank ?? mine : mine} place={lg === 0 || league === myLeague ? myRank?.rank ?? null : null} of={ranked.length} T={T} league={lg === 0 ? undefined : myLeague}
            statusWhy={live && !joined ? T(TXT.youPreviewWhy) : undefined} status={live && !joined ? T(TXT.youPreview) : mine.kind !== kind ? fill(T(TXT.youOther), { k: T(TXT[mine.kind]) }) : undefined} />}
          {mine && myRank && <JumpTicket place={myRank.rank} color={HERO_COLOR[mine.hero]} T={T} />}
          {mine && (
            <Menu label={T(TXT.mySettings)} icon={<Settings2 size={15} />}>
              {mt5.length > 1 && !joined && (
                <select value={acc?.id} onChange={(e) => setAccId(e.target.value)} aria-label={T(TXT.account)} className="min-h-[36px] w-full rounded-lg border border-border bg-surface px-2 text-sm text-text">
                  {mt5.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              )}
              {joined
                ? <button type="button" onClick={() => leaveLeague().then(() => setReload((n) => n + 1)).catch(() => alert(T(TXT.failed)))}
                    className="min-h-[36px] w-full rounded-lg border border-border px-3 text-start text-sm text-muted hover:text-[var(--loss)]">{T(TXT.leave)}</button>
                : <button type="button" onClick={() => setJoining(true)} className="inline-flex min-h-[36px] w-full items-center gap-2 rounded-lg bg-[#e6b84a]/15 px-3 text-sm font-bold text-[#e6b84a] hover:bg-[#e6b84a]/25"><Check size={14} />{T(TXT.joinTitle)}</button>}
              {!live && <Toggle on={showMoney} set={flip("mizan-lb-money", setShowMoney)} label={T(TXT.showMoney)} icon={<EyeOff size={14} />} />}
              {!joined && <Toggle on={localProp} set={flip("mizan-lb-prop", setLocalProp)} label={T(TXT.isProp)} icon={<ShieldCheck size={14} />} />}
            </Menu>
          )}
          {shareInfo && <button type="button" onClick={() => setSharing(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-[#1a1205] shadow-[0_0_14px_-6px_#e6b84a] transition hover:brightness-110"
            style={{ background: "linear-gradient(135deg, #f3d27a, #e6b84a 50%, #b98a22)" }}>
            <Share2 size={14} />{T(TXT.share)}
          </button>}
        </span>
      </section>

      {/* until the division has enough real traders: say so, and that the table is an example */}
      {!open && real && (
        <section className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[#e6b84a]/35 bg-[#e6b84a]/[0.06] px-4 py-3">
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: LEAGUE_MIN }, (_, i) => <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < nReal ? "bg-[#e6b84a] shadow-[0_0_6px_#e6b84a]" : "border border-[#e6b84a]/50"}`} />)}
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <b className="text-text">{fill(T(TXT.starts), { n: nReal, m: LEAGUE_MIN })}</b> <span className="text-muted">· {T(TXT[kind])} · {T(TXT.startsSub)}</span>
          </span>
          {!joined && acc && <button type="button" onClick={() => setJoining(true)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-[#1a1205] transition hover:brightness-110"
            style={{ background: "linear-gradient(135deg, #f3d27a, #e6b84a 50%, #b98a22)" }}><Check size={14} />{T(TXT.joinTitle)}</button>}
        </section>
      )}
      {joining && <JoinDialog T={T} accounts={accounts} first={acc?.id ?? ""} prop={localProp} name={name}
        onClose={() => setJoining(false)} onJoined={() => { setJoining(false); setReload((n) => n + 1); }} />}

      {/* a trader's profile page, in place of the podium and the table */}
      {profile && <TraderProfile e={profile} place={ranked.find((r) => r.id === profile.id)?.rank ?? null} of={ranked.length} division={division} lang={lang} T={T}
        onBack={() => setProfile(null)}
        history={historyFor(profile)} />}

      {/* this month: always on screen */}
      {!profile && top.length > 0 && (
        <section className={`grid gap-4 lg:items-end ${panel ? "xl:grid-cols-[1fr_1.25fr_1fr]" : "lg:grid-cols-[1fr_1.25fr_1fr]"}`}>
          {[top[1], top[0], top[2]].map((e) => e && <Podium key={e.id} e={e} T={T} lang={lang} onOpen={() => setProfile(e)} best={top[0]?.returnPct ?? 0} money={money} move={<MoveMark m={moves.get(e.id)} now={e.rank} T={T} light />} />)}
        </section>
      )}

      {/* list: compact rows, two columns only when each row still has room (1680px and up, drawer closed) */}
      {/* Ligue 2: the podium is the promotion zone, the line under it says so */}
      {!profile && lg === 2 && ranked.length > MOVE && <ol className="-my-1"><ZoneLine kind="up" T={T} /></ol>}
      {!profile && <section className={`grid gap-x-4 gap-y-1.5 ${panel ? "" : "min-[1680px]:grid-cols-2"}`}>
        {(panel ? [rows] : [rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))]).map((col, ci) => (
          <ol key={ci} className="flex flex-col gap-1.5">
            {col.map((e) => {
              const low = lg === 1 && e.rank >= downFrom && e.rank <= PLACES;
              return <Fragment key={e.id}><Row e={e} T={T} money={money} low={low} first={lg === 1 && e.rank === downFrom} onOpen={() => setProfile(e)}
                move={<MoveMark m={moves.get(e.id)} now={e.rank} T={T} />} climber={e.id === climber} faller={e.id === faller} />
                {lg === 1 && e.rank === 10 && rows.some((x) => x.rank === 11) && <ZoneLine kind="top" T={T} />}</Fragment>;
            })}
          </ol>
        ))}
      </section>}

      {/* the side drawer: history or rules, beside the ranking */}
      {panel && <>
        <span className="fixed inset-0 z-40" onClick={() => setPanel(null)} aria-hidden="true" />
        <aside role="dialog" aria-label={histName(panel)}
          className="lb-drawer fixed inset-y-0 end-0 z-50 flex w-full flex-col border-s border-border bg-surface shadow-2xl sm:w-[min(40vw,760px)] sm:min-w-[440px]">
          <header className="flex items-center gap-2 border-b border-border px-4 py-3">
            {panel === "rules" ? <BookOpen size={18} className="text-[#e6b84a]" /> : <History size={18} className="text-[#e6b84a]" />}
            <h2 className="text-base font-bold text-text">{panel === "rules" ? T(TXT.rulesTab) : T(TXT.history)}</h2>
            <span className="text-sm text-muted">· {division}</span>
            <button type="button" onClick={() => setPanel(null)} aria-label={T(TXT.closeW)} className="ms-auto rounded-lg p-1.5 text-muted hover:text-text"><Close size={18} /></button>
          </header>
          {inHistory && (
            <nav className="flex gap-1 border-b border-border px-3 py-2" role="tablist">
              {HISTORY.map((p) => (
                <button key={p} type="button" role="tab" aria-selected={panel === p} onClick={() => setPanel(p)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${panel === p ? "bg-[#e6b84a]/15 text-[#e6b84a]" : "text-muted hover:text-text"}`}>{histName(p)}</button>
              ))}
            </nav>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {panel === "rules" ? <RulesPage T={T} narrow />

            : panel === "last" ? (
              <ol className="flex flex-col gap-1.5">
                <p className="px-1 pb-1 text-sm text-muted">{T(TXT.final)} · <bdi dir="ltr">{lastMonth}</bdi></p>
                {lastRanked.map((e) => <Row key={e.id} e={e} T={T} money={money} low={e.rank > PLACES - BOTTOM} first={e.rank === PLACES - BOTTOM + 1} />)}
              </ol>
            )

            : panel === "legends" ? (
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                {past.map(({ month: m, top: [master] }) => (
                  <div key={m} className="flex flex-col items-center gap-2 rounded-2xl border border-[#e6b84a]/30 bg-[#e6b84a]/5 p-4 text-center">
                    <bdi dir="ltr" className="text-xs font-semibold text-muted">{m}</bdi>
                    {master ? <>
                      <LegendFrame><HeroAvatar hero={master.hero} size={92} ring={MEDAL[1]} crowned={master.crowned} /></LegendFrame>
                      <bdi dir="ltr" className="font-bold text-text">@{master.name}</bdi>
                      <bdi dir="ltr" className="text-sm font-bold tnum" style={{ color: "var(--profit)" }}>{pct(master.returnPct)}</bdi>
                    </> : <span className="text-sm text-muted">{T(TXT.noOne)}</span>}
                  </div>
                ))}
              </div>
            )

            : panel === "podium" ? (
              <div className="grid gap-3 xl:grid-cols-2">
                {past.map(({ month: m, top: t3 }) => (
                  <div key={m} className="rounded-2xl border border-border p-3">
                    <bdi dir="ltr" className="text-xs font-semibold text-muted">{m}</bdi>
                    {t3.length < 3 ? <p className="mt-2 text-sm text-muted">{T(TXT.noOne)}</p> : (
                      <ol className="mt-2 flex flex-col gap-2">
                        {[t3[1], t3[2]].map((e) => (
                          <li key={e.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5" style={{ background: `color-mix(in srgb, ${MEDAL[e.rank as 2 | 3]} 10%, transparent)` }}>
                            <Medal n={e.rank as 2 | 3} size={26} />
                            <HeroAvatar hero={e.hero} size={40} ring={MEDAL[e.rank as 2 | 3]} crowned={e.crowned} />
                            <span className="min-w-0 flex-1">
                              <bdi dir="ltr" className="block truncate text-sm font-bold text-text">@{e.name}</bdi>
                              <span className="text-xs text-muted">{T(e.rank === 2 ? TXT.second : TXT.third)}</span>
                            </span>
                            <bdi dir="ltr" className="font-extrabold tnum" style={{ color: "var(--profit)" }}>{pct(e.returnPct)}</bdi>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                ))}
              </div>
            )

            : (
              <ol className="flex flex-col gap-1.5">
                <p className="px-1 pb-1 text-sm text-muted">{T(TXT.worstSub)}</p>
                {worst(field).map((e, i) => (
                  <li key={e.id} className={`grid grid-cols-[2.25rem_2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2 sm:grid-cols-[2.25rem_2.5rem_minmax(0,1fr)_auto_90px] ${e.me ? "border-[#e6b84a]/60 bg-[#e6b84a]/10" : "border-border bg-surface"}`}>
                    <bdi dir="ltr" className="text-center text-sm font-bold text-muted tnum">{i + 1}</bdi>
                    <HeroAvatar hero={e.hero} size={40} ring={HERO_COLOR[e.hero]} crowned={e.crowned} />
                    <div className="min-w-0">
                      <bdi dir="ltr" className="block truncate text-sm font-semibold text-text">@{e.name}</bdi>
                      <p className="mt-0.5 flex flex-wrap gap-1">
                        {e.out.length ? e.out.map((b) => <span key={b} className="rounded-full bg-[color-mix(in_srgb,var(--loss)_14%,transparent)] px-2 text-[11px] font-semibold" style={{ color: "var(--loss)" }}>{T(TXT.outTag[b])}</span>)
                          : <span className="text-[11px] text-muted">{T(TXT.stillRanked)}</span>}
                      </p>
                    </div>
                    <div className="text-end">
                      <bdi dir="ltr" className="block text-base font-extrabold tnum" style={{ color: e.returnPct >= 0 ? "var(--profit)" : "var(--loss)" }}>{pct(e.returnPct)}</bdi>
                      <p className="lb-sub text-[12px]" title={`Max DD ${e.maxDD.toFixed(1)}% · ${T(TXT.winRate)} ${e.winRate}%`}><bdi dir="ltr" className="tnum">DD {e.maxDD.toFixed(1)}%</bdi> · <bdi dir="ltr" className="tnum">{e.winRate}%</bdi> {T(TXT.winShort)}</p>
                    </div>
                    <span className="hidden sm:block"><GlowCurve pts={e.curve} w={90} h={30} comet={false} /></span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </>}
    </div>
  );
}

/** Joining the real league: the account, an optional league name, and whether it is a prop-firm account. */
function JoinDialog({ T, accounts, first, prop, name, onClose, onJoined }: { T: (l: L) => string; accounts: Account[]; first: string; prop: boolean; name: string; onClose: () => void; onJoined: () => void }) {
  const [acc, setAcc] = useState(first), [pseudo, setPseudo] = useState(""), [isProp, setIsProp] = useState(prop);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  const list = [...accounts].sort((a, b) => Number(b.platform === "mt5") - Number(a.platform === "mt5"));
  const go = () => { setBusy(true); setErr(false); joinLeague(acc, pseudo.trim(), isProp).then(onJoined).catch(() => { setErr(true); setBusy(false); }); };
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <form role="dialog" aria-label={T(TXT.joinTitle)} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (!busy && acc) go(); }}
        className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-[#e6b84a]/40 bg-surface p-5 shadow-2xl">
        <h2 className="text-lg font-extrabold text-text">{T(TXT.joinTitle)}</h2>
        <p className="text-sm text-muted">{T(TXT.joinWhy)}</p>
        <label className="flex flex-col gap-1 text-sm font-semibold text-text">{T(TXT.account)}
          <select value={acc} onChange={(e) => setAcc(e.target.value)} className="min-h-[40px] rounded-lg border border-border bg-surface px-2 font-normal">
            {list.map((a) => <option key={a.id} value={a.id}>{a.name}{a.platform === "mt5" ? " · MT5" : ""}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-text">{T(TXT.pseudo)}
          <input value={pseudo} onChange={(e) => setPseudo(e.target.value.slice(0, 24))} placeholder={name || T(TXT.pseudoHint)} dir="auto"
            className="min-h-[40px] rounded-lg border border-border bg-surface px-3 font-normal" />
          <span className="text-xs font-normal text-muted">{T(TXT.pseudoHint)}</span>
        </label>
        <label className="flex items-center gap-2 text-sm text-text"><input type="checkbox" checked={isProp} onChange={(e) => setIsProp(e.target.checked)} />{T(TXT.isProp)}</label>
        <p className="text-xs text-muted">{T(TXT.noCity)}</p>
        {err && <p className="text-sm" style={{ color: "var(--loss)" }}>{T(TXT.failed)}</p>}
        <div className="mt-1 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-[40px] rounded-xl px-4 text-sm font-semibold text-muted hover:text-text">{T(TXT.cancel)}</button>
          <button type="submit" disabled={busy || !acc || (pseudo.trim().length === 1)} className="min-h-[40px] rounded-xl px-5 text-sm font-bold text-[#1a1205] disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, #f3d27a, #e6b84a 50%, #b98a22)" }}>{T(TXT.joinGo)}</button>
        </div>
      </form>
    </div>
  );
}

/** A filter: a small button that shows its label and current choice, and opens the choices under it. */
function Pick<V extends string>({ label, value, set, options, icon, changed, empty }: { label: string; value: V | ""; set: (v: V) => void; options: readonly (readonly [V, string, string?, boolean?])[]; icon?: ReactNode; changed?: boolean; empty?: string }) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o[0] === value);
  return (
    <span className="relative flex">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}
        className="group/pick relative inline-flex min-h-[42px] items-center gap-2 px-4 text-sm transition-colors hover:bg-[color-mix(in_srgb,var(--text)_4%,transparent)]">
        {changed ? <span className="h-[7px] w-[7px] rounded-full bg-[#e6b84a] shadow-[0_0_8px_#e6b84a]" /> : <span className="text-muted">{icon}</span>}
        <span className="text-muted">{label}</span>
        <span className="font-semibold text-text">{cur?.[1] ?? empty}</span>
        <ChevronDown size={14} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        <span className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#e6b84a] transition-opacity ${open ? "opacity-100" : "opacity-0 group-hover/pick:opacity-100"}`} />
      </button>
      {open && <>
        <span className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
        <ul role="listbox" className="absolute start-0 top-full z-40 mt-1 min-w-[200px] rounded-xl border border-border bg-surface p-1 shadow-xl">
          {options.map(([v, text, hint, mineHere]) => (
            <li key={v}>
              <button type="button" role="option" aria-selected={v === value} onClick={() => { set(v); setOpen(false); }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm ${v === value ? "bg-[#e6b84a]/15 font-semibold text-text" : "text-text hover:bg-primary-tint"}`}>
                <span className="flex-1">{text}{hint && <span className="block text-xs font-normal text-muted">{hint}</span>}</span>
                {mineHere && <span className="h-1.5 w-1.5 rounded-full bg-[#e6b84a]" title="You" />}
                {v === value && <Check size={14} className="text-[#e6b84a]" />}
              </button>
            </li>
          ))}
        </ul>
      </>}
    </span>
  );
}

/** The trader's own settings, folded into one button. */
function Menu({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={label} title={label}
        className={`inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border bg-surface text-text transition-colors ${open ? "border-[#e6b84a]/70" : "border-border hover:border-[#e6b84a]/50"}`}>
        {icon}
      </button>
      {open && <>
        <span className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
        <div role="menu" className="absolute end-0 top-full z-40 mt-1 flex w-[260px] flex-col gap-1.5 rounded-xl border border-border bg-surface p-2 shadow-xl [&>button]:w-full">
          <p className="px-1 text-xs font-semibold text-muted">{label}</p>
          {children}
        </div>
      </>}
    </span>
  );
}

function RulesPage({ T, narrow }: { T: (l: L) => string; narrow?: boolean }) {
  const rules: [string, L, L][] = [
    [fill(T(TXT.r1), { m: RULES.maxDrawdown }), TXT.w1, TXT.e1],
    [fill(T(TXT.r2), { m: RULES.maxTradeShare }), TXT.w2, TXT.e2],
    [fill(T(TXT.r3), { m: RULES.maxRisk }), TXT.w3, TXT.e3],
    [fill(T(TXT.r4), { t: RULES.minTrades, d: RULES.minDays }), TXT.w4, TXT.e4],
    [T(TXT.r5), TXT.w5, TXT.e5],
    [T(TXT.r6), TXT.w6, TXT.e6],
  ];
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-[#e6b84a]/35 bg-[#e6b84a]/5 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text"><Info size={18} className="text-[#e6b84a]" />{T(TXT.rulesT)}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">{T(TXT.rulesSub)}</p>
      </section>
      <section className={`grid gap-3 ${narrow ? "xl:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"}`}>
        {rules.map(([title, why, ex], i) => (
          <article key={i} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4">
            <h3 className="flex items-start gap-2 text-base font-bold text-text">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#e6b84a]/15 text-xs text-[#e6b84a]">{i + 1}</span>{title}
            </h3>
            <p className="text-sm text-muted"><span className="font-semibold text-text">{T(TXT.why)}{T(COLON)} </span>{T(why)}</p>
            <p className="mt-auto rounded-xl bg-[color-mix(in_srgb,var(--text)_5%,transparent)] px-3 py-2 text-sm text-text"><span className="font-semibold text-[#e6b84a]">{T(TXT.example)}{T(COLON)} </span>{T(ex)}</p>
          </article>
        ))}
      </section>
      <section className={`grid gap-3 ${narrow ? "" : "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"}`}>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <h3 className="text-base font-bold text-text">{T(TXT.divT)}</h3>
          <p className="mt-1 text-sm text-muted">{T(TXT.divSub)}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[...KINDS, ...SIZES].map((d) => (
              <div key={d} className="rounded-xl border border-border px-3 py-2">
                <p className="text-sm font-bold text-text">{T(TXT[d])}</p>
                <p className="text-xs text-muted">{T(TXT[`${d}R` as const])}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-text"><Lock size={15} className="text-[#e6b84a]" />{T(TXT.privT)}</h3>
          <p className="mt-2 text-sm text-text">{T(TXT.privacy)}</p>
          <p className="mt-2 text-sm text-muted">{T(TXT.joinRule)}</p>
        </div>
      </section>
    </div>
  );
}

function Toggle({ on, set, label, icon }: { on: boolean; set: (v: boolean) => void; label: string; icon: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)}
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-colors ${on ? "border-[#e6b84a]/60 bg-[#e6b84a]/12 text-text" : "border-border text-muted hover:text-text"}`}>
      {icon}{label}
    </button>
  );
}

/** One rank in the list: rank, face, name with trades and assets under it, return with DD and win rate under it,
 *  curve, profit, badge. Everything sits close so a row reads in one glance. */
/** This week's move: arrows (one for 1-2 places, two pressed together for 3+), how many places, NEW or a dash.
 *  Hovering shows where the trader stood when the week began. */
function MoveMark({ m, now, T, light }: { m: Move | undefined; now: number; T: (l: L) => string; light?: boolean }) {
  if (!m) return null;
  if (m.from == null) return <span className="lb-new rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-400">{T(TXT.isNew)}</span>;
  const tip = fill(T(TXT.moveTip), { a: m.from, b: now });
  if (m.by === 0) return <span title={tip} className={`lb-dash ${light ? "text-white/60" : "text-muted"}`}><Minus size={14} /></span>;
  const up = m.by > 0, n = Math.abs(m.by), Icon = up ? ChevronUp : ChevronDown;
  return (
    <span className="group/mv relative inline-flex items-center gap-0.5" style={{ color: up ? "var(--profit)" : "var(--loss)" }}>
      <span className={`flex flex-col items-center leading-none ${up ? "lb-up" : "lb-down"}`}>
        <Icon size={15} strokeWidth={3} />
        {n >= 3 && <Icon size={15} strokeWidth={3} className="-mt-[9px]" />}
      </span>
      <bdi dir="ltr" className="text-xs font-bold tnum">{n}</bdi>
      <span role="tooltip" className="pointer-events-none absolute bottom-full start-0 z-20 mb-1 hidden whitespace-nowrap rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-text shadow-lg group-hover/mv:block">{tip}</span>
    </span>
  );
}

/** A ticket at the screen's bottom corner, in your hero's colour, while your own row is off screen: a click scrolls
 *  to your row and makes it glow. Hidden as soon as your row is in view. */
function JumpTicket({ place, color, T }: { place: number; color: string; T: (l: L) => string }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = document.querySelector("[data-lb-me]");
    if (!el) { setAway(false); return; }
    const io = new IntersectionObserver(([en]) => setAway(!en.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [place]);
  const go = () => {
    const el = document.querySelector<HTMLElement>("[data-lb-me]");
    if (!el) return;
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    el.classList.remove("lb-flash"); void el.offsetWidth; el.classList.add("lb-flash");
    setTimeout(() => el.classList.remove("lb-flash"), 2000);
  };
  return (
    <button type="button" onClick={go} aria-label={`${T(TXT.myPlace)} #${place}`} aria-hidden={!away} tabIndex={away ? 0 : -1}
      className={`lb-ticket fixed bottom-6 end-6 z-30 flex h-11 rtl:bottom-[72px] items-stretch ${away ? "lb-ticket-on" : ""}`} style={{ ["--tk" as string]: color }}>
      <span className="lb-ticket-a grid place-items-center px-3 text-base font-black tnum" dir="ltr">#{place}</span>
      <span className="lb-ticket-b flex items-center gap-1.5 px-3 text-sm font-bold">{T(TXT.myPlace)}<span className="lb-ticket-ar">↓</span></span>
    </button>
  );
}

/** Each hero's class name, shown on the profile. */
const CLASS: Record<Hero, L> = {
  savage: X("Savage", "المتوحّش", "Sauvage"), rogue: X("Rogue", "المتسلّل", "Voleur"), warrior: X("Warrior", "المحارب", "Guerrier"),
  sniper: X("Sniper", "القنّاص", "Tireur"), tank: X("Guardian", "الحارس", "Gardien"), healer: X("Healer", "المعالج", "Soigneur"),
  mage: X("Mage", "الساحر", "Mage"), assassin: X("Assassin", "القاتل", "Assassin"), elf: X("Elf", "الإلف", "Elfe"),
  joker: X("Joker", "الجوكر", "Joker"),
};
type PTab = "month" | "hist" | "syms" | "badges";

/** A trader's full profile page, in place of the table: a banner in the hero's colour with the hero cut out on it,
 *  the avatar, name, flag, city, class and division, then four tabs (this month, history, symbols, badges). */
function TraderProfile({ e, place, of, division, history, T, lang, onBack }: {
  e: Entry; place: number | null; of: number; division: string; lang: Lang; T: (l: L) => string; onBack: () => void;
  history: { month: string; rank: number | null; returnPct: number | null; of: number }[];
}) {
  const [tab, setTab] = useState<PTab>("month");
  const c = HERO_COLOR[e.hero], out = breaks(e), total = e.assets.reduce((a, b) => a + b.trades, 0) || 1;
  const ranked = history.filter((h) => h.rank != null) as { month: string; rank: number; returnPct: number; of: number }[];
  const best = ranked.length ? ranked.reduce((a, b) => (b.rank < a.rank ? b : a)) : null;
  const mName = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)
    .toLocaleDateString(lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-US", { month: "long", year: "numeric" });
  const tabs: [PTab, L][] = [["month", TXT.pMonth], ["hist", TXT.pHist], ["syms", TXT.pSyms], ["badges", TXT.pBadges]];
  const box = "rounded-xl border border-border bg-surface p-3";
  const medal = (r: number) => r <= 3 ? <span className="grid h-7 w-7 place-items-center rounded-full text-xs font-black text-[#2a1d00]" style={{ background: `radial-gradient(circle at 35% 30%, ${METAL[r as 1 | 2 | 3][0]}, ${METAL[r as 1 | 2 | 3][1]})` }}>{r}</span> : null;
  return (
    <section className="flex flex-col gap-4">
      {/* banner */}
      <div className={`lb-hero lb-hero-${e.hero} relative h-[200px] overflow-hidden rounded-3xl border-2`} style={{ borderColor: `color-mix(in srgb, ${c} 70%, transparent)` }}>
        <div className="pointer-events-none absolute inset-y-0 end-0 w-[55%] rtl:-scale-x-100"
          style={{ backgroundImage: `url(${CUTOUT(e.hero)})`, backgroundSize: "auto 260%", backgroundPosition: `${(FACE[e.hero][0] * 100).toFixed(0)}% ${(FACE[e.hero][1] * 100 + 4).toFixed(0)}%`, backgroundRepeat: "no-repeat",
            WebkitMaskImage: "linear-gradient(90deg, transparent, #000 35%)", maskImage: "linear-gradient(90deg, transparent, #000 35%)" }} />
        <button type="button" onClick={onBack} className="absolute start-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface/80 px-3 py-1.5 text-sm font-semibold text-text backdrop-blur hover:bg-surface">
          <ArrowLeft size={15} className="rtl:rotate-180" />{T(TXT.pBack)}
        </button>
        {e.country && <img src={`https://flagcdn.com/w80/${e.country}.png`} alt={e.country.toUpperCase()} width={34} height={25} className="lb-flag absolute end-4 top-4 z-10 h-[25px] w-[34px] rounded object-cover" />}
        <div className="absolute bottom-4 start-4 z-10 flex items-end gap-4">
          <HeroAvatar hero={e.hero} size={84} ring={c} crowned={e.crowned} />
          <div className="pb-1">
            <p className="flex items-center gap-2 text-2xl font-extrabold text-text"><bdi dir="ltr">@{e.name}</bdi>{e.verified && <BadgeCheck size={20} className="text-sky-500" />}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              {e.city && <span className="lb-city inline-flex items-center gap-1 font-semibold"><MapPin size={13} />{e.city}</span>}
              <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: `color-mix(in srgb, ${c} 22%, transparent)`, color: c }}>{T(CLASS[e.hero])}</span>
              <span className="lb-city text-xs font-semibold">{division}</span>
            </p>
          </div>
        </div>
      </div>

      {/* tabs */}
      <div role="tablist" className="flex gap-1 border-b border-border">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${tab === k ? "text-text" : "border-transparent text-muted hover:text-text"}`}
            style={tab === k ? { borderColor: c } : undefined}>{T(l)}</button>
        ))}
      </div>

      {tab === "month" && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className={`${box} flex flex-col gap-3`}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-xs text-muted">{T(TXT.pRank)}</p><p className="text-3xl font-black tnum" style={{ color: "#e6b84a" }}>{place ? <bdi dir="ltr">#{place} <span className="text-base text-muted">/ {of}</span></bdi> : <span className="text-lg">{T(TXT.pNot)}</span>}</p></div>
              <div className="text-end"><p className="text-xs text-muted">{T(TXT.pReturn)}</p><p className="text-3xl font-black tnum" style={{ color: e.returnPct >= 0 ? "var(--profit)" : "var(--loss)" }}><bdi dir="ltr">{pct(e.returnPct)}</bdi></p>
                {e.profit != null && <p className="text-sm font-bold tnum" style={{ color: e.profit >= 0 ? "var(--profit)" : "var(--loss)" }}><bdi dir="ltr">{fmtMoney(e.profit, { sign: true, cents: true, currency: "USD" })}</bdi></p>}</div>
            </div>
            <div className="lb-win"><span className="lb-ticker block rounded-lg p-2"><GlowCurve pts={e.curve} w={1000} h={140} fluid /></span></div>
          </div>
          <div className="flex flex-col gap-4">
            <div className={`${box} grid grid-cols-2 gap-2`}>
              {([[<Shield size={14} />, `${e.maxDD.toFixed(2)}%`, "Max DD", "#38bdf8"], [<Target size={14} />, `${e.winRate}%`, T(TXT.winRate), "#f472b6"],
                [<Swords size={14} />, String(e.trades), T(TXT.trades), "#a78bfa"], [<CalendarDays size={14} />, String(e.days), T(TXT.pDays), "#34d399"],
                [<TrendingUp size={14} />, `${e.bestShare.toFixed(1)}%`, T(TXT.pBestTrade), "#fbbf24"], [<ShieldCheck size={14} />, e.maxRisk != null ? `${e.maxRisk.toFixed(2)}%` : "—", T(TXT.pMaxRisk), "#fb7185"]] as [ReactNode, string, string, string][])
                .map(([icon, v, l, col], i) => (
                  <div key={i} className="lb-you-slot flex items-center gap-2 rounded-lg border-[1.5px] px-2.5 py-2" style={{ borderColor: col, color: col }}>
                    {icon}<span className="min-w-0"><bdi dir="ltr" className="block text-base font-extrabold leading-none tnum text-text">{v}</bdi><span className="text-[11px] text-muted">{l}</span></span>
                  </div>
                ))}
            </div>
            <div className={box}>
              <p className="mb-2 flex items-center justify-between text-sm font-semibold text-text"><span>{T(TXT.pRules)}</span><bdi dir="ltr" className="tnum" style={{ color: out.length ? "var(--loss)" : "var(--profit)" }}>{6 - out.length}/6</bdi></p>
              {out.length ? <ul className="flex flex-wrap gap-1.5">{out.map((b) => <li key={b} className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: "color-mix(in srgb, var(--loss) 15%, transparent)", color: "var(--loss)" }}>{T(TXT.outTag[b])}</li>)}</ul>
                : <p className="text-xs text-muted">{T(TXT.youAllOk)}</p>}
            </div>
          </div>
        </div>
      )}

      {tab === "hist" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
          <div className={`${box} grid grid-cols-2 gap-3`}>
            <div><p className="text-xs text-muted">{T(TXT.pBest)}</p><p className="text-2xl font-black tnum" style={{ color: "#e6b84a" }}>{best ? <bdi dir="ltr">#{best.rank}</bdi> : "—"}</p>{best && <p className="text-xs text-muted">{mName(best.month)}</p>}</div>
            <div><p className="text-xs text-muted">{T(TXT.pSeasons)}</p><p className="text-2xl font-black tnum text-text"><bdi dir="ltr">{ranked.length} / {history.length}</bdi></p></div>
            <div className="col-span-2 flex gap-2">{ranked.filter((h) => h.rank <= 3).map((h) => <span key={h.month} title={mName(h.month)}>{medal(h.rank)}</span>)}</div>
          </div>
          <ol className={`${box} flex flex-col divide-y divide-border`}>
            {history.map((h) => (
              <li key={h.month} className="flex items-center gap-3 py-2">
                <span className="w-40 text-sm font-semibold capitalize text-text">{mName(h.month)}</span>
                <span className="w-8">{h.rank != null && medal(h.rank)}</span>
                <span className="flex-1 text-sm tnum" style={{ color: h.rank != null ? "#e6b84a" : undefined }}>{h.rank != null ? <bdi dir="ltr">#{h.rank} / {h.of}</bdi> : <span className="text-muted">{T(TXT.pNot)}</span>}</span>
                {h.returnPct != null && <bdi dir="ltr" className="text-sm font-bold tnum" style={{ color: h.returnPct >= 0 ? "var(--profit)" : "var(--loss)" }}>{pct(h.returnPct)}</bdi>}
              </li>
            ))}
          </ol>
        </div>
      )}

      {tab === "syms" && (
        <ul className={`${box} grid gap-3 sm:grid-cols-2`}>
          {e.assets.map((a) => {
            const share = (a.trades / total) * 100;
            return (
              <li key={a.symbol} className="flex items-center gap-3">
                <SymbolDot symbol={a.symbol} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><bdi dir="ltr" className="font-bold text-text">{a.symbol}</bdi>
                    <span className="text-xs text-muted"><bdi dir="ltr" className="tnum">{a.trades}</bdi> {T(TXT.trades).toLowerCase()} · <bdi dir="ltr" className="tnum">{share.toFixed(1)}%</bdi></span></span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--text)_10%,transparent)]"><span className="lb-fan-bar block h-full rounded-full" style={{ width: `${share}%` }} /></span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {tab === "badges" && (
        <div className={`${box} flex items-center gap-3 text-sm text-muted`}><MedalIcon size={18} style={{ color: c }} />{T(TXT.pBadgesSoon)}</div>
      )}
    </section>
  );
}

/** The ranking is refreshed once a day, at midnight: one countdown to the next refresh, inside a shining ring that
 *  empties as the time left runs out. */
function DailyUpdate({ T }: { T: (l: L) => string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const { h, m, s } = timeLeft(next, now), p = (n: number) => String(n).padStart(2, "0");
  const left = (h * 3600 + m * 60 + s) / 86400; // share of the day still to go
  const R = 28, C = 2 * Math.PI * R;
  return (
    <div className="flex items-center gap-3" title={`${T(TXT.dNext)}: ${next.toLocaleString()}`}>
      <span className="relative grid h-[66px] w-[66px] shrink-0 place-items-center">
        <svg width="66" height="66" viewBox="0 0 66 66" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <defs><linearGradient id="lb-day-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset=".5" stopColor="#4ade80" /><stop offset="1" stopColor="#e879f9" /></linearGradient></defs>
          <circle cx="33" cy="33" r={R} fill="none" strokeWidth="5" className="lb-day-track" />
          <circle cx="33" cy="33" r={R} fill="none" strokeWidth="5" stroke="url(#lb-day-g)" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left)} className="lb-day-arc" />
        </svg>
        <span dir="ltr" className="lb-day-time relative flex flex-col items-center leading-none tnum">
          <b className="text-[15px] font-black">{p(h)}:{p(m)}</b><span className="mt-0.5 text-[11px] font-bold">{p(s)}</span>
        </span>
      </span>
      <span className="flex flex-col leading-tight">
        <span className="lb-day-title text-[15px] font-extrabold">{T(TXT.dTitle)}</span>
        <span className="text-[13px] text-muted">{T(TXT.dNextAt)} <bdi dir="ltr" className="font-bold text-text">00:00</bdi></span>
      </span>
    </div>
  );
}

/** A gold crown, our own drawing: three points with gems, a band with a jewel. */
function CrownIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
      <defs><linearGradient id="lb-crown-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3c4" /><stop offset=".45" stopColor="#e6b84a" /><stop offset="1" stopColor="#8a6414" /></linearGradient></defs>
      <path d="M6 40 L3 12 L19 26 L32 4 L45 26 L61 12 L58 40 Z" fill="url(#lb-crown-g)" stroke="#6b4c0e" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="6" y="38" width="52" height="8" rx="2" fill="url(#lb-crown-g)" stroke="#6b4c0e" strokeWidth="1.5" />
      <circle cx="3" cy="11" r="3" fill="#fde047" /><circle cx="32" cy="4" r="3.4" fill="#f43f5e" /><circle cx="61" cy="11" r="3" fill="#fde047" />
      <circle cx="32" cy="42" r="2.6" fill="#22d3ee" /><circle cx="18" cy="42" r="2" fill="#a855f7" /><circle cx="46" cy="42" r="2" fill="#a855f7" />
    </svg>
  );
}

/** The season's reward for a podium place, as a sealed "?" card in the corner: a tap flips it (rarity colour and the
 *  reward), and a small panel lists what the place wins. Tap again, outside, or Esc to close. */
function RewardCard({ n, T }: { n: 1 | 2 | 3; T: (l: L) => string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (ev: Event) => { if (!(ev.target as Element).closest?.(".lb-rw")) setOpen(false); };
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", close); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", close); removeEventListener("keydown", key); };
  }, [open]);
  const rarity = T(TXT.rwRank).split("|")[n - 1];
  const what = T([TXT.rw1, TXT.rw2, TXT.rw3][n - 1]);
  return (
    <span className="lb-rw absolute bottom-3 end-3 z-30">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${T(TXT.rwTitle)}: ${open ? what : T(TXT.rwTap)}`}
        title={open ? undefined : T(TXT.rwTap)} className={`lb-rw-card block h-[58px] w-[42px] ${open ? "lb-rw-open" : ""}`}>
        <span className="lb-rw-in relative block h-full w-full">
          <span className="lb-rw-face lb-rw-front grid place-items-center rounded-lg text-xl font-black">?</span>
          <span className={`lb-rw-face lb-rw-back lb-rw-back-${n} grid place-items-center rounded-lg`}>
            {n === 1 ? <CrownIcon className="w-7" /> : <span className="text-lg font-black">{n}</span>}
          </span>
        </span>
      </button>
      {open && (
        <span role="dialog" className={`lb-rw-pop lb-rw-pop-${n} absolute bottom-[66px] end-0 w-[220px] rounded-xl p-3 text-start`}>
          <span className="block text-[10px] font-black tracking-[.18em]">{rarity.toUpperCase()}</span>
          <span className="mt-0.5 block text-xs font-bold text-text">{T(TXT.rwTitle)}</span>
          <span className="mt-1 block text-xs leading-snug text-muted">{what}</span>
        </span>
      )}
    </span>
  );
}

/** A zone line across the table: gold under the Top 10, red over the relegation zone (the bottom 3). A thin engraved
 *  line with its label in the middle; a light runs along the gold one, the red one breathes and its arrow sinks. */
function ZoneLine({ kind, T }: { kind: "top" | "down" | "up"; T: (l: L) => string }) {
  return (
    <li aria-hidden="true" className={`lb-zone lb-zone-${kind}`}>
      <span className="lb-zone-line" />
      <span className="lb-zone-label">{kind === "top" ? <span className="lb-zone-crown">♛</span> : <span className="lb-zone-arrow">{kind === "up" ? "▲" : "▼"}</span>}
        <span className={kind === "top" ? "lb-tt-gold" : undefined}>{T(kind === "top" ? TXT.zoneTop : kind === "up" ? TXT.zoneUp : TXT.zoneDownL1).toUpperCase()}</span></span>
      <span className="lb-zone-line" />
    </li>
  );
}

function Row({ e, T, money, low, first, move, climber, faller, onOpen }: { e: Ranked; T: (l: L) => string; money: (e: Entry) => ReactNode; low?: boolean; first?: boolean; move?: ReactNode; climber?: boolean; faller?: boolean; onOpen?: () => void }) {
  return (<>
    {first && <ZoneLine kind="down" T={T} />}
    <li data-lb-me={e.me ? "" : undefined} className={`lb-row relative grid grid-cols-[2.25rem_3.5rem_2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2 sm:grid-cols-[2.25rem_3.5rem_2.5rem_minmax(0,1fr)_auto_90px_6.5rem] ${climber ? "border-[#ff9a3c]/80 bg-surface shadow-[0_0_18px_-4px_rgba(255,110,20,0.75)]" : faller ? "border-[#78a0dc]/60 bg-surface shadow-[0_0_16px_-6px_rgba(110,150,220,0.6)]" : e.me ? "border-[#e6b84a]/60 bg-[#e6b84a]/10" : "border-border bg-surface hover:border-[color-mix(in_srgb,var(--text)_22%,transparent)]"}`}>
      {/* the place's colour carries the zone: gold for the top 10, red for the bottom 3 */}
      <bdi dir="ltr" title={low ? T(TXT.bottom3) : e.rank <= 10 ? T(TXT.top10) : undefined} className={`text-center text-sm font-bold tnum ${low || e.rank <= 10 ? "" : "text-muted"}`}
        style={low ? { color: "var(--loss)" } : e.rank <= 10 ? { color: "#e6b84a" } : undefined}>{e.rank}</bdi>
      {climber && <FireBorder />}
      {faller && <StormBorder />}
      <span className="flex items-center justify-center gap-1">{move}{climber && <span title={T(TXT.climber)} aria-label={T(TXT.climber)} className="text-[#ff9a3c]"><Flame size={14} /></span>}{faller && <span title={T(TXT.faller)} aria-label={T(TXT.faller)} className="text-[#93b4e8]"><CloudRain size={14} /></span>}</span>
      <button type="button" onClick={onOpen} aria-label={`${T(TXT.pOpen)} @${e.name}`} className="rounded-full transition hover:scale-105"><HeroAvatar hero={e.hero} size={40} ring={HERO_COLOR[e.hero]} crowned={e.crowned} /></button>
      <div className="lb-name min-w-0">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-text">
          <button type="button" onClick={onOpen} className="truncate hover:underline"><bdi dir="ltr">@{e.name}</bdi></button>
          {e.verified && <BadgeCheck size={14} className="shrink-0 text-sky-500" aria-label={T(TXT.verified)} />}
          {e.me && <span className="shrink-0 text-xs text-[#e6b84a]">({T(TXT.you)})</span>}
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
          {/* where the trader lives; the trades and symbols are kept inside the symbol icon (click it) */}
          {e.country && <img src={`https://flagcdn.com/w40/${e.country}.png`} alt={e.country.toUpperCase()} width={18} height={13} loading="lazy"
            className="lb-flag h-[13px] w-[18px] shrink-0 rounded-[2px] object-cover" />}
          {e.city && <bdi className="lb-city truncate font-semibold">{e.city}</bdi>}
          {e.city && <span aria-hidden="true">·</span>}
          <Assets list={e.assets} T={T} compact />
        </p>
      </div>
      <div className="text-end">
        <bdi dir="ltr" className="block text-base font-extrabold tnum" style={{ color: e.returnPct >= 0 ? "var(--profit)" : "var(--loss)" }}>{pct(e.returnPct)}</bdi>
        <p className="lb-sub text-[12px]" title={`Max DD ${e.maxDD.toFixed(1)}% · ${T(TXT.winRate)} ${e.winRate}%`}><bdi dir="ltr" className="tnum">DD {e.maxDD.toFixed(1)}%</bdi> · <bdi dir="ltr" className="tnum">{e.winRate}%</bdi> {T(TXT.winShort)}</p>
      </div>
      <span className="hidden sm:block"><GlowCurve pts={e.curve} w={90} h={30} comet={false} /></span>
      <span className="hidden justify-self-end text-end text-sm sm:block">{e.profit == null
        ? <span title={T(TXT.hidden)} aria-label={T(TXT.hidden)} className="text-muted"><Lock size={14} /></span> : money(e)}</span>
    </li>
  </>);
}
/** A Top 3 card: the hero's picture on its own black, the result on a dark fade at the bottom. */
/** The month's return in a glowing ring; the ring fills by the return against the leader's (the Master's is full). */
function ReturnRing({ value, size = 100, T }: { value: number; size?: number; T: (l: L) => string }) {
  // filled by the return itself: a full ring is +100% (20% a fifth, 50% half)
  const r = 50, len = 2 * Math.PI * r, part = Math.max(0.03, Math.min(1, value / 100));
  const id = useId(), [shown, setShown] = useState(0);
  useEffect(() => { // the number counts up as the ring fills
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setShown(value); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 1400); setShown(value * (1 - (1 - k) ** 3)); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="lb-ring shrink-0" role="img" aria-label={pct(value)}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset="0.5" stopColor="#4ade80" /><stop offset="1" stopColor="#e879f9" /></linearGradient></defs>
      <circle className="lb-ring-disc" cx="60" cy="60" r={r + 4.5} />
      <circle className="lb-ring-track" cx="60" cy="60" r={r} stroke="currentColor" strokeOpacity="0.12" strokeWidth="9" fill="none" />
      <circle className="lb-ring-arc" cx="60" cy="60" r={r} stroke={`url(#${id})`} strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={len}
        transform="rotate(-90 60 60)" style={{ ["--len" as string]: len, ["--off" as string]: len * (1 - part) }} />
      {/* a small light orbiting the ring */}
      <g className="lb-ring-orb"><circle cx="60" cy="5" r="3.4" fill="#e879f9" /></g>
      <text className="lb-ring-value" x="60" y="63" textAnchor="middle" fill="var(--profit)" fontSize={pct(value).length > 6 ? 19 : 22} fontWeight="800" direction="ltr">{pct(shown)}</text>
      <text x="60" y="83" textAnchor="middle" fill="currentColor" fillOpacity="0.75" fontSize="13" fontWeight="600">{T(TXT.thisMonth)}</text>
    </svg>
  );
}

/** The trader's figures as inventory slots, each in its own colour, pulsing one after another with a shine across;
 *  the strongest one pulses harder and shines faster (rare). */
/** Where each symbol card lands, from the diamond's centre (left to right; mirrored in Arabic): a 2x2 block in the
    card's empty lower part beside the slots, level with them, so it never covers the name or the profit. */
const FAN: [number, number][] = [[158, -26], [282, -26], [158, 26], [282, 26]];
const FAN_MAX = FAN.length;

function Slots({ e, T, fan, pinned, setFan, rtl }: { e: Entry; T: (l: L) => string; fan: boolean; pinned: boolean; setFan: (v: boolean, pin?: boolean) => void; rtl: boolean }) {
  const score = { dd: 1 - Math.min(e.maxDD, 20) / 20, win: e.winRate / 100, trades: Math.min(e.trades / 80, 1) };
  const rare = (Object.keys(score) as (keyof typeof score)[]).reduce((a, b) => (score[b] > score[a] ? b : a));
  const [all, setAll] = useState(false);
  useEffect(() => { if (!fan) setAll(false); }, [fan]);
  const items: [string, ReactNode, string, string | null][] = [
    ["dd", <Shield size={16} />, `${e.maxDD.toFixed(1)}%`, "DD"],
    ["win", <Target size={16} />, `${e.winRate}%`, T(TXT.slotWin)],
    ["trades", <Swords size={16} />, String(e.trades), T(TXT.trades)],
    ["days", <CalendarDays size={15} />, String(e.days), T(TXT.daysW)],
  ];
  const [main, ...rest] = e.assets;
  const total = e.assets.reduce((a, b) => a + b.trades, 0) || 1;
  // up to four cards fly out; with more symbols the fourth becomes "+n more", which opens the full list in place
  const shown = rest.length > FAN_MAX ? rest.slice(0, FAN_MAX - 1) : rest;
  const hidden = rest.length - shown.length;
  const dir = rtl ? -1 : 1;
  const card = (a: Asset, rank: number) => {
    const share = Math.round((a.trades / total) * 100);
    return <>
      <span className="flex items-center gap-1.5">
        <SymbolDot symbol={a.symbol} size={16} />
        <bdi dir="ltr" className="min-w-0 truncate text-[11px] font-extrabold">{a.symbol}</bdi>
        <span className="lb-fan-rank ms-auto text-[9px] font-bold">#{rank}</span>
      </span>
      <span className="text-[10px] leading-none opacity-75"><bdi dir="ltr" className="font-bold tnum">{a.trades}</bdi> {T(TXT.trades)} · <bdi dir="ltr" className="font-bold tnum">{share}%</bdi></span>
      <span className="lb-fan-track block h-[3px] overflow-hidden rounded-full"><span className="lb-fan-bar block h-full rounded-full" style={{ width: fan ? `${Math.max(share, 4)}%` : 0 }} /></span>
    </>;
  };
  return (
    <div className="relative grid grid-cols-2 gap-[20px]">
      {items.map(([k, icon, value, label], i) => {
        const isRare = k === rare;
        return (
          <div key={k} title={isRare ? T(TXT.rareSlot) : undefined} style={{ animationDelay: `${i * 0.35}s` }}
            className={`lb-slot lb-slot-${k} relative flex h-[46px] w-[52px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border-[1.5px] ${isRare ? "lb-slot-rare" : ""}`}>
            <span className="lb-slot-icon [&>svg]:h-[14px] [&>svg]:w-[14px]">{icon}</span>
            <bdi dir="ltr" className="text-[12px] font-bold leading-none tnum">{value}</bdi>
            <span className="text-[9px] uppercase leading-none tracking-wide opacity-75">{label}</span>
          </div>
        );
      })}
      {/* the most traded symbol in a diamond where the four slots meet; hover or tap it for the others */}
      {main && (
        <button type="button" aria-expanded={fan} aria-label={`${T(TXT.symbols)}: ${main.symbol}`} title={main.symbol}
          onMouseEnter={() => rest.length && !pinned && setFan(true)} onMouseLeave={() => !pinned && setFan(false)}
          onClick={(ev) => { ev.stopPropagation(); if (rest.length) setFan(!pinned, !pinned); }}
          className={`lb-diamond absolute left-1/2 top-1/2 z-20 grid h-[36px] w-[36px] -translate-x-1/2 -translate-y-1/2 rotate-45 place-items-center rounded-[9px] ${fan ? "lb-diamond-on" : ""}`}>
          <span className="-rotate-45"><SymbolDot symbol={main.symbol} size={26} /></span>
        </button>
      )}
      {/* how many other symbols, on the diamond's bottom tip, inside the gap between the slots */}
      {main && rest.length > 0 && <span dir="ltr" className="lb-diamond-plus pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 translate-y-[14px] rounded-full px-1 text-[9px] font-black leading-[14px]">+{rest.length}</span>}
      {rest.length > 0 && !all && shown.map((a, i) => (
        <span key={a.symbol} className="lb-fan-chip pointer-events-auto absolute left-1/2 top-1/2 z-10 flex w-[118px] flex-col gap-1 rounded-lg px-2 py-1.5"
          style={{ opacity: fan ? 1 : 0, pointerEvents: fan ? "auto" : "none", transitionDelay: fan ? `${i * 60}ms` : "0ms",
            transform: fan ? `translate(calc(-50% + ${FAN[i][0] * dir}px), calc(-50% + ${FAN[i][1]}px)) scale(1)` : "translate(-50%,-50%) scale(.2)" }}>
          {card(a, i + 2)}
        </span>
      ))}
      {fan && !all && hidden > 0 && (
        <button type="button" onClick={() => setAll(true)} className="lb-fan-chip lb-fan-more absolute left-1/2 top-1/2 z-10 grid h-[48px] w-[118px] place-items-center whitespace-nowrap rounded-lg text-[12px] font-bold"
          style={{ transform: `translate(calc(-50% + ${FAN[FAN_MAX - 1][0] * dir}px), calc(-50% + ${FAN[FAN_MAX - 1][1]}px))`, transitionDelay: `${(FAN_MAX - 1) * 60}ms` }}>
          +{hidden} more
        </button>
      )}
      {/* every symbol, in the same empty part of the card */}
      {fan && all && (
        <div className="lb-fan-chip absolute inset-y-0 z-10 grid w-[244px] grid-cols-2 content-start gap-x-2 gap-y-1.5 overflow-y-auto rounded-lg p-2"
          style={{ [rtl ? "right" : "left"]: "calc(100% + 32px)" }}>
          {rest.map((a, i) => <span key={a.symbol} className="flex flex-col gap-1">{card(a, i + 2)}</span>)}
        </div>
      )}
    </div>
  );
}

/** "You" in the command bar: a glass card lit in your hero's colours, your place out of the division, then your
 *  month as four small slots like the podium's (return, drawdown, trades, rules kept). */
function YouCard({ e, place, of, T, league, status, statusWhy }: { e: Entry; place: number | null; of: number; T: (l: L) => string; league?: 1 | 2; status?: string; statusWhy?: string }) {
  const out = breaks(e), kept = 6 - out.length; // the six guards: verified, trades, days, drawdown, one-trade month, risk
  const c = HERO_COLOR[e.hero];
  const slots: [ReactNode, string, string, string][] = [
    [<TrendingUp size={12} />, `${e.returnPct >= 0 ? "+" : "-"}${Math.abs(e.returnPct).toFixed(1)}%`, e.returnPct >= 0 ? "#4ade80" : "#f87171", `${T(TXT.youRet)} ${pct(e.returnPct)}`],
    [<Shield size={12} />, `${e.maxDD.toFixed(1)}%`, "#38bdf8", "DD"],
    [<Swords size={12} />, String(e.trades), "#a78bfa", T(TXT.youTrades)],
    [<ListChecks size={12} />, `${kept}/6`, out.length ? "#f472b6" : "#4ade80", out.length ? out.map((b) => T(TXT.outTag[b])).join(" · ") : T(TXT.youAllOk)],
  ];
  return (
    <div className="lb-you relative flex h-[58px] w-[490px] max-w-full items-center gap-2 overflow-hidden rounded-[14px] border px-2.5">
      <span className="lb-you-blob lb-you-b1" style={{ background: c }} />
      <span className="lb-you-blob lb-you-b2" style={{ background: `color-mix(in srgb, ${c} 60%, #000)` }} />
      <span className="relative"><HeroAvatar hero={e.hero} size={40} ring={c} crowned={e.crowned} /></span>
      <span className="relative flex min-w-0 flex-1 flex-col leading-tight">
        <bdi dir="ltr" className="truncate text-[15px] font-bold text-text">@{e.name}</bdi>
        <span className="lb-you-place flex min-w-0 items-baseline whitespace-nowrap text-[14px] font-bold tnum">
          {place ? <bdi dir="ltr">#{place} / {of}</bdi> : !status && T(TXT.youOut)}
          {status && <span title={statusWhy} className="truncate text-[11px] font-semibold text-muted">{place ? " · " : ""}{status}</span>}
          {league && <span className={`lb-you-lg lb-you-lg${league} ms-1.5 rounded px-1 text-[10px] font-black`}>{T(TXT.lgShort)}{league}</span>}
        </span>
      </span>
      {slots.map(([icon, value, color, label], i) => (
        <span key={i} title={label} className="lb-you-slot relative flex h-[44px] w-[56px] shrink-0 flex-col items-center justify-center gap-px rounded-[7px] border-[1.5px]"
          style={{ borderColor: color, boxShadow: `0 0 8px ${color}55`, color }}>
          {icon}<bdi dir="ltr" className="text-[14px] font-extrabold leading-none tnum text-text">{value}</bdi>
        </span>
      ))}
    </div>
  );
}

function Podium({ e, T, money, move, lang = "en", best = 0, onOpen }: { e: Ranked; T: (l: L) => string; money: (e: Entry) => ReactNode; move?: ReactNode; lang?: Lang; best?: number; onOpen?: () => void }) {
  const n = e.rank as 1 | 2 | 3, c = MEDAL[n], first = n === 1;
  const [, y] = FACE[e.hero];
  // the symbols fan: open only while the mouse is on the diamond; a click keeps it open until a click anywhere
  // else on the screen (or Esc) closes it back into the diamond. Clicks on the symbol cards themselves don't close it.
  const [fan, setFanState] = useState(false), [pinned, setPinned] = useState(false);
  const setFan = (v: boolean, pin?: boolean) => { setFanState(v); if (pin !== undefined) setPinned(pin); if (!v) setPinned(false); };
  useEffect(() => {
    if (!fan) return;
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && setFan(false);
    const down = (ev: PointerEvent) => { if (!(ev.target as Element).closest?.(".lb-fan-chip, .lb-diamond")) setFan(false); };
    addEventListener("keydown", key); addEventListener("pointerdown", down);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", down); };
  }, [fan]);
  return (
    <div className={`lb-pod lb-hero lb-hero-${e.hero} relative overflow-hidden rounded-3xl border-2 ${first ? "h-[356px]" : "h-[336px]"} ${fan ? "lb-fan-open" : ""}`}
      style={{ borderColor: `color-mix(in srgb, ${c} 70%, transparent)`, boxShadow: first ? `0 0 28px -6px ${c}` : undefined }}>
      {e.country && <img src={`https://flagcdn.com/w80/${e.country}.png`} alt={e.country.toUpperCase()} title={e.city ? `${e.city} · ${e.country.toUpperCase()}` : e.country.toUpperCase()}
        width={30} height={22} loading="lazy" className="lb-flag absolute end-3 top-3 z-20 h-[22px] w-[30px] rounded object-cover" />}
      {/* the hero, cut out, on the end side (right; left in Arabic), head to waist, the top of the head a little under
          the card's top edge; the card's colour follows the theme. Mirrored in Arabic, so the picture's cut edge stays
          off the card */}
      <div className="lb-hero-img pointer-events-none absolute h-[128%] rtl:-scale-x-100"
        style={{ aspectRatio: "1 / 1", insetInlineEnd: "-10%", top: `calc(10% - ${Math.max(0, y - 0.13) * 128}%)`,
          WebkitMaskImage: "linear-gradient(to right, transparent, #000 14%)", maskImage: "linear-gradient(to right, transparent, #000 14%)" }}>
        {/* every hero looks toward the data or forward: the ones drawn looking away are turned round */}
        <img src={CUTOUT(e.hero)} alt="" aria-hidden="true" draggable={false} className={`h-full w-full ${FACES_AWAY.has(e.hero) ? "-scale-x-100" : ""}`} />
      </div>
      <RewardCard n={n} T={T} />
      {/* the player's data in the empty half */}
      <div className="lb-hero-text relative flex h-full w-[58%] flex-col gap-1 p-4">
        <div className="flex items-center gap-1.5">
          {/* the return ring sits up here, beside the badge, where the card is empty: it never covers the hero */}
          {first ? <LegendFrame width={62}><span className="text-2xl font-black" style={{ color: "#e6b84a", textShadow: "0 1px 0 #8a6414" }}>1</span></LegendFrame>
            : <WinnerBadge n={n} lang={lang} width={68} />}
          {/* the move or NEW always in the same fixed spot, so the ring lines up on every card */}
          <span className="flex w-12 shrink-0 justify-center">{move}</span>
          <span><ReturnRing value={e.returnPct} size={first ? 80 : 74} T={T} /></span>
        </div>
        <p className="flex min-w-0 items-center gap-1.5 text-lg font-extrabold"><button type="button" onClick={onOpen} className="truncate hover:underline"><bdi dir="ltr">@{e.name}</bdi></button>{e.verified && <BadgeCheck size={16} className="shrink-0 text-sky-500" />}{e.crowned && <span title={T(TXT.crowned)} className="inline-flex shrink-0"><CrownIcon className="lb-crowned w-6" /></span>}</p>
        {/* the city under the name; its country's flag sits in the card's top corner */}
        {e.city && <p className="lb-city -mt-1 flex items-center gap-1 text-xs font-semibold"><MapPin size={12} className="shrink-0" /><bdi>{e.city}</bdi></p>}
        {/* how much the month won, then its curve: both as wide as the slots under them (124px), so the left column
            reads as one block. A long amount shrinks to fit; a hidden profit shows only a lock (the return is in the ring). */}
        <div className="flex w-[124px] flex-col gap-1">
          {e.profit == null
            ? <span className="flex h-7 items-center gap-1.5 text-sm font-bold opacity-75"><Lock size={14} />{T(TXT.hidden)}</span>
            : (() => {
                const txt = fmtMoney(e.profit, { sign: true, currency: "USD" });
                return (
                  <span className={`lb-win flex h-7 items-center gap-1.5 whitespace-nowrap ${e.profit < 0 ? "lb-win-loss" : ""}`}>
                    <span className="lb-coin grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[10px] font-black">$</span>
                    <bdi dir="ltr" className="lb-amount font-black leading-none tnum" style={{ fontSize: Math.min(22, Math.floor(100 / (txt.length * 0.62))) }}>{txt}</bdi>
                  </span>
                );
              })()}
          <span className={`lb-win ${(e.profit ?? e.returnPct) < 0 ? "lb-win-loss" : ""}`}>
            <span className="lb-ticker flex items-center rounded-md px-1.5 py-1" title={T(TXT.thisMonth)}>
              <GlowCurve pts={e.curve} w={112} h={20} />
            </span>
          </span>
        </div>
        {/* the other figures as slots */}
        <div className="mt-auto self-start"><Slots e={e} T={T} fan={fan} pinned={pinned} setFan={setFan} rtl={lang === "ar"} /></div>
      </div>
    </div>
  );
}
