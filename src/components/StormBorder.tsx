// A storm over one leaderboard row (the week's biggest faller): wind-driven rain falling over the row and
// splashing on its edges, drops sliding down its surface like on a window, and now and then a flash of
// lightning on the row. A 2D canvas; it sleeps while off screen, and with reduced motion only the row's cold
// blue glow is left.
import { useEffect, useRef } from "react";

const TOP = 8; // room above the row for the splashes: only the gap, so the rain never covers the row above
const WIND = 0.32; // sideways drift per unit of fall

interface Drop { x: number; y: number; v: number; l: number; a: number }
interface Splash { x: number; y: number; vx: number; vy: number; life: number }
interface Slide { x: number; y: number; r: number; v: number; wait: number; trail: [number, number][] }

const R = (a: number, b: number) => a + Math.random() * (b - a);

export default function StormBorder() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, host = cv?.parentElement;
    if (!cv || !host) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const g = cv.getContext("2d");
    if (!g) return;

    const k = Math.min(2, devicePixelRatio || 1);
    let W = 0, rowH = 0, H = 0;
    const size = () => {
      W = host.offsetWidth; rowH = host.offsetHeight; H = rowH + TOP;
      cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      cv.style.width = `${W}px`; cv.style.height = `${H}px`;
      g.setTransform(k, 0, 0, k, 0, 0);
    };
    size();

    const drop = (): Drop => ({ x: R(-20, W + 30), y: R(-H, 0), v: R(5, 8), l: R(10, 18), a: R(0.3, 0.7) });
    const slide = (): Slide => ({ x: R(10, W - 10), y: R(TOP + 4, TOP + rowH * 0.5), r: R(1.6, 3.2), v: 0, wait: R(10, 110), trail: [] });
    const drops: Drop[] = Array.from({ length: 90 }, () => { const d = drop(); d.y = R(0, H); return d; });
    let splashes: Splash[] = [];
    const slides: Slide[] = Array.from({ length: 12 }, slide);
    let flash = 0, nextBolt = performance.now() + R(1500, 4000);

    function frame(now: number) {
      raf = 0;
      if (!seen || !g) return;
      g.clearRect(0, 0, W, H);
      g.lineCap = "round";
      for (const d of drops) {
        d.y += d.v; d.x -= d.v * WIND;
        // the rain falls over the row; a third of it splashes on the top edge, the rest on the bottom edge
        const edge = d.a > 0.55 ? TOP : H - 3;
        const hit = d.y >= edge && d.x > 4 && d.x < W - 4;
        if (hit || d.y > H) {
          if (hit) for (let i = 0; i < 3; i++) splashes.push({ x: d.x, y: edge, vx: R(-2, 1.2), vy: R(-3, -1.2), life: 1 });
          Object.assign(d, drop()); d.y = R(-12, 0);
          continue;
        }
        g.strokeStyle = `rgba(180,205,240,${d.a})`; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + d.l * WIND, d.y - d.l); g.stroke();
      }
      splashes = splashes.filter((s) => s.life > 0);
      for (const s of splashes) {
        s.x += s.vx; s.y += s.vy; s.vy += 0.28; s.life -= 0.06;
        g.fillStyle = `rgba(200,220,250,${s.life * 0.8})`; g.beginPath(); g.arc(s.x, s.y, 1.1, 0, 7); g.fill();
      }
      for (const s of slides) {
        if (s.wait > 0) s.wait--;
        else { s.v = Math.min(s.v + 0.03, R(0.8, 2)); s.y += s.v; s.x += R(-0.3, 0.3); s.trail.push([s.x, s.y]); if (s.trail.length > 40) s.trail.shift(); }
        if (s.y > TOP + rowH - 4) { Object.assign(s, slide()); continue; }
        if (s.trail.length > 1) {
          g.strokeStyle = "rgba(170,200,240,0.16)"; g.lineWidth = s.r * 0.9; g.beginPath();
          s.trail.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
        }
        const gr = g.createRadialGradient(s.x - s.r * 0.35, s.y - s.r * 0.4, 0, s.x, s.y, s.r);
        gr.addColorStop(0, "rgba(255,255,255,0.85)"); gr.addColorStop(0.45, "rgba(170,200,240,0.35)"); gr.addColorStop(1, "rgba(40,60,100,0.55)");
        g.fillStyle = gr; g.beginPath(); g.ellipse(s.x, s.y, s.r * 0.85, s.r, 0, 0, 7); g.fill();
      }
      // lightning: a double flash every few seconds, lighting the row
      if (now > nextBolt) { flash = 1; nextBolt = now + R(3500, 8000); }
      if (flash > 0) {
        const f = flash > 0.6 ? 1 : flash > 0.45 ? 0.2 : flash > 0.3 ? 0.8 : flash * 2;
        g.fillStyle = `rgba(210,225,255,${0.28 * f})`; g.fillRect(0, TOP, W, rowH);
        host!.style.boxShadow = `0 0 ${18 + 26 * f}px -4px rgba(150,185,255,${0.45 + 0.5 * f})`;
        flash -= 0.035;
        if (flash <= 0) host!.style.boxShadow = "";
      }
      raf = requestAnimationFrame(frame);
    }

    let raf = 0, seen = true;
    const ro = new ResizeObserver(size); ro.observe(host);
    const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(frame); });
    io.observe(host);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); host.style.boxShadow = ""; };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute z-10" style={{ top: -TOP, left: 0 }} />;
}
