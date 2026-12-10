// The leaderboard's header title, balanced on both sides: on the left the countdown to the season's end (big
// numbers, small gold units), in the middle the title with the month under it, on the right the season's number
// and name in engraved, shining gold. Both sides have the same width and hug the title, mirrored, so it stays centred.
import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import "@fontsource/cinzel/700.css";
import { monthEnd, monthKey, seasonOf, timeLeft } from "../lib/leaderboard";

type Lang = "en" | "ar" | "fr";
const W = {
  endsIn: { en: "ENDS IN", ar: "ينتهي بعد", fr: "FIN DANS" },
  season: { en: "SEASON", ar: "الموسم", fr: "SAISON" },
  units: { en: ["d", "h", "m", "s"], ar: ["ي", "س", "د", "ث"], fr: ["j", "h", "m", "s"] },
};

export default function LeaderboardTitle({ lang, label }: { lang: Lang; label: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  const left = timeLeft(monthEnd(now), now);
  const s = seasonOf(monthKey(now));
  const u = W.units[lang];
  const p = (n: number) => String(n).padStart(2, "0");
  const month = now.toLocaleString(lang === "ar" ? "ar-TN" : lang, { month: "long", year: "numeric" });
  const name = lang === "ar" ? `موسم ${s.ar}` : lang === "fr" ? `Saison ${s.fr}` : `${s.en} Season`;
  const unit = (x: string) => <i className="lb-tt-unit me-1 ms-px not-italic">{x}</i>;
  return (
    <div className="grid grid-cols-[13.5rem_auto_13.5rem] items-center gap-6">
      {/* the countdown */}
      <div className="flex flex-col items-center justify-self-end">
        <p className="lb-tt-label lb-tt-label-c">{W.endsIn[lang]}</p>
        <p dir="ltr" className="flex items-baseline leading-none" aria-live="off" title={monthEnd(now).toLocaleString()}>
          <b className="lb-tt-num">{left.d}</b>{unit(u[0])}<b className="lb-tt-num">{p(left.h)}</b>{unit(u[1])}
          <b className="lb-tt-num">{p(left.m)}</b>{unit(u[2])}<b className="lb-tt-num lb-tt-gold">{p(left.s)}</b>{unit(u[3])}
        </p>
      </div>
      {/* a trophy on each side, the title between them with the month centred under the word */}
      <div className="flex items-center gap-2.5">
        <Trophy size={24} className="shrink-0 text-[#e6b84a]" />
        <div className="flex flex-col items-center">
          <h1 className="font-heading text-2xl font-extrabold leading-tight text-text">{label}</h1>
          <p className="lb-tt-label lb-tt-label-c">{month.toUpperCase()}</p>
        </div>
        <Trophy size={24} className="shrink-0 text-[#e6b84a]" />
      </div>
      {/* the season */}
      <div className="flex flex-col items-center justify-self-start">
        <p className="lb-tt-label lb-tt-label-c">{W.season[lang]} {s.n}</p>
        <p className="lb-tt-season lb-tt-gold whitespace-nowrap">{s.icon} {name}</p>
      </div>
    </div>
  );
}
