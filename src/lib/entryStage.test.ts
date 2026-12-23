// Run: npx tsx src/lib/entryStage.test.ts
import { cover, inEllipse, RING, SEAL, STAGE_H, STAGE_W, toStage, zoneAt } from "./entryStage";
let pass = 0, fail = 0;
const is = (n: string, ok: boolean, i = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + i}`); };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// a 16:9 window: the stage fills it exactly
const a = cover(1920, 1080);
is("16:9: scale 1, no offset", near(a.scale, 1) && near(a.left, 0) && near(a.top, 0));
// a wider window: fit the width, crop top and bottom evenly
const b = cover(2560, 1080);
is("wide: scaled to width", near(b.scale, 2560 / STAGE_W) && near(b.left, 0) && b.top < 0);
is("wide: cropped evenly", near(b.top * 2 + STAGE_H * b.scale, 1080));
// a phone held upright: fit the height, crop the sides evenly
const c = cover(390, 844);
is("portrait: scaled to height", near(c.scale, 844 / STAGE_H) && near(c.top, 0) && c.left < 0);
is("portrait: cropped evenly", near(c.left * 2 + STAGE_W * c.scale, 390));
// the screen centre maps to the stage centre, whatever the shape
for (const [w, h] of [[1920, 1080], [2560, 1080], [390, 844], [1366, 768]]) {
  const k = cover(w, h), p = toStage(k, w / 2, h / 2);
  is(`centre maps to centre (${w}x${h})`, near(p.x, STAGE_W / 2) && near(p.y, STAGE_H / 2));
}
// the seal's centre, put on screen and read back, is the seal's centre
const k = cover(1366, 768);
const back = toStage(k, k.left + SEAL.cx * k.scale, k.top + SEAL.cy * k.scale);
is("round trip", near(back.x, SEAL.cx) && near(back.y, SEAL.cy));

is("ellipse: centre in", inEllipse({ x: RING.cx, y: RING.cy }, RING));
is("ellipse: edge in", inEllipse({ x: RING.cx + RING.rx, y: RING.cy }, RING));
is("ellipse: past the edge out", !inEllipse({ x: RING.cx + RING.rx + 1, y: RING.cy }, RING));
is("ellipse: flattened, so a point rx/2 high is out", !inEllipse({ x: RING.cx, y: RING.cy - RING.rx / 2 }, RING));

is("zone: the seal", zoneAt({ x: SEAL.cx, y: SEAL.cy }) === "seal");
is("zone: the light above the seal", zoneAt({ x: SEAL.cx, y: SEAL.cy - 200 }) === "seal");
is("zone: inside the ring, off the seal", zoneAt({ x: RING.cx + 400, y: RING.cy + 80 }) === "ring");
is("zone: the sky", zoneAt({ x: 300, y: 100 }) === "out");
is("zone: under the ring", zoneAt({ x: RING.cx, y: RING.cy + RING.ry + 20 }) === "out");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
