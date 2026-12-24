import { useEffect, useRef, useState } from "react";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/400.css";

// The MIZAN trailer, full screen, before the arena. It opens on a sound screen: browsers only let a film play with
// its sound after a click, so the visitor is asked to turn the sound on, and that click starts the trailer, sound
// and all. "Continue without sound" plays it muted. Skip, Escape, or the trailer's end close it.

import { media } from "../lib/media";
const SRC = { trailer: media("mizan-trailer.mp4"), poster: "/entry/arena-poster.jpg", logo: "/entry/mizan-gold.png" };
const cinzel = "Cinzel, Georgia, serif";

export default function TrailerOverlay({ onDone }: { onDone: () => void }) {
  const [stage, setStage] = useState<"gate" | "play">("gate");
  const [muted, setMuted] = useState(false);
  const film = useRef<HTMLVideoElement>(null);

  // started inside the click itself, so the browser counts it as the visitor's own and lets the sound play
  const start = (withSound: boolean) => {
    const v = film.current;
    if (!v) return;
    v.muted = !withSound; setMuted(!withSound);
    v.currentTime = 0;
    void v.play().catch(() => { v.muted = true; setMuted(true); void v.play().catch(onDone); });
    setStage("play");
  };
  const toggleSound = () => { const v = film.current; if (v) { v.muted = !v.muted; setMuted(v.muted); } };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onDone(); }
      else if (stage === "gate" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); start(true); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden bg-black select-none" role="dialog" aria-label="MIZAN trailer">
      <video ref={film} src={SRC.trailer} playsInline preload="auto" onEnded={onDone} onError={onDone}
        className="absolute inset-0 h-full w-full object-contain" style={{ opacity: stage === "play" ? 1 : 0, transition: "opacity .6s ease" }} />

      {stage === "gate" && (
        <div className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center" onClick={() => start(true)}
          style={{ ["--e" as string]: "clamp(130px, 17vmin, 200px)" }}>
          {/* the arena, far away and dark, so the visitor already stands at its gate */}
          <div aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: `url(${SRC.poster})`, backgroundSize: "cover", backgroundPosition: "center",
            filter: "blur(22px) brightness(.32) saturate(1.1)", transform: "scale(1.08)" }} />
          <div aria-hidden="true" className="absolute inset-0" style={{ background: "radial-gradient(70% 70% at 50% 50%, rgba(0,0,0,0), rgba(0,0,0,.6))" }} />

          <img src={SRC.logo} alt="MIZAN" draggable={false} className="absolute left-1/2 top-[7vh] -translate-x-1/2"
            style={{ height: "clamp(56px, 9vh, 96px)", filter: "drop-shadow(0 0 18px rgba(255,190,80,.35))" }} />

          {/* the sound emblem; its rings pulse outward, and the words sit clear below the widest ring */}
          <div className="relative" style={{ width: "var(--e)", height: "var(--e)" }}>
            {[0, 1, 2].map((i) => (
              <span key={i} aria-hidden="true" className="absolute inset-0 rounded-full"
                style={{ border: "2px solid rgba(240,200,120,.55)", animation: `trailer-pulse 2.4s ease-out ${i * 0.8}s infinite` }} />
            ))}
            <button type="button" aria-label="Turn on the sound and play the trailer" onClick={(e) => { e.stopPropagation(); start(true); }}
              className="absolute inset-0 grid place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#f1cf86]"
              style={{ border: "3px solid #f4d48c", boxShadow: "0 0 24px rgba(255,190,80,.55), inset 0 0 24px rgba(255,190,80,.25)",
                background: "radial-gradient(circle, rgba(60,40,10,.55), rgba(10,8,4,.75))" }}>
              <svg viewBox="0 0 64 64" width="46%" height="46%" aria-hidden="true" style={{ filter: "drop-shadow(0 0 8px rgba(255,200,100,.8))" }}>
                <path d="M8 24h10l14-12v40L18 40H8z" fill="#fff4d6" />
                <path d="M40 24c3 2.4 3 13.6 0 16" stroke="#fff4d6" strokeWidth="4" fill="none" strokeLinecap="round" />
                <path d="M46 18c6 4.8 6 23.2 0 28" stroke="#fbe3a6" strokeWidth="4" fill="none" strokeLinecap="round" />
                <path d="M52 12c9 7.2 9 32.8 0 40" stroke="#f1cf86" strokeWidth="4" fill="none" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="relative text-center" style={{ marginTop: "calc(var(--e) * .62 + 28px)" }}>
            <div style={{ fontFamily: cinzel, fontWeight: 700, fontSize: "clamp(20px, 2.4vw, 42px)", letterSpacing: ".3em", paddingLeft: ".3em",
              background: "linear-gradient(180deg, #fbefc8, #e8be69 55%, #a87732)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
              filter: "drop-shadow(0 0 12px rgba(255,180,70,.35))" }}>
              TURN ON THE SOUND
            </div>
            <div style={{ fontFamily: cinzel, fontSize: "clamp(11px, 1vw, 17px)", letterSpacing: ".4em", paddingLeft: ".4em", color: "#e6dac0", marginTop: 12 }}>
              CLICK TO BEGIN THE TRAILER
            </div>
          </div>
          <button type="button" onClick={(e) => { e.stopPropagation(); start(false); }}
            className="absolute bottom-[6vh] left-1/2 -translate-x-1/2 text-xs tracking-[.3em] text-[#a89a80] underline-offset-4 hover:text-[#e6dac0] hover:underline"
            style={{ fontFamily: cinzel }}>
            continue without sound
          </button>
        </div>
      )}

      {stage === "play" && (
        <>
          <button type="button" onClick={toggleSound} aria-label={muted ? "Sound on" : "Sound off"}
            className="absolute bottom-5 left-5 grid h-10 w-10 place-items-center rounded-full border border-[#e2b867]/50 bg-black/45 text-[#f1dfb5] backdrop-blur-sm hover:bg-black/65">
            <svg viewBox="0 0 64 64" width="20" height="20" aria-hidden="true">
              <path d="M8 24h10l14-12v40L18 40H8z" fill="currentColor" />
              {muted
                ? <path d="M42 24l16 16M58 24L42 40" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                : <path d="M42 22c5 4 5 16 0 20M50 16c9 6.5 9 25.5 0 32" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" />}
            </svg>
          </button>
          <button type="button" onClick={onDone}
            className="absolute right-5 top-5 rounded-full border border-[#e2b867]/50 bg-black/45 px-4 py-1.5 text-xs tracking-[.3em] text-[#f1dfb5] backdrop-blur-sm hover:bg-black/65"
            style={{ fontFamily: cinzel }}>
            SKIP
          </button>
        </>
      )}
      <style>{`@keyframes trailer-pulse { 0% { transform: scale(1); opacity: .7 } 100% { transform: scale(1.75); opacity: 0 } }`}</style>
    </div>
  );
}
