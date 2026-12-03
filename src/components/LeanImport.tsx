// Admin only: imports years of releases (the CSV from tools/MizanCalendarExport.mq5), replays them in this browser,
// shows the result next to the one saved now, and on confirm saves only the result for everyone (lean_snapshot).
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, X } from "lucide-react";
import { parseCalendarCsv } from "../lib/calendarImport";
import { buildSnapshot, loadSnapshotHead, saveSnapshot, type LeanSnapshot, type SnapshotHead, type SnapshotSummary } from "../lib/leanSnapshot";
import type { Tally } from "../lib/leanAccuracy";

type L3 = readonly [string, string, string];
const TX = {
  title: ["Import release history", "استيراد تاريخ الأخبار", "Importer l'historique des annonces"],
  hint: ["The CSV that MizanCalendarExport writes in MT5 (MQL5\\Files). Only the result is saved, never the file.",
    "ملف CSV اللي يكتبو MizanCalendarExport في MT5 (MQL5\\Files). تتحفظ النتيجة برك، موش الملف.",
    "Le CSV écrit par MizanCalendarExport dans MT5 (MQL5\\Files). Seul le résultat est enregistré, jamais le fichier."],
  pick: ["Choose CSV file", "اختار ملف CSV", "Choisir le fichier CSV"],
  busy: ["Replaying the releases…", "قاعد نعاود نحسب الأخبار…", "Rejeu des annonces…"],
  bad: ["This is not a MizanCalendarExport file.", "هذا موش ملف MizanCalendarExport.", "Ce n'est pas un fichier MizanCalendarExport."],
  empty: ["The file has no usable release.", "الملف ما فيه حتى خبر صالح.", "Le fichier ne contient aucune annonce utilisable."],
  file: ["{n} releases · {a} → {b}", "{n} خبر · {a} ← {b}", "{n} annonces · {a} → {b}"],
  skipped: ["{n} rows skipped", "{n} سطر متجاهل", "{n} lignes ignorées"],
  now: ["Saved now", "المحفوظ توّا", "Enregistré"],
  next: ["This file", "هذا الملف", "Ce fichier"],
  none: ["Nothing saved yet", "ما فماش نتيجة محفوظة قبل", "Rien d'enregistré"],
  all: ["Overall", "الإجمالي", "Global"],
  strong: ["Strong lean", "ميلان قوي", "Penchant fort"],
  weak: ["Weak lean", "ميلان ضعيف", "Penchant faible"],
  big: ["The big releases", "الأخبار الكبيرة", "Les grandes annonces"],
  save: ["Save for everyone", "حفظ للناس الكل", "Enregistrer pour tous"],
  cancel: ["Cancel", "إلغاء", "Annuler"],
  saved: ["Saved ✓ · {d}", "تحفظ ✓ · {d}", "Enregistré ✓ · {d}"],
  failed: ["Could not save (are you an admin?). Nothing changed.", "ما نجّمش نحفظ (انت admin؟). ما تبدّل شي.", "Échec de l'enregistrement (êtes-vous admin ?). Rien n'a changé."],
  close: ["Close", "سكّر", "Fermer"],
} satisfies Record<string, L3>;

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const pct = (t?: Tally) => (t && t.n ? Math.round((t.hits / t.n) * 100) : null);
const col = (p: number | null) => (p === null ? "var(--muted)" : p >= 60 ? "var(--profit)" : p >= 50 ? "var(--impact-medium)" : "var(--loss)");
const day = (t: string | null) => (t ? t.slice(0, 10) : "—");
/** a number or date kept left-to-right inside Arabic text */
const iso = (s: string) => `\u2066${s}\u2069`;

type Step = { s: "pick" } | { s: "busy" } | { s: "preview"; snap: LeanSnapshot; skipped: number } | { s: "saved"; at: string } | { s: "error"; msg: L3 };

export default function LeanImport({ lang, num, onClose, onSaved }: { lang: string; num: (s: string) => number; onClose: () => void; onSaved?: () => void }) {
  const LL = (x: L3) => x[lang === "en" ? 0 : lang === "ar" ? 1 : 2];
  const [step, setStep] = useState<Step>({ s: "pick" });
  const [head, setHead] = useState<SnapshotHead | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { let live = true; void loadSnapshotHead().then((h) => live && setHead(h)); return () => { live = false; }; }, []);

  const read = (f: File) => {
    setStep({ s: "busy" });
    void f.text().then((text) => {
      // let the spinner paint before the replay holds the thread
      window.setTimeout(() => {
        try {
          const imp = parseCalendarCsv(text);
          if (!imp.rows.length) { setStep({ s: "error", msg: TX.empty }); return; }
          setStep({ s: "preview", snap: buildSnapshot(imp.rows, num), skipped: imp.skipped });
        } catch { setStep({ s: "error", msg: TX.bad }); }
      }, 30);
    });
  };
  const save = async (snap: LeanSnapshot) => {
    setSaving(true);
    const ok = await saveSnapshot(snap);
    setSaving(false);
    if (!ok) { setStep({ s: "error", msg: TX.failed }); return; }
    const at = new Date().toISOString();
    setHead({ releases: snap.releases, from: snap.from, to: snap.to, updatedAt: at, summary: snap.summary });
    setStep({ s: "saved", at });
    onSaved?.();
  };

  // one headline figure: before (saved) → after (this file)
  const pair = (label: L3, before: Tally | undefined, after: Tally) => {
    const b = pct(before), a = pct(after);
    return (
      <div className="rounded-xl border border-border p-3">
        <div className="text-[11px] font-semibold text-muted">{LL(label)}</div>
        <div dir="ltr" className="tnum flex items-baseline justify-end gap-1.5 rtl:justify-end">
          {head && <><span className="text-sm text-muted">{b === null ? "—" : `${b}%`}</span><span className="text-xs text-muted">→</span></>}
          <span className="text-2xl font-black" style={{ color: col(a) }}>{a === null ? "—" : `${a}%`}</span>
        </div>
        <div className="tnum text-[11px] text-muted" dir="ltr">{before && head ? `${before.n.toLocaleString()} → ` : ""}{after.n.toLocaleString()}</div>
      </div>
    );
  };
  const beforeMover = (s: SnapshotSummary | null | undefined, tag: string, cur: string) => s?.movers.find((m) => m.tag === tag && m.currency === cur)?.calls;

  return (
    <div className="mb-3 rounded-2xl border border-border bg-surface p-4">
      <div className="mb-2 flex items-center gap-2">
        <FileUp size={17} className="text-muted" /><span className="text-sm font-bold">{LL(TX.title)}</span>
        <button type="button" onClick={onClose} aria-label={LL(TX.close)} className="icon-btn ms-auto !h-7 !w-7"><X size={14} /></button>
      </div>
      <p className="mb-3 text-xs text-muted">{LL(TX.hint)}</p>
      {head !== undefined && (
        <p className="mb-3 text-xs"><b>{LL(TX.now)}:</b>{" "}
          {head
            ? <span className="tnum text-muted" dir="ltr">{`${head.releases.toLocaleString()} · ${day(head.from)} → ${day(head.to)} · ${pct(head.summary?.all) ?? "—"}% · ${day(head.updatedAt)}`}</span>
            : <span className="text-muted">{LL(TX.none)}</span>}
        </p>
      )}

      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) read(f); }} />

      {(step.s === "pick" || step.s === "error" || step.s === "saved") && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"><FileUp size={14} />{LL(TX.pick)}</button>
          {step.s === "error" && <span role="alert" className="text-xs font-semibold text-[var(--loss)]">{LL(step.msg)}</span>}
          {step.s === "saved" && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--profit)]"><CheckCircle2 size={14} />{fill(LL(TX.saved), { d: day(step.at) })}</span>}
        </div>
      )}
      {step.s === "busy" && <p className="inline-flex items-center gap-2 text-xs text-muted"><Loader2 size={14} className="animate-spin" />{LL(TX.busy)}</p>}

      {step.s === "preview" && (() => {
        const { snap, skipped } = step, sm = snap.summary;
        // the US releases first (most followed), then the euro, pound and yen ones
        const rank = (c: string) => { const i = ["USD", "EUR", "GBP", "JPY"].indexOf(c); return i < 0 ? 9 : i; };
        const big = sm.movers.map((m, i) => ({ m, i })).filter(({ m }) => m.calls.n >= 10)
          .sort((x, y) => rank(x.m.currency) - rank(y.m.currency) || x.i - y.i).slice(0, 14).map(({ m }) => m);
        return (
          <div className="space-y-3">
            <p className="text-xs"><b>{LL(TX.next)}:</b>{" "}
              <span className="text-muted">{fill(LL(TX.file), { n: iso(snap.releases.toLocaleString()), a: iso(day(snap.from)), b: iso(day(snap.to)) })}</span>
              {skipped > 0 && <span className="text-muted"> · {fill(LL(TX.skipped), { n: skipped })}</span>}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {pair(TX.all, head?.summary?.all, sm.all)}{pair(TX.strong, head?.summary?.strong, sm.strong)}{pair(TX.weak, head?.summary?.weak, sm.weak)}
            </div>
            {big.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted">{LL(TX.big)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {big.map((m) => { const b = pct(beforeMover(head?.summary, m.tag, m.currency)), a = pct(m.calls); return (
                    <span key={m.currency + m.tag} className="tnum inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs" dir="ltr">
                      <b>{m.currency}</b> {m.tag}
                      {head && b !== null && <span className="text-muted">{b}% →</span>}
                      <span className="font-bold" style={{ color: col(a) }}>{a}%</span><span className="text-muted">({m.calls.n})</span>
                    </span>); })}
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button type="button" disabled={saving} onClick={() => void save(snap)} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}{LL(TX.save)}
              </button>
              <button type="button" disabled={saving} onClick={() => setStep({ s: "pick" })} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted hover:text-text">{LL(TX.cancel)}</button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
