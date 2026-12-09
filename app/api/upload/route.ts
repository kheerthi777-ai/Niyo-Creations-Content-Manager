import { googleSheetExportUrl, isInstagramSingleImage, parseWorkbook, rowToPost } from "@/lib/calendar";
import { getPost, savePost } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

// Accepts an uploaded .xlsx/.csv file, or a Google Sheets link shared as "anyone with the link".
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const link = String(form.get("link") ?? "").trim();
  const onlyIgPosts = form.get("igonly") === "1";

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

  let sheets;
  try {
    sheets = await parseWorkbook(buf, name);
  } catch {
    return Response.json({ error: "Couldn't read that file. Use .xlsx or .csv." }, { status: 400 });
  }
  if (!sheets.length) return Response.json({ error: "No calendar found. The sheet needs a Hook or Caption column." }, { status: 400 });

  let added = 0;
  let kept = 0;
  let skipped = 0;
  for (const { sheet, rows } of sheets) {
    for (let i = 0; i < rows.length; i++) {
      if (onlyIgPosts && !isInstagramSingleImage(rows[i])) {
        skipped++;
        continue;
      }
      const post = rowToPost(rows[i], sheet, i);
      if (await getPost(post.id)) {
        kept++; // never overwrite edits already made in the app
        continue;
      }
      await savePost(post);
      added++;
    }
  }
  return Response.json({ added, kept, skipped, sheets: sheets.map((s) => s.sheet) });
}
