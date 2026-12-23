import { useCallback, useEffect, useRef, useState } from "react";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/400.css";
import { cover, RING, SEAL, STAGE_H, STAGE_W, toStage, zoneAt, type Cover } from "../lib/entryStage";
import { useReduceMotion } from "../useSettings";

// The arena entry: the intro film plays once per browser (the heroes, the Elf lifting the scale, the gold light
// running to the seal), then the arena loops. The seal over the bull's head is the way in.
//  - mouse inside the big ring: its runes light up and turn
//  - mouse on the seal: the gold light rising from it grows, the runes turn faster
//  - click the seal (or press Enter): a burst of gold fills the screen and the login opens

const SEEN = "mizan-entry-seen";
const SRC = { intro: "/entry/arena-intro.mp4", loop: "/entry/arena-loop.mp4", energy: "/entry/seal-energy.mp4", runes: "/entry/rune-ring.webp", poster: "/entry/arena-poster.jpg" };
const RING_TEX = 1319;                  // the rune texture's size on the stage: its outer band lands on the floor ring
const RING_SQUASH = 216 / 642;          // the floor ring is seen from above at this slant

type Zone = "seal" | "ring" | "out";

function seenBefore(): boolean {
  try { return localStorage.getItem(SEEN) === "1"; } catch { return false; }
}
function markSeen() {
  try { localStorage.setItem(SEEN, "1"); } catch { }
}

export default function EntryScene({ onEnter }: { onEnter: () => void }) {
  const reduce = useReduceMotion();
  const [phase, setPhase] = useState<"intro" | "loop">(() => (seenBefore() || reduce ? "loop" : "intro"));
  const [box, setBox] = useState<Cover>(() => cover(window.innerWidth, window.innerHeight));
  const [zone, setZone] = useState<Zone>("out");
  const [leaving, setLeaving] = useState(false);
  const touch = useRef(typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches).current;
  const intro = useRef<HTMLVideoElement>(null);
  const loop = useRef<HTMLVideoElement>(null);
  const runes = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const on = () => setBox(cover(window.innerWidth, window.innerHeight));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  // The loop is loaded and waiting under the intro, so the hand-over has no gap.
  const toLoop = useCallback(() => {
    markSeen();
    const v = loop.current;
    if (v) { v.currentTime = 0; void v.play().catch(() => { }); }
    setPhase("loop");
  }, []);
  useEffect(() => {
    if (phase === "loop") { markSeen(); void loop.current?.play().catch(() => { }); }
    else void intro.current?.play().catch(() => toLoop());      // autoplay refused: go straight to the arena
  }, [phase, toLoop]);

  // The runes turn by the frame, at a speed that eases to where the mouse is, so a change never jumps.
  const live = phase === "loop" && !leaving;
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
    if (leaving || phase !== "loop") return;
    setLeaving(true);
    window.setTimeout(onEnter, reduce ? 0 : 750);
  }, [leaving, phase, onEnter, reduce]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); phase === "loop" ? enter() : toLoop(); }
      if (e.key === "Escape" && phase === "intro") toLoop();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [enter, phase, toLoop]);

  const at = (e: React.PointerEvent) => zoneAt(toStage(box, e.clientX, e.clientY));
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
    <div className="fixed inset-0 z-[60] overflow-hidden bg-black select-none" onPointerMove={onMove} onPointerLeave={() => setZone("out")}
      onPointerUp={onClick} style={{ cursor: sealHot ? "pointer" : "default" }} role="presentation">
      <div style={stage} aria-hidden="true">
        <video ref={loop} src={SRC.loop} poster={SRC.poster} muted playsInline loop preload="auto" style={video} />
        {phase === "intro" && <video ref={intro} src={SRC.intro} muted playsInline preload="auto" onEnded={toLoop} style={video} />}

        {/* the runes of the big ring, laid flat on the floor and turned */}
        <div style={{ position: "absolute", left: RING.cx - RING_TEX / 2, top: RING.cy - RING_TEX / 2, width: RING_TEX, height: RING_TEX,
          transform: `scaleY(${RING_SQUASH})`, mixBlendMode: "screen", pointerEvents: "none", ...fade(runesOn, 500) }}>
          <img ref={runes} src={SRC.runes} alt="" draggable={false} style={{ width: "100%", height: "100%", filter: sealHot ? "brightness(1.35)" : "none", transition: "filter .4s" }} />
        </div>

        {/* the seal: a disc of gold on the floor, and gold light rising out of it */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "screen", ...fade(live, 900) }}>
          <div style={{ position: "absolute", left: SEAL.cx - SEAL.rx * 2.2, top: SEAL.cy - SEAL.ry * 2.2, width: SEAL.rx * 4.4, height: SEAL.ry * 4.4, borderRadius: "50%",
            background: "radial-gradient(closest-side, rgba(255,214,120,.95) 0%, rgba(255,190,70,.85) 38%, rgba(255,170,40,.55) 46%, rgba(255,160,40,.18) 62%, rgba(0,0,0,0) 100%)",
            transform: `scale(${sealHot ? 1.12 : 1})`, transition: "transform .4s ease", animation: reduce ? undefined : "entry-breathe 2.4s ease-in-out infinite" }} />
          <video src={SRC.energy} muted playsInline loop autoPlay preload="auto"
            style={{ position: "absolute", width: 300, height: 433, maxWidth: "none", left: SEAL.cx - 150, top: SEAL.cy + SEAL.ry * 0.7 - 433, transformOrigin: "50% 100%",
              transform: `scale(${sealHot ? 1.28 : 1})`, filter: sealHot ? "brightness(1.4)" : "none", transition: "transform .45s ease, filter .45s ease" }} />
        </div>

        {/* entering: a burst of gold light from the seal, soft-edged, then the whole screen goes gold */}
        <div style={{ position: "absolute", left: SEAL.cx - 1600, top: SEAL.cy - 1600, width: 3200, height: 3200, pointerEvents: "none", mixBlendMode: "screen",
          background: "radial-gradient(circle, rgba(255,248,225,1) 0%, rgba(255,214,130,.95) 14%, rgba(240,170,60,.75) 30%, rgba(200,120,30,.35) 48%, rgba(0,0,0,0) 70%)",
          transform: `scale(${leaving ? 1.6 : 0.02})`, opacity: leaving ? 1 : 0,
          transition: reduce ? "none" : "transform .8s cubic-bezier(.5,0,.7,.4), opacity .25s ease" }} />
      </div>

      {/* the words, kept on the screen (not the stage) so a wide window never crops them */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[5.5vh] flex flex-col items-center text-center" style={fade(live && !leaving, 900)}>
        <div style={{ fontFamily: "Cinzel, Georgia, serif", fontWeight: 700, fontSize: "clamp(22px, 2.6vw, 50px)", letterSpacing: ".32em", paddingLeft: ".32em",
          background: "linear-gradient(180deg, #fbefc8 0%, #e8be69 50%, #a87732 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
          filter: "drop-shadow(0 0 14px rgba(255,180,70,.45))", animation: reduce ? undefined : "entry-breathe 3.2s ease-in-out infinite" }}>
          ENTER THE LEAGUE
        </div>
        <div aria-hidden="true" className="my-2 flex items-center gap-2" style={{ width: "min(56vw, 420px)" }}>
          <span className="h-px flex-1" style={{ background: "linear-gradient(90deg, transparent, #e2b867)" }} />
          <span style={{ width: 8, height: 8, transform: "rotate(45deg)", background: "#f1cf86", boxShadow: "0 0 8px #ffbf55" }} />
          <span className="h-px flex-1" style={{ background: "linear-gradient(90deg, #e2b867, transparent)" }} />
        </div>
        <div style={{ fontFamily: "Cinzel, Georgia, serif", fontSize: "clamp(11px, 1vw, 18px)", letterSpacing: ".4em", paddingLeft: ".4em", color: "#e9dcc0", opacity: 0.85 }}>
          {touch ? "TAP THE SEAL" : "CLICK THE SEAL"}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0" style={{ background: "#fff3d6", opacity: leaving ? 1 : 0, transition: reduce ? "none" : "opacity .35s ease .45s" }} />
      {/* a real button for keyboards and screen readers, over the seal */}
      <button type="button" onClick={phase === "loop" ? enter : toLoop} aria-label="Enter the league"
        className="absolute rounded-full opacity-0 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f1cf86]"
        style={{ left: box.left + (SEAL.cx - SEAL.rx) * box.scale, top: box.top + (SEAL.cy - SEAL.ry) * box.scale, width: SEAL.rx * 2 * box.scale, height: SEAL.ry * 2 * box.scale }} />

      {phase === "intro" && (
        <button type="button" onClick={toLoop}
          className="absolute bottom-5 right-5 rounded-full border border-[#e2b867]/50 bg-black/40 px-4 py-1.5 text-xs tracking-[.3em] text-[#f1dfb5] backdrop-blur-sm transition hover:bg-black/60"
          style={{ fontFamily: "Cinzel, Georgia, serif" }}>
          SKIP
        </button>
      )}
      <style>{`@keyframes entry-breathe { 0%,100% { opacity: .82 } 50% { opacity: 1 } }`}</style>
    </div>
  );
}
