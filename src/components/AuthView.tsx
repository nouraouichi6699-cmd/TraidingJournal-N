import { useRef, useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { useReduceMotion } from "../useSettings";
import { supabase } from "../lib/supabase";
import LoginChart, { type Anchor, type LoginChartHandle } from "./LoginChart";
import NewsCandle, { type NewsKind } from "./NewsCandle";
import { languages, type Key } from "../i18n";
import type { Lang } from "../types";

const GOLD_BTN = "#F5B83D";
const BLACK = "#0b0b0c";
const FRAME = "#2c2c2a"; // the window frame around the dashboard picture
const SHOT = "/login/dashboard.webp";

// Providers are only called once they are listed here, so the buttons can ship before Supabase is set up.
const ENABLED = (import.meta.env.VITE_AUTH_PROVIDERS ?? "").split(",").map((s: string) => s.trim()).filter(Boolean);

const CELEBRATE_MS = 1500;
const ERUPT_MS = 350; // the green candle's run to the top, before the panel starts rearranging

const field = "w-full rounded-full border px-4 py-2.5 text-sm outline-none transition placeholder:text-[#9a9a9a] focus:border-[#C99520]";

// The form side follows the theme chosen on this device (dark unless "light" was picked); the chart panel is black in both.
const LIGHT = { bg: "#ffffff", ink: "#141414", sub: "#5d5d5d", field: "#fafafa", line: "#dcdcdc", soft: "#F3F2EE", rule: "#e4e4e4", muted: "#8b8b8b", link: "#9A6B12", gold: "#C99520" };
const DARK = { bg: "#0b0a0d", ink: "#f1ead9", sub: "#a89a80", field: "#141218", line: "#2e2a24", soft: "#17151a", rule: "#2a2620", muted: "#7d7465", link: "#e2b867", gold: "#e2b867" };
const pickTheme = () => {
  try {
    const forced = new URLSearchParams(location.search).get("authTheme");
    if (forced === "light" || forced === "dark") return forced === "dark";
    return (localStorage.getItem("mizan-theme") ?? "dark") !== "light";
  } catch { return true; }
};
const provider = "flex flex-1 items-center justify-center gap-2 rounded-full px-3 py-2.5 text-sm font-medium transition hover:brightness-95 disabled:opacity-60";

const GoogleMark = () => (
  <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.8-6.8C35.6 2.2 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-2.8-.4-4.1H24v8.4h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.7 6c4.5-4.2 6.5-10.2 6.5-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.6a14.6 14.6 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6l7.9-6.2z" />
    <path fill="#34A853" d="M24 48c6.2 0 11.5-2 15.6-5.8l-7.7-6c-2.1 1.4-4.9 2.4-7.9 2.4-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

const FacebookMark = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#1877F2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.95H15.83c-1.5 0-1.96.93-1.96 1.89v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
  </svg>
);

interface Props {
  t: (k: Key) => string;
  lang: Lang;
  onLang?: (l: Lang) => void;
  /** Called before the sign-in call, so App keeps this screen mounted through the celebration. */
  onAttempt?: () => void;
  /** Called once this screen is finished with, whether it succeeded or not. */
  onDone?: () => void;
  /** Opened from a password-reset email (already signed in by the link): ask for the new password. */
  recovery?: boolean;
  /** The new password is saved: App lets the journal open. */
  onRecovered?: () => void;
}

export default function AuthView({ t, lang, onLang, onAttempt, onDone, recovery = false, onRecovered }: Props) {
  // in / up: sign in or create an account; forgot: ask for a reset email; reset: choose the new password (from the email).
  const [mode, setMode] = useState<"in" | "up" | "forgot" | "reset">(recovery ? "reset" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [shot, setShot] = useState(true);
  // The giant candle currently on screen, if any. The id restarts it when the same kind fires twice.
  const [shout, setShout] = useState<{ kind: NewsKind; at: Anchor; id: number } | null>(null);
  const shoutId = useRef(0);
  const chart = useRef<LoginChartHandle | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const still = !!useReduceMotion();
  const [dark] = useState(pickTheme);
  const C = dark ? DARK : LIGHT;
  const [show, setShow] = useState(false);

  // The giant candle starts from wherever the chart has the price right now. Reduced motion skips it entirely.
  const news = (kind: NewsKind) => {
    if (still) return;
    const at = chart.current?.anchor();
    if (at) setShout({ kind, at, id: shoutId.current++ });
  };

  // Restarting the same animation needs the class taken off and put back with a reflow in between.
  const shake = () => {
    const el = form.current;
    if (!el || still) return;
    el.classList.remove("au-shake");
    void el.offsetWidth;
    el.classList.add("au-shake");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "forgot" || mode === "reset") return void recover();
    setBusy(true);
    setMsg(null);
    onAttempt?.();
    const { data, error } =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) {
      news("down");
      shake();
      setMsg({ text: error.message, ok: false });
      onDone?.();
      return;
    }
    if (mode === "up" && !data.session) {
      setMsg({ text: t("checkEmail"), ok: true });
      onDone?.();
      return;
    }
    // The session is already in hand and the app is loading behind us: this is only the hand-over. The candle goes
    // up first and the panel starts rearranging behind it, so the whole thing still takes CELEBRATE_MS.
    news("up");
    window.setTimeout(() => setCelebrating(true), still ? 0 : ERUPT_MS);
    window.setTimeout(() => onDone?.(), still ? 0 : CELEBRATE_MS);
  };

  // Password reset: the email carries a link back here (Supabase signs in with it and App passes `recovery`).
  const recover = async () => {
    setBusy(true);
    setMsg(null);
    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
      setBusy(false);
      // The same answer whether or not the address has an account, so the form does not reveal who is registered.
      if (error && !/not.?found|no user/i.test(error.message)) { shake(); setMsg({ text: error.message, ok: false }); return; }
      setMsg({ text: t("resetSent"), ok: true });
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { setBusy(false); shake(); setMsg({ text: error.message, ok: false }); return; }
    try { history.replaceState(null, "", location.pathname + location.search); } catch { /* keep the hash */ }
    setMsg({ text: t("passwordSaved"), ok: true });
    news("up");
    window.setTimeout(() => onRecovered?.(), still ? 300 : 1200);
  };
  const soon = () => setMsg({ text: t("comingSoon"), ok: true });
  const go = (m: "in" | "forgot") => { setMode(m); setMsg(null); };
  const head = mode === "forgot" ? [t("forgotTitle"), t("forgotSub")] : mode === "reset" ? [t("newPasswordTitle"), t("newPasswordSub")] : [t("welcomeBack"), t("welcomeSub")];

  const oauth = async (provider: "google" | "facebook") => {
    if (!ENABLED.includes(provider)) return soon();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin } });
    if (error) {
      setBusy(false);
      setMsg({ text: error.message, ok: false });
    }
  };

  const typed = () => chart.current?.keystroke();

  return (
    // ltr whatever the language, so the two columns never trade sides; only the text inside the form turns around.
    // The white sits on this root alone: the black panel needs something behind its cut corner, and no other
    // screen should inherit a light background.
    <div dir="ltr" className="flex min-h-screen flex-col lg:flex-row" style={{ background: C.bg }}>
      {/* The form: under the chart band on a phone, the left column on a desktop. It stays put on sign-in. */}
      <section className="order-2 flex flex-col justify-center px-6 py-10 sm:px-10 lg:order-1 lg:w-[42%] lg:px-10">
        <div dir={lang === "ar" ? "rtl" : "ltr"} className="mx-auto flex w-full max-w-[360px] flex-col items-center text-center">
          {/* The wordmark, in the same three faces as the loading screen. */}
          <div aria-hidden="true" className="flex flex-col items-center" dir="ltr">
            <img src="/entry/mizan-gold.png" alt="" draggable={false} style={{ height: 64, filter: dark ? "drop-shadow(0 0 14px rgba(255,190,80,.3))" : undefined }} />
            <span style={{ fontFamily: "'Aref Ruqaa', serif", color: C.gold, fontSize: "clamp(26px, 6vw, 34px)", lineHeight: 1.15, marginTop: 6 }}>ميزان</span>
            <span style={{ fontFamily: "'Cinzel', serif", fontWeight: 500, color: C.gold, fontSize: 13, letterSpacing: "0.45em", paddingInlineStart: "0.45em" }}>MIZAN</span>
            <span style={{ fontFamily: "'Parisienne', cursive", color: C.gold, fontSize: 15, marginTop: 3 }}>by Nour Aouichi</span>
          </div>

          <h1 className="mt-6 font-heading text-2xl font-bold" style={{ color: C.ink }}>{head[0]}</h1>
          <p className="mt-1.5 text-sm" style={{ color: C.sub }}>{head[1]}</p>

          <form ref={form} onSubmit={submit} className="mt-7 flex w-full flex-col gap-3">
            {/* The placeholders carry the names on screen; the labels stay for anything that reads the page. */}
            {mode !== "reset" && <>
              <label className="sr-only" htmlFor="au-email">{t("email")}</label>
              <input
                id="au-email" className={field} type="email" required autoComplete="email" placeholder={t("email")} value={email}
                onChange={(e) => { setEmail(e.target.value); typed(); }}
                style={{ borderColor: C.line, background: C.field, color: C.ink }}
              />
            </>}
            {mode !== "forgot" && <>
              <label className="sr-only" htmlFor="au-password">{mode === "reset" ? t("newPassword") : t("password")}</label>
              <div className="relative">
                <input
                  id="au-password" className={`${field} pe-11`} type={show ? "text" : "password"} required minLength={6} placeholder={mode === "reset" ? t("newPassword") : t("password")}
                  autoComplete={mode === "in" ? "current-password" : "new-password"} value={password}
                  onChange={(e) => { setPassword(e.target.value); typed(); }}
                  style={{ borderColor: C.line, background: C.field, color: C.ink }}
                />
                {/* show / hide what was typed */}
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                  className="absolute end-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full transition hover:opacity-80" style={{ color: C.muted }}>
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </>}

            {mode === "in" && (
              <button type="button" onClick={() => go("forgot")} className="mx-auto text-xs font-medium underline-offset-2 hover:underline" style={{ color: C.link }}>
                {t("forgotPassword")}
              </button>
            )}

            {/* Politely announced, so a screen reader is not interrupted mid-sentence. */}
            <p role="status" aria-live="polite" className="min-h-5 text-center text-xs font-medium" style={{ color: msg?.ok ? C.link : "#e05a4a" }}>
              {msg?.text ?? ""}
            </p>

            <button
              disabled={busy}
              className="w-full rounded-full px-4 py-3 text-sm font-bold transition hover:brightness-95 disabled:opacity-60"
              style={{ background: GOLD_BTN, color: "#2a1d00" }}
            >
              {mode === "in" ? t("signIn") : mode === "up" ? t("signUp") : mode === "forgot" ? t("sendResetLink") : t("savePassword")}
            </button>
          </form>

          {mode === "forgot" && (
            <button type="button" onClick={() => go("in")} className="mt-6 text-xs font-medium underline-offset-2 hover:underline" style={{ color: C.link }}>
              {t("backToSignIn")}
            </button>
          )}
          {(mode === "in" || mode === "up") && <>

          <div aria-hidden="true" className="my-5 flex w-full items-center gap-3">
            <span className="h-px flex-1" style={{ background: C.rule }} />
            <span className="text-xs" style={{ color: C.muted }}>{t("orDivider")}</span>
            <span className="h-px flex-1" style={{ background: C.rule }} />
          </div>

          {/* Short labels on screen, the full sentence left as the accessible name. */}
          <div className="flex w-full gap-2.5">
            <button type="button" disabled={busy} aria-label={t("withGoogle")} onClick={() => void oauth("google")} className={provider} style={{ background: C.soft, color: C.ink, border: dark ? `1px solid ${C.line}` : undefined }}>
              <GoogleMark />Google
            </button>
            <button type="button" disabled={busy} aria-label={t("withFacebook")} onClick={() => void oauth("facebook")} className={provider} style={{ background: C.soft, color: C.ink, border: dark ? `1px solid ${C.line}` : undefined }}>
              <FacebookMark />Facebook
            </button>
          </div>

          <button
            type="button"
            onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}
            className="mt-6 text-xs font-medium underline-offset-2 hover:underline"
            style={{ color: C.link }}
          >
            {mode === "in" ? t("noAccount") : t("haveAccount")}
          </button>
          </>}

          {/* a line of trust under the form */}
          <p className="mt-6 flex items-center justify-center gap-1.5 text-[11px]" style={{ color: C.muted }}>
            <Lock size={11} />Your journal is private · Free to start
          </p>

          {onLang && (
            <div className="mt-4 flex items-center justify-center gap-1.5" dir="ltr">
              {languages.map((l) => (
                <button
                  key={l.code} type="button" onClick={() => onLang(l.code)} aria-pressed={lang === l.code}
                  className="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition"
                  style={lang === l.code ? { borderColor: C.gold, background: C.gold, color: dark ? "#1a1205" : "#fff" } : { borderColor: C.line, color: C.muted }}
                >
                  {l.code.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* The black panel, cut away at its top-left corner on a desktop so the white page shows through there. It
          crops whatever reaches its edges, which is how the window frame below runs off the right and the bottom. */}
      <section className="relative order-1 flex min-h-0 flex-col overflow-hidden lg:order-2 lg:w-[58%] lg:rounded-tl-[56px]" style={{ background: BLACK }}>
        <div className={`shrink-0 overflow-hidden transition-all duration-700 ease-[cubic-bezier(.22,1,.36,1)] lg:ms-10 lg:mt-8 lg:h-auto lg:basis-1/3 ${celebrating ? "h-0 opacity-0 lg:basis-0" : "h-[24vh]"}`}>
          <LoginChart ref={chart} still={still} />
        </div>
        {/* The dashboard sits in a window frame larger than the room left for it, so the panel crops two of its
            sides. On sign-in the chart above gives up its height, which lifts the frame as it grows. */}
        <div aria-hidden="true" className="relative hidden min-h-0 flex-1 lg:block">
          <div
            className={`absolute left-10 top-6 flex h-[calc(100%+140px)] w-[calc(100%+160px)] flex-col overflow-hidden rounded-2xl border transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] ${celebrating ? "scale-[1.04]" : ""}`}
            style={{ borderColor: FRAME, background: "#0e0e10" }}
          >
            <div className="flex shrink-0 items-center gap-1.5 px-4 py-3" style={{ borderBottom: `1px solid ${FRAME}` }}>
              {[0, 1, 2].map((i) => <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ background: "#3b3b38" }} />)}
            </div>
            <div className="min-h-0 flex-1">
              {shot ? (
                <img src={SHOT} alt="" onError={() => setShot(false)} className="h-full w-full object-cover object-left-top" />
              ) : (
                <div className="h-full w-full" style={{ background: "linear-gradient(160deg,#141416,#0b0b0c)" }} />
              )}
            </div>
          </div>
        </div>
        {/* The giant candle covers the whole panel, so it can run past the chart band and over the frame. On a phone
            the panel is only as tall as the band, which keeps it well clear of the form. */}
        {shout && <NewsCandle key={shout.id} kind={shout.kind} at={shout.at} onDone={() => setShout(null)} />}
      </section>
    </div>
  );
}
