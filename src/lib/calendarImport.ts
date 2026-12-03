// The admin's one-time history import: the CSV written by tools/MizanCalendarExport.mq5 (MT5's own calendar), read
// into the rows the lean's replay needs. MT5 files every euro member's release under EUR with the bare title, so a
// member's title gets the country in front, ForexFactory-style ("German CPI y/y"): it then never mixes with the
// euro-area figure and matches FF's own wording for the same release.
import type { PastRelease } from "./leanAccuracy";

export interface ImportedRelease extends PastRelease { impact: string; actual: string; forecast: string; previous: string }
export interface CalendarImport { rows: ImportedRelease[]; skipped: number; from: string | null; to: string | null }

const EURO_MEMBER: Record<string, string> = {
  DE: "German", FR: "French", IT: "Italian", ES: "Spanish", NL: "Dutch", BE: "Belgian", AT: "Austrian",
  PT: "Portuguese", IE: "Irish", FI: "Finnish", GR: "Greek",
};
const HEADER = ["time", "currency", "country", "title", "impact", "actual", "forecast", "previous"];

/** One CSV line into its fields: commas split, double quotes wrap, "" is a quote inside. */
export function csvFields(line: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}

/** The title as the lean keys it: a euro member's release gets the country in front (unless it already says so). */
export function importTitle(title: string, currency: string, country: string): string {
  const name = currency.toUpperCase() === "EUR" && country && country.toUpperCase() !== "EU" ? EURO_MEMBER[country.toUpperCase()] ?? country.toUpperCase() : null;
  return name && !title.toLowerCase().startsWith(name.toLowerCase()) ? `${name} ${title}` : title;
}

/** Reads the export. Throws when the header is not the export's own; rows that cannot be used are counted, not kept. */
export function parseCalendarCsv(text: string): CalendarImport {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const head = csvFields(lines[0] ?? "").map((h) => h.trim().toLowerCase());
  if (HEADER.some((h, i) => head[i] !== h)) throw new Error("not a Mizan calendar export");
  const rows: ImportedRelease[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const [time, currency, country, title, impact, actual, forecast, previous] = csvFields(line).map((f) => f.trim());
    if (!time || isNaN(Date.parse(time)) || !/^[A-Z]{3}$/.test(currency ?? "") || !title || !actual) { skipped++; continue; }
    rows.push({ time, currency, title: importTitle(title, currency, country ?? ""), impact: impact ?? "", actual, forecast: forecast ?? "", previous: previous ?? "" });
  }
  rows.sort((a, b) => a.time.localeCompare(b.time));
  return { rows, skipped, from: rows[0]?.time ?? null, to: rows[rows.length - 1]?.time ?? null };
}
