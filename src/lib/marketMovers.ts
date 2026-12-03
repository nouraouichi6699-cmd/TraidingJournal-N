// The famous market-moving releases, each with the short name traders use for it ("NFP", "CPI", "FOMC"...). The
// Calendar page marks them apart from ordinary events. Title matching is keyword based, like keyEvents.ts, since
// neither ForexFactory nor MT5 words a release exactly the same every time.
import { keyEventKind } from "./keyEvents";

interface Mover { tag: string; match: RegExp; exclude?: RegExp; currency?: string }

const MOVERS: Mover[] = [
  { tag: "PCE", match: /\bpce\b|personal consumption expenditures/i },
  { tag: "GDP", match: /\bgdp\b|gross domestic product/i },
  { tag: "Retail", match: /retail sales/i },
  { tag: "Unemployment", match: /unemployment rate/i },
  { tag: "Claims", match: /(unemployment|jobless|initial) claims/i },
  { tag: "ISM", match: /\bism\b.*pmi/i },
  { tag: "JOLTS", match: /jolts/i },
  { tag: "ADP", match: /\badp\b/i },
  { tag: "Powell", match: /powell|fed chair/i },
  { tag: "ECB", match: /main refinancing rate|ecb (press conference|monetary policy)/i, currency: "EUR" },
  { tag: "BoE", match: /official bank rate|boe monetary policy|mpc official bank rate/i, currency: "GBP" },
  { tag: "BoJ", match: /boj policy rate|boj (press conference|outlook report)|monetary policy statement/i, currency: "JPY" },
  { tag: "BoC", match: /overnight rate|boc (rate statement|press conference)/i, currency: "CAD" },
  { tag: "RBA", match: /cash rate|rba (rate statement|monetary policy)/i, currency: "AUD" },
  { tag: "RBNZ", match: /official cash rate|rbnz (rate statement|monetary policy)/i, currency: "NZD" },
  { tag: "SNB", match: /snb policy rate|snb monetary policy/i, currency: "CHF" },
];

/** A regional figure that shares a big release's name but is not the one the market trades on: one euro member's
 *  release ("German Prelim CPI m/m", "Spanish GDP q/q"), Tokyo's CPI, or one of the BoJ's own CPI measures. */
const REGIONAL = /\b(german|french|italian|spanish|tokyo)\b|\bboj\b.*\bcpi\b/i;

/** The short name of a market-moving release ("NFP", "Core CPI", "FOMC", "ECB"...), or null for an ordinary event. */
export function marketMoverTag(title: string, currency: string): string | null {
  if (REGIONAL.test(title)) return null;
  const k = keyEventKind(title);
  if (k) return (k === "CPI" || k === "PPI") && /\bcore\b/i.test(title) ? `Core ${k}` : k === "FOMC" && /minutes/i.test(title) ? "FOMC Minutes" : k;
  for (const m of MOVERS) {
    if (m.currency && m.currency !== currency.toUpperCase()) continue;
    if (m.match.test(title) && !m.exclude?.test(title)) return m.tag === "PCE" && /\bcore\b/i.test(title) ? "Core PCE" : m.tag;
  }
  return null;
}
