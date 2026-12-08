// The share card: a picture of the trader's place in the monthly competition, made on a canvas so it can be
// downloaded or sent straight to an app. Only percentages and the pseudonym appear: never a dollar amount.
import { useEffect, useMemo, useState } from "react";
import { Copy, Download, Share2, X } from "lucide-react";
import type { Hero } from "../lib/leaderboard";

export interface ShareInfo {
  name: string;
  hero: Hero;
  rank: number | null; // null: not ranked yet
  division: string;
  month: string; // shown as given, e.g. "December 2026"
  returnPct: number;
  maxDD: number;
  winRate: number;
  trades: number;
  labels: { title: string; notRanked: string; dd: string; win: string; trades: string };
  rtl: boolean;
}

const W = 1200, H = 630;
const MEDAL = ["#e6b84a", "#c3cad4", "#cd8a4b"];

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}

/** Draws the card and returns it as a PNG. */
export async function drawShareCard(s: ShareInfo, face: [number, number]): Promise<Blob | null> {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  if (!g) return null;
  const [art, logo] = await Promise.all([load(`/gloria-portraits/${s.hero}-portrait.jpg`), load("/logo.png")]);
  await document.fonts?.ready;

  g.fillStyle = "#070b16"; g.fillRect(0, 0, W, H);
  if (art) {
    // blurred backdrop, then the face sharp on the right, faded into the backdrop
    g.save(); g.filter = "blur(24px) brightness(0.4)"; g.drawImage(art, -60, -60, W + 120, H + 120); g.restore();
    const bw = 620, sw = art.width * 0.42, sh = sw * (H / bw);
    const sx = Math.min(art.width - sw, Math.max(0, art.width * face[0] - sw / 2));
    const sy = Math.min(art.height - sh, Math.max(0, art.height * face[1] - sh * 0.35));
    const bx = s.rtl ? 0 : W - bw;
    g.drawImage(art, sx, sy, sw, sh, bx, 0, bw, H);
    const fade = g.createLinearGradient(bx, 0, bx + bw, 0);
    const dark = "rgba(7,11,22,1)", clear = "rgba(7,11,22,0)";
    if (s.rtl) { fade.addColorStop(0, clear); fade.addColorStop(0.65, clear); fade.addColorStop(1, dark); }
    else { fade.addColorStop(0, dark); fade.addColorStop(0.35, clear); fade.addColorStop(1, clear); }
    g.fillStyle = fade; g.fillRect(bx, 0, bw, H);
  }
  const gold = "#e6b84a", x0 = s.rtl ? W - 64 : 64;
  g.direction = s.rtl ? "rtl" : "ltr";
  g.textAlign = "start";
  // names, ranks and numbers always read left to right, even on an Arabic card (else "@Nour" turns to "Nour@")
  const latin = (text: string, y: number) => {
    g.save(); g.direction = "ltr"; g.textAlign = s.rtl ? "right" : "left"; g.fillText(text, x0, y); g.restore();
  };

  if (logo) g.drawImage(logo, s.rtl ? W - 64 - 44 : 64, 52, 44, 44);
  g.fillStyle = "#fff"; g.font = "800 30px Inter, 'IBM Plex Sans Arabic', sans-serif";
  g.fillText("MIZAN", s.rtl ? W - 64 - 58 : 64 + 58, 85);
  g.fillStyle = gold; g.font = "600 22px Inter, 'IBM Plex Sans Arabic', sans-serif";
  g.fillText(`${s.labels.title} · ${s.month}`, x0, 150);

  g.fillStyle = s.rank != null && s.rank <= 3 ? MEDAL[s.rank - 1] : "#fff";
  g.font = "900 132px Inter, sans-serif";
  latin(s.rank != null ? `#${s.rank}` : "—", 300);
  g.fillStyle = "rgba(255,255,255,0.75)"; g.font = "600 30px Inter, 'IBM Plex Sans Arabic', sans-serif";
  g.fillText(s.rank != null ? s.division : `${s.labels.notRanked} · ${s.division}`, x0, 350);

  g.fillStyle = "#fff"; g.font = "800 44px Inter, sans-serif";
  latin(`@${s.name}`, 430);
  g.fillStyle = s.returnPct >= 0 ? "#4ade80" : "#f87171"; g.font = "900 64px Inter, sans-serif";
  latin(`${s.returnPct > 0 ? "+" : ""}${s.returnPct.toFixed(2)}%`, 510);

  g.fillStyle = "rgba(255,255,255,0.7)"; g.font = "500 24px Inter, 'IBM Plex Sans Arabic', sans-serif";
  g.fillText(`${s.maxDD.toFixed(1)}% ${s.labels.dd}   ·   ${s.winRate}% ${s.labels.win}   ·   ${s.trades} ${s.labels.trades}`, x0, 565);

  g.strokeStyle = gold; g.globalAlpha = 0.5; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4); g.globalAlpha = 1;
  return new Promise((ok) => c.toBlob((b) => ok(b), "image/png"));
}

interface Props {
  info: ShareInfo;
  face: [number, number];
  text: string;
  words: { title: string; download: string; share: string; copy: string; copied: string; close: string };
  onClose: () => void;
}

export default function LeaderboardShare({ info, face, text, words, onClose }: Props) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [copied, setCopied] = useState(false);
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => { let on = true; drawShareCard(info, face).then((b) => on && setBlob(b)); return () => { on = false; }; }, [info, face]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);

  const file = blob ? new File([blob], "mizan-leaderboard.png", { type: "image/png" }) : null;
  const canShare = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const share = async () => { try { if (file) await navigator.share({ files: [file], text }); } catch { /* cancelled */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* blocked */ } };
  const btn = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border px-4 text-sm font-semibold text-text hover:bg-primary-tint";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={words.title} className="w-full max-w-3xl rounded-2xl border border-border bg-surface p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-text">{words.title}</h2>
          <button type="button" onClick={onClose} aria-label={words.close} className="rounded-lg p-1.5 text-muted hover:text-text"><X size={18} /></button>
        </div>
        <div className="aspect-[1200/630] w-full overflow-hidden rounded-xl bg-black">
          {url && <img src={url} alt="" className="h-full w-full object-contain" />}
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={copy} className={btn}><Copy size={15} />{copied ? words.copied : words.copy}</button>
          {url && <a href={url} download="mizan-leaderboard.png" className={btn}><Download size={15} />{words.download}</a>}
          {canShare && <button type="button" onClick={share} className={`${btn} border-[#e6b84a]/60 bg-[#e6b84a]/15`}><Share2 size={15} />{words.share}</button>}
        </div>
      </div>
    </div>
  );
}
