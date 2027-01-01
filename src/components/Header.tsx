import type { LucideIcon } from "lucide-react";
import StyledIcon from "./StyledIcon";
import GlassIcon from "./GlassIcon";
import { useIconGlass } from "../useIconGlass";
import { Globe, Bell, Maximize2, Minimize2, Palette, User, Settings, CalendarDays, Tv, Check } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useHighImpactToday, useHotNews, useNewsCount } from "../useTopBadges";
import Brand from "./Brand";
import TradeModeBadge from "./TradeModeBadge";
import Dropdown from "./Dropdown";
import { useDashAccount } from "../useDashAccount";
import { sharedTradeMode } from "../lib/tradeMode";
import Sessions from "./Sessions";
import NotificationsPanel from "./NotificationsPanel";
import type { Interests } from "../useInterests";
import { languages, themeNames, type Key } from "../i18n";
import { useActiveTheme, useSettings } from "../useSettings";
import type { Account, Lang, Theme } from "../types";

interface Props {
  lang: Lang;
  t: (k: Key) => string;
  theme: Theme;
  name: string;
  accounts: Account[]; // for the type badge of the account the dashboard is on

  avatar: string | null;
  onLang: (l: Lang) => void;
  onTheme: (t: string) => void;
  onProfile: () => void;
  onSettings: () => void;
  onNews: () => void;
  onCalendar: () => void;
  onDashboard: () => void;
  onCharts?: () => void;
  interests: Interests;
  /** A page that wants the top bar's centre for itself (the leaderboard): shown instead of calendar, sessions, news. */
  title?: ReactNode;
}

const GOLD = "#e6b84a", GREY = "#94a3b8";
const ic = { size: 18, strokeWidth: 1.9, className: "text-icon" };
// A header icon: plain as before, or (icon style "glass") a coloured tile. `plain` is the plain size/stroke/class.
const G = (icon: LucideIcon, color: string, size = 30, plain: { size: number; strokeWidth?: number; className?: string } = ic) =>
  <StyledIcon icon={icon} size={size} color={color} plain={plain} className="transition hover:brightness-110" />;


/** The top bar: the brand and who is signed in, the market sessions in the middle, the account menu at the end. The
 *  account tools (AccountTools) sit beside the avatar; theme and full screen (ViewTools) on the dashboard. */
/** Calendar / News beside the sessions: a distinct icon and colour each, the name, and a red count. */
function TopLink({ icon: Icon, color, label, count, countTitle, onClick, badgeStart = false, pulse }: { icon: LucideIcon; color: string; label: string; count: number; countTitle: string; onClick?: () => void; /** the count on the start corner (the outer side for Calendar) */ badgeStart?: boolean; /** a pulsing dot (news of the last hour): its colour */ pulse?: string }) {
  return (
    <button type="button" onClick={onClick} title={count ? countTitle : label} aria-label={count ? `${label} (${countTitle})` : label}
      className="relative flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold transition hover:bg-primary-tint">
      <Icon size={18} strokeWidth={2} style={{ color }} />
      <span className="hidden lg:inline">{label}</span>
      {pulse && (
        <span aria-hidden className="absolute -bottom-1 -start-1 flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: pulse }} />
          <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-bg" style={{ background: pulse }} />
        </span>
      )}
      {count > 0 && (
        <span className={`tnum absolute ${badgeStart ? "-start-1.5" : "-end-1.5"} -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--loss)] px-1 text-[10px] font-bold text-white shadow`}>{count > 9 ? "9+" : count}</span>
      )}
    </button>
  );
}

export default function Header({ lang, t, name, accounts, avatar, onProfile, onNews, onCalendar, onLang, onCharts, interests, onSettings, title }: Props) {
  const highToday = useHighImpactToday();
  const fresh = useNewsCount();
  const hot = useHotNews();
  // The badge of the account the dashboard is filtered on; "all" shows one only when every account shares the same mode.
  const dashAcc = useDashAccount();
  const current = accounts.find((a) => a.id === dashAcc);
  const tradeMode = current ? current.tradeMode : sharedTradeMode(accounts);

  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 border-b border-border px-3 py-2">
      {/* left: the brand and who is signed in */}
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="shrink-0"><Brand lang={lang} /></div>
          <TradeModeBadge mode={tradeMode} lang={lang} showMessage />
        </div>
        <div className="hidden shrink-0 flex-col border-s border-border ps-3 leading-tight 2xl:flex">
          <span className="text-[11px] text-muted">{t("greeting")}</span>
          <span className="max-w-[200px] truncate font-heading text-sm font-bold">{name}</span>
        </div>
      </div>

      {/* centre: the economic calendar, the market sessions, the news */}
      {title ? <div className="flex items-center justify-self-center">{title}</div> : <div className="flex items-center gap-2 justify-self-center">
        <TopLink icon={CalendarDays} color="#22d3ee" label={t("calendar")} count={highToday} onClick={onCalendar} badgeStart
          countTitle={{ en: `${highToday} high-impact events today`, ar: `${highToday} أخبار قوية اليوم`, fr: `${highToday} annonces à fort impact aujourd'hui` }[lang]} />
        <Sessions t={t} />
        <TopLink icon={Tv} color="#e879f9" label={t("news")} count={fresh} onClick={onNews} pulse={hot === "high" ? "var(--impact-high)" : hot === "medium" ? "#f59e0b" : undefined}
          countTitle={{ en: `${fresh} new headlines`, ar: `${fresh} عناوين جديدة`, fr: `${fresh} nouveaux titres` }[lang]} />
      </div>}

      {/* right: language, notifications, settings, then the account */}
      <div className="flex items-center justify-end gap-2">
        <AccountTools lang={lang} t={t} onLang={onLang} onNews={onNews} onCalendar={onCalendar} onCharts={onCharts} interests={interests} onSettings={onSettings} />
        {/* the account: straight to the profile */}
        <button type="button" aria-label={t("profile")} title={t("profile")} onClick={onProfile}
          className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-primary bg-surface" style={{ boxShadow: "0 0 10px 0 color-mix(in srgb, var(--primary) 40%, transparent)" }}>
          {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <User {...ic} />}
        </button>
      </div>
    </header>
  );
}

/** The account tools beside the avatar: language, notifications and settings. */
export function AccountTools({ lang, t, onLang, onNews, onCalendar, onCharts, interests, onSettings }: Pick<Props, "lang" | "t" | "onLang" | "onNews" | "onCalendar" | "onCharts" | "interests" | "onSettings">) {
  const { glass, fill } = useIconGlass();
  const ng = glass ? " mz-no-glass" : "";
  return (
    <div className="flex items-center gap-1">
        <Dropdown label={t("language")} bare={glass} trigger={G(Globe, "#3b82f6")}>
          {(close) =>
            languages.map((l) => (
              <button key={l.code} role="menuitemradio" aria-checked={lang === l.code} onClick={() => { onLang(l.code); close(); }} className="menu-item">
                <span className="flex-1 text-start">{l.label}</span>
                {lang === l.code && <Check size={16} className="text-icon" />}
              </button>
            ))
          }
        </Dropdown>

        <Dropdown
          bare={glass}
          label={t("notifications")}
          panelClass="w-[min(92vw,380px)]"
          trigger={
            <span className={`relative flex items-center justify-center ${interests.unread > 0 ? "bell-ringing" : ""}`}>
              {glass ? <GlassIcon icon={Bell} size={30} color="#f97316" fill={fill} className="bell-ico" /> : <Bell {...ic} className="bell-ico text-icon" />}
              {interests.unread > 0 && (
                <span className="absolute -end-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-loss px-1 text-[10px] font-bold text-white">{interests.unread > 9 ? "9+" : interests.unread}</span>
              )}
            </span>
          }
        >
          {(close) => <NotificationsPanel t={t} lang={lang} interests={interests} onNews={onNews} onCalendar={onCalendar} onCharts={onCharts} close={close} />}
        </Dropdown>

        <button type="button" aria-label={t("settings")} title={t("settings")} onClick={onSettings} className={`icon-btn${ng}`}>
          {G(Settings, GREY)}
        </button>
    </div>
  );
}

/** The view tools on the dashboard, beside the privacy eye and Customize: theme and full screen. */
export function ViewTools({ lang, t, onTheme }: Pick<Props, "lang" | "t" | "onTheme">) {
  const appSettings = useSettings();
  const activeId = useActiveTheme() || document.documentElement.dataset.theme || "dark"; // before any choice, the theme on screen is the chosen one
  const customs = appSettings.customThemes ?? [];
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => { });
  };
  return (
    <>
    <Dropdown label={t("theme")} bare panelClass="min-w-[190px]" trigger={<span className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-border bg-surface transition hover:bg-primary-tint"><Palette size={16} className="text-icon" /></span>}>
      {(close) => (
        <>
          <p className="px-2 pb-1 pt-1 text-xs font-semibold text-muted">{t("theme")}</p>
          {(Object.keys(themeNames) as Theme[]).map((th) => (
            <button key={th} role="menuitemradio" aria-checked={activeId === th} onClick={() => { onTheme(th); close(); }} className="menu-item">
              <Palette size={16} className="text-icon" />
              <span className="flex-1 text-start">{themeNames[th][lang]}</span>
              {activeId === th && <Check size={16} className="text-icon" />}
            </button>
          ))}
          {customs.length > 0 && (
            <>
              <div className="my-1 h-px bg-border" aria-hidden />
              <button role="menuitemradio" aria-checked={activeId === customs[0].id} onClick={() => { onTheme(customs[0].id); close(); }} className="menu-item">
                <Palette size={16} className="text-icon" />
                <span className="flex-1 text-start">{customs[0].name}</span>
                {activeId === customs[0].id && <Check size={16} className="text-icon" />}
              </button>
            </>
          )}
        </>
      )}
    </Dropdown>

      <button type="button" aria-pressed={full} aria-label={t("fullscreen")} title={t("fullscreen")} onClick={toggleFull} className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-border bg-surface transition hover:bg-primary-tint">
        {full ? <Minimize2 size={16} className="text-icon" /> : <Maximize2 size={16} className="text-icon" />}
      </button>
    </>
  );
}
