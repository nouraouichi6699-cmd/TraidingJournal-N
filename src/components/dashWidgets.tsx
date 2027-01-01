import { arCounts } from "../lib/arabicCount";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, DollarSign, Percent, Scale, CalendarDays, Hash, Trophy, Layers, Repeat, Target, LineChart, BarChart3, ListOrdered, CalendarRange, Info, PieChart, Grid3x3, Flame } from "lucide-react";
import SymbolsWidget from "./SymbolsWidget";
import YearlyWidget from "./YearlyWidget";
import StreakWidget from "./StreakWidget";
import { CalendarDayCell } from "./CalendarDayCell";
import { useSettings } from "../useSettings";
import { symL, stT, colon } from "../i18n";
import { supabase } from "../lib/supabase";
import { filterEconEventsForDisplay, econEventsByDay, selectDots, mt5CoverageRange, mergeEconByDay, type StoredEconEvent } from "../lib/econEvents";
import { econCacheKey, econMonthRange, mergeEconCacheRows } from "../lib/econCache";
import { keyEventWindowTradeCount } from "../lib/newsZones";
import { keyEventDayLabel, keyEventDayFullLabel, nextKeyEvent } from "../lib/keyEvents";
import { getCachedEconMonth, putCachedEconMonth } from "../lib/econNewsCache";
import { EconFilterChips } from "./EconFilterChips";
import { computeActivity } from "../lib/activity";
import { fmt } from "../lib/stats";
import { avgRText, ratioTone, rStats, rTone } from "../lib/tradeLab";
import RAvgInfo from "./RAvgInfo";
import { fmtMoney, ltrNumbers } from "../lib/money";
import type { CashFlow } from "../lib/cashflow";
import { dayKey, type Metrics } from "../lib/dashStats";
import { dayBadge, dayBadgeLabel } from "../lib/dayNotes";
import { useDayNotes } from "../useDayNotes";
import type { Lang, Trade } from "../types";

type L = Record<Lang, string>;
export const TR = (en: string, ar: string, fr: string): L => ({ en, ar, fr });
export const GREEN = "var(--profit)", RED = "var(--loss)";

export interface Ctx { trades: Trade[]; closed: Trade[]; m: Metrics; hide: boolean; lang: Lang; start: number; cur: string | null; allClosed?: Trade[]; flows?: CashFlow[]; from?: string; userId?: string; onOpenDay?: (day: string, hotspot?: boolean) => void }
// cur: shared account currency (null = mixed). allClosed / flows / from: unfiltered history of the selected accounts, for balance-based %.
export interface Def { id: string; icon: ReactNode; name: L; info: L; min: { w: number; h: number }; size: { w: number; h: number }; gauge?: boolean; render: (c: Ctx) => ReactNode }

const tone = (n: number) => (n > 0 ? GREEN : n < 0 ? RED : "var(--text)");
/** Summary money (whole units); pass cents=true for trade-level rows. Arabic: the sign and "$" stay on their side of the number. */
export const money = (c: Ctx, n: number, sign = true, cents = false) => {
  if (c.hide) return "••••";
  const s = fmtMoney(n, { sign, cents, currency: c.cur });
  return c.lang === "ar" ? ltrNumbers(s) : s;
};
/** A day as people read it ("Nov 18, 2026" / "18 نوفمبر 2026"), Latin digits. */
const dayLabel = (d: string, lang: string) => new Date(d + "T00:00:00Z").toLocaleDateString(lang === "ar" ? "ar-u-nu-latn" : lang === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** A chart's hover readout, shown in its card's title row (DashboardView's `wtip-<id>` slot) so it never covers the
 *  chart; where there is no such row it falls back to a tooltip over the chart. */
function Readout({ slot, x, w, children }: { slot: string; x: number; w: number; children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { setEl(document.getElementById(`wtip-${slot}`)); }, [slot]);
  if (!el) return <ChartTip x={x} w={w} width={170}>{children}</ChartTip>;
  return createPortal(<span className="tnum flex min-w-0 items-center gap-2 truncate text-[11px] font-normal">{children}</span>, el);
}
/** A hover tooltip that glides to the pointer (transform only, so the browser never re-lays the chart out). */
function ChartTip({ x, w, width = 120, children }: { x: number; w: number; width?: number; children: ReactNode }) {
  const left = Math.min(Math.max(x - width / 2, 0), Math.max(0, w - width));
  return (
    <div className="tnum pointer-events-none absolute left-0 top-1 rounded-md border border-border bg-bg px-2 py-1 text-[11px] shadow will-change-transform"
      style={{ width, transform: `translate3d(${left}px,0,0)`, transition: "transform 90ms ease-out" }}>{children}</div>
  );
}
const compact = (n: number) => { const a = Math.abs(n); return (n < 0 ? "-" : "") + (a >= 1000 ? (a / 1000).toFixed(a >= 10000 ? 0 : 1) + "k" : a.toFixed(0)); };

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [s, set] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => set({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); set({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  return [ref, s] as const;
}

/** Nothing to draw: either the journal is empty, or (with c) only the chosen period is. */
const Empty = ({ lang, c }: { lang: Lang; c?: Ctx }) => {
  const period = !!c && !c.trades.length && (c.allClosed?.length ?? 0) > 0;
  return <div className="grid h-full place-items-center text-center text-xs text-muted">{(period ? TR("No trades in this period", "لا صفقات في هذه الفترة", "Aucun trade sur cette période") : TR("No data yet", "لا توجد بيانات بعد", "Pas encore de données"))[lang]}</div>;
};
const Hidden = () => <div className="grid h-full place-items-center text-xl tracking-widest text-muted">••••</div>;
const big = (extra?: string, withVisual = false) => ({ fontSize: withVisual ? "clamp(1rem,min(30cqh,11cqw),3.4rem)" : "clamp(1.1rem,min(30cqh,14cqw),3.4rem)", lineHeight: 1, whiteSpace: "nowrap" as const, ...(extra ? { color: extra } : {}) });

export function Donut({ pct, color, label }: { pct: number; color?: string; label: string }) {
  const r = 40, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="h-full max-h-full w-full" style={{ maxWidth: "100%" }}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--gauge-track)" strokeWidth="11" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color ?? "var(--gauge-arc)"} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 50 50)" style={{ transition: "stroke-dasharray .6s ease", filter: "var(--gauge-glow)" }} />
      <text x="50" y="55" textAnchor="middle" fontSize="19" fontWeight="700" fill="currentColor" className="tnum">{label}</text>
    </svg>
  );
}

export function HalfGauge({ v, max, color }: { v: number; max: number; color?: string }) {
  const f = Math.max(0, Math.min(1, v / max)), r = 40, L = Math.PI * r;
  return (
    <svg viewBox="0 0 100 56" className="h-full w-full">
      <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="var(--gauge-track)" strokeWidth="11" strokeLinecap="round" />
      <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke={color ?? "var(--gauge-arc)"} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${f * L} ${L}`} style={{ transition: "stroke-dasharray .6s ease", filter: "var(--gauge-glow)" }} />
    </svg>
  );
}

/** KPI layout: number on the left, mini visual on the right. */
function Kpi({ value, color, sub, visual }: { value: string; color?: string; sub?: string; visual?: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-between gap-3">
      <div className="min-w-0 shrink-0">
        <div className="tnum font-heading font-bold" style={big(color, !!visual)}>{value}</div>
        {sub && <div className="mt-1.5 truncate text-muted" style={{ fontSize: "clamp(.65rem,7cqh,.85rem)" }}>{arCounts(sub)}</div>}
      </div>
      {visual && <div className="kpi-visual h-full min-w-0 shrink-0" style={{ width: "min(40%,100cqh)" }}>{visual}</div>}
    </div>
  );
}

function Radar({ c }: { c: Ctx }) {
  const m = c.m;
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  if (!m.score) return <Empty lang={c.lang} c={c} />;
  const names: Record<string, L> = {
    win: TR("Win %", "نسبة الربح", "Réussite"), pf: TR("Profit factor", "معامل الربح", "Facteur"), avg: TR("Avg win/loss", "ربح/خسارة", "Gain/perte"),
    rec: TR("Recovery", "التعافي", "Récupération"), dd: TR("Drawdown", "السحب", "Drawdown"), con: TR("Consistency", "الاتساق", "Régularité"),
  };
  const cx = w / 2, cy = h / 2, R = Math.max(40, Math.min(h / 2 - 20, w / 2 - 58));
  const pt = (i: number, f: number) => { const a = -Math.PI / 2 + (i / 6) * 2 * Math.PI; return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f] as const; };
  const ring = (f: number) => m.score!.map((_, i) => pt(i, f).join(",")).join(" ");
  const poly = m.score.map((s, i) => pt(i, s.v / 100).join(",")).join(" ");
  // Tint by which half the overall score is in: the accent at 50, fading to profit towards 100 and to loss towards 0 (same endpoints as the bar under it).
  const o = Math.max(0, Math.min(100, m.overall ?? 50));
  const tint = Math.abs(o - 50) < 1 ? "var(--primary)" : `color-mix(in srgb, ${o > 50 ? GREEN : RED} ${Math.round(Math.abs(o - 50) * 2)}%, var(--primary))`;
  return (
    <div ref={ref} className="relative h-full w-full">
      {w > 0 && (
        <svg width={w} height={h} direction="ltr" className="absolute inset-0">
          {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} points={ring(f)} fill="none" stroke="color-mix(in srgb,var(--text) 12%,transparent)" />)}
          {m.score.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="color-mix(in srgb,var(--text) 10%,transparent)" />; })}
          <polygon points={poly} fill={`color-mix(in srgb,${tint} 30%,transparent)`} stroke={tint} strokeWidth="2" strokeLinejoin="round" />
          {m.score.map((s, i) => { const [x, y] = pt(i, s.v / 100); return <circle key={i} cx={x} cy={y} r="3" fill={tint} />; })}
          {m.score.map((s, i) => { const [x, y] = pt(i, 1), side = i % 3 === 0 ? 0 : i < 3 ? 1 : -1; return <text key={s.key} x={x + side * 8} y={side ? y : y + (i ? 10 : -9)} textAnchor={side > 0 ? "start" : side < 0 ? "end" : "middle"} direction="ltr" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{names[s.key][c.lang]}</text>; })}
        </svg>
      )}
    </div>
  );
}

function ScoreW({ c }: { c: Ctx }) {
  const o = c.m.overall;
  if (o == null) return <Empty lang={c.lang} c={c} />;
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1"><Radar c={c} /></div>
      <div className="mt-1 flex items-center gap-3">
        <div className="tnum font-heading text-3xl font-bold text-primary">{Math.round(o)}</div>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full" style={{ width: `${o}%`, background: "linear-gradient(90deg,var(--loss),var(--primary),var(--profit))" }} /></div>
      </div>
    </div>
  );
}

function CumW({ c }: { c: Ctx }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [hv, setHv] = useState<number | null>(null);
  const pts = c.m.cum;
  if (c.hide) return <Hidden />;
  if (pts.length < 2) return <Empty lang={c.lang} c={c} />;
  const padL = 44, padB = 20, padT = 8, padR = 8;
  const vs = [0, ...pts.map((p) => p.v)];
  const mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1;
  const X = (i: number) => padL + (i / (pts.length - 1)) * (w - padL - padR);
  const Y = (v: number) => padT + (1 - (v - mn) / rg) * (h - padT - padB);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1].v, col = last >= 0 ? GREEN : RED;
  const ticks = [mn, mn + rg / 2, mx];
  const sel = hv != null ? pts[hv] : null;
  return (
    <div ref={ref} className="relative h-full w-full">
      {w > 0 && (
        <svg width={w} height={h} direction="ltr" className="absolute inset-0" onPointerLeave={() => setHv(null)} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left - padL) / (w - padL - padR)) * (pts.length - 1)))); setHv((o) => (o === i ? o : i)); }}>
          <defs><linearGradient id="cumg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={col} stopOpacity=".35" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
          {ticks.map((t, i) => <g key={i}><line x1={padL} x2={w - padR} y1={Y(t)} y2={Y(t)} stroke="color-mix(in srgb,var(--text) 9%,transparent)" strokeDasharray="3 4" /><text x={padL - 6} y={Y(t) + 3} textAnchor="end" fontSize="10" fill="var(--muted)" className="tnum">{compact(t)}</text></g>)}
          {mn < 0 && mx > 0 && <line x1={padL} x2={w - padR} y1={Y(0)} y2={Y(0)} stroke="color-mix(in srgb,var(--text) 25%,transparent)" />}
          <path d={`${line} L${X(pts.length - 1)} ${Y(Math.max(mn, Math.min(0, mx)))} L${X(0)} ${Y(Math.max(mn, Math.min(0, mx)))} Z`} fill="url(#cumg)" />
          <path d={line} fill="none" stroke={col} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          <text x={padL} y={h - 4} fontSize="10" fill="var(--muted)">{pts[0].d.slice(5)}</text>
          <text x={w - padR} y={h - 4} textAnchor="end" fontSize="10" fill="var(--muted)">{pts[pts.length - 1].d.slice(5)}</text>
          {sel && hv != null && <g style={{ transform: `translate(${X(hv)}px,0)`, transition: "transform 90ms ease-out" }}><line x1={0} x2={0} y1={padT} y2={h - padB} stroke="var(--primary)" strokeOpacity=".6" /><circle cx={0} cy={Y(sel.v)} r="4" fill={col} stroke="var(--bg)" strokeWidth="2" style={{ transition: "cy 90ms ease-out" }} /></g>}
        </svg>
      )}
      {sel && hv != null && <Readout slot="cum" x={X(hv)} w={w}><span className="text-muted">{dayLabel(sel.d, c.lang)}</span><span className="font-semibold" style={{ color: tone(sel.v) }}>{money(c, sel.v, false)}</span></Readout>}
    </div>
  );
}

function DailyW({ c }: { c: Ctx }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [hv, setHv] = useState<number | null>(null);
  const days = c.m.days.slice(-60);
  if (c.hide) return <Hidden />;
  if (!days.length) return <Empty lang={c.lang} c={c} />;
  const padL = 44, padB = 20, padT = 8, padR = 8;
  const mx = Math.max(...days.map((d) => d.pnl), 0), mn = Math.min(...days.map((d) => d.pnl), 0), rg = mx - mn || 1;
  const Y = (v: number) => padT + (1 - (v - mn) / rg) * (h - padT - padB);
  const slot = (w - padL - padR) / days.length, bw = Math.max(2, Math.min(26, slot * 0.7));
  return (
    <div ref={ref} className="relative h-full w-full">
      {w > 0 && (
        <svg width={w} height={h} direction="ltr" className="absolute inset-0 touch-pan-y" onPointerLeave={() => setHv(null)}
          onPointerMove={(e) => {
            // the whole column under the pointer is the day: no gaps between bars, tiny bars as easy to reach as big ones
            const r = e.currentTarget.getBoundingClientRect(), i = Math.max(0, Math.min(days.length - 1, Math.floor((e.clientX - r.left - padL) / slot)));
            setHv((o) => (o === i ? o : i));
          }}>
          {[mn, 0, mx].filter((v, i, a) => a.indexOf(v) === i).map((t, i) => <g key={i}><line x1={padL} x2={w - padR} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? "color-mix(in srgb,var(--text) 25%,transparent)" : "color-mix(in srgb,var(--text) 9%,transparent)"} strokeDasharray={t === 0 ? undefined : "3 4"} /><text x={padL - 6} y={Y(t) + 3} textAnchor="end" fontSize="10" fill="var(--muted)" className="tnum">{compact(t)}</text></g>)}
          {/* the hovered day's column: a soft band that glides with the pointer */}
          {hv != null && <rect x={0} y={padT} width={slot} height={h - padT - padB} rx={4} fill="color-mix(in srgb,var(--text) 7%,transparent)" style={{ transform: `translate(${padL + hv * slot}px,0)`, transition: "transform 90ms ease-out" }} />}
          {days.map((d, i) => {
            const x = padL + i * slot + (slot - bw) / 2, y0 = Y(0), y1 = Y(d.pnl);
            return <rect key={d.d} x={x} y={Math.min(y0, y1)} width={bw} height={Math.max(1.5, Math.abs(y1 - y0))} rx={Math.min(3, bw / 2)} fill={d.pnl >= 0 ? GREEN : RED} opacity={hv == null || hv === i ? 0.95 : 0.4} style={{ transition: "opacity 120ms ease-out" }} />;
          })}
          <text x={padL} y={h - 4} fontSize="10" fill="var(--muted)">{days[0].d.slice(5)}</text>
          <text x={w - padR} y={h - 4} textAnchor="end" fontSize="10" fill="var(--muted)">{days[days.length - 1].d.slice(5)}</text>
        </svg>
      )}
      {hv != null && days[hv] && (
        <Readout slot="daily" x={padL + hv * slot + slot / 2} w={w}>
          <span className="text-muted">{dayLabel(days[hv].d, c.lang)} · {(() => { const n = days[hv].n; return TR(`${n} trade${n === 1 ? "" : "s"}`, `${n} ${n >= 2 && n <= 10 ? "صفقات" : "صفقة"}`, `${n} trade${n === 1 ? "" : "s"}`)[c.lang]; })()}</span>
          <span className="font-semibold" style={{ color: tone(days[hv].pnl) }}>{money(c, days[hv].pnl, false)}</span>
        </Readout>
      )}
    </div>
  );
}

function TradesW({ c }: { c: Ctx }) {
  const [tab, setTab] = useState<"recent" | "open">("recent");
  const open = c.trades.filter((t) => t.status !== "closed");
  const recent = [...c.closed].sort((a, b) => (b.exitTime || b.entryTime || "").localeCompare(a.exitTime || a.entryTime || ""));
  const rows = (tab === "recent" ? recent : open).slice(0, 30);
  const tabs = [["recent", TR("Recent trades", "آخر الصفقات", "Derniers trades")], ["open", TR("Open positions", "المراكز المفتوحة", "Positions ouvertes")]] as const;
  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex gap-1 border-b border-border">
        {tabs.map(([id, l]) => <button key={id} type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setTab(id)} className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-semibold transition ${tab === id ? "border-primary text-primary" : "border-transparent text-muted hover:text-text"}`}>{l[c.lang]}{id === "open" && open.length ? ` (${open.length})` : ""}</button>)}
      </div>
      {rows.length === 0 ? <Empty lang={c.lang} c={c} /> : (
        <div className="min-h-0 flex-1 overflow-y-auto pe-1" onPointerDown={(e) => e.stopPropagation()}>
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface text-[10px] uppercase tracking-wide text-muted"><tr><th className="py-1.5 text-start font-medium">{TR("Date", "التاريخ", "Date")[c.lang]}</th><th className="text-start font-medium">{TR("Symbol", "الرمز", "Symbole")[c.lang]}</th><th className="text-start font-medium">{TR("Side", "الاتجاه", "Sens")[c.lang]}</th><th className="text-end font-medium">{TR("Net P&L", "صافي", "P&L net")[c.lang]}</th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.key} className="border-t border-border/60 transition hover:bg-primary-tint">
                  <td className="tnum py-1.5 text-muted">{dayKey(t) || "—"}</td>
                  <td className="font-medium">{t.symbol}</td>
                  <td style={{ color: t.side === "long" ? GREEN : RED }}>{t.side === "long" ? TR("Long", "شراء", "Long")[c.lang] : TR("Short", "بيع", "Short")[c.lang]}</td>
                  <td className="tnum text-end font-semibold" style={{ color: t.pnl == null || c.hide ? undefined : tone(t.pnl) }}>{t.pnl == null ? "—" : money(c, t.pnl, true, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CalW({ c }: { c: Ctx }) {
  const days = c.m.days;
  const map = new Map(days.map((d) => [d.d, d]));
  const [month, setMonth] = useState(() => (days.length ? days[days.length - 1].d.slice(0, 7) : new Date().toISOString().slice(0, 7)));
  useEffect(() => { if (days.length && !days.some((d) => d.d.startsWith(month))) setMonth(days[days.length - 1].d.slice(0, 7)); }, [days.length]); // eslint-disable-line
  const settings = useSettings();
  const dayNotes = useDayNotes();
  const [econRaw, setEconRaw] = useState<StoredEconEvent[]>([]);
  const [econMt5Raw, setEconMt5Raw] = useState<StoredEconEvent[]>([]);

  // Neither query is filtered by impact/currency: the cache stores every row for the month (so toggling
  // a filter chip never needs a refetch), and mt5CoverageRange (below) needs every MT5 row regardless of
  // the filter, to correctly tell "MT5 has no data for this day" apart from "MT5 has data but it's
  // filtered out" -- the latter must still suppress the FF fallback. Filtering happens client-side below.
  useEffect(() => {
    const { start: monthStart, end: monthEnd } = econMonthRange(month, settings.dayStart);
    const userId = c.userId;
    let cancelled = false;

    void (async () => {
      let cachedFf: StoredEconEvent[] | undefined, cachedMt5: StoredEconEvent[] | undefined;
      if (userId) {
        const cached = await getCachedEconMonth(userId, month);
        if (cached) {
          cachedFf = cached.ff; cachedMt5 = cached.mt5;
          if (!cancelled) { setEconRaw(cached.ff); setEconMt5Raw(cached.mt5); } // stale-while-revalidate: paint the cached month first
        }
      }

      const [ff, mt5] = await Promise.all([
        supabase.from("econ_events").select("id,time,currency,title,impact").gte("time", monthStart).lte("time", monthEnd)
          .then(({ data }) => data as StoredEconEvent[] | null, () => null),
        supabase.from("econ_events_mt5").select("id,time,currency,title,impact").gte("time", monthStart).lte("time", monthEnd)
          .then(({ data }) => data as StoredEconEvent[] | null, () => null),
      ]);
      if (cancelled) return;

      // A failed source (null) falls back to the cached rows, so a network error never blanks the calendar.
      const merged = mergeEconCacheRows(userId ? { ff: cachedFf ?? [], mt5: cachedMt5 ?? [] } : null, { ff, mt5 });
      if (ff != null) setEconRaw(merged.ff);
      if (mt5 != null) setEconMt5Raw(merged.mt5);
      if (userId && (ff != null || mt5 != null))
        void putCachedEconMonth({ key: econCacheKey(userId, month), userId, month, savedAt: Date.now(), ff: merged.ff, mt5: merged.mt5 });
    })();

    return () => { cancelled = true; };
  }, [month, c.userId, settings.dayStart]);

  const econFiltered = useMemo(
    () => filterEconEventsForDisplay(econRaw, settings.econImpacts, settings.econCurrencies, settings.keyEventsOnly),
    [econRaw, settings.econImpacts, settings.econCurrencies, settings.keyEventsOnly],
  );
  const econMt5Filtered = useMemo(
    () => filterEconEventsForDisplay(econMt5Raw, settings.econImpacts, settings.econCurrencies, settings.keyEventsOnly),
    [econMt5Raw, settings.econImpacts, settings.econCurrencies, settings.keyEventsOnly],
  );
  const econMt5Range = useMemo(() => mt5CoverageRange(econMt5Raw, settings.dayStart), [econMt5Raw, settings.dayStart]);
  const econByDay = useMemo(
    () => mergeEconByDay(econEventsByDay(econMt5Filtered, settings.dayStart), econEventsByDay(econFiltered, settings.dayStart), econMt5Range),
    [econMt5Filtered, econFiltered, econMt5Range, settings.dayStart],
  );

  // Unfiltered by the dot chips above: a trade's news zone depends on its own symbol's currencies and the
  // Analysis > News settings, not on which currencies the user happens to be showing dots for.
  const allEconByDay = useMemo(
    () => mergeEconByDay(econEventsByDay(econMt5Raw, settings.dayStart), econEventsByDay(econRaw, settings.dayStart), econMt5Range),
    [econMt5Raw, econRaw, econMt5Range, settings.dayStart],
  );
  // Closed trades grouped by day, for the flame markers below -- a danger day needs every trade of that
  // day, not just whether one exists.
  const closedByDay = useMemo(() => {
    const m = new Map<string, Trade[]>();
    for (const t of c.closed) {
      const day = dayKey(t);
      if (!day) continue;
      const list = m.get(day);
      if (list) list.push(t); else m.set(day, [t]);
    }
    return m;
  }, [c.closed]);

  // Calendar flame markers: a key-event day (outline) matching the currency filter, upgraded to a danger
  // day (filled flame + glow) when at least one trade that day sits inside that key event's window --
  // always a real key event (NFP/CPI/PPI/FOMC), regardless of the keyEventsOnly display toggle.
  const keyEventMarkers = useMemo(() => {
    const m = new Map<string, { label: string; fullLabel: string; count: number }>();
    for (const [day, { events }] of allEconByDay) {
      const dayEvents = events.filter((e) => settings.econCurrencies.includes(e.currency));
      const label = keyEventDayLabel(dayEvents);
      const fullLabel = keyEventDayFullLabel(dayEvents);
      if (!label || !fullLabel) continue;
      const count = keyEventWindowTradeCount(closedByDay.get(day) ?? [], events, settings.newsWindowMin);
      m.set(day, { label, fullLabel, count });
    }
    return m;
  }, [allEconByDay, closedByDay, settings.econCurrencies, settings.newsWindowMin]);
  const L = stT(c.lang);
  const flameAria = (marker: { fullLabel: string; count: number } | undefined): string | undefined =>
    !marker ? undefined : marker.count > 0 ? L("tradedDuringKey").replace("{k}", marker.fullLabel).replace("{n}", String(marker.count)) : L("keyEventDayLabel").replace("{k}", marker.fullLabel);

  // "Next key event" header line: looks ahead from today, not from whichever month is displayed, so it
  // needs its own small fetch bounded to the next 14 days rather than the grid's per-displayed-month one.
  const [upcomingFf, setUpcomingFf] = useState<StoredEconEvent[]>([]);
  const [upcomingMt5, setUpcomingMt5] = useState<StoredEconEvent[]>([]);
  const [upcomingMt5Times, setUpcomingMt5Times] = useState<{ time: string }[]>([]);
  useEffect(() => {
    const start = new Date().toISOString();
    const end = new Date(Date.now() + 14 * 86_400_000).toISOString();
    let cancelled = false;
    void Promise.all([
      supabase.from("econ_events").select("id,time,currency,title,impact,previous,forecast,actual").gte("time", start).lte("time", end)
        .then(({ data }) => data as StoredEconEvent[] | null, () => null),
      supabase.from("econ_events_mt5").select("id,time,currency,title,impact,previous,forecast,actual").gte("time", start).lte("time", end)
        .then(({ data }) => data as StoredEconEvent[] | null, () => null),
      supabase.from("econ_events_mt5").select("time").gte("time", start).lte("time", end)
        .then(({ data }) => data as { time: string }[] | null, () => null),
    ]).then(([ff, mt5, mt5t]) => {
      if (cancelled) return;
      if (ff) setUpcomingFf(ff);
      if (mt5) setUpcomingMt5(mt5);
      if (mt5t) setUpcomingMt5Times(mt5t);
    });
    return () => { cancelled = true; };
  }, []);
  const upcomingMt5Range = useMemo(() => mt5CoverageRange(upcomingMt5Times), [upcomingMt5Times]);
  const upcomingByDay = useMemo(
    () => mergeEconByDay(econEventsByDay(upcomingMt5), econEventsByDay(upcomingFf), upcomingMt5Range),
    [upcomingMt5, upcomingFf, upcomingMt5Range],
  );
  const upcomingEvents = useMemo(() => [...upcomingByDay.values()].flatMap((v) => v.events), [upcomingByDay]);
  const nextEvent = useMemo(
    () => nextKeyEvent(upcomingEvents, Date.now(), settings.econCurrencies, 14),
    [upcomingEvents, settings.econCurrencies],
  );
  // Bidi-isolate (U+2066/U+2069) the inserted data runs so they stay readable LTR fragments inside an
  // RTL (Arabic) sentence, without forcing the whole translated line's direction.
  const isolate = (s: string) => `⁦${s}⁩`;
  const nextEventLine = (() => {
    if (!nextEvent) return null;
    const d = new Date(nextEvent.time);
    const weekday = new Intl.DateTimeFormat(c.lang, { weekday: "short", timeZone: "UTC" }).format(d);
    const time = new Intl.DateTimeFormat(c.lang === "ar" ? "ar" : c.lang, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(d);
    const diffDays = Math.max(0, Math.round((d.getTime() - Date.now()) / 86_400_000));
    const when = diffDays === 0 ? L("inToday") : diffDays === 1 ? L("inTomorrow") : arCounts(L("inNDays").replace("{n}", String(diffDays)));
    return L("nextKeyEvent").replace("{k}", isolate(nextEvent.kind)).replace("{w}", isolate(`${weekday} ${time}`)).replace("{d}", isolate(when));
  })();

  const [y, mo] = month.split("-").map(Number);
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const sunFirst = settings.weekStart === "sun";
  const dow = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const lead = sunFirst ? dow : (dow + 6) % 7;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const mTotal = days.filter((d) => d.d.startsWith(month)).reduce((s, d) => s + d.pnl, 0);
  const mx = Math.max(1, ...days.filter((d) => d.d.startsWith(month)).map((d) => Math.abs(d.pnl)));
  const step = (n: number) => { const d = new Date(Date.UTC(y, mo - 1 + n, 1)); setMonth(d.toISOString().slice(0, 7)); };
  const title = new Intl.DateTimeFormat(c.lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, mo - 1, 1)));
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(c.lang, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, (sunFirst ? 0 : 1) + i))));

  return (
    <div className="flex h-full flex-col" onPointerDown={(e) => e.stopPropagation()}>
      {/* Nav row */}
      <div className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="previous month" onClick={() => step(-1)} className="icon-btn !h-7 !w-7"><ChevronLeft size={15} className="text-icon rtl:rotate-180" /></button>
          <span className="min-w-[110px] text-center text-sm font-semibold capitalize">{title}</span>
          <button type="button" aria-label="next month" onClick={() => step(1)} className="icon-btn !h-7 !w-7"><ChevronRight size={15} className="text-icon rtl:rotate-180" /></button>
        </div>
        <div className="tnum text-xs text-muted">{TR("Monthly", "الشهر", "Mois")[c.lang]}{colon(c.lang)} <b style={{ color: c.hide ? undefined : tone(mTotal) }}>{money(c, mTotal)}</b></div>
      </div>
      {nextEventLine && (
        <div className="mb-1.5 truncate text-[11px] text-muted">
          <Flame size={11} className="-mt-0.5 me-1 inline" style={{ color: "var(--impact-medium)" }} />
          {nextEventLine}
        </div>
      )}
      <EconFilterChips lang={c.lang} />
      <div className="grid min-h-0 flex-1 gap-1" style={{ gridTemplateColumns: "repeat(7,minmax(0,1fr)) minmax(0,1.15fr)", gridTemplateRows: `auto repeat(${weeks.length},minmax(0,1fr))` }}>
        {wd.map((w) => <div key={w} className="text-center text-[10px] uppercase text-muted">{w}</div>)}
        <div className="text-center text-[10px] uppercase text-muted">{TR("Week", "الأسبوع", "Sem.")[c.lang]}</div>
        {weeks.map((wk, wi) => {
          const tot = wk.reduce((s, k) => s + (k ? map.get(k)?.pnl ?? 0 : 0), 0), has = wk.some((k) => k && map.has(k));
          return [
            ...wk.map((k, i) => {
              const d = k ? map.get(k) : undefined;
              const marker = k ? keyEventMarkers.get(k) : undefined;
              if (d && k) {
                const dayEvs = econByDay.get(k)?.events ?? [];
                const { dots, extra } = selectDots(dayEvs);
                return (
                  <CalendarDayCell
                    key={`${wi}-${i}`}
                    dayData={{ day: k, net: d.pnl }}
                    hideValues={c.hide}
                    variant="compact"
                    lang={c.lang}
                    monthMax={mx}
                    econDots={dots.length ? dots : undefined}
                    econExtra={extra}
                    flameLabel={marker?.label ?? null}
                    flameDanger={(marker?.count ?? 0) > 0}
                    flameAriaLabel={flameAria(marker)}
                    dayBadge={dayBadge(dayNotes[k])}
                    dayBadgeLabel={dayBadgeLabel(dayNotes[k], c.lang)}
                    onSelect={c.onOpenDay ? () => c.onOpenDay!(k, (marker?.count ?? 0) > 0) : undefined}
                  />
                );
              }
              // A key-event day with no trade of its own still gets the outline flame marker (never the
              // danger glow, since that needs an actual trade); every other empty day keeps the plain tile.
              // A day with a mood/note but no trade and no key event gets the same tile so its badge shows.
              if (k && (marker || dayBadge(dayNotes[k]))) {
                const openEmptyDay = c.onOpenDay ? () => c.onOpenDay!(k) : undefined;
                return (
                  <CalendarDayCell
                    key={`${wi}-${i}`}
                    dayData={{ day: k, net: null }}
                    hideValues={c.hide}
                    variant="compact"
                    lang={c.lang}
                    flameLabel={marker?.label ?? null}
                    flameDanger={false}
                    flameAriaLabel={flameAria(marker)}
                    dayBadge={dayBadge(dayNotes[k])}
                    dayBadgeLabel={dayBadgeLabel(dayNotes[k], c.lang)}
                    onSelect={openEmptyDay}
                  />
                );
              }
              const openEmptyDay = k && c.onOpenDay ? () => c.onOpenDay!(k) : undefined;
              return (
                <div
                  key={`${wi}-${i}`}
                  role={openEmptyDay ? "button" : undefined}
                  tabIndex={openEmptyDay ? 0 : undefined}
                  onClick={openEmptyDay}
                  onKeyDown={openEmptyDay ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEmptyDay(); } } : undefined}
                  className={`flex min-h-0 flex-col justify-between overflow-hidden rounded-md p-1 transition hover:ring-1 hover:ring-primary ${openEmptyDay ? "cursor-pointer" : ""}`}
                  style={{ background: k ? "color-mix(in srgb,var(--text) 5%,transparent)" : "transparent" }}
                />
              );
            }),
            <div key={`t${wi}`} dir="ltr" className="grid min-h-0 place-items-center rounded-md border border-border/70 text-[10px] font-semibold tnum" style={{ color: has && !c.hide ? tone(tot) : "var(--muted)" }}>{has ? (c.hide ? "•••" : compact(tot)) : "—"}</div>,
          ];
        })}
      </div>
    </div>
  );
}

const S = (label: L, c: Ctx) => label[c.lang];
export const DEFS: Def[] = [
  {
    id: "net", icon: <DollarSign size={14} />, min: { w: 2, h: 2 }, size: { w: 3, h: 2 }, name: TR("Net P&L", "صافي الربح والخسارة", "P&L net"), info: TR("Total profit or loss of all closed trades in the selected period.", "إجمالي ربح أو خسارة كل الصفقات المغلقة في الفترة المختارة.", "Résultat total des trades clôturés sur la période."),
    render: (c) => <Kpi value={money(c, c.m.net)} color={c.hide ? undefined : tone(c.m.net)} sub={`${c.m.n} ${S(TR("trades", "صفقة", "trades"), c)}`} />
  },
  {
    id: "win", gauge: true, icon: <Percent size={14} />, min: { w: 2, h: 2 }, size: { w: 2, h: 2 }, name: TR("Trade win %", "نسبة ربح الصفقات", "Taux de trades gagnants"), info: TR("Winning trades ÷ closed trades.", "الصفقات الرابحة ÷ الصفقات المغلقة.", "Trades gagnants ÷ trades clôturés."),
    render: (c) => c.m.winRate == null ? <Empty lang={c.lang} c={c} /> : <Kpi value={`${fmt(c.m.winRate, 1)}%`} sub={`${c.m.wins}W · ${c.m.losses}L`} visual={<Donut pct={c.m.winRate} color={GREEN} label="" />} />
  },
  {
    id: "pf", gauge: true, icon: <Scale size={14} />, min: { w: 2, h: 2 }, size: { w: 2, h: 2 }, name: TR("Profit factor", "معامل الربح", "Facteur de profit"), info: TR("Gross profit ÷ gross loss. Above 1 means profitable.", "إجمالي الربح ÷ إجمالي الخسارة. أعلى من 1 يعني رابحًا.", "Gains bruts ÷ pertes brutes. >1 = rentable."),
    render: (c) => c.m.pf == null ? (c.m.wins ? <Kpi value="∞" /> : <Empty lang={c.lang} c={c} />) : <Kpi value={fmt(c.m.pf)} visual={<HalfGauge v={c.m.pf} max={3} color={c.m.pf >= 1 ? GREEN : RED} />} />
  },
  {
    id: "day", gauge: true, icon: <CalendarDays size={14} />, min: { w: 2, h: 2 }, size: { w: 2, h: 2 }, name: TR("Day win %", "نسبة ربح الأيام", "Jours gagnants"), info: TR("Profitable trading days ÷ all trading days.", "أيام التداول الرابحة ÷ كل أيام التداول.", "Jours gagnants ÷ jours de trading."),
    render: (c) => c.m.dayWinRate == null ? <Empty lang={c.lang} c={c} /> : <Kpi value={`${fmt(c.m.dayWinRate, 1)}%`} sub={`${c.m.days.length} ${S(TR("days", "يوم", "jours"), c)}`} visual={<Donut pct={c.m.dayWinRate} color={GREEN} label="" />} />
  },
  {
    id: "avg", icon: <Scale size={14} />, min: { w: 2, h: 2 }, size: { w: 3, h: 2 }, name: TR("Avg win/loss trade", "متوسط الربح/الخسارة", "Gain/perte moyen"),
    info: TR(
      "Two numbers, never mixed up. Total R: the SUM of every closed trade's R-multiple (profit in units of risk), all trades included. Avg: the AVERAGE R per trade rounded to a clean ratio 1:X (on average 1 unit of risk returned X units). Trades with an implausible R (outside -3R to +10R, likely a stop-loss typo) are left out of the average and listed under the (i). Needs 10 trades with a stop-loss. The bar underneath is average win vs average loss in money.",
      "رقمان لا يختلطان. إجمالي R: مجموع مضاعفات R لكل الصفقات المغلقة (الربح بوحدات المخاطرة) مع كل الصفقات. المتوسط: متوسط R للصفقة مقرّباً لنسبة واضحة 1:X (كل وحدة مخاطرة أعادت في المتوسط X وحدة). الصفقات ذات R غير معقول (خارج -3R إلى +10R، غالباً خطأ في وقف الخسارة) تُستبعد من المتوسط وتظهر تحت علامة (i). يلزم 10 صفقات بوقف خسارة. الشريط أسفلهما هو متوسط الربح مقابل متوسط الخسارة بالمال.",
      "Deux chiffres, jamais confondus. R total : la SOMME des multiples R de tous les trades clôturés (gain en unités de risque). Moy. : le R MOYEN par trade arrondi à un ratio net 1:X (en moyenne X unités gagnées pour 1 unité risquée). Les trades au R invraisemblable (hors de -3R à +10R, probable faute de stop-loss) sont exclus de la moyenne et listés sous le (i). Il faut 10 trades avec stop-loss. La barre dessous compare gain moyen et perte moyenne en argent.",
    ),
    render: (c) => {
      if (!c.m.wins && !c.m.losses) return <Empty lang={c.lang} c={c} />;
      const t = c.m.avgWin + c.m.avgLoss || 1;
      const r = rStats(c.closed);
      const col = (tone: "pos" | "neg" | "zero") => (tone === "pos" ? GREEN : tone === "neg" ? RED : undefined);
      const hasR = r.validN > 0;
      const avgText = avgRText(r.avg, c.lang);
      const totalTip = S(TR("Total R: the sum of all R-multiples (every trade)", "إجمالي R: مجموع كل مضاعفات R (كل الصفقات)", "R total : somme de tous les multiples R (tous les trades)"), c);
      const avgTip = S(TR("Avg: average R per trade, rounded to a clean 1:X ratio (outlier trades excluded)", "المتوسط: متوسط R للصفقة مقرّباً لنسبة 1:X (مع استبعاد الصفقات الشاذة)", "Moy. : R moyen par trade arrondi à un ratio 1:X (trades aberrants exclus)"), c);
      return (
        <div className="flex h-full flex-col justify-center gap-1.5">
          <div className="grid grid-cols-2 gap-2">
            <div title={totalTip} aria-label={`${S(TR("Total R", "إجمالي R", "R total"), c)}: ${hasR ? r.totalText : "—"}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">{S(TR("Total R", "إجمالي R", "R total"), c)}</div>
              <div dir="ltr" className="tnum font-heading font-bold" style={{ fontSize: "clamp(1rem,min(18cqh,9cqw),2rem)", lineHeight: 1.1, color: hasR ? col(rTone(r.total, 2)) : undefined }}>{hasR ? r.totalText : "—"}</div>
            </div>
            <div title={avgTip} aria-label={`${S(TR("Avg", "المتوسط", "Moy."), c)}: ${avgText}`}>
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                {S(TR("Avg", "المتوسط", "Moy."), c)}
                <RAvgInfo stats={r} lang={c.lang} onOpenDay={c.onOpenDay ? (d) => c.onOpenDay!(d) : undefined} />
              </div>
              <div dir="ltr" className="tnum font-heading font-bold" style={{ fontSize: r.enough ? "clamp(1rem,min(18cqh,9cqw),2rem)" : "clamp(.7rem,min(9cqh,5cqw),.95rem)", lineHeight: 1.1, color: r.enough ? col(ratioTone(r.avg)) : undefined }}>{avgText}</div>
            </div>
          </div>
          {!hasR && <div className="text-[10px] text-muted">{S(TR("Add a stop-loss to your trades to see R.", "أضف وقف خسارة لصفقاتك لعرض R.", "Ajoutez un stop-loss à vos trades pour voir le R."), c)}</div>}
          <div className="flex h-2 overflow-hidden rounded-full bg-border"><div style={{ width: `${(c.m.avgWin / t) * 100}%`, background: GREEN }} /><div style={{ width: `${(c.m.avgLoss / t) * 100}%`, background: RED }} /></div>
          <div className="tnum flex justify-between text-[11px]"><span style={{ color: GREEN }}>{money(c, c.m.avgWin)}</span><span style={{ color: RED }}>{money(c, -c.m.avgLoss, false)}</span></div>
        </div>
      );
    }
  },
  { id: "score", icon: <Target size={14} />, min: { w: 3, h: 3 }, size: { w: 3, h: 4 }, name: TR("Mizan score", "درجة ميزان", "Score Mizan"), info: TR("0–100 from six metrics: win %, profit factor, avg win/loss, recovery factor, max drawdown and weekly consistency. Needs 5+ closed trades.", "من 0 إلى 100 من ستة مقاييس: نسبة الربح، معامل الربح، ربح/خسارة، عامل التعافي، أقصى سحب، واتساق الأسابيع. يلزم 5 صفقات مغلقة على الأقل.", "0–100 selon six mesures. Au moins 5 trades clôturés."), render: (c) => <ScoreW c={c} /> },
  { id: "cum", icon: <LineChart size={14} />, min: { w: 3, h: 3 }, size: { w: 5, h: 4 }, name: TR("Daily net cumulative P&L", "الربح التراكمي اليومي", "P&L cumulé quotidien"), info: TR("Running total of your daily net P&L.", "المجموع التراكمي لصافي ربحك اليومي.", "Cumul de votre P&L net quotidien."), render: (c) => <CumW c={c} /> },
  { id: "daily", icon: <BarChart3 size={14} />, min: { w: 3, h: 3 }, size: { w: 4, h: 4 }, name: TR("Net daily P&L", "صافي الربح اليومي", "P&L net quotidien"), info: TR("Net result of each trading day (last 60 days).", "نتيجة كل يوم تداول (آخر 60 يومًا).", "Résultat net par jour (60 derniers jours)."), render: (c) => <DailyW c={c} /> },
  { id: "trades", icon: <ListOrdered size={14} />, min: { w: 4, h: 3 }, size: { w: 7, h: 5 }, name: TR("Trades", "الصفقات", "Trades"), info: TR("Your latest closed trades and open positions.", "آخر صفقاتك المغلقة ومراكزك المفتوحة.", "Derniers trades clôturés et positions ouvertes."), render: (c) => <TradesW c={c} /> },
  { id: "cal", icon: <CalendarRange size={14} />, min: { w: 4, h: 4 }, size: { w: 5, h: 5 }, name: TR("P&L calendar", "تقويم الأرباح", "Calendrier P&L"), info: TR("Daily net P&L with weekly totals.", "صافي الربح اليومي مع مجاميع الأسابيع.", "P&L quotidien et totaux hebdomadaires."), render: (c) => <CalW c={c} /> },
  { id: "count", icon: <Hash size={14} />, min: { w: 2, h: 2 }, size: { w: 2, h: 2 }, name: TR("Trades", "عدد الصفقات", "Trades"), info: TR("Total trades in the selected period.", "إجمالي الصفقات في الفترة المختارة.", "Total des trades sur la période."), render: (c) => <Kpi value={String(c.trades.length)} sub={`${c.trades.length - c.closed.length} ${S(TR("open", "مفتوحة", "ouverts"), c)}`} /> },
  {
    id: "best", icon: <Trophy size={14} />, min: { w: 2, h: 2 }, size: { w: 3, h: 2 }, name: TR("Best & worst trade", "أفضل وأسوأ صفقة", "Meilleur & pire trade"), info: TR("Your biggest win and biggest loss.", "أكبر ربح وأكبر خسارة.", "Plus gros gain et plus grosse perte."),
    render: (c) => { if (!c.closed.length) return <Empty lang={c.lang} c={c} />; const p = c.closed.map((t) => t.pnl as number); return <div className="flex h-full flex-col justify-center gap-1"><div className="tnum font-heading font-bold" style={{ color: GREEN, fontSize: "clamp(.85rem,min(34cqh,11cqw),2.4rem)", lineHeight: 1.12 }}>{money(c, Math.max(...p))}</div><div className="tnum font-heading font-bold" style={{ color: RED, fontSize: "clamp(.85rem,min(34cqh,11cqw),2.4rem)", lineHeight: 1.12 }}>{money(c, Math.min(...p))}</div></div>; }
  },
  {
    id: "dir", icon: <Layers size={14} />, min: { w: 2, h: 2 }, size: { w: 3, h: 2 }, name: TR("Long vs short", "شراء مقابل بيع", "Long vs short"), info: TR("Direction split of your trades.", "توزيع اتجاه صفقاتك.", "Répartition des directions."),
    render: (c) => { const a = computeActivity(c.trades); if (!a) return <Empty lang={c.lang} c={c} />; return <div className="flex h-full flex-col justify-center gap-2"><div className="flex h-3 overflow-hidden rounded-full bg-border"><div style={{ width: `${(a.long / a.trades) * 100}%`, background: GREEN }} /><div style={{ width: `${(a.short / a.trades) * 100}%`, background: RED }} /></div><div className="tnum flex justify-between text-sm"><span style={{ color: GREEN }}>{a.long}</span><span style={{ color: RED }}>{a.short}</span></div></div>; }
  },
  { id: "freq", icon: <Repeat size={14} />, min: { w: 2, h: 2 }, size: { w: 2, h: 2 }, name: TR("Trades per day", "الصفقات في اليوم", "Trades par jour"), info: TR("Average trades per trading day.", "متوسط الصفقات في يوم التداول.", "Moyenne par jour de trading."), render: (c) => { const a = computeActivity(c.trades); return a ? <Kpi value={fmt(a.perDay)} sub={`${a.tradingDays} ${S(TR("days", "يوم", "jours"), c)}`} /> : <Empty lang={c.lang} c={c} />; } },
  { id: "sym", icon: <PieChart size={14} />, min: { w: 3, h: 4 }, size: { w: 4, h: 5 }, name: symL("title"), info: symL("info"), render: (c) => <SymbolsWidget c={c} /> },
  { id: "year", icon: <Grid3x3 size={14} />, min: { w: 6, h: 3 }, size: { w: 12, h: 4 }, name: symL("yTitle"), info: symL("yInfo"), render: (c) => <YearlyWidget c={c} /> },
  { id: "streak", icon: <Flame size={14} />, min: { w: 3, h: 2 }, size: { w: 4, h: 2 }, name: symL("sTitle"), info: symL("sInfo"), render: (c) => <StreakWidget c={c} /> },
];
export const DEFAULT_IDS = ["net", "win", "pf", "day", "avg", "score", "cum", "daily", "trades", "cal", "sym", "year", "streak"];
export { Info };
