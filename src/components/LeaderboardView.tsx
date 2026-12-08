import { useMemo, useState, type ReactNode } from "react";
import { BadgeCheck, Check, Crown, EyeOff, Info, Lock, Share2, ShieldCheck, Sparkles, Trophy, UserRound } from "lucide-react";
import { breaks, DIVISIONS, demoField, entryOf, legends, monthKey, rank, RULES, type Break, type Division, type Entry, type Hero, type Ranked, type Tier } from "../lib/leaderboard";
import { analyzeMonth } from "../services/gloriaCharacterService";
import type { Account, Lang, Trade } from "../types";

type L = [string, string, string]; // en, ar, fr
const X = (en: string, ar: string, fr: string): L => [en, ar, fr];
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
  large: X("Large", "كبير", "Grand"), prop: X("Prop", "Prop", "Prop"), demo: X("Demo", "تجريبي", "Démo"),
  microR: X("under $500", "أقل من 500$", "moins de 500 $"), smallR: X("$500 – 5k", "500$ – 5k", "500 $ – 5k"),
  mediumR: X("$5k – 50k", "5k – 50k$", "5k – 50k $"), largeR: X("over $50k", "أكثر من 50k$", "plus de 50k $"),
  propR: X("funded accounts", "حسابات ممولة", "comptes financés"), demoR: X("practice", "تدريب", "entraînement"),
  you: X("You", "أنت", "Vous"),
  join: X("Join the competition", "شارك في المسابقة", "Participer"),
  joined: X("You're in", "أنت مشارك", "Vous participez"),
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
  seeRules: X("See the rules", "شوف القواعد", "Voir les règles"),
  why: X("Why", "علاش", "Pourquoi"),
  example: X("Example", "مثال", "Exemple"),
  divT: X("Divisions", "الأقسام", "Divisions"),
  divSub: X("You race traders with an account of your size. Each division has its own Top 50, Top 10, Top 3 and Master.", "تتسابق مع متداولين حساباتهم قدّ حسابك. كل قسم عندو Top 50 و Top 10 و Top 3 و Master متاعو.", "Vous affrontez des comptes de votre taille. Chaque division a son Top 50, Top 10, Top 3 et Master."),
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

const MEDAL: Record<1 | 2 | 3, string> = { 1: "#e6b84a", 2: "#c3cad4", 3: "#cd8a4b" };
const tierColor = (t: Tier) => (t === "master" ? MEDAL[1] : t === "top3" ? MEDAL[2] : t === "top10" ? "var(--primary)" : "var(--muted)");

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const pct = (n: number, sign = true) => `${sign && n > 0 ? "+" : ""}${n.toFixed(2)}%`;
const store = (k: string, d: boolean) => { try { const v = localStorage.getItem(k); return v == null ? d : v === "1"; } catch { return d; } };
const keep = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? "1" : "0"); } catch { /* private mode */ } };

/** Where each Gloria portrait's face sits, as a share of the picture (x, y). */
const FACE: Record<Hero, [number, number]> = {
  assassin: [0.34, 0.24], elf: [0.58, 0.26], healer: [0.56, 0.23], mage: [0.57, 0.32], rogue: [0.53, 0.32],
  savage: [0.55, 0.26], sniper: [0.55, 0.27], tank: [0.49, 0.19], warrior: [0.55, 0.23],
};
const PORTRAIT = (h: Hero) => `/gloria-portraits/${h}-portrait.jpg`;
/** background-position that centres the point c when a fraction v of the picture shows */
const centre = (c: number, v: number) => `${Math.min(100, Math.max(0, ((c - v / 2) / (1 - v)) * 100))}%`;

function HeroAvatar({ hero, size = 40, ring }: { hero: Hero; size?: number; ring?: string }) {
  const [x, y] = FACE[hero], v = 0.36; // a third of the picture's height: the head and shoulders
  return (
    <span className="relative inline-block shrink-0 rounded-full bg-[color-mix(in_srgb,var(--text)_6%,transparent)]" role="img" aria-hidden="true"
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
        backgroundImage: `url(${PORTRAIT(hero)})`, backgroundSize: `auto ${100 / v}%`,
        backgroundPosition: `${centre(x, v / 1.5)} ${centre(y, v)}` }} />
  );
}

/** The rank number between two laurel branches, in the medal's colour. */
function Laurel({ n }: { n: 1 | 2 | 3 }) {
  const c = MEDAL[n];
  const leaves = (flip: boolean) => (
    <g transform={flip ? "translate(36 0) scale(-1 1)" : undefined} fill={c}>
      <path d="M9 4 C3 10 3 20 10 27" stroke={c} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {[[7, 8, -50], [5, 13, -25], [5, 18, 0], [7, 23, 25]].map(([x, y, r], i) => (
        <ellipse key={i} cx={x} cy={y} rx="1.4" ry="2.8" transform={`rotate(${r} ${x} ${y})`} />
      ))}
    </g>
  );
  return (
    <svg width="36" height="30" viewBox="0 0 36 30" role="img" aria-label={`#${n}`}>
      {leaves(false)}{leaves(true)}
      <text x="18" y="20" textAnchor="middle" fontSize="13" fontWeight="700" fill={c}>{n}</text>
    </svg>
  );
}

function Curve({ pts, w = 120, h = 32 }: { pts: number[]; w?: number; h?: number }) {
  if (pts.length < 2) return <span className="text-muted">—</span>;
  const all = [0, ...pts], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const xy = all.map((v, i) => [(i / (all.length - 1)) * w, h - 2 - ((v - lo) / span) * (h - 4)]);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const col = pts[pts.length - 1] >= 0 ? "var(--profit)" : "var(--loss)";
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="overflow-visible">
      <polygon points={`0,${h} ${line} ${w},${h}`} fill={col} opacity="0.12" />
      <polyline points={line} fill="none" stroke={col} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Assets({ list }: { list: string[] }) {
  return (
    <span className="flex -space-x-1.5 rtl:space-x-reverse">
      {list.slice(0, 3).map((a) => (
        <span key={a} title={a} dir="ltr" className="flex h-6 min-w-6 items-center justify-center rounded-full border border-border bg-surface px-1 text-[9px] font-bold text-muted">{a.slice(0, 3)}</span>
      ))}
    </span>
  );
}

interface Props { lang: Lang; accounts: Account[]; trades: Trade[]; name: string }

export default function LeaderboardView({ lang, accounts, trades, name }: Props) {
  const T = (l: L) => l[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const [period, setPeriod] = useState<"now" | "last" | "legends" | "rules">("now");
  const [joined, setJoined] = useState(() => store("mizan-lb-join", true));
  const [showMoney, setShowMoney] = useState(() => store("mizan-lb-money", false));
  const [isProp, setIsProp] = useState(() => store("mizan-lb-prop", false));
  const [copied, setCopied] = useState(false);
  const [entered, setEntered] = useState(false); // the entry page is designed last: for now an empty page and a button

  const now = new Date();
  const month = period === "last" ? monthKey(now, 1) : monthKey(now);
  const mt5 = accounts.filter((a) => a.platform === "mt5");
  const [accId, setAccId] = useState<string>(() => (mt5[0] ?? accounts[0])?.id ?? "");
  const acc = accounts.find((a) => a.id === accId) ?? mt5[0] ?? accounts[0];

  const hero = useMemo<Hero>(() => (analyzeMonth(trades, month, accounts)?.primary as Hero | undefined) ?? "savage", [trades, month, accounts]);
  const mine = useMemo<Entry | null>(() => (acc ? entryOf(acc, trades, month, { name: name || T(TXT.you), hero, showMoney, prop: isProp }) : null),
    [acc, trades, month, name, hero, showMoney, isProp]);

  const [div, setDiv] = useState<Division>(() => mine?.division ?? "small");
  const field = useMemo(() => {
    const list = demoField(div, month);
    return joined && mine && mine.division === div ? [...list, mine] : list;
  }, [div, month, joined, mine]);
  const ranked = useMemo(() => rank(field), [field]);
  const myRank = ranked.find((r) => r.me);
  const myBreaks: Break[] = mine ? breaks(mine) : [];
  const top = ranked.slice(0, 3);
  const rows = ranked.slice(3, 50);
  if (myRank && myRank.rank > 50) rows.push(myRank);

  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const flip = (k: string, set: (v: boolean) => void) => (v: boolean) => { keep(k, v); set(v); };

  const shareText = () => myRank
    ? `${fill(T(TXT.rankIs), { n: myRank.rank, d: T(TXT[div]) })} · ${pct(myRank.returnPct)} · Mizan`
    : `${T(TXT.title)} · Mizan`;
  const doShare = async () => {
    const text = shareText();
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); }
    } catch { /* cancelled */ }
  };

  const needLines = (): string[] => myBreaks.map((b) => {
    if (!mine) return "";
    if (b === "trades") return fill(T(TXT.need.trades), { n: RULES.minTrades - mine.trades });
    if (b === "days") return fill(T(TXT.need.days), { n: RULES.minDays - mine.days });
    if (b === "verified") return T(TXT.need.verified);
    if (b === "dd") return fill(T(TXT.need.dd), { v: mine.maxDD.toFixed(1), m: RULES.maxDrawdown });
    if (b === "share") return fill(T(TXT.need.share), { v: mine.bestShare.toFixed(0), m: RULES.maxTradeShare });
    return fill(T(TXT.need.risk), { v: (mine.maxRisk ?? 0).toFixed(1), m: RULES.maxRisk });
  });

  const money = (e: Entry) => e.profit == null
    ? <span className="inline-flex items-center gap-1 text-xs text-muted"><Lock size={12} />{T(TXT.hidden)}</span>
    : <bdi dir="ltr" className="font-semibold tnum" style={{ color: e.profit >= 0 ? "var(--profit)" : "var(--loss)" }}>{e.profit >= 0 ? "+" : "-"}${Math.abs(e.profit).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</bdi>;

  const tierChip = (t: Tier) => t && (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ color: tierColor(t), background: `color-mix(in srgb, ${tierColor(t)} 14%, transparent)` }}>
      {t === "master" && <Crown size={12} />}{T(TXT[t])}
    </span>
  );


  if (!entered) return (
    <div className="flex min-h-[70vh] w-full items-center justify-center rounded-3xl border border-border bg-surface">
      <button type="button" onClick={() => setEntered(true)}
        className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#e6b84a] px-8 text-base font-bold text-black hover:brightness-110">
        <Crown size={18} />{T(TXT.enter)}
      </button>
    </div>
  );

  return (
    <div className="flex w-full flex-col gap-4">
      {/* title line: slim, so the ranking keeps the screen */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="flex items-center gap-2 text-xl font-extrabold text-text"><Trophy size={20} className="text-[#e6b84a]" />{T(TXT.title)}</h1>
        <span className="text-sm text-muted">{fill(T(TXT.sub), { n: field.length })}</span>
        {period === "now" && <span className="rounded-full bg-[#e6b84a]/15 px-2.5 py-0.5 text-xs font-semibold text-[#e6b84a]">{fill(T(TXT.daysLeft), { n: daysLeft })}</span>}
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs text-muted"><Sparkles size={12} />{T(TXT.preview)}</span>
      </header>

      {/* controls */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-2">
        <div className="flex gap-1" role="tablist">
          {(["now", "last", "legends", "rules"] as const).map((p) => (
            <button key={p} type="button" role="tab" aria-selected={period === p} onClick={() => setPeriod(p)}
              className={`min-h-[38px] rounded-xl px-4 text-sm font-semibold transition-colors ${period === p ? "bg-primary text-on-primary" : "text-muted hover:text-text"}`}>
              {T(p === "now" ? TXT.thisMonth : p === "last" ? TXT.lastMonth : p === "legends" ? TXT.legends : TXT.rulesTab)}
            </button>
          ))}
        </div>
        {period !== "rules" && <div className="flex flex-wrap gap-1" role="tablist">
          {DIVISIONS.map((d) => (
            <button key={d} type="button" role="tab" aria-selected={div === d} onClick={() => setDiv(d)} title={T(TXT[`${d}R` as const])}
              className={`min-h-[38px] rounded-xl px-3.5 text-sm font-semibold transition-colors ${div === d ? "bg-[#e6b84a] text-black" : "text-muted hover:text-text"}`}>
              {T(TXT[d])}{mine?.division === d && <span className="ms-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />}
            </button>
          ))}
        </div>}
      </section>

      {period === "rules" ? <RulesPage T={T} /> : period === "legends" ? (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-lg font-bold text-text">{T(TXT.legendsSub)} · {T(TXT[div])}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            {legends(div, now).map(({ month: m, master }) => (
              <div key={m} className="flex flex-col items-center gap-2 rounded-2xl border border-[#e6b84a]/30 bg-[#e6b84a]/5 p-4 text-center">
                <bdi dir="ltr" className="text-xs font-semibold text-muted">{m}</bdi>
                {master ? <>
                  <Crown size={18} className="text-[#e6b84a]" />
                  <HeroAvatar hero={master.hero} size={64} ring={MEDAL[1]} />
                  <bdi dir="ltr" className="font-bold text-text">@{master.name}</bdi>
                  <bdi dir="ltr" className="text-sm font-bold tnum" style={{ color: "var(--profit)" }}>{pct(master.returnPct)}</bdi>
                </> : <span className="text-sm text-muted">{T(TXT.noOne)}</span>}
              </div>
            ))}
          </div>
        </section>
      ) : <>
        {/* you */}
        <section className="grid gap-4 rounded-2xl border border-border bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="flex min-w-0 items-center gap-4">
            {mine ? <HeroAvatar hero={hero} size={56} ring={myRank ? tierColor(myRank.tier) : undefined} /> : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--text)_6%,transparent)]"><UserRound className="text-muted" /></span>}
            <div className="min-w-0">
              <p className="text-xs text-muted">{T(TXT.you)} · {T(period === "last" ? TXT.final : TXT.thisMonth)}{mine && <> · {T(TXT[mine.division])}</>}</p>
              {!mine ? <p className="mt-0.5 text-lg font-bold text-text">{T(TXT.noAcc)}</p>
                : !joined ? <p className="mt-0.5 text-sm text-text">{T(TXT.notJoined)}</p>
                : myRank ? <p className="mt-0.5 flex flex-wrap items-center gap-2 text-2xl font-extrabold text-text">
                    <bdi dir="ltr">{fill(T(TXT.rankIs), { n: myRank.rank, d: T(TXT[div]) })}</bdi>{tierChip(myRank.tier)}
                    <bdi dir="ltr" className="text-base tnum" style={{ color: myRank.returnPct >= 0 ? "var(--profit)" : "var(--loss)" }}>{pct(myRank.returnPct)}</bdi>
                  </p>
                : <>
                    <p className="mt-0.5 text-2xl font-extrabold text-text">{T(TXT.notRanked)}</p>
                    <p className="mt-1 text-xs text-muted">{T(TXT.stillNeed)}</p>
                    <ul className="mt-1 flex flex-wrap gap-1.5">
                      {needLines().map((l) => <li key={l} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-text">{l}</li>)}
                      <li><button type="button" onClick={() => setPeriod("rules")} className="px-1 text-xs font-semibold text-[#e6b84a] hover:underline">{T(TXT.seeRules)}</button></li>
                    </ul>
                  </>}
            </div>
          </div>
          {mine && (
            <div className="flex flex-wrap items-center gap-2">
              {mt5.length > 1 && (
                <select value={acc?.id} onChange={(e) => setAccId(e.target.value)} className="min-h-[36px] rounded-lg border border-border bg-surface px-2 text-sm text-text">
                  {mt5.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              )}
              <Toggle on={joined} set={flip("mizan-lb-join", setJoined)} label={T(joined ? TXT.joined : TXT.join)} icon={<Check size={14} />} />
              <Toggle on={showMoney} set={flip("mizan-lb-money", setShowMoney)} label={T(TXT.showMoney)} icon={<EyeOff size={14} />} />
              <Toggle on={isProp} set={flip("mizan-lb-prop", setIsProp)} label={T(TXT.isProp)} icon={<ShieldCheck size={14} />} />
              <button type="button" onClick={doShare} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold text-text hover:bg-primary-tint">
                <Share2 size={14} />{T(copied ? TXT.copied : TXT.share)}
              </button>
            </div>
          )}
        </section>

        {/* podium: 2 · 1 · 3 */}
        {top.length > 0 && (
          <section className="grid gap-4 lg:grid-cols-[1fr_1.25fr_1fr] lg:items-end">
            {[top[1], top[0], top[2]].map((e) => e && <Podium key={e.id} e={e} T={T} money={money} />)}
          </section>
        )}

        {/* list: compact rows, two columns on wide screens */}
        <section className="grid gap-x-4 gap-y-1.5 xl:grid-cols-2">
          {[rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))].map((col, ci) => (
            <ol key={ci} className="flex flex-col gap-1.5">
              {col.map((e) => <Row key={e.id} e={e} T={T} money={money} chip={tierChip(e.tier)} />)}
            </ol>
          ))}
        </section>
      </>}

    </div>
  );
}

function RulesPage({ T }: { T: (l: L) => string }) {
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
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rules.map(([title, why, ex], i) => (
          <article key={i} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4">
            <h3 className="flex items-start gap-2 text-base font-bold text-text">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#e6b84a]/15 text-xs text-[#e6b84a]">{i + 1}</span>{title}
            </h3>
            <p className="text-sm text-muted"><span className="font-semibold text-text">{T(TXT.why)}: </span>{T(why)}</p>
            <p className="mt-auto rounded-xl bg-[color-mix(in_srgb,var(--text)_5%,transparent)] px-3 py-2 text-sm text-text"><span className="font-semibold text-[#e6b84a]">{T(TXT.example)}: </span>{T(ex)}</p>
          </article>
        ))}
      </section>
      <section className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <h3 className="text-base font-bold text-text">{T(TXT.divT)}</h3>
          <p className="mt-1 text-sm text-muted">{T(TXT.divSub)}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DIVISIONS.map((d) => (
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
function Row({ e, T, money, chip }: { e: Ranked; T: (l: L) => string; money: (e: Entry) => ReactNode; chip: ReactNode }) {
  return (
    <li className={`grid grid-cols-[2.25rem_2.5rem_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl border px-3 py-2 sm:grid-cols-[2.25rem_2.5rem_minmax(0,1fr)_auto_7rem_6rem_4.5rem] ${e.me ? "border-[#e6b84a]/60 bg-[#e6b84a]/10" : "border-border bg-surface hover:border-[color-mix(in_srgb,var(--text)_22%,transparent)]"}`}>
      <bdi dir="ltr" className="text-center text-sm font-bold text-muted tnum">{e.rank}</bdi>
      <HeroAvatar hero={e.hero} size={40} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-text">
          <bdi dir="ltr" className="truncate">@{e.name}</bdi>
          {e.verified && <BadgeCheck size={14} className="shrink-0 text-sky-500" aria-label={T(TXT.verified)} />}
          {e.me && <span className="text-xs text-[#e6b84a]">({T(TXT.you)})</span>}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted"><bdi dir="ltr" className="tnum">{e.trades}</bdi> {T(TXT.trades).toLowerCase()} <Assets list={e.assets} /></p>
      </div>
      <div className="text-end">
        <bdi dir="ltr" className="block text-base font-extrabold tnum" style={{ color: e.returnPct >= 0 ? "var(--profit)" : "var(--loss)" }}>{pct(e.returnPct)}</bdi>
        <p className="text-[11px] text-muted"><bdi dir="ltr" className="tnum">DD {e.maxDD.toFixed(1)}% · {e.winRate}% W</bdi></p>
      </div>
      <span className="hidden sm:block"><Curve pts={e.curve} w={112} h={30} /></span>
      <span className="hidden text-end text-sm sm:block">{money(e)}</span>
      <span className="justify-self-end">{chip}</span>
    </li>
  );
}

/** A Top 3 card: the hero's Gloria portrait is the picture, the result sits on a dark fade at the bottom. */
function Podium({ e, T, money }: { e: Ranked; T: (l: L) => string; money: (e: Entry) => ReactNode }) {
  const n = e.rank as 1 | 2 | 3, c = MEDAL[n], first = n === 1;
  const [x, y] = FACE[e.hero];
  return (
    <div className={`relative flex flex-col justify-end overflow-hidden rounded-3xl border-2 ${first ? "min-h-[400px]" : "min-h-[340px]"}`}
      style={{ borderColor: `color-mix(in srgb, ${c} 70%, transparent)`, boxShadow: first ? `0 0 28px -6px ${c}` : undefined }}>
      {/* zoomed past the portrait's own side captions, on the face */}
      <div className="absolute inset-0" style={{ backgroundImage: `url(${PORTRAIT(e.hero)})`, backgroundSize: "auto 150%", backgroundPosition: `${centre(x, 0.6)} ${centre(y + 0.12, 0.67)}` }} />
      <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.75) 38%, rgba(0,0,0,0.1) 70%, transparent 100%)" }} />
      <div className="absolute start-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 backdrop-blur-sm">
        {first && <Crown size={18} style={{ color: c }} />}<Laurel n={n} />
      </div>
      <div className="relative p-4 text-white">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-lg font-bold"><bdi dir="ltr" className="truncate">@{e.name}</bdi>{e.verified && <BadgeCheck size={16} className="shrink-0 text-sky-400" />}</p>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ color: c, background: "rgba(0,0,0,0.5)", boxShadow: `inset 0 0 0 1px ${c}` }}>
              {first && <Crown size={12} />}{T(first ? TXT.master : TXT.top3)}
            </span>
          </div>
          <bdi dir="ltr" className={`shrink-0 font-extrabold tnum ${first ? "text-4xl" : "text-3xl"}`} style={{ color: "#4ade80" }}>{pct(e.returnPct)}</bdi>
        </div>
        <div className="mt-3 flex items-center gap-3 text-xs text-white/75">
          <span><bdi dir="ltr" className="font-bold text-white tnum">{e.maxDD.toFixed(1)}%</bdi> DD</span>
          <span><bdi dir="ltr" className="font-bold text-white tnum">{e.winRate}%</bdi> {T(TXT.win)}</span>
          <span><bdi dir="ltr" className="font-bold text-white tnum">{e.trades}</bdi> {T(TXT.trades)}</span>
          <span className="ms-auto">{money(e)}</span>
        </div>
      </div>
    </div>
  );
}
