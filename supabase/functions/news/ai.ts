// The AI reading of headlines (Groq's OpenAI-style chat API, free tier): the prompt for a batch of stories and a
// strict parser for the answer, so a bad reply can never put an unknown asset or direction on the page.
// No imports: tested under Node too.

export const AI_ASSETS = ["XAU", "OIL", "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD", "BTC", "ETH"] as const;
export interface AiAsset { sym: string; dir: "up" | "down"; k: 1 | 2 | 3 }

export const AI_SYSTEM = `You are a cautious macro and markets analyst. For each numbered news story, say which of these assets
it is likely to move in the next few hours, and which way: ${AI_ASSETS.join(", ")}.
XAU is gold in dollars, OIL is crude oil, USD is the dollar index, the other currencies are against the dollar, BTC and ETH in dollars.
Rules:
- Only list an asset when the story has a clear, direct effect on it. Most stories move nothing: return an empty list for them.
- "dir" is "up" or "down". "k" is the strength: 1 small, 2 clear, 3 big market-wide.
- Judge from the story only. Do not invent facts.
Also translate each headline: an English headline into Modern Standard Arabic, an Arabic headline into English ("t").
Keep names, tickers and numbers exact; translate faithfully, add nothing.
Answer with JSON only: {"items":[{"i":0,"a":[{"s":"XAU","d":"up","k":2}],"t":"..."}]} with one entry per story, in order.`;

export function aiPrompt(stories: { title: string; summary: string }[]): string {
  return stories.map((s, i) => `${i}. ${s.title}${s.summary ? ` — ${s.summary.slice(0, 280)}` : ""}`).join("\n");
}

/** The model's JSON → assets per story index. Unknown assets, directions and strengths are dropped. */
export function parseAi(text: string, count: number): AiAsset[][] {
  const out: AiAsset[][] = Array.from({ length: count }, () => []);
  let json: unknown;
  try { json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { return out; }
  const items = (json as { items?: unknown })?.items;
  if (!Array.isArray(items)) return out;
  for (const it of items as { i?: unknown; a?: unknown }[]) {
    const i = Number(it?.i);
    if (!Number.isInteger(i) || i < 0 || i >= count || !Array.isArray(it.a)) continue;
    for (const a of it.a as { s?: unknown; d?: unknown; k?: unknown }[]) {
      const sym = String(a?.s ?? "").toUpperCase(), dir = a?.d, k = Number(a?.k);
      if (!(AI_ASSETS as readonly string[]).includes(sym) || (dir !== "up" && dir !== "down")) continue;
      if (out[i].some((x) => x.sym === sym)) continue;
      out[i].push({ sym, dir, k: (k >= 3 ? 3 : k <= 1 ? 1 : 2) as 1 | 2 | 3 });
    }
    out[i] = out[i].slice(0, 4);
  }
  return out;
}

/** The translated headline per story index ("" when missing). */
export function parseAiTr(text: string, count: number): string[] {
  const out = Array.from({ length: count }, () => "");
  let json: unknown;
  try { json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { return out; }
  const items = (json as { items?: unknown })?.items;
  if (!Array.isArray(items)) return out;
  for (const it of items as { i?: unknown; t?: unknown }[]) {
    const i = Number(it?.i);
    if (Number.isInteger(i) && i >= 0 && i < count && typeof it.t === "string") out[i] = it.t.trim().slice(0, 300);
  }
  return out;
}
