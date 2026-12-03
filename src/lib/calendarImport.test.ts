// Run: npx tsx src/lib/calendarImport.test.ts
import { csvFields, importTitle, parseCalendarCsv } from "./calendarImport";
import { eventKey } from "./eventRecord";
let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`); };

eq("fields: quotes and commas", csvFields('2026-11-04T10:00:00Z,EUR,EU,"CPI y/y, flash",high,"3.2%","",""'), ["2026-11-04T10:00:00Z", "EUR", "EU", "CPI y/y, flash", "high", "3.2%", "", ""]);
eq("fields: doubled quote", csvFields('"a ""b"" c",x'), ['a "b" c', "x"]);
eq("title: euro area stays", importTitle("CPI y/y", "EUR", "EU"), "CPI y/y");
eq("title: Germany", importTitle("CPI y/y", "EUR", "DE"), "German CPI y/y");
eq("title: Spain", importTitle("GDP q/q", "EUR", "ES"), "Spanish GDP q/q");
eq("title: already named", importTitle("German Ifo Business Climate", "EUR", "DE"), "German Ifo Business Climate");
eq("title: unknown member", importTitle("CPI y/y", "EUR", "SK"), "SK CPI y/y");
eq("title: not EUR", importTitle("CPI y/y", "USD", "US"), "CPI y/y");
eq("key: German CPI apart from euro CPI", eventKey("EUR", importTitle("CPI y/y", "EUR", "DE")) !== eventKey("EUR", "CPI y/y"), true);
eq("key: euro CPI = FF's flash estimate", eventKey("EUR", "CPI y/y"), eventKey("EUR", "CPI Flash Estimate y/y"));

const csv = [
  "time,currency,country,title,impact,actual,forecast,previous",
  '2026-11-18T10:00:00Z,EUR,EU,"CPI y/y",high,"4.0%","3.2%","3.2%"',
  '2026-11-04T10:00:00Z,EUR,DE,"CPI y/y",high,"3.2%","3.4%","3.8%"',
  '2026-11-05T10:00:00Z,USD,US,"Exports",medium,"","","1B"',
  'bad line',
].join("\r\n");
const r = parseCalendarCsv("﻿" + csv);
eq("parse: kept rows", r.rows.length, 2);
eq("parse: skipped rows", r.skipped, 2);
eq("parse: sorted, renamed", r.rows.map((x) => x.title), ["German CPI y/y", "CPI y/y"]);
eq("parse: range", [r.from, r.to], ["2026-11-04T10:00:00Z", "2026-11-18T10:00:00Z"]);
let threw = false; try { parseCalendarCsv("a,b,c\n1,2,3"); } catch { threw = true; }
eq("parse: wrong header throws", threw, true);

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
