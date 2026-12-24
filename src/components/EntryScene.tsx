import { useCallback, useEffect, useRef, useState } from "react";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/400.css";
import { cover, RING, SEAL, STAGE_H, STAGE_W, toStage, zoneAt, type Cover } from "../lib/entryStage";
import { useReduceMotion } from "../useSettings";
import TrailerOverlay from "./TrailerOverlay";

// The arena entry to the Leaderboard. The first time (per browser), the MIZAN trailer plays full screen, opening on
// a sound screen; then, and on every later visit, the arena loops inside the page, in the board's frame, with the
// header and sidebar around it ("Trailer" in its corner plays it again). The seal over the bull's head is the way in.
//  - mouse inside the big ring: its runes light up and turn
//  - mouse on the seal: the gold light rising from it grows, the runes turn faster
//  - click the seal (or press Enter): a burst of gold fills the screen and the Leaderboard opens

const SEEN = "mizan-lb-entry-seen";
import { media } from "../lib/media";
const SRC = {
  loop: media("arena-loop.mp4"), poster: "/entry/arena-poster.jpg",
  energy: "/entry/seal-energy.mp4", seal: "/entry/seal.webp",
  band: "/entry/rune-band.webp", glyphs: "/entry/rune-glyphs.webp", heroes: "/entry/hero-mask.png",
};
const RING_TEX = Math.round(1400 * RING.rx / 690);   // the ring textures (1400px, outer band at 690) laid on the floor ring
const RING_SQUASH = RING.ry / RING.rx;               // the floor ring is seen from above at this slant
const SEAL_IMG = { w: 311, h: 197 };                 // seal.webp: the disc, its rim and glow

type Zone = "seal" | "ring" | "out";

function seenBefore(): boolean {
  try { return localStorage.getItem(SEEN) === "1"; } catch { return false; }
}
function markSeen() {
  try { localStorage.setItem(SEEN, "1"); } catch { }
}

export default function EntryScene({ onEnter }: { onEnter: () => void }) {
  const reduce = useReduceMotion();
  const [trailer, setTrailer] = useState(() => !seenBefore() && !reduce);
  const [box, setBox] = useState<Cover>(() => cover(window.innerWidth, window.innerHeight));
  const frame = useRef<HTMLDivElement>(null);
  const [zone, setZone] = useState<Zone>("out");
  const [leaving, setLeaving] = useState(false);
  const touch = useRef(typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches).current;
  const loop = useRef<HTMLVideoElement>(null);
  const runes = useRef<HTMLImageElement>(null);
  const energy = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // the stage covers whatever box the scene has: the whole screen for the intro, the board's frame after it
    const el = frame.current;
    if (!el) return;
    const on = () => setBox(cover(el.clientWidth, el.clientHeight));
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The arena rests while the trailer plays over it, and starts again when the trailer closes.
  const closeTrailer = useCallback(() => { markSeen(); setTrailer(false); }, []);
  useEffect(() => {
    for (const v of [loop.current, energy.current]) {
      if (!v) continue;
      if (trailer) v.pause(); else void v.play().catch(() => { });
    }
  }, [trailer]);

  // The runes turn by the frame, at a speed that eases to where the mouse is, so a change never jumps.
  const live = !trailer && !leaving;
  const target = !live ? 0 : zone === "seal" ? 34 : zone === "ring" || touch ? 12 : 0;   // degrees a second
  const want = useRef(target);
  want.current = reduce ? 0 : target;
  useEffect(() => {
    let raf = 0, last = performance.now(), angle = 0, speed = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      speed += (want.current - speed) * Math.min(1, dt * 3);
      angle = (angle + speed * dt) % 360;
      if (runes.current) runes.current.style.transform = `rotate(${angle}deg)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const enter = useCallback(() => {
    if (leaving || trailer) return;
    setLeaving(true);
    window.setTimeout(onEnter, reduce ? 0 : 750);
  }, [leaving, trailer, onEnter, reduce]);
  useEffect(() => {
    if (trailer) return;                                    // the trailer has the keys while it is open
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); enter(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [enter, trailer]);

  const at = (e: React.PointerEvent) => {
    const r = frame.current?.getBoundingClientRect();
    return zoneAt(toStage(box, e.clientX - (r?.left ?? 0), e.clientY - (r?.top ?? 0)));
  };
  const onMove = (e: React.PointerEvent) => { if (e.pointerType === "mouse") setZone(at(e)); };
  const onClick = (e: React.PointerEvent) => { if (live && at(e) === "seal") enter(); };

  const runesOn = live && (zone !== "out" || touch);
  const sealHot = live && zone === "seal";
  const stage: React.CSSProperties = {
    position: "absolute", left: 0, top: 0, width: STAGE_W, height: STAGE_H, transformOrigin: "0 0",
    transform: `translate(${box.left}px, ${box.top}px) scale(${box.scale})`,
  };
  const video: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
  const fade = (on: boolean, ms = 600): React.CSSProperties => ({ opacity: on ? 1 : 0, transition: `opacity ${reduce ? 0 : ms}ms ease` });

  return (
    <div ref={frame} onPointerMove={onMove} onPointerLeave={() => setZone("out")} onPointerUp={onClick} role="presentation"
      className="relative w-full overflow-hidden rounded-3xl border border-border bg-black select-none"
      style={{ cursor: sealHot ? "pointer" : "default", height: "max(420px, calc(100dvh - 7.5rem))" }}>
      <div style={stage} aria-hidden="true">
        <video ref={loop} src={SRC.loop} poster={SRC.poster} muted playsInline loop preload="auto" style={video} />

        {/* the big ring lit: a still band over the film's ring, the runes turning on it; the heroes stay in front */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", ...fade(runesOn, 500),
          WebkitMaskImage: `url(${SRC.heroes})`, maskImage: `url(${SRC.heroes})`, WebkitMaskSize: "100% 100%", maskSize: "100% 100%" }}>
          <div style={{ position: "absolute", left: RING.cx - RING_TEX / 2, top: RING.cy - RING_TEX / 2, width: RING_TEX, height: RING_TEX, transform: `scaleY(${RING_SQUASH})` }}>
            <img src={SRC.band} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", maxWidth: "none" }} />
            <img ref={runes} src={SRC.glyphs} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", maxWidth: "none",
              filter: sealHot ? "brightness(1.4)" : "none", transition: "filter .4s" }} />
          </div>
        </div>

        {/* the seal: a gold disc on the floor where the captains' lines meet, and gold magic rising out of it.
            The magic is light on black, added with screen blending; it fades in on its own (not inside a fading
            group), because a group with an opacity under 1 is blended on its own and shows the black. */}
        <img src={SRC.seal} alt="" draggable={false}
          style={{ position: "absolute", left: SEAL.cx - SEAL_IMG.w / 2, top: SEAL.cy - SEAL_IMG.h / 2, width: SEAL_IMG.w, height: SEAL_IMG.h, maxWidth: "none", pointerEvents: "none",
            opacity: live ? 1 : 0, transform: `scale(${sealHot ? 1.12 : 1})`, filter: sealHot ? "brightness(1.18)" : "none",
            transition: reduce ? "none" : "opacity .9s ease, transform .4s ease, filter .4s ease" }} />
        <video ref={energy} src={SRC.energy} muted playsInline loop preload="auto"
          style={{ position: "absolute", width: 300, height: 433, maxWidth: "none", left: SEAL.cx - 150, top: SEAL.cy + SEAL.ry * 0.35 - 433, transformOrigin: "50% 100%",
            pointerEvents: "none", mixBlendMode: "screen", opacity: live ? 1 : 0,
            WebkitMaskImage: "linear-gradient(to bottom, #000 86%, transparent 100%)", maskImage: "linear-gradient(to bottom, #000 86%, transparent 100%)",
            transform: `scale(${sealHot ? 1.28 : 1})`, filter: sealHot ? "brightness(1.4)" : "none",
            transition: reduce ? "none" : "opacity .9s ease, transform .45s ease, filter .45s ease" }} />

        {/* entering: a burst of gold light from the seal, soft-edged, then the whole screen goes gold */}
        <div style={{ position: "absolute", left: SEAL.cx - 1600, top: SEAL.cy - 1600, width: 3200, height: 3200, pointerEvents: "none", mixBlendMode: "screen",
          background: "radial-gradient(circle, rgba(255,248,225,1) 0%, rgba(255,214,130,.95) 14%, rgba(240,170,60,.75) 30%, rgba(200,120,30,.35) 48%, rgba(0,0,0,0) 70%)",
          transform: `scale(${leaving ? 1.6 : 0.02})`, opacity: leaving ? 1 : 0,
          transition: reduce ? "none" : "transform .8s cubic-bezier(.5,0,.7,.4), opacity .25s ease" }} />
      </div>

      {/* the words, up in the top-left corner over the sky, where nothing of the arena runs under them; kept on the
          screen (not the stage) so a wide frame never crops them */}
      <div className="pointer-events-none absolute left-0 top-0 flex flex-col items-start pb-10 pl-[3.2%] pr-16 pt-[2.6%] text-left"
        style={{ ...fade(live && !leaving, 900), background: "radial-gradient(100% 100% at 0% 0%, rgba(0,0,0,.5), rgba(0,0,0,0) 72%)" }}>
        <div style={{ fontFamily: "Cinzel, Georgia, serif", fontWeight: 700, fontSize: "clamp(20px, 2.2vw, 44px)", letterSpacing: ".28em",
          background: "linear-gradient(180deg, #fbefc8 0%, #e8be69 50%, #a87732 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
          filter: "drop-shadow(0 2px 3px rgba(0,0,0,.9)) drop-shadow(0 0 14px rgba(255,180,70,.4))", animation: reduce ? undefined : "entry-breathe 3.2s ease-in-out infinite" }}>
          ENTER THE LEAGUE
        </div>
        <div aria-hidden="true" className="my-2 flex items-center gap-2" style={{ width: "min(40vw, 360px)" }}>
          <span style={{ width: 8, height: 8, transform: "rotate(45deg)", background: "#f1cf86", boxShadow: "0 0 8px #ffbf55" }} />
          <span className="h-px flex-1" style={{ background: "linear-gradient(90deg, #e2b867, transparent)" }} />
        </div>
        <div style={{ fontFamily: "Cinzel, Georgia, serif", fontSize: "clamp(11px, .95vw, 17px)", letterSpacing: ".4em", color: "#e9dcc0", opacity: 0.85,
          textShadow: "0 1px 3px rgba(0,0,0,.9)" }}>
          {touch ? "TAP THE SCALE" : "CLICK THE SCALE"}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0" style={{ background: "#120c04", opacity: leaving ? 1 : 0, transition: reduce ? "none" : "opacity .3s ease .5s" }} />
      {/* a real button for keyboards and screen readers, over the seal */}
      <button type="button" onClick={enter} aria-label="Enter the leaderboard"
        className="absolute rounded-full opacity-0 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f1cf86]"
        style={{ left: box.left + (SEAL.cx - SEAL.rx) * box.scale, top: box.top + (SEAL.cy - SEAL.ry) * box.scale, width: SEAL.rx * 2 * box.scale, height: SEAL.ry * 2 * box.scale }} />

      {/* the trailer again, whenever the visitor wants it */}
      <button type="button" onClick={() => setTrailer(true)} onPointerUp={(e) => e.stopPropagation()}
        className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full border border-[#e2b867]/45 bg-black/45 px-3.5 py-1.5 text-[11px] tracking-[.3em] text-[#f1dfb5] backdrop-blur-sm transition hover:bg-black/65"
        style={{ fontFamily: "Cinzel, Georgia, serif", ...fade(live, 900) }}>
        <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>TRAILER
      </button>

      {trailer && <TrailerOverlay onDone={closeTrailer} />}
      <style>{`@keyframes entry-breathe { 0%,100% { opacity: .82 } 50% { opacity: 1 } }`}</style>
    </div>
  );
}
