// Advisor. Expected values: independent Python oracle (scratch adv2/adv_oracle.py, with the What-if oracle for rule
// replays) on the same synthetic journal (scratch adv2/gen.py: 90 trades with built-in habits). Run: npx tsx src/lib/advisor.test.ts
import type { Trade } from "../types";
import type { Path } from "./path";
import { progressOf, advise, journalContext, nice, behaviourOf, weeksOf } from "./advisor";
import { splitExtras, cleanRule, nextStepOf, cleanProfile, keepTaste, readTaste, cachedAnswer, keepAnswer, countToday, fingerprint } from "./advisorExtras";
import { psychOf, tradeInfo, type PsychData } from "./advisorPsych";
import { glossParts } from "./glossary";
import type { SimInput } from "./whatif";

let pass = 0, fail = 0;
const near = (a: number | null | undefined, b: number | null, tol = 0.01) => (a == null || b == null ? a == b : Math.abs(a - b) <= tol); // eslint-disable-line eqeqeq
const t = (name: string, got: number | null | undefined, exp: number | null) => { const ok = near(got, exp); ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got ${got}, expected ${exp}`}`); };
const is = (name: string, c: boolean, d = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${name}${c ? "" : "  " + d}`); };

// no, entry, exit, side, symbol, qty, entry price, exit price, P&L, stop, path [mfe, mae, fx, ax], money per 1.0 move
type Row = [number, string, string, "long" | "short", string, number, number, number, number, number | null, [number, number, number[], number[]] | null, number];
const J: Row[] = [
  [1, "2026-08-31T09:00", "2026-08-31T10:15", "short", "BTCUSD", 1, 64000.0, 64220.0, -220.0, 64250.0, null, 1.0],
  [2, "2026-08-31T11:05", "2026-08-31T11:35", "long", "XAUUSD", 1, 2400.0, 2406.0, 600.0, 2397.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [3, "2026-09-01T09:05", "2026-09-01T09:35", "long", "XAUUSD", 1, 2401.0, 2407.0, 600.0, 2398.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [4, "2026-09-01T11:10", "2026-09-01T12:25", "short", "XAUUSD", 1, 2401.0, 2402.8, -180.0, 2403.5, [0.6, 2.16, [5, 0.3, 15, 0.6], [3, 0.864, 20, 2.16]], 100.0],
  [5, "2026-09-01T12:28", "2026-09-01T13:43", "long", "XAUUSD", 1, 2401.0, 2399.05, -195.0, null, [0.6, 2.34, [5, 0.3, 15, 0.6], [3, 0.936, 20, 2.34]], 100.0],
  [6, "2026-09-02T09:10", "2026-09-02T09:40", "long", "XAUUSD", 1, 2402.0, 2408.0, 600.0, 2399.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [7, "2026-09-02T11:15", "2026-09-02T11:45", "long", "XAUUSD", 1, 2402.0, 2408.0, 600.0, null, null, 100.0],
  [8, "2026-09-02T14:20", "2026-09-02T15:35", "short", "XAUUSD", 1, 2402.0, 2404.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [9, "2026-09-02T16:25", "2026-09-02T16:55", "long", "BTCUSD", 1, 64074.0, 64174.0, 100.0, null, [160.0, 80.0, [5, 80.0, 15, 160.0], [3, 32.0, 20, 80.0]], 1.0],
  [10, "2026-09-03T09:15", "2026-09-03T10:30", "long", "XAUUSD", 1, 2403.0, 2400.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [11, "2026-09-03T11:20", "2026-09-03T12:35", "long", "XAUUSD", 2, 2403.0, 2400.4, -520.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 200.0],
  [12, "2026-09-04T09:20", "2026-09-04T10:35", "short", "XAUUSD", 1, 2404.0, 2407.25, -325.0, null, [0.6, 3.9, [5, 0.3, 15, 0.6], [3, 1.56, 20, 3.9]], 100.0],
  [13, "2026-09-04T11:25", "2026-09-04T11:55", "long", "BTCUSD", 1, 64148.0, 64248.0, 100.0, null, [160.0, 80.0, [5, 80.0, 15, 160.0], [3, 32.0, 20, 80.0]], 1.0],
  [14, "2026-09-04T14:00", "2026-09-04T15:15", "long", "XAUUSD", 1, 2404.0, 2400.75, -325.0, null, null, 100.0],
  [15, "2026-09-07T09:25", "2026-09-07T09:55", "long", "BTCUSD", 1, 64185.0, 64285.0, 100.0, null, null, 1.0],
  [16, "2026-09-07T11:00", "2026-09-07T11:30", "short", "XAUUSD", 1, 2405.0, 2403.5, 150.0, null, [2.4, 0.8, [5, 1.2, 15, 2.4], [3, 0.32, 20, 0.8]], 100.0],
  [17, "2026-09-07T14:05", "2026-09-07T15:20", "long", "XAUUSD", 1, 2405.0, 2402.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [18, "2026-09-07T15:23", "2026-09-07T16:38", "long", "XAUUSD", 1, 2405.0, 2403.05, -195.0, null, [0.6, 2.34, [5, 0.3, 15, 0.6], [3, 0.936, 20, 2.34]], 100.0],
  [19, "2026-09-08T09:00", "2026-09-08T10:15", "long", "XAUUSD", 1, 2406.0, 2403.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [20, "2026-09-08T11:05", "2026-09-08T11:35", "long", "XAUUSD", 1, 2406.0, 2412.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [21, "2026-09-09T09:05", "2026-09-09T09:35", "long", "XAUUSD", 1, 2407.0, 2413.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [22, "2026-09-09T11:10", "2026-09-09T12:25", "long", "XAUUSD", 1, 2407.0, 2404.4, -260.0, null, null, 100.0],
  [23, "2026-09-09T14:15", "2026-09-09T14:45", "long", "XAUUSD", 1, 2407.0, 2413.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [24, "2026-09-10T09:10", "2026-09-10T10:25", "short", "XAUUSD", 1, 2408.0, 2410.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [25, "2026-09-10T11:15", "2026-09-10T11:45", "long", "XAUUSD", 1, 2408.0, 2414.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [26, "2026-09-10T14:20", "2026-09-10T15:35", "long", "BTCUSD", 1, 64296.0, 64076.0, -220.0, 64046.0, [60.0, 264.0, [5, 30.0, 15, 60.0], [3, 105.6, 20, 264.0]], 1.0],
  [27, "2026-09-10T16:25", "2026-09-10T17:40", "long", "XAUUSD", 1, 2408.0, 2406.0, -200.0, 2405.5, [0.6, 2.4, [5, 0.3, 15, 0.6], [3, 0.96, 20, 2.4]], 100.0],
  [28, "2026-09-11T09:15", "2026-09-11T10:30", "long", "XAUUSD", 1, 2409.0, 2405.75, -325.0, null, [0.6, 3.9, [5, 0.3, 15, 0.6], [3, 1.56, 20, 3.9]], 100.0],
  [29, "2026-09-11T10:33", "2026-09-11T11:48", "short", "BTCUSD", 1, 64333.0, 64483.0, -150.0, 64583.0, [60.0, 180.0, [5, 30.0, 15, 60.0], [3, 72.0, 20, 180.0]], 1.0],
  [30, "2026-09-14T09:20", "2026-09-14T10:35", "long", "BTCUSD", 1, 64370.0, 64150.0, -220.0, 64120.0, null, 1.0],
  [31, "2026-09-14T11:25", "2026-09-14T12:40", "long", "XAUUSD", 1, 2410.0, 2408.0, -200.0, 2407.5, [0.6, 2.4, [5, 0.3, 15, 0.6], [3, 0.96, 20, 2.4]], 100.0],
  [32, "2026-09-14T14:00", "2026-09-14T15:15", "short", "XAUUSD", 2, 2410.0, 2412.0, -400.0, 2412.5, [0.6, 2.4, [5, 0.3, 15, 0.6], [3, 0.96, 20, 2.4]], 200.0],
  [33, "2026-09-15T09:25", "2026-09-15T09:55", "long", "XAUUSD", 1, 2411.0, 2417.0, 600.0, 2408.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [34, "2026-09-15T11:00", "2026-09-15T11:30", "long", "XAUUSD", 1, 2411.0, 2417.0, 600.0, 2408.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [35, "2026-09-15T14:05", "2026-09-15T15:20", "long", "XAUUSD", 1, 2411.0, 2408.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [36, "2026-09-15T16:10", "2026-09-15T17:25", "short", "XAUUSD", 2, 2411.0, 2413.6, -520.0, null, null, 200.0],
  [37, "2026-09-16T09:00", "2026-09-16T09:30", "short", "XAUUSD", 1, 2412.0, 2410.5, 150.0, 2414.5, [2.4, 0.8, [5, 1.2, 15, 2.4], [3, 0.32, 20, 0.8]], 100.0],
  [38, "2026-09-16T11:05", "2026-09-16T11:35", "long", "XAUUSD", 1, 2412.0, 2418.0, 600.0, null, null, 100.0],
  [39, "2026-09-17T09:05", "2026-09-17T09:35", "long", "XAUUSD", 1, 2413.0, 2419.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [40, "2026-09-17T11:10", "2026-09-17T12:25", "short", "XAUUSD", 1, 2413.0, 2415.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [41, "2026-09-17T12:28", "2026-09-17T13:43", "long", "BTCUSD", 1, 64481.0, 64286.0, -195.0, null, [60.0, 234.0, [5, 30.0, 15, 60.0], [3, 93.6, 20, 234.0]], 1.0],
  [42, "2026-09-18T09:10", "2026-09-18T10:25", "long", "XAUUSD", 1, 2414.0, 2410.75, -325.0, null, [0.6, 3.9, [5, 0.3, 15, 0.6], [3, 1.56, 20, 3.9]], 100.0],
  [43, "2026-09-18T11:15", "2026-09-18T11:45", "long", "BTCUSD", 1, 64518.0, 64618.0, 100.0, null, [160.0, 80.0, [5, 80.0, 15, 160.0], [3, 32.0, 20, 80.0]], 1.0],
  [44, "2026-09-18T14:20", "2026-09-18T15:35", "short", "XAUUSD", 1, 2414.0, 2417.25, -325.0, null, null, 100.0],
  [45, "2026-09-18T16:25", "2026-09-18T17:40", "long", "XAUUSD", 1, 2414.0, 2411.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [46, "2026-09-21T09:15", "2026-09-21T09:45", "long", "BTCUSD", 1, 64555.0, 64655.0, 100.0, null, null, 1.0],
  [47, "2026-09-21T11:20", "2026-09-21T11:50", "long", "XAUUSD", 1, 2415.0, 2421.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [48, "2026-09-22T09:20", "2026-09-22T10:35", "short", "XAUUSD", 1, 2416.0, 2418.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [49, "2026-09-22T11:25", "2026-09-22T12:40", "long", "XAUUSD", 1, 2416.0, 2413.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [50, "2026-09-22T14:00", "2026-09-22T15:15", "long", "XAUUSD", 2, 2416.0, 2413.4, -520.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 200.0],
  [51, "2026-09-23T09:25", "2026-09-23T09:55", "long", "XAUUSD", 1, 2417.0, 2423.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [52, "2026-09-23T11:00", "2026-09-23T11:30", "short", "XAUUSD", 1, 2417.0, 2415.5, 150.0, null, null, 100.0],
  [53, "2026-09-23T14:05", "2026-09-23T15:20", "long", "XAUUSD", 1, 2417.0, 2414.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [54, "2026-09-23T15:23", "2026-09-23T16:38", "long", "BTCUSD", 1, 64629.0, 64479.0, -150.0, 64379.0, [60.0, 180.0, [5, 30.0, 15, 60.0], [3, 72.0, 20, 180.0]], 1.0],
  [55, "2026-09-24T09:00", "2026-09-24T10:15", "long", "XAUUSD", 1, 2418.0, 2415.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [56, "2026-09-24T11:05", "2026-09-24T11:35", "long", "XAUUSD", 1, 2418.0, 2424.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [57, "2026-09-25T09:05", "2026-09-25T10:20", "long", "XAUUSD", 1, 2419.0, 2415.75, -325.0, null, [0.6, 3.9, [5, 0.3, 15, 0.6], [3, 1.56, 20, 3.9]], 100.0],
  [58, "2026-09-25T11:10", "2026-09-25T12:25", "long", "BTCUSD", 2, 64703.0, 64503.0, -400.0, 64453.0, [60.0, 240.0, [5, 30.0, 15, 60.0], [3, 96.0, 20, 240.0]], 2.0],
  [59, "2026-09-25T14:15", "2026-09-25T15:30", "long", "XAUUSD", 1, 2419.0, 2416.5, -250.0, 2416.5, null, 100.0],
  [60, "2026-09-28T09:10", "2026-09-28T10:25", "short", "BTCUSD", 1, 64740.0, 64960.0, -220.0, 64990.0, null, 1.0],
  [61, "2026-09-28T11:15", "2026-09-28T11:45", "long", "XAUUSD", 1, 2420.0, 2426.0, 600.0, 2417.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [62, "2026-09-28T14:20", "2026-09-28T15:35", "long", "XAUUSD", 1, 2420.0, 2418.0, -200.0, 2417.5, [0.6, 2.4, [5, 0.3, 15, 0.6], [3, 0.96, 20, 2.4]], 100.0],
  [63, "2026-09-28T16:25", "2026-09-28T17:40", "long", "XAUUSD", 1, 2420.0, 2417.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [64, "2026-09-29T09:15", "2026-09-29T10:30", "long", "XAUUSD", 1, 2421.0, 2419.0, -200.0, 2418.5, [0.6, 2.4, [5, 0.3, 15, 0.6], [3, 0.96, 20, 2.4]], 100.0],
  [65, "2026-09-29T10:33", "2026-09-29T11:48", "short", "XAUUSD", 1, 2421.0, 2422.5, -150.0, 2423.5, [0.6, 1.8, [5, 0.3, 15, 0.6], [3, 0.72, 20, 1.8]], 100.0],
  [66, "2026-09-30T09:20", "2026-09-30T09:50", "long", "XAUUSD", 1, 2422.0, 2428.0, 600.0, 2419.5, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [67, "2026-09-30T11:25", "2026-09-30T12:40", "long", "XAUUSD", 1, 2422.0, 2419.4, -260.0, null, null, 100.0],
  [68, "2026-09-30T14:00", "2026-09-30T15:15", "short", "XAUUSD", 2, 2422.0, 2424.6, -520.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 200.0],
  [69, "2026-10-01T09:25", "2026-10-01T09:55", "long", "XAUUSD", 1, 2423.0, 2429.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [70, "2026-10-01T11:00", "2026-10-01T11:30", "long", "XAUUSD", 1, 2423.0, 2429.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [71, "2026-10-01T14:05", "2026-10-01T14:35", "long", "BTCUSD", 1, 64851.0, 64951.0, 100.0, null, [160.0, 80.0, [5, 80.0, 15, 160.0], [3, 32.0, 20, 80.0]], 1.0],
  [72, "2026-10-01T16:10", "2026-10-01T17:25", "short", "XAUUSD", 1, 2423.0, 2425.6, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [73, "2026-10-02T09:00", "2026-10-02T10:15", "short", "XAUUSD", 1, 2424.0, 2427.25, -325.0, null, [0.6, 3.9, [5, 0.3, 15, 0.6], [3, 1.56, 20, 3.9]], 100.0],
  [74, "2026-10-02T11:05", "2026-10-02T11:35", "long", "BTCUSD", 1, 64888.0, 64988.0, 100.0, null, [160.0, 80.0, [5, 80.0, 15, 160.0], [3, 32.0, 20, 80.0]], 1.0],
  [75, "2026-10-05T09:05", "2026-10-05T09:35", "long", "BTCUSD", 1, 64925.0, 65025.0, 100.0, null, null, 1.0],
  [76, "2026-10-05T11:10", "2026-10-05T12:25", "short", "XAUUSD", 1, 2425.0, 2427.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [77, "2026-10-05T12:28", "2026-10-05T13:43", "long", "XAUUSD", 1, 2425.0, 2423.05, -195.0, null, [0.6, 2.34, [5, 0.3, 15, 0.6], [3, 0.936, 20, 2.34]], 100.0],
  [78, "2026-10-06T09:10", "2026-10-06T09:40", "long", "XAUUSD", 1, 2426.0, 2432.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [79, "2026-10-06T11:15", "2026-10-06T11:45", "long", "XAUUSD", 1, 2426.0, 2432.0, 600.0, null, [9.6, 0.8, [5, 4.8, 15, 9.6], [3, 0.32, 20, 0.8]], 100.0],
  [80, "2026-10-06T14:20", "2026-10-06T15:35", "short", "XAUUSD", 1, 2426.0, 2428.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [81, "2026-10-06T16:25", "2026-10-06T17:40", "long", "XAUUSD", 1, 2426.0, 2423.4, -260.0, null, null, 100.0],
  [82, "2026-10-07T09:15", "2026-10-07T10:30", "long", "XAUUSD", 1, 2427.0, 2424.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [83, "2026-10-07T11:20", "2026-10-07T12:35", "long", "XAUUSD", 2, 2427.0, 2424.4, -520.0, null, null, 200.0],
  [84, "2026-10-08T09:20", "2026-10-08T10:35", "short", "XAUUSD", 1, 2428.0, 2430.34, -234.0, null, [0.6, 2.808, [5, 0.3, 15, 0.6], [3, 1.1232, 20, 2.808]], 100.0],
  [85, "2026-10-08T11:25", "2026-10-08T12:40", "long", "XAUUSD", 1, 2428.0, 2425.4, -260.0, null, [0.6, 3.12, [5, 0.3, 15, 0.6], [3, 1.248, 20, 3.12]], 100.0],
  [86, "2026-10-08T14:00", "2026-10-08T15:15", "long", "BTCUSD", 2, 65036.0, 64836.0, -400.0, 64786.0, [60.0, 240.0, [5, 30.0, 15, 60.0], [3, 96.0, 20, 240.0]], 2.0],
  [87, "2026-10-09T09:25", "2026-10-09T10:40", "long", "XAUUSD", 1, 2429.0, 2425.75, -325.0, null, [0.6, 3.9, [5, 0.3, 15, 0.6], [3, 1.56, 20, 3.9]], 100.0],
  [88, "2026-10-09T10:43", "2026-10-09T11:58", "short", "BTCUSD", 1, 65073.0, 65223.0, -150.0, 65323.0, [60.0, 180.0, [5, 30.0, 15, 60.0], [3, 72.0, 20, 180.0]], 1.0],
  [89, "2026-10-09T12:01", "2026-10-09T13:16", "long", "XAUUSD", 1, 2429.0, 2427.5, -150.0, 2426.5, null, 100.0],
  [90, "2026-10-09T13:19", "2026-10-09T14:34", "long", "XAUUSD", 1, 2429.0, 2427.5, -150.0, 2426.5, [0.6, 1.8, [5, 0.3, 15, 0.6], [3, 0.72, 20, 1.8]], 100.0],
];
const toInputs = (rows: Row[]): SimInput[] => rows.map(([no, entryTime, exitTime, side, symbol, qty, entryPrice, exitPrice, pnl, sl, p, k]) => ({
  trade: { key: `a:${no}`, accountId: "a", no, symbol, side, qty, entryTime, entryPrice, exitTime, exitPrice, pnl, returnPct: null, commission: 0, sl, tp: null, status: "closed" } as Trade,
  path: p ? ({ mfe: p[0], mae: p[1], fx: p[2], ax: p[3] } as unknown as Path) : null, k,
}));

console.log("-- Rounding of suggested levels");
t("nice(137)", nice(137), 140); t("nice(1,234)", nice(1234), 1200); t("nice(8.7)", nice(8.7), 9); t("nice(272.5)", nice(272.5), 270);

console.log("-- Too few trades: no advice");
is("fewer than 10 closed trades", advise(toInputs(J.slice(0, 9))).advice.length === 0);

console.log("-- Synthetic journal");
const R = advise(toInputs(J));
const E: { id: string; kind: string; n: number; impact: number | null; halves: number[] | null; proof: string; data: Record<string, number | string> }[] = [{"id": "maxDay", "kind": "fix", "n": 30, "impact": 6598.0, "halves": [2889.0, 3709.0], "proof": "strong", "data": {"n": 2, "k": 30, "avg": -219.93333333333334}}, {"id": "hours", "kind": "fix", "n": 26, "impact": 5863.0, "halves": [2499.0, 3364.0], "proof": "strong", "data": {"a": 13, "b": 17, "n": 26, "net": -5863.0, "wr": 11.538461538461538, "k": 26, "avg": -225.5}}, {"id": "stop", "kind": "fix", "n": 46, "impact": 5758.0, "halves": [2492.0, 3266.0], "proof": "strong", "data": {"v": 140, "unit": "money", "k": 46, "avg": 0}}, {"id": "target", "kind": "fix", "n": 19, "impact": 5129.999999999998, "halves": [2699.999999999999, 2429.999999999999], "proof": "medium", "data": {"v": 870, "unit": "money", "k": 19, "avg": 0}}, {"id": "side", "kind": "fix", "n": 23, "impact": 4933.0, "halves": [2522.0, 2411.0], "proof": "strong", "data": {"side": "short", "other": "long", "n": 23, "net": -4933.0, "wr": 13.043478260869565, "k": 23, "avg": -214.47826086956522}}, {"id": "weekday", "kind": "fix", "n": 18, "impact": 3810.0, "halves": [1835.0, 1975.0], "proof": "medium", "data": {"d": 4, "n": 18, "net": -3810.0, "wr": 16.666666666666664, "k": 18, "avg": -211.66666666666666}}, {"id": "dayLoss", "kind": "fix", "n": 15, "impact": 3180.0, "halves": [1260.0, 1920.0], "proof": "medium", "data": {"v": 270, "k": 15, "avg": -212.0}}, {"id": "revenge", "kind": "fix", "n": 8, "impact": 1900.0, "halves": [720.0, 1180.0], "proof": "medium", "data": {"x": 2.0, "n": 8, "net": -3800.0}}, {"id": "streak", "kind": "fix", "n": 6, "impact": 1870.0, "halves": [400.0, 1470.0], "proof": "medium", "data": {"n": 2, "k": 6, "avg": -311.6666666666667}}, {"id": "rush", "kind": "fix", "n": 10, "impact": 1680.0, "halves": [735.0, 945.0], "proof": "medium", "data": {"m": 10, "n": 10, "net": -1680.0, "wr": 0.0}}, {"id": "dayGain", "kind": "fix", "n": 8, "impact": 1568.0, "halves": [914.0, 654.0], "proof": "medium", "data": {"v": 870, "k": 8, "avg": -196.0}}, {"id": "symbol", "kind": "fix", "n": 18, "impact": 1525.0, "halves": [605.0, 920.0], "proof": "medium", "data": {"s": "BTCUSD", "n": 18, "net": -1525.0, "wr": 44.44444444444444, "k": 18, "avg": -84.72222222222223}}, {"id": "mainSymbol", "kind": "watch", "n": 72, "impact": null, "halves": null, "proof": "medium", "data": {"s": "XAUUSD", "p": 80, "n": 72, "net": -353, "wr": 33.33333333333333, "a": 9, "b": 12, "bnet": 5480, "bn": 48}}, {"id": "holdLosers", "kind": "watch", "n": 90, "impact": null, "halves": null, "proof": "medium", "data": {"x": 2.5, "lw": 30.0, "ll": 75.0}}, {"id": "noStop", "kind": "watch", "n": 63, "impact": null, "halves": null, "proof": "medium", "data": {"p": 70.0, "a": 295.3333333333333, "b": 221.57894736842104}}, {"id": "bestHours", "kind": "strength", "n": 60, "impact": null, "halves": [3487.0, 1233.0], "proof": "strong", "data": {"a": 9, "b": 12, "n": 60, "net": 4720.0, "wr": 48.333333333333336}}, {"id": "bestSide", "kind": "strength", "n": 67, "impact": null, "halves": [3120.0, -65.0], "proof": "medium", "data": {"side": "long", "n": 67, "net": 3055.0, "wr": 43.28358208955223}}, {"id": "bestDay", "kind": "strength", "n": 18, "impact": null, "halves": [2756.0, -620.0], "proof": "weak", "data": {"d": 2, "n": 18, "net": 2136.0, "wr": 55.55555555555556}}];
is("advice found, in order", R.advice.map((a) => a.id).join() === E.map((e) => e.id).join(), `got ${R.advice.map((a) => a.id).join()}`);
for (const e of E) {
  const a = R.advice.find((x) => x.id === e.id);
  if (!a) { is(`${e.id} present`, false); continue; }
  is(`${e.id}: kind`, a.kind === e.kind, a.kind); t(`${e.id}: trades behind it`, a.n, e.n); t(`${e.id}: money effect`, a.impact, e.impact);
  t(`${e.id}: first half`, a.halves?.[0] ?? null, e.halves?.[0] ?? null); t(`${e.id}: second half`, a.halves?.[1] ?? null, e.halves?.[1] ?? null);
  is(`${e.id}: evidence`, a.proof === e.proof, a.proof);
  for (const [k, v] of Object.entries(e.data)) typeof v === "number" ? t(`${e.id}: ${k}`, Number(a.data[k]), v) : is(`${e.id}: ${k}`, a.data[k] === v, String(a.data[k]));
}
const P = {"rules": {"maxDay": 2, "skipDays": [4], "skipSymbols": [], "sl": {"v": 140, "unit": "money"}, "tp": {"v": 870, "unit": "money"}}, "impact": 15547.999999999998, "ids": ["maxDay", "stop", "target", "weekday"]};
is("plan: fixes kept", R.plan?.ids.join() === P.ids.join(), R.plan?.ids.join());
t("plan: money effect of the whole plan", R.plan?.impact ?? null, P.impact);
is("plan: rules", JSON.stringify(R.plan?.rules) === JSON.stringify(P.rules), JSON.stringify(R.plan?.rules));
t("trades analysed", R.trades, 90); t("trades with a price path", R.exitsCovered, 72);

console.log("-- Summary sent to the chat (figures from the oracle run above)");
const C = journalContext(toInputs(J).map((x) => x.trade), R, "USD");
const by = (rows: { k: string; n: number; net: number }[], k: string) => rows.find((r) => r.k === k);
t("summary: trades", C.trades, 90); t("summary: net", C.totals.net, -1878);
t("summary: XAUUSD trades", by(C.bySymbol, "XAUUSD")?.n, 72); t("summary: XAUUSD net", by(C.bySymbol, "XAUUSD")?.net, -353); t("summary: BTCUSD net", by(C.bySymbol, "BTCUSD")?.net, -1525);
t("summary: shorts", by(C.bySide, "short")?.net, -4933); t("summary: longs", by(C.bySide, "long")?.net, 3055); t("summary: Fridays", by(C.byWeekday, "Fri")?.net, -3810);
t("summary: findings", C.findings.length, 18); is("summary: plan rules", C.plan?.rules.join() === P.ids.join()); t("summary: recent trades (the last 20)", C.recent.length, 20);
is("summary: under the function's 60,000 character limit", JSON.stringify(C).length < 60000, String(JSON.stringify(C).length));

console.log("-- Two symbols, one carrying the results (worked by hand, same values from the oracle)");
const days = ["2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11", "2026-09-14"], btc = [-200, -200, 100, -200, 100, -200];
const two: Row[] = days.flatMap((d, i): Row[] => [[2 * i + 1, `${d}T10:00`, `${d}T10:30`, "long", "XAUUSD", 1, 2400, 2403, 300, null, null, 100], [2 * i + 2, `${d}T15:00`, `${d}T15:30`, "long", "BTCUSD", 1, 64000, 64000 + btc[i], btc[i], null, null, 1]]);
const R2 = advise(toInputs(two)), sym = R2.advice.find((a) => a.id === "symbol"), top = R2.advice.find((a) => a.id === "bestSymbol");
is("losing symbol: BTCUSD", sym?.data.s === "BTCUSD"); t("losing symbol: effect of leaving it out", sym?.impact, 600); t("losing symbol: halves", sym?.halves?.[0], 300); t("losing symbol: second half", sym?.halves?.[1], 300);
is("losing symbol: some evidence (6 trades, both halves)", sym?.proof === "medium");
is("best symbol: XAUUSD", top?.data.s === "XAUUSD"); t("best symbol: result", Number(top?.data.net), 1800); t("best symbol: win rate", Number(top?.data.wr), 100);

console.log("-- The honest check: a plan picked on the first half, tested on the second");
t("check: trades it was picked on", R.test?.found, 45); t("check: trades it was tested on", R.test?.tested, 45);
is("check: picked rules are named", (R.test?.ids.length ?? 0) > 0);
is("check: every fix kept both halves positive", R.advice.filter((a) => a.kind === "fix" && a.halves).every((a) => a.halves![0] > 0 && a.halves![1] > 0));


console.log("-- Trading around high-impact releases");
{
  // 12 losing trades entered at a release, 12 winners in calm hours
  const rows: Row[] = Array.from({ length: 24 }, (_, i): Row => {
    const d = `2026-10-${String(5 + (i >> 1)).padStart(2, "0")}`, news = i % 2 === 0;
    return [i + 1, `${d}T${news ? "14:30" : "10:00"}`, `${d}T${news ? "14:50" : "10:30"}`, "long", "EURUSD", 1, 1.1, 1.1, news ? -50 : 40, null, null, 1];
  });
  const Rn = advise(toInputs(rows), true, (t) => (t.entryTime?.includes("14:30") ? "atRelease" : "normal"));
  const a = Rn.advice.find((x) => x.id === "news");
  is("news: found", !!a); t("news: trades", a?.n, 12); t("news: effect of skipping them", a?.impact, 600); t("news: first half", a?.halves?.[0], 300);
  t("news: win rate away from releases", Number(a?.data.cwr), 100);
  is("news: none without the calendar", !advise(toInputs(rows)).advice.some((x) => x.id === "news"));
}

console.log("-- Progress: this month against last month");
{
  const mk = (no: number, day: string, pnl: number): Trade => ({ key: `p${no}`, accountId: "a", no, symbol: "EURUSD", side: "long", qty: 1, entryTime: `${day} 10:00`, entryPrice: 1, exitTime: `${day} 10:30`, exitPrice: 1, pnl, returnPct: null, commission: 0, status: "closed" });
  // Tuesdays: 2026-11-03 and 11-10 (last month), 2026-12-01 (this month); a Monday that does not count
  const ts = [mk(1, "2026-11-03", -20), mk(2, "2026-11-10", -10), mk(3, "2026-12-01", 15), mk(4, "2026-11-02", -99)];
  const p = progressOf({ id: "weekday", data: { d: 1 } }, ts, "2026-12-07");
  t("progress: this month trades", p?.cur.n, 1); t("progress: this month net", p?.cur.net, 15); t("progress: last month net", p?.prev.net, -30); t("progress: last month win rate", p?.prev.wr, 0);
  is("progress: none for advice not about a group", progressOf({ id: "streak", data: { n: 2 } }, ts, "2026-12-07") === null);
  is("progress: January looks back at December", progressOf({ id: "weekday", data: { d: 1 } }, [mk(5, "2026-12-29", 5)], "2027-01-04")?.prev.n === 1);
}

console.log("-- Risk per trade against the balance");
{
  // a 1,000 account, stops 10 points away, 1 unit of money per point: risk 10 (1%), then 40 (4%) on half the trades
  const rows: Row[] = Array.from({ length: 12 }, (_, i): Row => {
    const d = `2026-10-${String(5 + i).padStart(2, "0")}`, wide = i % 2 === 1;
    return [i + 1, `${d}T10:00`, `${d}T10:30`, "long", "EURUSD", 1, 100, 100, wide ? -40 : 5, wide ? 60 : 90, null, 1];
  });
  const Rr = advise(toInputs(rows), true, undefined, () => 1000);
  const big = Rr.advice.find((x) => x.id === "bigRisk"), sw = Rr.advice.find((x) => x.id === "riskSwing");
  is("risk: too big on many trades", !!big); t("risk: trades over the limit", Number(big?.data.k), 6); is("risk: largest above 4% (the balance shrinks with the losses)", Number(big?.data.mx) > 4 && Number(big?.data.mx) < 5);
  is("risk: size swings", !!sw && Number(sw.data.x) >= 4);
  is("risk: nothing without the starting balance", !advise(toInputs(rows)).advice.some((x) => x.id === "bigRisk"));
}
{
  // the trader's behaviour: a loss, a trade 10 minutes later with double size (another loss), then calm trades
  const mk = (no: number, entry: string, exit: string, qty: number, pnl: number, sl: number | null) => ({ key: `b${no}`, accountId: "a", no, symbol: "XAUUSD", side: "long", qty, entryTime: entry, entryPrice: 1, exitTime: exit, exitPrice: 1, pnl, returnPct: null, commission: 0, sl, tp: null, status: "closed" }) as Trade;
  const ts = [
    mk(1, "2026-11-02T09:00", "2026-11-02T09:30", 1, -50, 1), mk(2, "2026-11-02T09:40", "2026-11-02T10:40", 2, -80, null),
    mk(3, "2026-11-02T12:00", "2026-11-02T12:20", 1, 40, 1), mk(4, "2026-11-03T09:00", "2026-11-03T09:10", 1, 30, 1),
    mk(5, "2026-11-03T15:00", "2026-11-03T15:20", 1, 20, 1),
  ];
  const b = behaviourOf(ts, "2026-11-04");
  t("behaviour: trades within 30 min after a loss", b.tradeWithin30MinAfterLoss.n, 1); t("behaviour: their result", b.tradeWithin30MinAfterLoss.net, -80);
  t("behaviour: bigger size after a loss", b.biggerSizeRightAfterLoss.n, 1); t("behaviour: after two losses", b.afterTwoLossesInARow.n, 1);
  t("behaviour: longest loss streak", b.longestLossStreak, 2); t("behaviour: longest win streak", b.longestWinStreak, 3);
  t("behaviour: losers held (median minutes)", b.medianMinutesHeld.losers, 45); t("behaviour: winners held", b.medianMinutesHeld.winners, 20);
  t("behaviour: without a stop", b.withoutStopLoss.net, -80); t("behaviour: first trade of the day", b.firstTradeOfDay.net, -20);
  t("behaviour: the day after a losing day", b.dayAfterALosingDay.net, 50); t("behaviour: this week (from Monday 2 Nov)", b.thisWeek.n, 5);
}
{
  // the chat's CHART / RULE lines: taken out of the answer, the rule kept only with fields the app can replay
  const x = splitExtras("## Diagnosis\nYou lose after 16:00.\nCHART: byEntryHour\n**RULE:** {\"hours\": [9, 16], \"streak\": 2, \"sl\": 5}\n**Next step:** try it.");
  is("extras: chart key", x.chart === "byEntryHour"); is("extras: lines removed", !/CHART|RULE/.test(x.answer) && x.answer.includes("Next step"));
  is("extras: rule kept, unknown field dropped", JSON.stringify(x.rule) === JSON.stringify({ streak: 2, hours: [9, 16] }), JSON.stringify(x.rule));
  is("extras: unknown chart ignored", splitExtras("a\nCHART: byMood").chart === null);
  is("extras: bad values give no rule", cleanRule({ maxDay: 0, skipDays: [9], side: "up" }) === null);
  is("extras: all seven days is no rule", cleanRule({ skipDays: [0, 1, 2, 3, 4, 5, 6] }) === null);
  const co = splitExtras("text\nCOACH: tendler | revenge trading\nmore");
  is("extras: coach from the list, with its topic", co.coach?.id === "tendler" && co.coach.topic === "revenge trading" && co.answer === "text\nmore", JSON.stringify(co));
  is("extras: unknown coach ignored", splitExtras("a\nCOACH: someone | x").coach === null);
  const lr = splitExtras("text\nLEARN: bestloser, mentalgame, madeup, zone");
  is("extras: learn ids from the library only, two at most", JSON.stringify(lr.learn) === JSON.stringify(["bestloser", "mentalgame"]) && lr.answer === "text", JSON.stringify(lr));
  is("extras: next step (English)", nextStepOf("## A\ntext\n**Next step:** Wait 30 minutes after a loss.") === "Wait 30 minutes after a loss.");
  is("extras: next step (Arabic)", nextStepOf("**الخطوة التالية:** انتظر 30 دقيقة.") === "انتظر 30 دقيقة.");
  is("extras: no next step", nextStepOf("**Confidence:** strong") === null);
  is("profile: cleaned", JSON.stringify(cleanProfile({ style: "day", riskPct: 1.234, maxDay: 3.5, monthGoal: -5, markets: " XAUUSD " })) === JSON.stringify({ style: "day", markets: "XAUUSD", riskPct: 1.23 }), JSON.stringify(cleanProfile({ style: "day", riskPct: 1.234, maxDay: 3.5, monthGoal: -5, markets: " XAUUSD " })));
  is("extras: broken JSON keeps the answer", splitExtras("text\nRULE: {nope}").rule === null && splitExtras("text\nRULE: {nope}").answer === "text");
}
{
  // what the trader logged: results by mood, mistake, strategy, plan; details on one trade
  const mk = (no: number, pnl: number) => ({ key: `p${no}`, accountId: "a", no, symbol: "XAUUSD", side: "long", qty: 1, entryTime: `2026-11-0${no}T09:00`, entryPrice: 1, exitTime: `2026-11-0${no}T10:00`, exitPrice: 1, pnl, returnPct: null, commission: 0, sl: 1, tp: null, status: "closed" }) as Trade;
  const ts = [mk(1, -50), mk(2, -30), mk(3, 40), mk(4, 20)];
  const d: PsychData = { moods: { p1: { before: "angry" }, p2: { before: "angry" }, p3: { before: "happy" } }, mistakes: { p1: ["revenge"], p2: ["revenge", "fomo"] }, notes: { p1: "chased the move" }, plan: { p3: true, p1: false }, days: { "2026-11-01": { mood: "tired" } }, strategy: (t) => (t.key === "p3" || t.key === "p4" ? "Breakout" : undefined) };
  const ps = psychOf(ts, d) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  is("psych: angry before = 2 trades, -80", ps.byMoodBeforeTrade?.[0]?.k === "angry" ? ps.byMoodBeforeTrade[0].n === 2 && ps.byMoodBeforeTrade[0].net === -80 : ps.byMoodBeforeTrade?.some((r: { k: string; n: number; net: number }) => r.k === "angry" && r.n === 2 && r.net === -80), JSON.stringify(ps.byMoodBeforeTrade));
  is("psych: revenge costliest", ps.byMistake?.[0]?.k === "revenge" && ps.byMistake[0].net === -80, JSON.stringify(ps.byMistake));
  is("psych: no-mistake trades", ps.tradesWithNoMistake?.n === 2 && ps.tradesWithNoMistake?.net === 60);
  is("psych: by strategy", ps.byStrategy?.[0]?.k === "Breakout" && ps.byStrategy[0].net === 60);
  is("psych: in / out of plan", ps.inTheirPlan?.yes?.net === 40 && ps.inTheirPlan?.no?.net === -50);
  is("psych: day mood with the day's result", ps.dayMoods?.[0]?.mood === "tired" && ps.dayMoods[0].net === -50);
  const ti = tradeInfo(ts[0], d);
  is("psych: one trade's details", ti.moodBefore === "angry" && ti.mistakes?.[0] === "revenge" && ti.note === "chased the move" && ti.inPlan === false, JSON.stringify(ti));
  const dr: PsychData = { ...d, rules: { list: [{ id: "c-abcd1", name: "Chebbi gold", rules: ["Wait for the close", "1% risk"], coach: { name: "Amine Chebbi", link: "https://www.youtube.com/@ChebbiTrading" } }], answers: { p1: { s: "c-abcd1", b: [1], done: true }, p2: { s: "c-abcd1", b: [1], done: true }, p3: { s: "c-abcd1", b: [], done: true } } } };
  const sr = (psychOf(ts, dr) as Record<string, any>).strategyRules?.[0]; // eslint-disable-line @typescript-eslint/no-explicit-any
  is("strategy rules: coach, kept vs broken, costliest rule", sr?.fromCoach === "Amine Chebbi" && sr.allKept.net === 40 && sr.ruleBroken.n === 2 && sr.ruleBroken.net === -80 && sr.mostCostlyRule.rule === "1% risk", JSON.stringify(sr));
  is("strategy rules: the trade's broken rule", JSON.stringify(tradeInfo(ts[0], dr).brokeRules) === JSON.stringify(["1% risk"]));
  is("psych: nothing logged, nothing sent", Object.keys(psychOf(ts, { moods: {}, mistakes: {}, notes: {}, plan: {}, days: {}, strategy: () => undefined })).length === 0);
}
{
  const mark = (t: string) => glossParts(t, new Set()).map((p) => ("term" in p ? `[${p.t}]` : p.t)).join("");
  is("glossary: first use of each word only", mark("Your win rate fell; win rate matters. Revenge trading after a stop loss.") === "Your [win rate] fell; win rate matters. [Revenge trading] after a [stop loss].", mark("Your win rate fell; win rate matters. Revenge trading after a stop loss."));
  is("glossary: Arabic", mark("نسبة الربح ضعيفة بسبب صفقات الانتقام") === "[نسبة الربح] ضعيفة بسبب [صفقات الانتقام]");
  is("glossary: 'lots of' is not a lot", mark("lots of trades, 0.5 lots") === "lots of trades, [0.5 lots]", mark("lots of trades, 0.5 lots"));
}
{
  // 👍 / 👎 kept with the gist and length of the answer; a second tap takes it back
  const mem: Record<string, string> = {};
  (globalThis as unknown as { localStorage: Pick<Storage, "getItem" | "setItem"> }).localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
  keepTaste("## Short\nDo **this** now.", 1); keepTaste("A very long answer that went on and on", -1);
  let t = readTaste();
  is("taste: liked kept", t.liked.length === 1 && t.liked[0].gist === "Short Do this now." && t.liked[0].words === 5, JSON.stringify(t));
  is("taste: disliked kept", t.disliked.length === 1);
  keepTaste("## Short\nDo **this** now.", null); t = readTaste();
  is("taste: taken back", t.liked.length === 0);
  // a fresh question answered today comes back from the device; a day later it does not
  const k = fingerprint("en|null|why do i lose?|{}");
  keepAnswer(k, "Because…", ["Next?"], 1000);
  is("cache: same question within a day", cachedAnswer(k, 1000 + 3600e3)?.answer === "Because…");
  is("cache: gone after a day", cachedAnswer(k, 1000 + 864e5 + 1) === null);
  is("cache: another question misses", cachedAnswer(fingerprint("other"), 2000) === null);
  is("fingerprint: stable and different", fingerprint("a") === fingerprint("a") && fingerprint("a") !== fingerprint("b"));
  countToday(true, "2026-12-08"); countToday(true, "2026-12-08");
  is("daily count: counts the day", countToday(false, "2026-12-08") === 2 && countToday(false, "2026-12-09") === 0);
}
{
  // week by week: Monday to Sunday by entry day, oldest first, weeks before the window left out
  const mk = (no: number, d: string, pnl: number) => ({ key: `w${no}`, accountId: "a", no, symbol: "X", side: "long", qty: 1, entryTime: `${d}T09:00`, entryPrice: 1, exitTime: `${d}T10:00`, exitPrice: 1, pnl, returnPct: null, commission: 0, sl: null, tp: null, status: "closed" }) as Trade;
  const w = weeksOf([mk(1, "2026-08-03", 50), mk(2, "2026-11-23", -20), mk(3, "2026-11-29", 30), mk(4, "2026-11-30", 10)], "2026-12-02");
  is("weeks: two weeks in the last twelve", w.length === 2 && w[0].week === "2026-11-23" && w[1].week === "2026-11-30", JSON.stringify(w.map((x) => x.week)));
  t("weeks: first week's result", w[0].net, 10); t("weeks: first week's trades", w[0].trades, 2); t("weeks: without a stop", w[0].noStop, 2);
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

