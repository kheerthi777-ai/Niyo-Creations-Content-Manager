import { getBrand } from "@/lib/brandstore";
import { generateImage } from "@/lib/imagegen";
import { saveImage } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 90;

// One-off image (Motion storyboards, Brand playground). Returns a stored URL.
export async function POST(req: Request) {
  const b = await req.json();
  if (!b.prompt) return Response.json({ error: "Write a prompt first." }, { status: 400 });
  const brand = await getBrand();
  const preset = b.presetId === "none" ? null : brand.presets.find((p) => p.id === (b.presetId ?? brand.activePresetId)) ?? null;
  try {
    const img = await generateImage({ prompt: b.prompt, preset, seed: b.seed, width: b.width ?? 1080, height: b.height ?? 1920, raw: b.raw });
    const url = await saveImage("frame", img.data, img.contentType);
    return Response.json({ url, seed: img.seed, provider: img.provider });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Image generation failed" }, { status: 502 });
  }
}
