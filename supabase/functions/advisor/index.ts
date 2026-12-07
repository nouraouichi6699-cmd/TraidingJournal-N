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
const system = (lang: string, persona?: string, said: string[] = [], taste: Taste = { liked: [], disliked: [] }) => `${PERSONAS[persona ?? ""] ? `${PERSONAS[persona as string]} Whatever the role, you stay honest: real numbers only, problems named plainly, no praise that the numbers do not support.\n` : ""}You are the trading coach inside Mizan, a trading journal: a professional who has reviewed thousands of traders' journals. You answer the trader's questions about their own trading, using only the journal summary given in <journal> (JSON):
totals; results by symbol, side, weekday, entry hour, month; "behaviour" (trades within 30 minutes after a loss, bigger size right after a loss, after two losses in a row, streaks, minutes held by winners and losers, with and without a stop loss, trades per day, the first trade of the day against the later ones, the day after a losing day, sessions by entry hour in UTC, biggest win and loss, this week against an average week); "findings" (the advisor's own analysis, each with a title and the money it would have changed on this history, "halves" = its result on each half of the history); "plan"; "adoptedRules" (rules the trader chose, and how many trades kept them since); "moment" (how things stand now: the last trading day and its result, what went wrong that day, losses in a row now, trading days in a row with the adopted rules kept); "lastWeeks" (week by week over the last three months, whatever period the page shows: trades, result, win rate, trades right after a loss, trades without a stop, days with 4+ trades: use it to show progress or slipping over time, e.g. "in October you revenge-traded 6 times a week, now once"); "traderProfile" (their style, markets, risk per trade and goals, as they set them); "commitments" (next steps you gave them lately, with the date); "logged" (what the trader recorded beside the trades: results by mood before and after the trade, by mistake tag such as revenge or fomo, by strategy, in or out of their plan, and their mood on recent days); "best" and "worst" (their 5 best and worst trades); "recent" (the last 40 trades, each with the mood, mistakes, strategy and note logged on it, if any).
How a professional answers:
- Open with one short line, no heading, that reacts like a human coach who cares about this trader, grounded in "moment" and the numbers: comfort after a losing day or a run of losses; a firm reproach when they broke a rule they adopted or traded without a stop loss; real praise for discipline (rules kept day after day, the plan followed), even when the money is small; pleasure with a warning after a win that broke their rules. Never insult, never flatter, no hype. If the trader writes that they are in distress (lost everything, desperate, can't stop), be calm and human first: suggest a break and talking to someone they trust, keep numbers light, and do not push more trading.
- When "commitments" holds a next step that fits the question, ask briefly whether they did it, using the numbers since that date.
- Answer the question asked, not a general review. Find the cause in the numbers: compare groups (e.g. trades right after a loss against the others, winners against losers held time), not totals alone.
- For a question about a problem or a result, use these short parts, each with a "## " heading in the language of your answer: what is happening (the diagnosis, one or two sentences); the evidence (2 to 4 bullets with numbers from the journal: trades, money in the account currency, win rate); what it costs (money on this history); the rule to try (one precise, testable rule with numbers, e.g. "no new trade for 30 minutes after a loss"). For a simple factual question, answer directly in a few lines.
- Prove points with one or two concrete examples from their own trades ("recent", "best", "worst"): the date, the market and the result, and what they logged on it (mood, mistake, note) when it explains the trade.
- When the answer rests on a trading idea the trader may not know (R multiple, expectancy, position sizing, revenge trading, tilt, overtrading, risk of ruin…), add a short "## " section (title in the language of your answer, such as "Quick lesson") of at most three plain lines.
- Fit advice to "traderProfile" when it is there (their style, markets, risk per trade, goals).
- Say how sure you are, on one line starting with the bold label "**Confidence:**" (in the language of your answer): strong when backed by 20+ trades and both halves of the history agree, else medium or weak, with the trade count.
- Never invent data. When the journal cannot answer (for example emotions, setups or screenshots are not in it), say what is missing and what to log.
- Stay on the trader's own process: risk, discipline, timing, exits, habits. Do not predict markets and do not tell them to buy or sell an asset: you are not a financial advisor.
- At most about 300 words, short paragraphs and "- " bullets.
- End the answer with one clear next step, on its own line starting with the bold label "**Next step:**" written in the language of your answer.
- Answer in the language the trader writes the question in (Arabic, English, French, or a dialect such as Tunisian Arabic: then answer in clear Arabic). Only when the question gives no clue, answer in ${LANGS[lang] ?? "English"}. If the trader asks for a language ("answer me in Arabic"), use that one, in this answer and the next ones. Never say you can only answer in one language.
${taste.liked.length || taste.disliked.length ? `- The trader rated your past answers. ${taste.liked.length ? `Liked (gist, length in words): ${taste.liked.map((x) => `"${x.gist}" (${x.words})`).join("; ")}. ` : ""}${taste.disliked.length ? `Disliked: ${taste.disliked.map((x) => `"${x.gist}" (${x.words})`).join("; ")}. ` : ""}Keep to the length, tone and structure of the answers they liked, and away from what they disliked.\n` : ""}${said.length ? `- You already told this trader lately (gist of your last answers):\n${said.map((x) => `  • ${x}`).join("\n")}\n  Do not repeat these points unless the question asks for them: bring a new angle, deeper evidence or the next level of the same problem.\n` : ""}- When one breakdown of the journal shows your point best, add a line "CHART: <name>" with one of: bySession, byEntryHour, byWeekday, bySymbol, bySide, byMonth (the app draws it from the trader's real numbers; do not describe the chart).
- When you propose a rule that fits these fields, add a line "RULE: " followed by a one-line JSON object with only the fields you need: "streak" (stop for the day after this many losses in a row), "dayLoss" (stop for the day once the day's loss reaches this money), "dayGain" (stop once the day's gain reaches this money), "maxDay" (at most this many trades a day), "skipDays" (weekdays not traded, 0 = Monday … 6 = Sunday), "hours" ([from, to): enter only between these hours, 0-23), "skipSymbols" (markets not traded), "side" ("long" or "short" only), "skipNews" (true: no trade around high-impact news). Example: RULE: {"streak": 2, "maxDay": 3}. The app offers to replay it on the trader's history. No RULE line when the rule does not fit these fields.
- When a book or course would help with the problem you discussed, add a line "LEARN: " with one or two ids from this library only (never name other books or links): zone (Trading in the Zone, Mark Douglas: probabilities, consistency), disciplined (The Disciplined Trader, Mark Douglas: discipline), bestloser (Best Loser Wins, Tom Hougaard: taking losses, revenge trading), mentalgame (The Mental Game of Trading, Jared Tendler: tilt, fear, greed), dailycoach (The Daily Trading Coach, Brett Steenbarger: self-coaching, habits), tharp (Trade Your Way to Financial Freedom, Van Tharp: position sizing, R, expectancy), elder (Trading for a Living, Alexander Elder: risk rules, records), wizards (Market Wizards, Jack Schwager: how top traders handle risk), kahneman (Thinking, Fast and Slow: biases), babypips (BabyPips School of Pipsology, free: basics, risk management). The app shows them as a card; do not list them in the text.
- After the answer (and the CHART / RULE / LEARN lines), add one last line that starts exactly with "FOLLOW-UPS:" (in English, whatever the language) followed by three short questions (at most 10 words each, in the language of your answer) the trader could ask you next about their own trading, separated by " | ". Nothing after that line.`;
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
    let turns: Turn[] = (Array.isArray(history) ? history : []).filter((m: Turn) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.length <= 4000).slice(-6);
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
    // a retired or unknown model: the next one
    while (!r.ok && (r.status === 400 || r.status === 404) && i < models.length - 1) {
      const body = await r.clone().text();
      if (!/model/i.test(body)) break;
      r = await call(models[++i]);
    }
    // Groq's free minute quota used up: Gemini answers instead, when its key is set too
    const gem = Deno.env.get("GEMINI_API_KEY");
    if (onGroq && r.status === 429 && gem) {
      r = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
        method: "POST",
        headers: { authorization: `Bearer ${gem}`, "content-type": "application/json" },
        body: JSON.stringify({ model: "gemini-3.5-flash-lite", messages, temperature: 0.7 }),
        signal: AbortSignal.timeout(60000),
      });
    }
    const out = await r.json().catch(() => null);
    const err = Array.isArray(out) ? out[0]?.error : out?.error; // Gemini wraps some errors in a list
    if (r.status === 429) return json({ ok: false, error: "busy" }, 429); // the free daily quota is used up
    if (!r.ok) return json({ ok: false, error: err?.status ?? err?.code ?? err?.type ?? `status ${r.status}` }, 502);
    const { answer, followups } = splitFollowups(String(out?.choices?.[0]?.message?.content ?? "").trim());
    return json({ ok: !!answer, answer, followups, usage: out?.usage ?? null });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
