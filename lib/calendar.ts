import ExcelJS from "exceljs";
import { brand } from "./brand";
import type { Post } from "./types";

// Reads a content calendar (Excel .xlsx or .csv) into posts.
// Column names are matched loosely, so both the Niyo playbook layout
// (Day, Phase, Platform, Format, Concept & Hook, Content (Caption), Hashtags, Script (VO/Text), Image Prompt)
// and the simpler spec layout (Hook, Caption, Tagline, Description, Hashtags, CTA) work.

type Field =
  | "day"
  | "date"
  | "phase"
  | "platform"
  | "format"
  | "hook"
  | "caption"
  | "description"
  | "hashtags"
  | "script"
  | "imagePrompt"
  | "tagline"
  | "cta";

const MATCHERS: [Field, RegExp][] = [
  ["imagePrompt", /image\s*prompt|visual|image\s*idea/i],
  ["hashtags", /hash\s*tag/i],
  ["tagline", /tag\s*line/i],
  ["cta", /\bcta\b|call\s*to\s*action/i],
  ["script", /script|on.?image\s*text|vo\b/i],
  ["hook", /hook|concept|headline|title/i],
  ["caption", /caption|content|copy/i],
  ["description", /description/i],
  ["phase", /phase|theme|pillar/i],
  ["platform", /platform|channel/i],
  ["format", /format|type/i],
  ["date", /date|publish|schedule/i],
  ["day", /^\s*day\s*$|^#$|^no\.?$/i],
];

export type Row = Partial<Record<Field, string>>;

export interface ParsedSheet {
  sheet: string;
  rows: Row[];
}

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    return "";
  }
  return String(v);
}

function mapHeader(cells: string[]): Map<number, Field> | null {
  const map = new Map<number, Field>();
  const used = new Set<Field>();
  cells.forEach((raw, i) => {
    const h = raw.trim();
    if (!h) return;
    for (const [field, re] of MATCHERS) {
      if (!used.has(field) && re.test(h)) {
        map.set(i, field);
        used.add(field);
        return;
      }
    }
  });
  return used.has("hook") || used.has("caption") ? map : null;
}

function tableToRows(table: string[][]): Row[] {
  // The header is the first of the top 10 rows that names a hook or caption column.
  for (let h = 0; h < Math.min(10, table.length); h++) {
    const map = mapHeader(table[h]);
    if (!map) continue;
    const rows: Row[] = [];
    for (const line of table.slice(h + 1)) {
      const row: Row = {};
      map.forEach((field, i) => {
        const val = (line[i] ?? "").trim();
        if (val) row[field] = val;
      });
      if (row.hook || row.caption) rows.push(row);
    }
    return rows;
  }
  return [];
}

export async function parseWorkbook(buf: ArrayBuffer, filename: string): Promise<ParsedSheet[]> {
  if (/\.csv$/i.test(filename)) {
    return [{ sheet: filename.replace(/\.csv$/i, ""), rows: tableToRows(parseCsv(new TextDecoder().decode(buf))) }];
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const out: ParsedSheet[] = [];
  wb.eachSheet((ws) => {
    const table: string[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const vals = row.values as ExcelJS.CellValue[]; // 1-based
      table[n - 1] = vals.slice(1).map(cellText);
    });
    for (let i = 0; i < table.length; i++) table[i] ??= [];
    const rows = tableToRows(table);
    if (rows.length) out.push({ sheet: ws.name, rows });
  });
  return out;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "x";

export function isInstagramSingleImage(r: Row) {
  const platform = (r.platform ?? "instagram").toLowerCase();
  const format = (r.format ?? "post").toLowerCase();
  const ig = /\big\b|insta/.test(platform);
  const single = /^(post|single|image|static|single image|feed post)/.test(format.trim());
  return ig && single;
}

function firstSentence(text: string, max = 150) {
  const clean = text.replace(/\s+/g, " ").trim();
  // Take whole sentences until the line is long enough to read as a supporting line.
  const sentences = clean.match(/[^.?!]+[.?!]+(\s|$)/g) ?? [clean];
  let s = "";
  for (const part of sentences) {
    if (s && (s + part).length > max) break;
    s += part;
    if (s.length >= 70) break;
  }
  s = s.trim() || clean;
  if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, "") + "…";
  return s;
}

export function rowToPost(r: Row, sheet: string, index: number): Post {
  const now = new Date().toISOString();
  const concept = r.hook ?? firstSentence(r.caption ?? "", 90);
  let kicker = "";
  let headline = concept;
  const colon = concept.indexOf(":");
  if (colon > 0 && colon < concept.length - 3) {
    kicker = concept.slice(0, colon).trim();
    headline = concept.slice(colon + 1).trim();
  }
  let subline = "";
  const script = (r.script ?? "").trim();
  if (/^text:/i.test(script)) subline = firstSentence(script.replace(/^text:\s*/i, ""), 160);
  else if (r.description) subline = firstSentence(r.description, 160);
  else if (r.caption) subline = firstSentence(r.caption, 160);

  const day = r.day ?? String(index + 1);
  return {
    id: `${slug(sheet)}-${slug(day)}-${index}`,
    day,
    date: r.date,
    phase: r.phase ?? "",
    platform: r.platform ?? "Instagram",
    format: r.format ?? "Post",
    concept,
    kicker,
    headline,
    subline,
    caption: r.caption ?? r.description ?? "",
    hashtags: r.hashtags ?? "",
    cta: r.cta ?? brand.defaultCta,
    tagline: r.tagline ?? brand.tagline,
    imagePrompt: r.imagePrompt ?? `A calm editorial wellness image that evokes: ${concept}`,
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
}

/** Turns a Google Sheets share link into its .xlsx export URL (works when the sheet is shared by link). */
export function googleSheetExportUrl(link: string): string | null {
  const m = link.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return m ? `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx` : null;
}
