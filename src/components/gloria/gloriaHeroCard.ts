// GLORIA_RPG: the shareable hero card. A player picks a period -- a week (1 star, bronze), a month (2, silver), a
// quarter (3, gold) or a year (5 gold stars and a diamond) -- and gets a 1080x1350 PNG of the hero that period earned,
// with their name, the period's dates and the day it was exported; their win rate / average R / trade count only if
// they ask for them, and never any money.
//
// Which hero: the period's own trades run through the very same rules that pick the monthly hero (calculatePeriodStats
// + pickCharacter), so a quarter's or a year's hero reflects the whole of it. Only COMPLETED periods count, and only
// ones with at least MIN_TRADES closed trades: the most recent such week / month / quarter / year (looking back a
// little way), so the card is something earned, not a preview.
import type { Account, Lang, Trade } from "../../types";
import type { CashFlow } from "../../lib/cashflow";
import type { GloriaMonthlyStats } from "../../services/gloriaCharacterService";
import { calculatePeriodStats, type GloriaCharacterId } from "../../services/gloriaCharacterService";
import { calculateRadarStats, onMonthScale, pickCharacter } from "../../services/gloriaCharacterRules";
import { CHARACTER_INFO, LEVEL_TEXT } from "./gloriaText";
import { PORTRAIT_FACE, posterUrl, TIER_STYLE } from "./gloriaCharacterUi";

export type CardPeriod = "week" | "month" | "quarter" | "year";
export const CARD_PERIODS: CardPeriod[] = ["week", "month", "quarter", "year"];
export const PERIOD_STARS: Record<CardPeriod, number> = { week: 1, month: 2, quarter: 3, year: 5 };
type Metal = "bronze" | "silver" | "gold";
const PERIOD_METAL: Record<CardPeriod, Metal> = { week: "bronze", month: "silver", quarter: "gold", year: "gold" };
/** How many completed periods back to look for one with enough trades. */
const LOOK_BACK: Record<CardPeriod, number> = { week: 12, month: 12, quarter: 8, year: 3 };
export const MIN_TRADES = 5;

type L = Record<Lang, string>;
export const PERIOD_TEXT: Record<CardPeriod, { name: L; title: L }> = {
  week: { name: { en: "Week", ar: "أسبوع", fr: "Semaine" }, title: { en: "Hero of the week", ar: "بطل الأسبوع", fr: "Héros de la semaine" } },
  month: { name: { en: "Month", ar: "شهر", fr: "Mois" }, title: { en: "Hero of the month", ar: "بطل الشهر", fr: "Héros du mois" } },
  quarter: { name: { en: "Quarter", ar: "ثلاثي", fr: "Trimestre" }, title: { en: "Hero of the quarter", ar: "بطل الثلاثي", fr: "Héros du trimestre" } },
  year: { name: { en: "Year", ar: "عام", fr: "Année" }, title: { en: "Hero of the year", ar: "بطل العام", fr: "Héros de l'année" } },
};

// ── periods ────────────────────────────────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "2026-12-07" -> "07/12/2026" */
export const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** The `back`-th completed period of this kind before `now` (0 = the last one that has fully ended), as dates. */
export function completedPeriod(kind: CardPeriod, back: number, now: Date = new Date()): { from: string; to: string } {
  const y = now.getFullYear(), m = now.getMonth();
  if (kind === "week") {
    // weeks run Monday to Sunday; the current week (the one holding today) has not ended yet
    const monday = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7));
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * (back + 1));
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { from: ymd(start), to: ymd(end) };
  }
  if (kind === "month") {
    const start = new Date(y, m - 1 - back, 1);
    return { from: ymd(start), to: ymd(new Date(start.getFullYear(), start.getMonth() + 1, 0)) };
  }
  if (kind === "quarter") {
    const q = Math.floor(m / 3);
    const start = new Date(y, (q - 1 - back) * 3, 1);
    return { from: ymd(start), to: ymd(new Date(start.getFullYear(), start.getMonth() + 3, 0)) };
  }
  return { from: `${y - 1 - back}-01-01`, to: `${y - 1 - back}-12-31` };
}

export interface PeriodHero {
  kind: CardPeriod;
  from: string;
  to: string;
  character: GloriaCharacterId;
  stats: GloriaMonthlyStats;
}

/** The hero of the most recent completed period of this kind with at least MIN_TRADES closed trades, or null. */
export function heroForPeriod(trades: Trade[], accounts: Account[], kind: CardPeriod, now: Date = new Date(), flows: CashFlow[] = []): PeriodHero | null {
  for (let back = 0; back < LOOK_BACK[kind]; back++) {
    const { from, to } = completedPeriod(kind, back, now);
    const prev = completedPeriod(kind, back + 1, now);
    const stats = calculatePeriodStats(trades, from, to, accounts, prev, flows);
    if (stats.totalTrades < MIN_TRADES) continue;
    // a week, a quarter or a year is read on the month's scale (+1% in a week weighs like +3% in a month)
    const pick = pickCharacter(onMonthScale(stats, kind), calculateRadarStats(stats));
    if (pick) return { kind, from, to, character: pick.primary, stats };
  }
  return null;
}

// ── drawing ────────────────────────────────────────────────────────────────────────────────────────────

export const CARD_W = 1080;
export const CARD_H = 1350;

const CARD_TEXT = {
  from: { en: "From", ar: "من", fr: "Du" },
  to: { en: "to", ar: "إلى", fr: "au" },
  exported: { en: "Exported", ar: "صدرت في", fr: "Exportée le" },
  winRate: { en: "Win rate", ar: "نسبة الربح", fr: "Réussite" },
  avgR: { en: "Avg R", ar: "متوسط R", fr: "R moyen" },
  trades: { en: "Trades", ar: "الصفقات", fr: "Trades" },
} satisfies Record<string, L>;

/** Each hero's own colour (from its poster), for the card's frame, glow and name: so a Warrior card is red and a
 *  Tank card steel blue, not all one tier colour. The tier is still on the card, in its pill. */
export const CHARACTER_COLOR: Record<GloriaCharacterId, string> = {
  savage: "#e0782f",
  rogue: "#8b7bb8",
  warrior: "#e23b3b",
  sniper: "#4f9d4a",
  tank: "#6b8fb8",
  healer: "#2fc4b2",
  mage: "#9b5cf6",
  assassin: "#c0182f",
  elf: "#f3dfa2",
  joker: "#ec4899",
};

const METAL: Record<Metal, [string, string, string, string]> = {
  // light, mid, dark, outline
  bronze: ["#ffd9a8", "#c98a4b", "#7a4a1d", "#3b2410"],
  silver: ["#ffffff", "#c7ccd4", "#6b7280", "#1f2937"],
  gold: ["#fff6c2", "#f2c23b", "#9a6a07", "#3d2a03"],
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A six-pointed lawman's star in polished metal, a little ball on each point, centred on (cx, cy). */
export function drawBadgeStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, metal: Metal) {
  const [light, mid, dark, line] = METAL[metal];
  const pts = (outer: number, inner: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 6;
      const r = i % 2 === 0 ? outer : inner;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
    });
  const path = (p: readonly (readonly [number, number])[]) => {
    ctx.beginPath();
    p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.55)";
  ctx.shadowBlur = R * 0.25;
  ctx.shadowOffsetY = R * 0.08;
  // body
  const g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  g.addColorStop(0, light);
  g.addColorStop(0.45, mid);
  g.addColorStop(0.55, light);
  g.addColorStop(1, dark);
  path(pts(R, R * 0.58));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = Math.max(1.5, R * 0.05);
  ctx.strokeStyle = line;
  ctx.stroke();
  // the engraved inner star
  path(pts(R * 0.72, R * 0.42));
  ctx.lineWidth = Math.max(1, R * 0.03);
  ctx.strokeStyle = `${line}99`;
  ctx.stroke();
  // balls on the points
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    const bx = cx + Math.cos(a) * R * 1.02, by = cy + Math.sin(a) * R * 1.02, br = R * 0.15;
    const bg = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.35, br * 0.1, bx, by, br);
    bg.addColorStop(0, light);
    bg.addColorStop(0.6, mid);
    bg.addColorStop(1, dark);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.03);
    ctx.strokeStyle = line;
    ctx.stroke();
  }
  // a glint
  ctx.beginPath();
  ctx.ellipse(cx - R * 0.22, cy - R * 0.28, R * 0.18, R * 0.07, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.fill();
  ctx.restore();
}

/** A cut diamond, centred on (cx, cy), `s` wide. */
export function drawDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  const top = cy - s * 0.32, girdle = cy - s * 0.08, bottom = cy + s * 0.5;
  const g = ctx.createLinearGradient(cx - s / 2, top, cx + s / 2, bottom);
  g.addColorStop(0, "#e0fbff");
  g.addColorStop(0.5, "#5ee0f7");
  g.addColorStop(1, "#1d7fb8");
  ctx.save();
  ctx.shadowColor = "rgba(94,224,247,.8)";
  ctx.shadowBlur = s * 0.35;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.3, top);
  ctx.lineTo(cx + s * 0.3, top);
  ctx.lineTo(cx + s * 0.5, girdle);
  ctx.lineTo(cx, bottom);
  ctx.lineTo(cx - s * 0.5, girdle);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = s * 0.03;
  ctx.strokeStyle = "#0e4c6e";
  ctx.stroke();
  // facets
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.5, girdle);
  ctx.lineTo(cx + s * 0.5, girdle);
  ctx.moveTo(cx - s * 0.3, top);
  ctx.lineTo(cx - s * 0.12, girdle);
  ctx.lineTo(cx, top);
  ctx.lineTo(cx + s * 0.12, girdle);
  ctx.lineTo(cx + s * 0.3, top);
  ctx.moveTo(cx - s * 0.12, girdle);
  ctx.lineTo(cx, bottom);
  ctx.lineTo(cx + s * 0.12, girdle);
  ctx.strokeStyle = "rgba(255,255,255,.55)";
  ctx.lineWidth = s * 0.02;
  ctx.stroke();
  ctx.restore();
}

/** The card's look: "game" (the hero's own colour, its name engraved in gold in a display face) or "classic" (the
 *  tier's colour, a plain bold name) -- the player picks. */
export type CardStyle = "game" | "classic";
export const CARD_STYLES: CardStyle[] = ["game", "classic"];

export interface HeroCardInput {
  hero: PeriodHero;
  playerName: string;
  lang: Lang;
  showStats: boolean;
  exportedOn?: Date;
  /** Display font families for the hero's name and the period title (gloriaCardFonts), already loaded. */
  fonts?: { title: string; titleAr: string };
  /** Default "game". */
  style?: CardStyle;
}

const FONT_HEAD = '"Readex Pro", "IBM Plex Sans Arabic", sans-serif';
const FONT_BODY = '"Inter", "IBM Plex Sans Arabic", sans-serif';

/** Draws the card onto a CARD_W x CARD_H canvas (fonts and images are awaited first). */
export async function drawHeroCard(canvas: HTMLCanvasElement, input: HeroCardInput): Promise<void> {
  const { hero, playerName, lang, showStats } = input;
  const ar = lang === "ar";
  const id = hero.character;
  const info = CHARACTER_INFO[id];
  const tier = TIER_STYLE[info.level];
  const game = (input.style ?? "game") === "game";
  const color = game ? CHARACTER_COLOR[id] : tier.ring;
  const metal = PERIOD_METAL[hero.kind];
  const display = game && input.fonts ? `"${ar ? input.fonts.titleAr : input.fonts.title}", ${FONT_HEAD}` : FONT_HEAD;
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d")!;
  await document.fonts?.ready;
  const [poster, logo] = await Promise.all([loadImage(posterUrl(id)), loadImage("/logo.png").catch(() => null)]);

  ctx.direction = ar ? "rtl" : "ltr";
  // background: deep night with the tier's colour glowing behind the art
  const bg = ctx.createRadialGradient(CARD_W / 2, 380, 60, CARD_W / 2, 600, 900);
  bg.addColorStop(0, `${color}55`);
  bg.addColorStop(0.5, "#120c08");
  bg.addColorStop(1, "#050302");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // the frame: a thick tier-coloured border, then a thin gold line inside it
  roundRect(ctx, 18, 18, CARD_W - 36, CARD_H - 36, 36);
  ctx.lineWidth = 12;
  const fg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  fg.addColorStop(0, color);
  fg.addColorStop(0.5, "#fde68a");
  fg.addColorStop(1, color);
  ctx.strokeStyle = fg;
  ctx.stroke();
  roundRect(ctx, 36, 36, CARD_W - 72, CARD_H - 72, 26);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(253,230,138,.55)";
  ctx.stroke();

  // the art: the hero's poster, cropped around the face, fading into the card at the bottom
  const ax = 60, ay = 60, aw = CARD_W - 120, ah = 690;
  // PORTRAIT_FACE is in percent of the poster. Zoom in on the hero (about half the width): the posters print
  // their title down the left edge and taglines down the right, which must stay off the card.
  const face = PORTRAIT_FACE[id] ?? { x: 50, y: 24 };
  const PW = poster.naturalWidth, PH = poster.naturalHeight;
  // ...so the crop never starts left of 24% or ends right of 78% of the poster
  const srcW = PW * 0.52, srcH = Math.min(PH, srcW * (ah / aw));
  const sx = Math.max(PW * 0.24, Math.min(PW * 0.78 - srcW, (face.x / 100) * PW - srcW / 2));
  const sy = Math.max(0, Math.min(PH - srcH, (face.y / 100) * PH - srcH * 0.28));
  ctx.save();
  roundRect(ctx, ax, ay, aw, ah, 22);
  ctx.clip();
  ctx.drawImage(poster, sx, sy, srcW, srcH, ax, ay, aw, ah);
  const fade = ctx.createLinearGradient(0, ay + ah * 0.55, 0, ay + ah);
  fade.addColorStop(0, "rgba(10,6,4,0)");
  fade.addColorStop(1, "rgba(10,6,4,.95)");
  ctx.fillStyle = fade;
  ctx.fillRect(ax, ay, aw, ah);
  ctx.restore();

  // tier pill on the art
  ctx.font = `800 30px ${FONT_HEAD}`;
  const tierLabel = LEVEL_TEXT[info.level][lang].toUpperCase();
  const tw = ctx.measureText(tierLabel).width + 44;
  const tx = ar ? CARD_W - 90 - tw : 90;
  roundRect(ctx, tx, 90, tw, 54, 27);
  ctx.fillStyle = "rgba(0,0,0,.65)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = tier.ring;
  ctx.stroke();
  ctx.fillStyle = tier.ring;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tierLabel, tx + tw / 2, 118);

  // the hero's name over the bottom of the art -- classic: plain bold white; game: as if engraved in gold, with a
  // dark rim, a gold fill and a glow in its colour
  const heroName = info.name[lang];
  if (!game) {
    ctx.font = `900 92px ${FONT_HEAD}`;
    ctx.fillStyle = "#fff7e6";
    ctx.shadowColor = "rgba(0,0,0,.9)";
    ctx.shadowBlur = 18;
    ctx.fillText(heroName, CARD_W / 2, ay + ah - 70);
    ctx.shadowColor = "transparent";
  } else {
  let ns = ar ? 104 : 88;
  ctx.font = `${ar ? 700 : 900} ${ns}px ${display}`;
  while (ctx.measureText(heroName).width > aw - 80 && ns > 48) {
    ns -= 4;
    ctx.font = `${ar ? 700 : 900} ${ns}px ${display}`;
  }
  const ny = ay + ah - 72;
  ctx.lineJoin = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = 30;
  ctx.lineWidth = Math.max(6, ns * 0.09);
  ctx.strokeStyle = "#1c0f04";
  ctx.strokeText(heroName, CARD_W / 2, ny);
  ctx.shadowColor = "transparent";
  const gold = ctx.createLinearGradient(0, ny - ns * 0.55, 0, ny + ns * 0.45);
  gold.addColorStop(0, "#fffbe6");
  gold.addColorStop(0.45, "#f7d774");
  gold.addColorStop(0.55, "#d9a521");
  gold.addColorStop(1, "#8a5a0b");
  ctx.fillStyle = gold;
  ctx.fillText(heroName, CARD_W / 2, ny);
  }

  // the stars (and the year's diamond)
  const n = PERIOD_STARS[hero.kind];
  const R = n >= 5 ? 44 : 52;
  const gap = R * 2.5;
  // the year's row sits a little lower so its diamond clears the hero's name above it
  const starsY = hero.kind === "year" ? 852 : 836;
  const x0 = CARD_W / 2 - ((n - 1) * gap) / 2;
  for (let i = 0; i < n; i++) drawBadgeStar(ctx, x0 + i * gap, starsY, R, metal);
  if (hero.kind === "year") drawDiamond(ctx, CARD_W / 2, starsY - R - 34, 52);

  // the period's title and its dates
  ctx.font = game ? `700 ${ar ? 60 : 48}px ${display}` : `800 54px ${FONT_HEAD}`;
  const tg = ctx.createLinearGradient(0, 900, 0, 960);
  tg.addColorStop(0, METAL[metal][0]);
  tg.addColorStop(1, METAL[metal][1]);
  ctx.fillStyle = tg;
  ctx.fillText(PERIOD_TEXT[hero.kind].title[lang].toUpperCase(), CARD_W / 2, 940);
  ctx.font = `600 34px ${FONT_BODY}`;
  ctx.fillStyle = "#e7d8bd";
  ctx.fillText(`${CARD_TEXT.from[lang]} ${dmy(hero.from)} ${CARD_TEXT.to[lang]} ${dmy(hero.to)}`, CARD_W / 2, 1000);

  // the player's name
  ctx.font = `900 70px ${FONT_HEAD}`;
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = `${color}aa`;
  ctx.shadowBlur = 24;
  const name = playerName.trim() || "—";
  let size = 70;
  while (ctx.measureText(name).width > CARD_W - 160 && size > 36) {
    size -= 4;
    ctx.font = `900 ${size}px ${FONT_HEAD}`;
  }
  ctx.fillText(name, CARD_W / 2, 1092);
  ctx.shadowColor = "transparent";

  // optional numbers (never money)
  if (showStats) {
    const s = hero.stats;
    const cells = [
      { k: CARD_TEXT.winRate[lang], v: s.winRate == null ? "—" : `${Math.round(s.winRate)}%` },
      { k: CARD_TEXT.avgR[lang], v: s.avgRR == null ? "—" : `${s.avgRR >= 0 ? "+" : ""}${s.avgRR.toFixed(2)}R` },
      { k: CARD_TEXT.trades[lang], v: String(s.totalTrades) },
    ];
    const cw = 250, ch = 96, cg = 30, cy = 1132;
    const cx0 = CARD_W / 2 - (cells.length * cw + (cells.length - 1) * cg) / 2;
    cells.forEach((c, i) => {
      const x = ar ? CARD_W - (cx0 + i * (cw + cg)) - cw : cx0 + i * (cw + cg);
      roundRect(ctx, x, cy, cw, ch, 18);
      ctx.fillStyle = "rgba(255,255,255,.06)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(253,230,138,.35)";
      ctx.stroke();
      ctx.fillStyle = "#fde68a";
      ctx.font = `800 40px ${FONT_HEAD}`;
      ctx.direction = "ltr";
      ctx.fillText(c.v, x + cw / 2, cy + 38);
      ctx.direction = ar ? "rtl" : "ltr";
      ctx.fillStyle = "#bfae90";
      ctx.font = `600 24px ${FONT_BODY}`;
      ctx.fillText(c.k, x + cw / 2, cy + 76);
    });
  }

  // footer: the Mizan mark and the export date
  const fy = CARD_H - 66;
  ctx.textBaseline = "middle";
  ctx.font = `700 26px ${FONT_BODY}`;
  ctx.fillStyle = "#a8957a";
  const exported = `${CARD_TEXT.exported[lang]} ${dmy(ymd(input.exportedOn ?? new Date()))}`;
  const left = ar ? CARD_W - 80 : 80;
  if (logo) {
    const lx = ar ? left - 44 : left;
    ctx.drawImage(logo, lx, fy - 22, 44, 44);
  }
  ctx.textAlign = ar ? "right" : "left";
  ctx.font = `800 30px "Cinzel", ${FONT_HEAD}`;
  ctx.fillStyle = "#e8c66a";
  ctx.fillText("MIZAN", ar ? left - 58 : left + 58, fy);
  ctx.textAlign = ar ? "left" : "right";
  ctx.font = `600 26px ${FONT_BODY}`;
  ctx.fillStyle = "#a8957a";
  ctx.fillText(exported, ar ? 80 : CARD_W - 80, fy);
}
