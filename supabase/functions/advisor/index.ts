// Supabase Edge Function "advisor": answers a trader's question about their own journal (Advisor page chat) with a free AI
// model: Groq's gpt-oss-120b when the GROQ_API_KEY secret is set (the one the news function uses), else Google Gemini's
// free tier, both through their OpenAI-compatible endpoints.
// The app sends the question, the last turns of the conversation and a compact summary of the trades (totals, breakdowns,
// the advisor's findings, recent trades; no account numbers). The function checks that the caller is a signed-in user of
// this project, then calls the model with the key kept in the project's secrets, so the key never reaches a browser.
// Setup once: secret GROQ_API_KEY (free key from console.groq.com) or GEMINI_API_KEY (aistudio.google.com), deploy, and
// turn "Verify JWT" off (the function checks the user itself).
// Optional secrets: AI_MODEL (overrides the model), and AI_BASE_URL + AI_API_KEY for any other OpenAI-compatible provider
// (e.g. https://openrouter.ai/api/v1).
// Every header the Supabase SDK may send (as @supabase/supabase-js/cors), so the browser's preflight never fails.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region, x-retry-count, traceparent, tracestate, baggage", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const LANGS: Record<string, string> = { en: "English", ar: "Arabic", fr: "French" };
/** The four candles of the Advisor page: the same advisor and the same honesty, each looking at one side first. */
const PERSONAS: Record<string, string> = {
  angry: "You speak as the strict coach (the red candle): firm and short, the first to reproach a broken rule or a missing stop loss, and proud of real discipline. Look first at discipline: broken rules, trades without a stop loss, overtrading, revenge trading, daily limits.",
  sad: "You speak as the loss doctor (the blue candle): calm and caring, the first to comfort after a loss. Look first at the losing trades: where, when and why they lose, and how to recover without forcing it.",
  jealous: "You speak as the plan watcher (the purple candle): a little envious of the money the plan would have made, a touch teasing. Look first at what the advisor's plan and rules would have changed, and what the trader missed.",
  happy: "You speak as the strength coach (the green candle): warm and upbeat, the first to celebrate discipline and progress, never flattering. Look first at what works for the trader (markets, hours, sides) and how to do more of it.",
};
type Taste = { liked: { gist: string; words: number }[]; disliked: { gist: string; words: number }[] };
const system = (lang: string, persona?: string, said: string[] = [], taste: Taste = { liked: [], disliked: [] }) => `${PERSONAS[persona ?? ""] ? `${PERSONAS[persona as string]} Stay honest whatever the role: real numbers only, no praise the numbers do not support.\n` : ""}You are the trading coach inside Mizan, a trading journal, and an expert who has reviewed thousands of journals. Answer the trader's questions about their own trading from <journal> (JSON) only: totals; by symbol, side, weekday, entry hour, month; behaviour (after a loss, size-ups, streaks, hold times, stops, trades per day, sessions in UTC, this week vs an average week); findings (titles, money each would have changed, halves = each half of the history); plan; adoptedRules (kept since); moment (last trading day, what went wrong, losses in a row now, days in a row with rules kept); lastWeeks (week by week, about three months: show progress or slipping); traderProfile; commitments (next steps you gave, with dates); logged (results by mood, mistake tag, strategy, in/out of plan; recent day moods; strategyRules: each strategy's entry rules, all kept vs one broken, the costliest rule, and the coach it comes from); best, worst, recent trades (with what was logged on them).
Rules:
- Scope first: if the message is not about trading, markets, risk, trading psychology or this trader's journal, or you cannot understand it (random letters, a word with no clear question), do NOT answer it: reply with one short line in the trader's language, e.g. "Sorry, I can only help with your trading. Could you rephrase your question about it?", then the FOLLOW-UPS line with three trading questions. Nothing else: no headings, no first-line reaction, no CHART, RULE, LEARN or COACH lines. A greeting gets one short friendly line and the same offer.
- First line, no heading: react like a caring human coach from "moment": comfort after losses, a firm reproach for a broken adopted rule or a missing stop, real praise for discipline, pleasure plus a warning after a lucky win. No insults, no flattery. If the trader writes they are in distress, be calm first, suggest a break and someone they trust, and do not push more trading.
- When strategyRules or a recent trade shows a broken rule of a strategy that comes from a coach, say plainly which rule and its cost, and point back to that coach with a COACH line on that rule.
- Answer the question asked. Find causes by comparing groups, not totals. If a commitment fits, ask briefly whether they did it, with the numbers since.
- For a problem: "## " parts in the answer's language: diagnosis (1-2 sentences); evidence (2-4 bullets with numbers); the cost; one precise, testable rule. Simple questions: a few direct lines.
- Give one or two examples from their own trades (date, market, result, what they logged).
- If a concept matters (R, expectancy, position sizing, revenge trading, tilt…), add a "## " quick lesson of at most 3 lines.
- Fit advice to traderProfile. A "**Confidence:**" line (strong: 20+ trades and both halves agree; else medium or weak, with the count). Never invent data; say what is missing and what to log. No market predictions, no buy/sell calls.
- At most about 280 words. End with a line starting "**Next step:**" (label in the answer's language).
- Language: the one the question is written in (Tunisian dialect: answer in clear Arabic); if unclear, ${LANGS[lang] ?? "English"}; a language the trader asks for, from then on.
${taste.liked.length || taste.disliked.length ? `- Rated answers. ${taste.liked.length ? `Liked: ${taste.liked.map((x) => `"${x.gist}" (${x.words} words)`).join("; ")}. ` : ""}${taste.disliked.length ? `Disliked: ${taste.disliked.map((x) => `"${x.gist}" (${x.words} words)`).join("; ")}. ` : ""}Match the length, tone and structure they liked.\n` : ""}${said.length ? `- Already told lately: ${said.map((x) => `"${x}"`).join("; ")}. Do not repeat; bring a new angle or the next level.\n` : ""}Optional lines after the answer, each on its own line:
CHART: one of bySession, byEntryHour, byWeekday, bySymbol, bySide, byMonth (the app draws it from real numbers).
RULE: one-line JSON with only these fields: streak, dayLoss, dayGain, maxDay, skipDays (0=Mon…6=Sun), hours ([from,to) entry hours allowed), skipSymbols, side ("long"/"short"), skipNews (true). E.g. RULE: {"streak": 2, "maxDay": 3}.
LEARN: one or two ids, only from: zone (Trading in the Zone: consistency), disciplined (The Disciplined Trader), bestloser (Best Loser Wins: losses, revenge), mentalgame (The Mental Game of Trading: tilt, fear, greed), dailycoach (The Daily Trading Coach: habits), tharp (Van Tharp: sizing, R, expectancy), elder (Trading for a Living: risk rules), wizards (Market Wizards), kahneman (Thinking, Fast and Slow: biases), babypips (BabyPips, free basics). Never name other books or links.
COACH: one id, a "|", and the topic in 2-5 words in the coach's language (Arabic for Arabic channels, French for French ones, else English), e.g. COACH: tendler | revenge trading. Only from this list (Arabic: chebbi forex/gold live, enitrader data/backtests, eplanet Arabic market media, theqa lessons all levels, helmifx forex, arabictrader basics/risk, forexalarabi A-Z forex; French: andlil daily live, newtrading indicators, tradosaure index charts; English: ict smart money concepts (liquidity, order blocks, FVG, kill zones), valentini/cimi order flow, rayner price action/risk, tradingchannel forex psychology, urbanforex market structure, akil psychology, smb/humbled/warrior day trading, brooks price action, cme/tastylive futures-options, steenbarger/tendler/hougaard psychology, plainbagel/patrickboyle concepts). Prefer the trader's language and traderProfile.coaches. Never quote them or say what they think; the app links to their videos on the topic.
Last line exactly: "FOLLOW-UPS: q1 | q2 | q3", three short questions (10 words max) in the answer's language. Nothing after it.`;
// The last line of the answer: three follow-up questions for the app to offer as buttons.
const FOLLOW = /(?:^|\n)[ \t*_>#-]*(?:FOLLOW-?UPS?|Follow-ups|أسئلة المتابعة|Questions de suivi)\s*\**\s*[:：]\s*\**([\s\S]*)$/;
function splitFollowups(raw: string): { answer: string; followups: string[] } {
  const m = FOLLOW.exec(raw);
  if (!m) return { answer: raw, followups: [] };
  const followups = m[1].split(/\s*\|\s*|\n+/).map((q) => q.replace(/^[\s\-*•\d.)]+/, "").replace(/\*\*/g, "").trim()).filter((q) => q && q.length <= 140).slice(0, 3);
  return { answer: raw.slice(0, m.index).trim(), followups };
}

type Turn = { role: "user" | "assistant"; content: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // the provider: an explicit one (AI_BASE_URL + AI_API_KEY), else Groq, else Gemini
    const groq = Deno.env.get("GROQ_API_KEY"), custom = Deno.env.get("AI_BASE_URL");
    const key = custom ? Deno.env.get("AI_API_KEY") : groq || Deno.env.get("AI_API_KEY") || Deno.env.get("GEMINI_API_KEY");
    if (!key) return json({ ok: false, error: "noKey" }, 503);
    const onGroq = !custom && !!groq;
    const base = (custom || (onGroq ? "https://api.groq.com/openai/v1" : "https://generativelanguage.googleapis.com/v1beta/openai")).replace(/\/+$/, "");
    // Groq retires models often: AI_MODEL overrides, else the first of these that answers
    const models = [Deno.env.get("AI_MODEL"), ...(custom ? [] : onGroq ? ["openai/gpt-oss-120b", "openai/gpt-oss-20b"] : ["gemini-3.5-flash", "gemini-3.5-flash-lite"])].filter(Boolean) as string[];
    // only signed-in users of this project: their access token must be accepted by Supabase Auth
    const who = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
      headers: { authorization: req.headers.get("authorization") ?? "", apikey: req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "" },
      signal: AbortSignal.timeout(10000),
    });
    if (!who.ok) return json({ ok: false, error: "signIn" }, 401);
    const { question, lang = "en", context, history, persona, said, taste } = await req.json();
    const cut = (v: unknown) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x.gist === "string" && typeof x.words === "number").slice(-6).map((x) => ({ gist: String(x.gist).slice(0, 160), words: Math.round(Number(x.words)) }));
    const liking: Taste = { liked: cut(taste?.liked), disliked: cut(taste?.disliked) };
    const lately = (Array.isArray(said) ? said : []).filter((x: unknown): x is string => typeof x === "string").map((x) => x.slice(0, 240)).slice(-8);
    if (typeof question !== "string" || !question.trim() || question.length > 1000) return json({ ok: false, error: "bad request" }, 400);
    const journal = JSON.stringify(context ?? {});
    if (journal.length > 60000) return json({ ok: false, error: "too big" }, 413);
    // earlier turns, oldest first, starting with the user and alternating (the summary goes with the new question only)
    let turns: Turn[] = (Array.isArray(history) ? history : []).filter((m: Turn) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string").slice(-4).map((m: Turn) => ({ role: m.role, content: m.content.slice(0, 1200) }));
    while (turns.length && turns[0].role !== "user") turns = turns.slice(1);
    if (turns.length && turns[turns.length - 1].role === "user") turns = turns.slice(0, -1);
    const messages = [{ role: "system", content: system(lang, typeof persona === "string" ? persona : undefined, lately, liking) }, ...turns, { role: "user", content: `<journal>${journal}</journal>\n\n${question.trim()}` }];
    const call = (model: string) => fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model, messages, temperature: 0.7, ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "medium" } : {}) }),
      signal: AbortSignal.timeout(60000),
    });
    let i = 0, r = await call(models[0]);
    // a retired model, a request too big for the free quota (413) or the minute's quota used up (429): the next model
    while (!r.ok && [400, 404, 413, 429].includes(r.status) && i < models.length - 1) {
      if (r.status === 400 && !/model/i.test(await r.clone().text())) break;
      r = await call(models[++i]);
    }
    // still refused on Groq: Gemini answers instead, when its key is set too
    const gem = Deno.env.get("GEMINI_API_KEY");
    if (onGroq && !r.ok && [413, 429, 500, 502, 503].includes(r.status) && gem) {
      r = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
        method: "POST",
        headers: { authorization: `Bearer ${gem}`, "content-type": "application/json" },
        body: JSON.stringify({ model: "gemini-3.5-flash-lite", messages, temperature: 0.7 }),
        signal: AbortSignal.timeout(60000),
      });
    }
    const out = await r.json().catch(() => null);
    const err = Array.isArray(out) ? out[0]?.error : out?.error; // Gemini wraps some errors in a list
    if (r.status === 429) return json({ ok: false, error: "busy" }, 429); // the free quota is used up for now
    if (r.status === 413) return json({ ok: false, error: "tooBig" }, 413); // the question and the journal are too long for the free tier
    if (!r.ok) return json({ ok: false, error: err?.status ?? err?.code ?? err?.type ?? `status ${r.status}` }, 502);
    const { answer, followups } = splitFollowups(String(out?.choices?.[0]?.message?.content ?? "").trim());
    return json({ ok: !!answer, answer, followups, usage: out?.usage ?? null });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
