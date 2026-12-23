import { useState } from "react";
import { motion } from "motion/react";
import { LayoutDashboard, PenLine, SquarePlus, LineChart, ClipboardList, ArrowUpDown, Target, Trophy, PanelLeftClose, PanelLeftOpen, Flag, Gamepad2, Crown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import GlassIcon from "./GlassIcon";
import { useIconGlass } from "../useIconGlass";
import { CandleIcon, MathFunctionIcon } from "./Mascot";
import type { Key } from "../i18n";
import type { Lang } from "../types";

const GOLD = "#e6b84a";
const COLOR: Record<string, string> = {
  dashboard: "#3b82f6", journal: "#22c55e", charts: "#06b6d4", calculators: GOLD, reports: "#94a3b8",
  accounts: "#14b8a6", import: "#f97316",
  advisor: "#d946ef", challenges: "#ef4444", strategies: "#ec4899", achievements: "#f59e0b", leaderboard: "#e6b84a",
  gloria: "#8b5cf6",
};

const groups = [
  {
    id: "g1", label: { en: "Overview", ar: "نظرة عامة", fr: "Aperçu" }, items: [
      { id: "dashboard", icon: LayoutDashboard }, { id: "journal", icon: PenLine }, { id: "charts", icon: LineChart }, { id: "calculators", icon: MathFunctionIcon }, { id: "reports", icon: ClipboardList },
    ]
  },
  {
    id: "g2", label: { en: "Manage", ar: "الإدارة", fr: "Gestion" }, items: [
      { id: "accounts", icon: SquarePlus }, { id: "import", icon: ArrowUpDown },
    ]
  },
  {
    id: "g3", label: { en: "Growth", ar: "التطور", fr: "Progression" }, items: [
      { id: "advisor", icon: CandleIcon }, { id: "challenges", icon: Flag }, { id: "strategies", icon: Target }, { id: "achievements", icon: Trophy }, { id: "leaderboard", icon: Crown }, { id: "gloria", icon: Gamepad2 },
    ]
  },
] as const;

export type View = (typeof groups)[number]["items"][number]["id"];

interface Props {
  t: (k: Key) => string;
  view: string;
  onView: (v: View) => void;
  lang?: Lang;
}

export default function Sidebar({ t, view, onView, lang = "en" }: Props) {
  const [open, setOpen] = useState(() => { try { const v = localStorage.getItem("mizan-sidebar"); return v == null ? window.innerWidth >= 1000 : v !== "0"; } catch { return true; } });
  // collapsed rail: the hovered item's name, shown at once beside it (the native title tooltip is slow)
  const [tip, setTip] = useState<{ label: string; y: number; x: number; rtl: boolean } | null>(null);
  const showTip = (el: HTMLElement, label: string) => {
    if (open) return;
    const r = el.getBoundingClientRect(), rtl = getComputedStyle(el).direction === "rtl";
    setTip({ label, y: r.top + r.height / 2, x: rtl ? window.innerWidth - r.left + 10 : r.right + 10, rtl });
  };
  const { glass, fill } = useIconGlass();
  const flip = () => setOpen((o) => { try { localStorage.setItem("mizan-sidebar", o ? "0" : "1"); } catch { } return !o; });

  return (
    <nav
      aria-label={t("mainNav")}
      className={`sticky top-3 m-3 flex max-h-[calc(100dvh-8rem)] shrink-0 flex-col self-start overflow-y-auto overflow-x-hidden rounded-2xl border [scrollbar-width:thin] border-border bg-surface p-2 transition-[width] duration-300 ${open ? "w-[208px]" : "w-[60px]"}`}
    >
      {groups.map((g, gi) => (
        <div key={g.id} className={gi ? "mt-3" : ""}>
          {open ? <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">{g.label[lang]}</div> : gi > 0 && <hr className="mx-2 mb-2 border-border" />}
          <div className="flex flex-col gap-0.5">
            {g.items.map(({ id, icon: Icon }) => {
              const on = view === id;
              return (
                <button
                  key={id} type="button" data-id={id} aria-label={t(id)} aria-current={on ? "page" : undefined} onClick={() => onView(id)}
                  onMouseEnter={(ev) => showTip(ev.currentTarget, t(id))} onMouseLeave={() => setTip(null)} onFocus={(ev) => showTip(ev.currentTarget, t(id))} onBlur={() => setTip(null)}
                  className={`group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${open ? "" : "justify-center px-0"} ${on ? "text-on-primary shadow-sm" : "text-text hover:bg-primary-tint"}`}
                >
                  {on && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      className="absolute inset-0 rounded-xl bg-primary"
                      style={{ boxShadow: "0 0 18px 1px color-mix(in srgb, var(--primary) 55%, transparent)" }}
                      transition={{ type: "spring", stiffness: 180, damping: 28, mass: 1.1 }}
                    />
                  )}
                  {glass ? (
                    <GlassIcon icon={Icon as LucideIcon} size={30} color={COLOR[id]} fill={fill} className="relative z-10 transition-transform group-hover:scale-110" style={on ? { borderColor: "rgba(255, 255, 255, 0.7)" } : undefined} />
                  ) : (
                    <span className={`relative z-10 inline-flex shrink-0 items-center justify-center rounded-xl p-1${!on ? " mz-icon-tile" : ""}`}>
                      <Icon size={19} strokeWidth={1.9} className={`transition-transform group-hover:scale-110 ${on ? "" : "text-icon"}`} />
                    </span>
                  )}
                  {open && <span className="relative z-10 truncate">{t(id)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <button type="button" onClick={flip} aria-label={open ? "collapse" : "expand"} className={`mt-3 flex items-center gap-3 rounded-xl border-t border-border px-3 pt-3 text-xs text-muted transition hover:text-text ${open ? "" : "justify-center px-0"}`}>
        {glass
          ? <GlassIcon icon={open ? PanelLeftClose : PanelLeftOpen} size={26} color="#64748b" fill={fill} className="rtl:-scale-x-100" />
          : open ? <PanelLeftClose size={16} className="rtl:rotate-180" /> : <PanelLeftOpen size={16} className="rtl:rotate-180" />}
        {open && <span>{lang === "ar" ? "طيّ القائمة" : lang === "fr" ? "Réduire" : "Collapse"}</span>}
      </button>
      {tip && !open && (
        <span role="tooltip" className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold shadow-lg"
          style={{ top: tip.y, ...(tip.rtl ? { right: tip.x } : { left: tip.x }) }}>{tip.label}</span>
      )}
    </nav>
  );
}
