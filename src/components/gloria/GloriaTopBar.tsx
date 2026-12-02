// The game screen's top bar: the Mizan emblem in a gold medallion, the wordmark in the game's display face, the
// player's name on a small plaque, and the exit button -- over a dark bar with an ornamental gold edge.
import { useEffect, useState } from "react";
import { LogOut, User } from "lucide-react";
import type { Lang } from "../../types";
import { CARD_FONTS, loadCardFonts } from "./gloriaCardFonts";
import "./gloria.css";

export default function GloriaTopBar({ lang, playerName, onExit }: { lang: Lang; playerName?: string; onExit?: () => void }) {
  const ar = lang === "ar";
  const [fonts, setFonts] = useState(false);
  useEffect(() => { let live = true; void loadCardFonts().then(() => live && setFonts(true)); return () => { live = false; }; }, []);
  const face = fonts ? `"${ar ? CARD_FONTS.titleAr : CARD_FONTS.title}", serif` : "serif";
  return (
    <div className="gz-topbar relative flex shrink-0 items-center justify-between gap-3 px-3 py-1.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="gz-topbar-medal grid h-11 w-11 shrink-0 place-items-center rounded-full">
          <img src="/gloria-emblem.png" alt="Mizan" className="h-8 w-8" draggable={false} />
        </span>
        <span className="gz-topbar-word leading-none" style={{ fontFamily: face, fontWeight: ar ? 700 : 900, fontSize: ar ? 28 : 22 }}>
          {ar ? "ميزان" : "MIZAN"}
        </span>
        {playerName && (
          <span className="gz-topbar-plaque ms-1 hidden min-w-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold text-amber-100 sm:flex">
            <User size={13} className="shrink-0 text-amber-400" />
            <span className="max-w-[160px] truncate">{playerName}</span>
          </span>
        )}
        {/* the creator's signature, as a watermark */}
        <span dir="ltr" className="gz-topbar-sign ms-1 hidden select-none text-lg leading-none md:inline" aria-label="by Nour Aouichi">by Nour Aouichi</span>
      </div>
      <button type="button" onClick={onExit} title={ar ? "خروج (Esc)" : "Exit (Esc)"}
        className="gz-hud-btn flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:text-amber-50">
        <LogOut size={15} className="rtl:-scale-x-100" />
        {ar ? "خروج" : "Exit"}
      </button>
    </div>
  );
}
