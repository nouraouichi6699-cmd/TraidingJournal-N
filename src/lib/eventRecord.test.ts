// Run: npx tsx src/lib/eventRecord.test.ts
import { actualsFrom, eventKey, eventRecords, openTradesIn } from "./eventRecord";
import type { Trade } from "../types";
let pass = 0, fail = 0;
const is = (n: string, ok: boolean, i = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  " + i}`); };
const T = (key: string, symbol: string, entry: string, exit: string, pnl: number | null, status = "closed"): Trade =>
  ({ key, accountId: "a", symbol, side: "long", qty: 1, entryTime: entry, exitTime: exit, pnl, status } as unknown as Trade);

is("key ignores case, spaces and a month tag", eventKey("usd", "Non-Farm  Employment Change (Nov)") === eventKey("USD", "non-farm employment change"));
is("key keeps the currency apart", eventKey("USD", "CPI m/m") !== eventKey("EUR", "CPI m/m"));

const trades = [
  T("a", "EURUSD", "2026-11-07T13:20:00Z", "2026-11-07T14:00:00Z", 30),   // opened 10 min before NFP
  T("b", "XAUUSD", "2026-11-07T10:00:00Z", "2026-11-07T15:00:00Z", -50),  // held across NFP
  T("c", "EURUSD", "2026-11-07T16:00:00Z", "2026-11-07T17:00:00Z", 99),   // 2.5 h after: outside 60 min
  T("d", "EURJPY", "2026-11-07T13:30:00Z", "2026-11-07T14:00:00Z", 10),   // no USD
  T("e", "GBPUSD", "2026-10-03T13:00:00Z", "2026-10-03T13:45:00Z", -10),  // previous NFP
  T("f", "EURUSD", "2026-11-07T13:31:00Z", "", null, "open"),
];
const events = [
  { time: "2026-11-07T13:30:00Z", currency: "USD", title: "Non-Farm Employment Change" },
  { time: "2026-10-03T13:30:00Z", currency: "USD", title: "Non-Farm Employment Change (Sep)" },
  { time: "2030-01-01T13:30:00Z", currency: "USD", title: "Non-Farm Employment Change" },
];
const r = eventRecords(trades, events, 60, Date.parse("2026-12-01T00:00:00Z")).get(eventKey("USD", "Non-Farm Employment Change"));
is("both releases counted together", r?.trades === 3, JSON.stringify(r));
is("net = 30 - 50 - 10", r?.net === -30);
is("one win of three", r?.wins === 1 && Math.round(r!.winRate) === 33);
is("future releases ignored", eventRecords(trades, [events[2]], 60, Date.parse("2026-12-01T00:00:00Z")).size === 0);
is("no events, no records", eventRecords(trades, [], 60).size === 0);
is("open USD trades", openTradesIn(trades, "USD") === 1 && openTradesIn(trades, "JPY") === 0);
is("MT5 and ForexFactory wordings meet", eventKey("USD", "ADP Nonfarm Employment Change") === eventKey("USD", "ADP Non-Farm Employment Change"));
is("punctuation ignored", eventKey("USD", "Crude Oil Inventories") === eventKey("USD", "Crude-Oil  Inventories"));
is("NFP wordings meet", eventKey("USD", "Nonfarm Payrolls") === eventKey("USD", "Non-Farm Employment Change"));
const act = actualsFrom([{ time: "2026-12-02T13:15:00Z", currency: "USD", title: "ADP Nonfarm Employment Change", actual: "102K" }]);
is("actual found from MT5 wording", act({ time: "2026-12-02T13:15:00Z", currency: "USD", title: "ADP Non-Farm Employment Change" }) === "102K");
is("actual not borrowed from another release day", act({ time: "2026-11-04T13:15:00Z", currency: "USD", title: "ADP Non-Farm Employment Change" }) === "");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
