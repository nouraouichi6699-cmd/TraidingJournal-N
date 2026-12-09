import { useState } from "react";

const CUR: Record<string, string> = {
  USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz",
  CNH: "cn", CNY: "cn", SEK: "se", NOK: "no", DKK: "dk", MXN: "mx", ZAR: "za", TRY: "tr",
  SGD: "sg", HKD: "hk", PLN: "pl", CZK: "cz", HUF: "hu", ILS: "il", INR: "in",
};
const CRYPTO = ["BTC", "ETH", "SOL", "XRP", "BNB", "ADA", "DOGE", "LTC", "DOT", "AVAX", "LINK", "TRX", "MATIC", "XBT"];
const INDEX: [RegExp, string][] = [
  [/US30|DJI|DOW|NAS|NDX|US100|SPX|US500|SP500/, "us"], [/GER|DE40|DAX/, "de"],
  [/UK100|FTSE/, "gb"], [/JP225|NIK/, "jp"],
];

const Flag = ({ code }: { code: string }) => (
  <img src={`https://flagcdn.com/w40/${code}.png`} alt={code} width={20} height={14} loading="lazy"
    className="h-3.5 w-5 rounded-[2px] object-cover ring-1 ring-black/20" />
);

function GoldBar() {
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden>
      <path d="M5 2h12l4 12H1z" fill="#f5b83d" stroke="#b07a10" strokeWidth="1" strokeLinejoin="round" />
      <path d="M6.5 4h9l2.2 6H4.3z" fill="#ffd36b" />
    </svg>
  );
}

function OilBarrel() {
  return (
    <svg width="18" height="22" viewBox="0 0 18 22" aria-hidden>
      <rect x="2" y="1" width="14" height="20" rx="3" fill="#2b2b2b" stroke="#6b7280" strokeWidth="1" />
      <rect x="2" y="5" width="14" height="1.6" fill="#6b7280" />
      <rect x="2" y="15.4" width="14" height="1.6" fill="#6b7280" />
      <path d="M9 7.6c2 2.6 3 4 3 5.4a3 3 0 0 1-6 0c0-1.4 1-2.8 3-5.4z" fill="#f5b83d" />
    </svg>
  );
}

function CryptoIcon({ sym }: { sym: string }) {
  const [bad, setBad] = useState(false);
  const s = sym === "XBT" ? "btc" : sym.toLowerCase();
  if (bad)
    return <span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-[9px] font-bold text-on-primary">{sym[0]}</span>;
  return (
    <img src={`https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/32/color/${s}.png`} alt={sym}
      width={20} height={20} loading="lazy" onError={() => setBad(true)} className="h-5 w-5" />
  );
}

/** Small visual in front of a symbol: currency flags, gold bar + US flag, crypto logo, index country flag. */
export default function SymbolIcon({ symbol }: { symbol: string }) {
  const s = symbol.replace(/^[^:]+:/, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  let inner: React.ReactNode = null;
  if (/^(XAU|GOLD)/.test(s)) inner = <><GoldBar /><Flag code="us" /></>;
  else if (/^(XAG|SILVER)/.test(s)) inner = <><span className="h-3 w-4 rounded-sm bg-gradient-to-b from-[#e5e7eb] to-[#9ca3af]" /><Flag code="us" /></>;
  else if (/^(USOIL|UKOIL|WTI|BRENT|XTI|XBR|OIL|USO|UKO)/.test(s) || /OIL|WTI|BRENT/.test(s)) inner = <OilBarrel />;
  else {
    const c = CRYPTO.find((k) => s.startsWith(k));
    if (c) inner = <CryptoIcon sym={c} />;
    else if (s.length >= 6 && CUR[s.slice(0, 3)] && CUR[s.slice(3, 6)])
      inner = (
        <span className="relative inline-flex h-4 w-8 items-center">
          <span className="absolute start-0 top-0.5"><Flag code={CUR[s.slice(0, 3)]} /></span>
          <span className="absolute end-0 bottom-0 rounded-[2px] ring-1 ring-surface"><Flag code={CUR[s.slice(3, 6)]} /></span>
        </span>
      );
    else {
      const idx = INDEX.find(([r]) => r.test(s));
      if (idx) inner = <Flag code={idx[1]} />;
    }
  }
  if (!inner) return null;
  return <span className="inline-flex items-center gap-1" dir="ltr">{inner}</span>;
}

const disc = "block overflow-hidden rounded-full ring-1 ring-black/25";
/** Indices as coloured discs with their number, the way trading platforms show them (a flag would read as a currency). */
const INDEX_DOT: [RegExp, string, string, string][] = [
  [/^(NAS|NDX|US100|USTEC|NQ)/, "100", "#1e88e5", "#fff"],
  [/^(US30|DJI|DJ30|DOW|YM|WS30)/, "30", "#0d47a1", "#fff"],
  [/^(SPX|US500|SP500|ES)/, "500", "#c62828", "#fff"],
  [/^(GER|DE40|DE30|DAX)/, "40", "#1f1f1f", "#f5c542"],
  [/^(UK100|FTSE)/, "100", "#5e2b97", "#fff"],
  [/^(JP225|JPN225|NIK)/, "225", "#b71c1c", "#fff"],
  [/^(FRA40|CAC)/, "40", "#1a3d8f", "#fff"],
  [/^(AUS200|ASX)/, "200", "#00695c", "#fff"],
];
function FlagDisc({ code, size }: { code: string; size: number }) {
  const [bad, setBad] = useState(false); // offline or blocked: the country code instead of a broken image
  if (bad) return <span className={`${disc} grid place-items-center bg-[color-mix(in_srgb,var(--text)_12%,transparent)] font-bold uppercase text-muted`} style={{ width: size, height: size, fontSize: size * 0.36 }}>{code}</span>;
  return <img src={`https://flagcdn.com/w80/${code}.png`} alt="" width={size} height={size} loading="lazy" onError={() => setBad(true)}
    className={`${disc} object-cover`} style={{ width: size, height: size }} />;
}

/** Half of a flag for a split coin: the flag fills the whole coin's height, and the side shown is its centre. */
function FlagHalf({ code, size, side }: { code: string; size: number; side: "left" | "right" }) {
  const [bad, setBad] = useState(false);
  if (bad) return <span className="grid h-full w-full place-items-center bg-[color-mix(in_srgb,var(--text)_12%,transparent)] font-bold uppercase text-muted" style={{ fontSize: size * 0.28 }}>{code}</span>;
  return <img src={`https://flagcdn.com/w80/${code}.png`} alt="" loading="lazy" onError={() => setBad(true)}
    className="h-full max-w-none object-cover" style={{ width: size, marginLeft: side === "left" ? -size * 0.25 : -size * 0.25 }} />;
}

/** A round symbol badge in the TradingView manner: two overlapping flags for a currency pair, a gold or silver
 *  coin, a crypto logo, an index's country flag; otherwise the symbol's first letters. The full symbol shows on
 *  hover. */
export function SymbolDot({ symbol, size = 24 }: { symbol: string; size?: number }) {
  const s = symbol.replace(/^[^:]+:/, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  let inner: React.ReactNode;
  const index = INDEX_DOT.find(([r]) => r.test(s));
  if (index) {
    const [, label, bg, fg] = index;
    inner = (
      <span className={`${disc} grid place-items-center`} style={{ width: size, height: size, background: bg }}>
        <span style={{ fontSize: size * (label.length > 2 ? 0.3 : 0.4), fontWeight: 800, color: fg, letterSpacing: "-0.02em" }}>{label}</span>
      </span>
    );
  } else if (/OIL|WTI|BRENT|^XTI|^XBR|^USO|^UKO/.test(s)) {
    inner = (
      <span className={`${disc} grid place-items-center bg-[#151515]`} style={{ width: size, height: size }}>
        <svg width={size * 0.5} height={size * 0.6} viewBox="0 0 10 12" aria-hidden><path d="M5 0.5C7.6 4 9 6 9 7.9A4 4 0 0 1 1 7.9C1 6 2.4 4 5 0.5z" fill="#f5b83d" /></svg>
      </span>
    );
  } else if (/^(XAU|GOLD)/.test(s) || /^(XAG|SILVER)/.test(s)) {
    const gold = /^(XAU|GOLD)/.test(s);
    inner = (
      <span className={`${disc} grid place-items-center`} style={{ width: size, height: size, background: gold ? "radial-gradient(circle at 35% 30%, #ffe9a8, #f5b83d 55%, #a86f0c)" : "radial-gradient(circle at 35% 30%, #ffffff, #cfd4dc 55%, #7b8492)" }}>
        <span style={{ fontSize: size * 0.34, fontWeight: 800, color: gold ? "#6b4507" : "#3f4652" }}>{gold ? "Au" : "Ag"}</span>
      </span>
    );
  } else {
    const c = CRYPTO.find((k) => s.startsWith(k));
    if (c) inner = <span className={`${disc} grid place-items-center bg-white`} style={{ width: size, height: size }}><CryptoIcon sym={c} /></span>;
    else if (s.length >= 6 && CUR[s.slice(0, 3)] && CUR[s.slice(3, 6)])
      // one coin split down the middle: the base currency's flag on the left half, the quote's on the right
      inner = (
        <span className={`${disc} relative flex`} style={{ width: size, height: size }}>
          <span className="h-full w-1/2 overflow-hidden"><FlagHalf code={CUR[s.slice(0, 3)]} size={size} side="left" /></span>
          <span className="h-full w-1/2 overflow-hidden"><FlagHalf code={CUR[s.slice(3, 6)]} size={size} side="right" /></span>
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-black/40" />
        </span>
      );
    else {
      const idx = INDEX.find(([r]) => r.test(s));
      inner = idx ? <FlagDisc code={idx[1]} size={size} />
        : <span className={`${disc} grid place-items-center bg-[color-mix(in_srgb,var(--text)_12%,transparent)] font-bold text-muted`} style={{ width: size, height: size, fontSize: size * 0.36 }}>{s.slice(0, 2)}</span>;
    }
  }
  return <span title={s} dir="ltr" className="inline-block shrink-0">{inner}</span>;
}
