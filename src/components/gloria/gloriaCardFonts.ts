// GLORIA_RPG: the hero card's display fonts, bundled with the app (npm @fontsource files) rather than fetched from
// Google, so an exported card always gets them. Registered under their own family names ("Gloria Title" / "Gloria
// Ruqaa") so they can never be confused with the partial Google copies index.html loads for the Mizan wordmark
// (which only hold the letters of "MIZAN" / "ميزان"). Kept out of gloriaHeroCard.ts so its tests never load fonts.
import cinzelUrl from "@fontsource/cinzel-decorative/files/cinzel-decorative-latin-900-normal.woff2";
import cinzelBoldUrl from "@fontsource/cinzel-decorative/files/cinzel-decorative-latin-700-normal.woff2";
import ruqaaUrl from "@fontsource/aref-ruqaa/files/aref-ruqaa-arabic-700-normal.woff2";

export const CARD_FONTS = { title: "Gloria Title", titleAr: "Gloria Ruqaa" } as const;

let ready: Promise<void> | null = null;

/** Loads the card fonts once (later calls reuse the same promise); never rejects -- a failed font falls back. */
export function loadCardFonts(): Promise<void> {
  if (!ready) {
    const faces = [
      new FontFace(CARD_FONTS.title, `url(${cinzelUrl}) format("woff2")`, { weight: "900" }),
      new FontFace(CARD_FONTS.title, `url(${cinzelBoldUrl}) format("woff2")`, { weight: "700" }),
      new FontFace(CARD_FONTS.titleAr, `url(${ruqaaUrl}) format("woff2")`, { weight: "700" }),
    ];
    ready = Promise.all(
      faces.map((f) =>
        f.load().then((loaded) => {
          document.fonts.add(loaded);
        }),
      ),
    ).then(() => undefined, () => undefined);
  }
  return ready;
}
