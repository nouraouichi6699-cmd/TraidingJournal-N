// The entry scene is drawn on a fixed 1920x1080 stage (the size of its videos) that is scaled to cover the screen.
// Everything laid over the video (the seal, the rune ring, the hit areas) is placed in stage pixels, so it stays on
// the painted floor whatever the window's shape.

export const STAGE_W = 1920;
export const STAGE_H = 1080;

/** The gold rune ring on the floor, measured on the film (its outer edge). */
export const RING = { cx: 962, cy: 650, rx: 667, ry: 222 };
/** The seal over the bull's head, where the two captains' lines meet. */
export const SEAL = { cx: 962, cy: 598, rx: 82, ry: 52 };

export type Cover = { scale: number; left: number; top: number };

/** Scale and offset that make the stage cover a width x height box, centred (like object-fit: cover). */
export function cover(width: number, height: number): Cover {
  const scale = Math.max(width / STAGE_W, height / STAGE_H);
  return { scale, left: (width - STAGE_W * scale) / 2, top: (height - STAGE_H * scale) / 2 };
}

/** A point on the screen, in stage pixels. */
export function toStage(c: Cover, x: number, y: number): { x: number; y: number } {
  return { x: (x - c.left) / c.scale, y: (y - c.top) / c.scale };
}

export function inEllipse(p: { x: number; y: number }, e: { cx: number; cy: number; rx: number; ry: number }, grow = 1): boolean {
  const dx = (p.x - e.cx) / (e.rx * grow);
  const dy = (p.y - e.cy) / (e.ry * grow);
  return dx * dx + dy * dy <= 1;
}

/** Where the mouse is, for the scene: on the seal (or the gold light rising from it), inside the big ring, or out. */
export function zoneAt(p: { x: number; y: number }): "seal" | "ring" | "out" {
  const onLight = Math.abs(p.x - SEAL.cx) <= SEAL.rx * 0.9 && p.y >= SEAL.cy - 300 && p.y <= SEAL.cy;
  if (inEllipse(p, SEAL, 1.35) || onLight) return "seal";
  if (inEllipse(p, RING)) return "ring";
  return "out";
}
