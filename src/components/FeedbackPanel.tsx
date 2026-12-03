// The feedback wall, opened from the "Share feedback" button: write a short note (200 characters) and read what
// everyone else wrote. Your own notes can be deleted; the admin can delete any note and mark it planned / fixed.
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, Loader2, MessageCircle, Send, Trash2, X } from "lucide-react";
import type { Lang } from "../types";
import { amIFeedbackAdmin, deleteFeedback, FEEDBACK_MAX, listFeedback, postFeedback, setFeedbackStatus, type FeedbackError, type FeedbackNote, type FeedbackStatus } from "../lib/feedback";

type L3 = readonly [string, string, string];
const TX = {
  title: ["Feedback wall", "حائط الآراء", "Mur des avis"],
  sub: ["Tell us what you like, what's broken, what you'd add. Everyone can read it.", "قل لنا ما أعجبك، ما لا يعمل، وما تريد إضافته. الجميع يمكنه قراءته.", "Dites-nous ce qui vous plaît, ce qui ne marche pas, ce que vous ajouteriez. Tout le monde peut le lire."],
  placeholder: ["Your feedback…", "رأيك…", "Votre avis…"],
  send: ["Post", "انشر", "Publier"],
  signIn: ["Sign in to read and share feedback.", "سجّل الدخول لقراءة الآراء ومشاركتها.", "Connectez-vous pour lire et partager des avis."],
  empty: ["No feedback yet. Be the first!", "لا آراء بعد. كن الأول!", "Aucun avis pour l'instant. Soyez le premier !"],
  rateLimited: ["One note a minute, please.", "ملاحظة واحدة في الدقيقة من فضلك.", "Une note par minute, s'il vous plaît."],
  notReady: ["The feedback wall isn't set up yet.", "حائط الآراء غير مفعّل بعد.", "Le mur des avis n'est pas encore activé."],
  failed: ["Something went wrong. Try again.", "حدث خطأ. حاول مجدداً.", "Une erreur est survenue. Réessayez."],
  you: ["you", "أنت", "vous"],
  del: ["Delete", "حذف", "Supprimer"],
  close: ["Close", "إغلاق", "Fermer"],
  new: ["New", "جديد", "Nouveau"],
  planned: ["Planned", "مبرمج", "Prévu"],
  fixed: ["Fixed", "تم الإصلاح", "Corrigé"],
} satisfies Record<string, L3>;
const STATUS_STYLE: Record<FeedbackStatus, string> = {
  new: "border-border text-muted",
  planned: "border-[#f59e0b]/50 bg-[#f59e0b]/10 text-[#f59e0b]",
  fixed: "border-[color-mix(in_srgb,var(--profit)_50%,transparent)] bg-[color-mix(in_srgb,var(--profit)_12%,transparent)] text-[var(--profit)]",
};

function when(iso: string, lang: Lang) {
  const s = (Date.now() - Date.parse(iso)) / 1000, rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (s < 60) return rtf.format(0, "minute");
  if (s < 3600) return rtf.format(-Math.floor(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), "hour");
  if (s < 30 * 86400) return rtf.format(-Math.floor(s / 86400), "day");
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

/** `place`: where the wall opens (by default above the bottom-left feedback icon). */
export default function FeedbackPanel({ lang, userId, author, onClose, place = "bottom-16 left-4" }: { lang: Lang; userId?: string; author: string; onClose: () => void; place?: string }) {
  const L = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const [notes, setNotes] = useState<FeedbackNote[] | null>(null);
  const [admin, setAdmin] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<FeedbackError | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void listFeedback().then((r) => { if (live) { setNotes(r.notes); setErr(r.error ?? null); } });
    void amIFeedbackAdmin().then((a) => live && setAdmin(a));
    box.current?.focus();
    return () => { live = false; };
  }, [userId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const post = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setErr(null);
    const r = await postFeedback(author, text);
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setText("");
    if (r.note) setNotes((n) => [r.note!, ...(n ?? [])]);
  };
  const remove = async (id: string) => { if (await deleteFeedback(id)) setNotes((n) => (n ?? []).filter((x) => x.id !== id)); else setErr("failed"); };
  const status = async (id: string, s: FeedbackStatus) => { if (await setFeedbackStatus(id, s)) setNotes((n) => (n ?? []).map((x) => (x.id === id ? { ...x, status: s } : x))); else setErr("failed"); };

  return (
    <div role="dialog" aria-modal="false" aria-label={L(TX.title)} dir={lang === "ar" ? "rtl" : "ltr"}
      className={`pointer-events-auto fixed ${place} z-50 flex max-h-[min(640px,calc(100vh-6rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl`}>
      <div className="flex items-start gap-3 border-b border-border p-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-tint text-primary"><MessageCircle size={18} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-heading text-sm font-bold">{L(TX.title)}</div>
          <div className="text-xs text-muted">{L(TX.sub)}</div>
        </div>
        <button type="button" onClick={onClose} aria-label={L(TX.close)} className="icon-btn !h-8 !w-8 shrink-0"><X size={16} /></button>
      </div>

      {!userId ? (
        <p className="p-6 text-center text-sm text-muted">{L(TX.signIn)}</p>
      ) : (
        <>
          <div className="border-b border-border p-4">
            <textarea ref={box} value={text} maxLength={FEEDBACK_MAX} rows={3} placeholder={L(TX.placeholder)}
              onChange={(e) => { setText(e.target.value); setErr(null); }}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void post(); }}
              className="field w-full resize-none text-sm" />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className={`tnum text-[11px] ${text.length >= FEEDBACK_MAX ? "text-[var(--loss)]" : "text-muted"}`} dir="ltr">{text.length}/{FEEDBACK_MAX}</span>
              <button type="button" onClick={() => void post()} disabled={!text.trim() || busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary transition disabled:opacity-50">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} className="rtl:-scale-x-100" />}{L(TX.send)}
              </button>
            </div>
            {err && <p role="alert" className="mt-2 text-xs font-semibold text-[var(--loss)]">{L(TX[err])}</p>}
          </div>

          <ul className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
            {notes == null ? (
              <li className="grid place-items-center py-6 text-muted"><Loader2 size={18} className="animate-spin" /></li>
            ) : notes.length === 0 ? (
              <li className="py-6 text-center text-sm text-muted">{L(TX.empty)}</li>
            ) : notes.map((n) => {
              const mine = n.user_id === userId;
              return (
                <li key={n.id} className={`rounded-xl border p-3 ${mine ? "border-[color-mix(in_srgb,var(--primary)_40%,transparent)] bg-primary-tint" : "border-border"}`}>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="min-w-0 truncate font-bold text-text">{n.author}{mine ? ` · ${L(TX.you)}` : ""}</span>
                    <span className="shrink-0 text-muted">{when(n.created_at, lang)}</span>
                    <span className="flex-1" />
                    {admin ? (
                      <select value={n.status} onChange={(e) => void status(n.id, e.target.value as FeedbackStatus)} aria-label="status"
                        className={`rounded-full border bg-transparent px-1.5 py-0.5 text-[10px] font-bold ${STATUS_STYLE[n.status]}`}>
                        {(["new", "planned", "fixed"] as const).map((s) => <option key={s} value={s}>{L(TX[s])}</option>)}
                      </select>
                    ) : n.status !== "new" && (
                      <span className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_STYLE[n.status]}`}>
                        {n.status === "fixed" ? <CheckCircle2 size={11} /> : <Clock size={11} />}{L(TX[n.status])}
                      </span>
                    )}
                    {(mine || admin) && (
                      <button type="button" onClick={() => void remove(n.id)} aria-label={L(TX.del)} title={L(TX.del)} className="shrink-0 rounded p-0.5 text-muted hover:text-[var(--loss)]"><Trash2 size={13} /></button>
                    )}
                  </div>
                  <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-start text-sm leading-relaxed">{n.body}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
