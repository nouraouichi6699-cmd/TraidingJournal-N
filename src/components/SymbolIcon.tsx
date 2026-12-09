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
function FlagDisc({ code, size }: { code: string; size: number }) {
  const [bad, setBad] = useState(false); // offline or blocked: the country code instead of a broken image
  if (bad) return <span className={`${disc} grid place-items-center bg-[color-mix(in_srgb,var(--text)_12%,transparent)] font-bold uppercase text-muted`} style={{ width: size, height: size, fontSize: size * 0.36 }}>{code}</span>;
  return <img src={`https://flagcdn.com/w80/${code}.png`} alt="" width={size} height={size} loading="lazy" onError={() => setBad(true)}
    className={`${disc} object-cover`} style={{ width: size, height: size }} />;
}

/** A round symbol badge in the TradingView manner: two overlapping flags for a currency pair, a gold or silver
 *  coin, a crypto logo, an index's country flag; otherwise the symbol's first letters. The full symbol shows on
 *  hover. */
export function SymbolDot({ symbol, size = 24 }: { symbol: string; size?: number }) {
  const s = symbol.replace(/^[^:]+:/, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const small = Math.round(size * 0.68);
  let inner: React.ReactNode;
  if (/^(XAU|GOLD)/.test(s) || /^(XAG|SILVER)/.test(s)) {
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
      inner = (
        <span className="relative block" style={{ width: size, height: size }}>
          <span className="absolute start-0 top-0"><FlagDisc code={CUR[s.slice(0, 3)]} size={small} /></span>
          <span className="absolute bottom-0 end-0 rounded-full ring-2 ring-surface"><FlagDisc code={CUR[s.slice(3, 6)]} size={small} /></span>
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
