import { forwardRef, useState } from "react";
import { Newspaper, RefreshCw, Swords, Trophy } from "lucide-react";
import LoginChart, { type LoginChartHandle } from "./LoginChart";
import type { Lang } from "../types";

// The right side of the login screen: a headline, four features, and the product itself — a laptop showing the
// dashboard and a phone running the live chart — both turned slightly, as if set on a desk. Decorative only.

const SHOT = "/login/dashboard.webp";

const TEXT: Record<Lang, { eyebrow: string; line1: string; line2: string; sub: string; chips: string[] }> = {
  en: {
    eyebrow: "THE TRADING JOURNAL", line1: "Find out what kind of trader", line2: "you really are.",
    sub: "Your trades arrive from MetaTrader 5 on their own. See the news behind every win and loss, and meet the hero your numbers make you.",
    chips: ["Trades arrive by themselves", "See which news hit your P&L", "Your numbers become your hero", "Compete in a verified league"],
  },
  ar: {
    eyebrow: "دفتر التداول", line1: "اكتشف أيّ متداول", line2: "أنت حقاً.",
    sub: "تصلك صفقاتك من ميتاتريدر 5 تلقائياً، وترى الأخبار وراء كل ربح وخسارة، وتتحوّل أرقامك إلى بطل يشبهك.",
    chips: ["صفقاتك تصل وحدها", "اعرف أيّ خبر أثّر على أرباحك", "أرقامك تصنع بطلك", "نافس في دوري موثّق"],
  },
  fr: {
    eyebrow: "LE JOURNAL DE TRADING", line1: "Découvrez quel trader", line2: "vous êtes vraiment.",
    sub: "Vos trades arrivent seuls depuis MetaTrader 5. Voyez l'actualité derrière chaque gain et chaque perte, et découvrez le héros que vos chiffres font de vous.",
    chips: ["Vos trades arrivent seuls", "L'actualité qui a touché vos gains", "Vos chiffres font votre héros", "Une ligue vérifiée"],
  },
};

// one icon per feature chip, in the order of the chips
const CHIP_ICONS = [RefreshCw, Newspaper, Swords, Trophy];

interface Props {
  lang: Lang;
  dark: boolean;
  still: boolean;
  /** Signed in: the headline steps back and the devices come forward. */
  celebrating: boolean;
}

const LoginScene = forwardRef<LoginChartHandle, Props>(function LoginScene({ lang, dark, still, celebrating }, chart) {
  const tx = TEXT[lang] ?? TEXT.en;
  const [shot, setShot] = useState(true);
  const [q, setQ] = useState<{ last: number; first: number; hi: number; lo: number } | null>(null);
  const up = !q || q.last >= q.first;
  const chg = q ? q.last - q.first : 0;
  const ink = dark ? "#f1f3f7" : "#14161b";
  const sub = dark ? "#9aa3b2" : "#5b6170";
  const ease = "duration-700 ease-[cubic-bezier(.22,1,.36,1)]";

  return (
    <div className="relative h-full w-full">
      {/* the headline stays on top */}
      <div dir={lang === "ar" ? "rtl" : "ltr"} className={`absolute left-[7%] right-[6%] top-[max(7%,84px)] transition ${ease} ${celebrating ? "-translate-y-4 opacity-0" : ""}`}>
        <div style={{ fontFamily: "'Cinzel', serif", fontSize: 12, letterSpacing: lang === "ar" ? 0 : "0.4em", color: sub, fontWeight: 600 }}>{tx.eyebrow}</div>
        <h2 className="mt-3 font-heading font-extrabold leading-[1.06] tracking-[-0.02em]" style={{ color: ink, fontSize: "clamp(30px, 3.1vw, 54px)" }}>
          {tx.line1}<br /><span style={{ color: "#e2b867" }}>{tx.line2}</span>
        </h2>
      </div>

      {/* the details and the features sit under the devices */}
      <div dir={lang === "ar" ? "rtl" : "ltr"} className={`absolute bottom-[5%] left-[7%] right-[6%] transition ${ease} ${celebrating ? "translate-y-4 opacity-0" : ""}`}>
        <p className="max-w-[640px] text-[15px] leading-relaxed" style={{ color: sub, textWrap: "pretty" }}>{tx.sub}</p>
        <ul className="mt-4 flex flex-wrap gap-2.5">
          {tx.chips.map((c, i) => {
            const Icon = CHIP_ICONS[i];
            return (
              <li key={c} className="flex items-center gap-2 rounded-full border py-1.5 pe-3.5 ps-2 text-[12.5px] font-semibold"
                style={{ color: dark ? "#c9d0dc" : "#3d4350", borderColor: dark ? "rgba(255,255,255,.12)" : "rgba(20,22,27,.12)", background: dark ? "rgba(255,255,255,.03)" : "rgba(255,255,255,.6)" }}>
                <span className="grid h-6 w-6 place-items-center rounded-full" style={{ background: dark ? "rgba(226,184,103,.12)" : "rgba(184,134,26,.12)", color: dark ? "#e2b867" : "#9A6B12" }}>
                  <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
                </span>
                {c}
              </li>
            );
          })}
        </ul>
      </div>

      {/* the devices, set in perspective */}
      <div aria-hidden="true" className={`absolute inset-x-0 bottom-[max(20%,200px)] top-[max(24%,222px)] flex items-center transition-transform [container-type:size] ${ease} ${celebrating ? "-translate-y-[6%] scale-[1.03]" : ""}`}>
        {/* the laptop and phone as one group, centred in the space between the headline and the details */}
        <div className="relative w-full">
        {/* soft floor shadow */}
        <div className="absolute bottom-[-10%] left-[10%] right-[4%] h-[14%] rounded-[50%]" style={{ background: "radial-gradient(rgba(0,0,0,.55), transparent 70%)", filter: "blur(6px)" }} />

        {/* the laptop: screen and its thin base */}
        <div className="relative ml-[6%] w-[min(76%,140cqh)]" style={{ transform: "perspective(1800px) rotateY(-14deg) rotateX(7deg)", transformOrigin: "center" }}>
          <div className="overflow-hidden rounded-t-[18px] rounded-b-[6px]" style={{ border: "12px solid #1b1a1e", borderBottomWidth: 16, background: "#0b0b0c", boxShadow: "0 0 0 1px rgba(255,255,255,.10), 0 40px 80px rgba(0,0,0,.45)" }}>
            {shot
              ? <img src={SHOT} alt="" draggable={false} onError={() => setShot(false)} className="block h-auto w-full" />
              : <div className="w-full" style={{ aspectRatio: "1920 / 1042", background: "linear-gradient(160deg,#141416,#0b0b0c)" }} />}
          </div>
          <div className="mx-[-5%] h-[14px] rounded-b-[18px]" style={{ background: "linear-gradient(#2c2a30, #141317)", boxShadow: "0 28px 46px rgba(0,0,0,.7)" }} />
        </div>

        {/* the phone, with the live chart */}
        <div className="absolute inset-y-0 right-[4%] flex items-center">
        <div className="w-[max(168px,min(clamp(170px,13.5vw,236px),42cqh))]" style={{ aspectRatio: "1 / 2", transform: "perspective(1000px) rotateY(-10deg) rotate(4deg)", transformOrigin: "center" }}>
          <div className="relative h-full w-full overflow-hidden rounded-[30px] font-sans" style={{ border: "9px solid #1b1a1e", background: "#0b0a0d", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 34px 70px rgba(0,0,0,.6)" }}>
            <div className="absolute left-1/2 top-[6px] h-[15px] w-[34%] -translate-x-1/2 rounded-full" style={{ background: "#1b1a1e" }} />
            <div className="absolute inset-x-[7%] top-[9px] flex justify-between text-[9px] font-bold" style={{ color: "#d6d0c4" }}><span>9:41</span><span>86%</span></div>

            <div className="absolute inset-x-[6%] top-[8.5%] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <img src="/entry/mizan-gold.png" alt="" className="h-5" draggable={false} />
                <div className="leading-tight">
                  <div className="text-[11px] font-extrabold tracking-wide" style={{ color: "#f1ead9" }}>XAU/USD</div>
                  <div className="text-[8px]" style={{ color: "#8d8270" }}>Gold · Spot</div>
                </div>
              </div>
              <span className="rounded-full border px-1.5 py-0.5 text-[8px] font-bold" style={{ color: "#22c55e", borderColor: "rgba(34,197,94,.4)" }}>● LIVE</span>
            </div>

            <div className="absolute inset-x-[6%] top-[16.5%] font-mono">
              <div className="text-[21px] font-extrabold tabular-nums" style={{ color: "#f1ead9" }}>{q ? q.last.toFixed(2) : "—"}</div>
              <div className="text-[10px] font-bold tabular-nums" style={{ color: up ? "#22c55e" : "#a855f7" }}>
                {q ? `${chg >= 0 ? "+" : ""}${chg.toFixed(2)} (${chg >= 0 ? "+" : ""}${((chg / q.first) * 100).toFixed(2)}%)` : ""}
              </div>
              <div className="mt-1 flex justify-between font-sans text-[8px]" style={{ color: "#8d8270" }}>
                <span>H {q ? q.hi.toFixed(2) : ""}</span><span>L {q ? q.lo.toFixed(2) : ""}</span><span>5m</span>
              </div>
            </div>

            <div className="absolute inset-x-[2%] top-[35.5%] h-[39.5%]">
              <LoginChart ref={chart} still={still} compact onQuote={setQ} />
            </div>

            <div className="absolute inset-x-[5%] top-[77%] flex gap-1">
              {["1m", "5m", "15m", "1h", "4h", "1D"].map((t, i) => (
                <span key={t} className="flex-1 rounded-md py-1 text-center text-[8.5px] font-bold"
                  style={i === 1 ? { background: "#e2b867", color: "#1a1205" } : { color: "#8d8270", background: "rgba(255,255,255,.04)" }}>{t}</span>
              ))}
            </div>
            <div className="absolute inset-x-[5%] top-[84%] flex gap-1.5">
              <div className="flex-1 rounded-[9px] px-2 py-1.5" style={{ background: "rgba(255,255,255,.04)" }}>
                <div className="text-[7.5px]" style={{ color: "#8d8270" }}>Today</div>
                <div className="font-mono text-[11px] font-extrabold" style={{ color: "#22c55e" }}>+186$</div>
              </div>
              <div className="flex-1 rounded-[9px] px-2 py-1.5" style={{ background: "rgba(255,255,255,.04)" }}>
                <div className="text-[7.5px]" style={{ color: "#8d8270" }}>Win rate</div>
                <div className="font-mono text-[11px] font-extrabold" style={{ color: "#f1ead9" }}>64%</div>
              </div>
            </div>
            <div className="absolute bottom-[6px] left-1/2 h-1 w-[34%] -translate-x-1/2 rounded-full" style={{ background: "#3a3740" }} />
          </div>
        </div>
        </div>
        </div>
      </div>
    </div>
  );
});

export default LoginScene;
