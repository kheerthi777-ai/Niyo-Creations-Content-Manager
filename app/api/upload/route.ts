import { googleSheetExportUrl, isInstagramSingleImage, parseWorkbook, rowToPost } from "@/lib/calendar";
import { baselineGrid, bestSlots, takenTimes } from "@/lib/besttime";
import { normalizePost } from "@/lib/normalize";
import { slidesFromCaption } from "@/lib/slides";
import { getPost, listPosts, savePost } from "@/lib/store";
import type { Channel, Post } from "@/lib/types";

function addDays(ymd: string, n: number) {
  const d = new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5);
  return d.toISOString().slice(0, 10);
}
function dayNumber(day: string | undefined, fallback: number) {
  const n = parseInt(String(day ?? "").replace(/\D+/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const runtime = "nodejs";
export const maxDuration = 60;

// Accepts an uploaded .xlsx/.csv file, or a Google Sheets link shared as "anyone with the link".
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const link = String(form.get("link") ?? "").trim();
  const onlyIgPosts = form.get("igonly") === "1";
  // Launch-week options: which tab, how many days, the date Day 1 lands on, where it all posts, and scheduling.
  const tab = String(form.get("sheet") ?? "").trim().toLowerCase();
  const maxDays = Math.max(0, Number(form.get("days")) || 0);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(String(form.get("start") ?? "")) ? String(form.get("start")) : "";
  const igfb = form.get("channels") === "igfb";
  const schedule = form.get("schedule") === "1";

  let buf: ArrayBuffer;
  let name: string;
  if (file instanceof File && file.size > 0) {
    buf = await file.arrayBuffer();
    name = file.name;
  } else if (link) {
    const url = googleSheetExportUrl(link);
    if (!url) return Response.json({ error: "That doesn't look like a Google Sheets link." }, { status: 400 });
    const res = await fetch(url, { redirect: "follow" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || type.includes("text/html")) {
      return Response.json(
        { error: "Couldn't open that sheet. Share it as 'Anyone with the link can view', or download it as .xlsx and upload the file." },
        { status: 400 },
      );
    }
    buf = await res.arrayBuffer();
    name = "sheet.xlsx";
  } else {
    return Response.json({ error: "Choose a file or paste a Google Sheets link." }, { status: 400 });
  }

  let sheets: Awaited<ReturnType<typeof parseWorkbook>>;
  try {
    sheets = await parseWorkbook(buf, name);
  } catch {
    return Response.json({ error: "Couldn't read that file. Use .xlsx or .csv." }, { status: 400 });
  }
  if (!sheets.length) return Response.json({ error: "No calendar found. The sheet needs a Hook or Caption column." }, { status: 400 });
  if (tab) {
    sheets = sheets.filter((s) => s.sheet.toLowerCase().includes(tab));
    if (!sheets.length) return Response.json({ error: `No tab with "${tab}" in its name has a calendar.` }, { status: 400 });
  }
  const existing = schedule ? await listPosts() : [];
  const taken: Partial<Record<Channel, string[]>> = {};

  let added = 0;
  let kept = 0;
  let skipped = 0;
  for (const { sheet, rows } of sheets) {
    for (let i = 0; i < rows.length; i++) {
      if (onlyIgPosts && !isInstagramSingleImage(rows[i])) {
        skipped++;
        continue;
      }
      const n = dayNumber(rows[i].day, i + 1);
      if (maxDays && n > maxDays) {
        skipped++;
        continue;
      }
      const raw = rowToPost(rows[i], sheet, i);
      if (await getPost(raw.id)) {
        kept++; // never overwrite edits already made in the app
        continue;
      }
      if (start) raw.date = addDays(start, n - 1);
      if (igfb) raw.platform = "Instagram, Facebook";
      const post: Post = normalizePost({ ...raw, source: "calendar" });
      // A carousel row whose caption lists its points ("1. … 2. …") gets one slide per point.
      if (post.kind === "carousel" && !post.slides?.length) {
        const pts = slidesFromCaption(post.caption);
        if (pts.length) post.slides = pts.map((text) => ({ text }));
      }
      if (schedule && post.date) {
        for (const ch of Object.keys(post.variants ?? {}) as Channel[]) {
          const v = post.variants![ch]!;
          taken[ch] ??= takenTimes(existing, ch);
          const slot = bestSlots(ch, { grid: baselineGrid(ch), onDate: post.date, days: 400, taken: taken[ch], count: 1 })[0];
          if (!slot) continue;
          v.scheduledAt = slot.at;
          v.status = "scheduled";
          taken[ch]!.push(slot.at);
        }
        if (Object.values(post.variants ?? {}).some((v) => v?.status === "scheduled")) post.status = "scheduled";
      }
      await savePost(post);
      added++;
    }
  }
  return Response.json({ added, kept, skipped, sheets: sheets.map((s) => s.sheet) });
}
