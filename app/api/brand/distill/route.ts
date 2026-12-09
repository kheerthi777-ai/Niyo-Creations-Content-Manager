import { generateJson } from "@/lib/ai";
import { getBrand, saveBrand } from "@/lib/brandstore";

export const runtime = "nodejs";
export const maxDuration = 60;

// "Distill the look": Gemini looks at the kept images of a look and rewrites its style description,
// moods and palette so new images converge on what was liked. Free (Gemini text/vision free tier).
export async function POST(req: Request) {
  const { presetId } = await req.json();
  const b = await getBrand();
  const preset = b.presets.find((p) => p.id === presetId);
  if (!preset) return Response.json({ error: "Look not found" }, { status: 404 });
  if (preset.references.length < 2) return Response.json({ error: "Keep at least 2 images in this look first (tap the heart on images you love)." }, { status: 400 });
  const images = (
    await Promise.all(
      preset.references.slice(0, 8).map(async (u) => {
        try {
          const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
          return { mimeType: r.headers.get("content-type") || "image/jpeg", data: Buffer.from(await r.arrayBuffer()).toString("base64") };
        } catch {
          return null;
        }
      }),
    )
  ).filter(Boolean) as { mimeType: string; data: string }[];
  try {
    const { data } = await generateJson<{ style: string; moods: string[]; palette: string[]; avoid: string; summary: string }>(
      `You are an art director training an image model on a wellness brand's visual language.
These ${images.length} images are ones the brand team LOVED. Current look description: "${preset.style}".
Study what they share: lighting, colour grading, subjects, props, textures, composition, camera/lens, depth of field, mood.
Return JSON: {"style": a 60-90 word image-generation style description that would reproduce this look on new subjects (no brand names, no text in image), "moods": 3-5 single words, "palette": 5 dominant hex colours, "avoid": comma list of things absent from these images that generators tend to add, "summary": one sentence in plain English describing what you learned}.`,
      images,
    );
    preset.style = data.style || preset.style;
    preset.moods = data.moods?.length ? data.moods.slice(0, 5) : preset.moods;
    preset.palette = data.palette?.length ? data.palette.slice(0, 6) : preset.palette;
    preset.avoid = data.avoid || preset.avoid;
    preset.updatedAt = new Date().toISOString();
    await saveBrand(b);
    return Response.json({ preset, summary: data.summary });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Distill failed" }, { status: 502 });
  }
}
