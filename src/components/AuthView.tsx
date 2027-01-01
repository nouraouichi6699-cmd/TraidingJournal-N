import { useRef, useState } from "react";
import { Eye, EyeOff, Globe, Lock } from "lucide-react";
import { useReduceMotion } from "../useSettings";
import { supabase } from "../lib/supabase";
import { type Anchor, type LoginChartHandle } from "./LoginChart";
import LoginScene from "./LoginScene";
import NewsCandle, { type NewsKind } from "./NewsCandle";
import { languages, type Key } from "../i18n";
import type { Lang } from "../types";

const GOLD_BTN = "#F5B83D";

// One scene across the whole page: cold steel, a soft blue light behind the devices, and a fine grain over it all.
const STEEL = {
  dark: "linear-gradient(160deg, #16181d 0%, #0b0c10 55%, #08080a 100%)",
  light: "linear-gradient(160deg, #f4f5f8 0%, #eceef2 55%, #e4e6eb 100%)",
};
const GRAIN = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

// Providers are only called once they are listed here, so the buttons can ship before Supabase is set up.
const ENABLED = (import.meta.env.VITE_AUTH_PROVIDERS ?? "").split(",").map((s: string) => s.trim()).filter(Boolean);

const CELEBRATE_MS = 1500;
const ERUPT_MS = 350; // the green candle's run to the top, before the panel starts rearranging

const field = "w-full rounded-full border px-4 py-2.5 text-sm outline-none backdrop-blur-sm transition placeholder:text-[#8a8f99] focus:border-[#C99520]";

// The page follows the theme chosen on this device (dark unless "light" was picked). The fields are glass, so the
// scene shows through them.
const LIGHT = { ink: "#14161b", sub: "#5b6170", field: "rgba(255,255,255,.7)", line: "rgba(20,22,27,.14)", soft: "rgba(255,255,255,.7)", rule: "rgba(20,22,27,.12)", muted: "#7a808d", link: "#9A6B12", gold: "#B8861A" };
const DARK = { ink: "#f1f3f7", sub: "#9aa3b2", field: "rgba(22,24,30,.6)", line: "rgba(255,255,255,.12)", soft: "rgba(22,24,30,.6)", rule: "rgba(255,255,255,.10)", muted: "#7d8696", link: "#e2b867", gold: "#e2b867" };
const NATIVE: Record<Lang, string> = { en: "English", ar: "العربية", fr: "Français" };
const TRUST: Record<Lang, string> = { en: "Your journal is private · Free to start", ar: "دفترك خاص · البداية مجانية", fr: "Votre journal est privé · Gratuit pour commencer" };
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
  const head = mode === "forgot" ? [t("forgotTitle"), t("forgotSub")] : mode === "reset" ? [t("newPasswordTitle"), t("newPasswordSub")] : mode === "up" ? [t("createTitle"), t("createSub")] : [t("welcomeBack"), t("welcomeSub")];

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
    // ltr whatever the language, so the two columns never trade sides; only the text inside turns around.
    <div dir="ltr" className="relative flex min-h-screen flex-col overflow-hidden lg:flex-row" style={{ background: dark ? STEEL.dark : STEEL.light }}>
      {/* the light behind the devices, and the grain over the whole page */}
      <div aria-hidden="true" className="pointer-events-none absolute right-[-6%] top-[14%] h-[60%] w-[52%] rounded-full" style={{ background: dark ? "rgba(120,150,200,.12)" : "rgba(120,150,200,.16)", filter: "blur(110px)" }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ backgroundImage: GRAIN, opacity: dark ? 0.06 : 0.05, mixBlendMode: dark ? "normal" : "multiply" }} />

      {/* The language switch, in the top corner where people look for it; each language named in its own words. */}
      {onLang && (
        <div dir="ltr" className="absolute right-5 top-5 z-20 flex items-center gap-1 rounded-full border p-1 backdrop-blur-md"
          style={{ borderColor: C.line, background: C.field }}>
          <Globe size={14} className="mx-1.5" style={{ color: C.muted }} aria-hidden="true" />
          {languages.map((l) => (
            <button
              key={l.code} type="button" onClick={() => onLang(l.code)} aria-pressed={lang === l.code} lang={l.code}
              className="rounded-full px-3 py-1 text-[12.5px] font-semibold transition"
              style={lang === l.code ? { background: C.gold, color: dark ? "#1a1205" : "#fff" } : { color: C.sub }}
            >
              {NATIVE[l.code as Lang] ?? l.code.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {/* The form: the whole page on a phone, the left column on a desktop. It stays put on sign-in. */}
      <section className="relative z-10 flex flex-col justify-center px-6 py-10 sm:px-10 lg:w-[40%] lg:px-10">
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
            <Lock size={11} />{TRUST[lang] ?? TRUST.en}
          </p>

        </div>
      </section>

      {/* The scene: headline, features, and the laptop and phone. Desktop only; the giant candle runs over it. */}
      <section className="relative hidden min-h-screen flex-1 lg:block">
        <LoginScene ref={chart} lang={lang} dark={dark} still={still} celebrating={celebrating} />
        {shout && <NewsCandle key={shout.id} kind={shout.kind} at={shout.at} onDone={() => setShout(null)} />}
      </section>
    </div>
  );
}
