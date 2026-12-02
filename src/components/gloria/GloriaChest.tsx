// The treasure chest on a land, built from the single closed PixelLab image: the picture is cut in two along the
// lid's seam, so opening lifts and tips the lid back over a heap of glowing gold, and an opened chest stays open.
import type { ChestArt } from "./gloriaChestSpot";

/** The art is 48px frames around a ~44px chest. */
const FRAME = 48;
const CORE = 44;
// The lid's seam in the 48px art (% of the frame): flat along the front face, rising along the right side.
const SEAM_FRONT_Y = 52, SEAM_SIDE_Y = 40, SEAM_CORNER_X = 66;
const LID_CLIP = `polygon(0 0, 100% 0, 100% ${SEAM_SIDE_Y}%, ${SEAM_CORNER_X}% ${SEAM_FRONT_Y}%, 0 ${SEAM_FRONT_Y}%)`;
const BODY_CLIP = `polygon(0 ${SEAM_FRONT_Y - 0.5}%, ${SEAM_CORNER_X}% ${SEAM_FRONT_Y - 0.5}%, 100% ${SEAM_SIDE_Y - 0.5}%, 100% 100%, 0 100%)`;

export type ChestState = "closed" | "shaking" | "opening" | "open";

export default function GloriaChest({ x, y, art, scale, landWidth, state }: { x: number; y: number; art: ChestArt; scale: number; landWidth: number; state: ChestState }) {
  const src = `/sprites/chest/chest-${art}.png`;
  const img = (clip: string, cls: string) => (
    <img src={src} alt="" draggable={false} className={`absolute select-none ${cls}`}
      style={{ left: "50%", top: "50%", width: `${(FRAME / CORE) * 100}%`, maxWidth: "none", transform: "translate(-50%, -50%)", imageRendering: "pixelated", clipPath: clip }} />
  );
  return (
    <div aria-hidden="true" className={`gz-chest gz-chest--${state} pointer-events-none absolute`}
      style={{ left: `${x}%`, top: `${y}%`, width: `${((CORE * scale) / landWidth) * 100}%`, aspectRatio: "1 / 1", transform: "translate(-50%, -100%)", zIndex: Math.round(y * 10) }}>
      <div className="gz-chest-box absolute inset-0">
        {/* the lid first: once open it stands up behind the box, hinged on the back rim */}
        <div className="gz-chest-lid absolute inset-0">{img(LID_CLIP, "")}</div>
        {/* the dark inside of the box, filling the gap between the raised lid and the rim */}
        <span className="gz-chest-inside absolute inset-0" />
        {img(BODY_CLIP, "gz-chest-body")}
        {/* the gold inside, seen once the lid lifts */}
        <span className="gz-chest-gold" />
      </div>
      {(state === "closed") && <span className="gz-chest-glint" />}
      {state === "opening" && <span className="gz-chest-burst" />}
      {state === "open" && <span className="gz-chest-shine" />}
    </div>
  );
}
