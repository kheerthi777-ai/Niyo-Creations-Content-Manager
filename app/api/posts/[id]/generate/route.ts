import { getBrand } from "@/lib/brandstore";
import { channel } from "@/lib/channels";
import { generateImage } from "@/lib/imagegen";
import { getPost, saveImage, savePost } from "@/lib/store";
import type { ImageRun } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

// Runs image generation for a post: 1–4 variations in parallel, each with its own seed (or the
// look's locked seed / a given seed to recreate a past run). Every run is kept in post.runs.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await getPost((await params).id);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const count = Math.min(4, Math.max(1, Number(body.count) || 1));
  const brandSettings = await getBrand();
  const presetId = body.presetId ?? post.presetId ?? brandSettings.activePresetId;
  const preset = brandSettings.presets.find((p) => p.id === presetId) ?? null;
  const prompt: string = body.prompt ?? post.imagePrompt;
  // Frame layout shows a 3:2 photo; full-bleed layouts use the channel's own shape.
  const first = Object.keys(post.variants ?? {})[0] as Parameters<typeof channel>[0] | undefined;
  const size = (body.layout ?? post.layout) === "frame" ? { w: 1536, h: 1024 } : first ? { w: channel(first).size.w, h: channel(first).size.h } : { w: 1080, h: 1350 };

  const results = await Promise.allSettled(
    Array.from({ length: count }, (_, i) =>
      generateImage({ prompt, preset, seed: body.seed != null ? Number(body.seed) + i : undefined, width: size.w, height: size.h }),
    ),
  );
  const runs: ImageRun[] = [];
  const errors: string[] = [];
  for (const r of results) {
    if (r.status === "rejected") {
      errors.push(r.reason instanceof Error ? r.reason.message : String(r.reason));
      continue;
    }
    const url = await saveImage(`${post.id}-run`, r.value.data, r.value.contentType);
    runs.push({ id: Math.random().toString(36).slice(2, 10), url, prompt, seed: r.value.seed, provider: r.value.provider, presetId: preset?.id, createdAt: new Date().toISOString() });
  }
  if (!runs.length) return Response.json({ error: errors[0] ?? "Image generation failed" }, { status: 502 });
  post.runs = [...runs, ...(post.runs ?? [])].slice(0, 40);
  post.bgUrl = runs[0].url;
  post.seed = runs[0].seed;
  post.presetId = preset?.id;
  post.imagePrompt = prompt;
  post.updatedAt = new Date().toISOString();
  await savePost(post);
  return Response.json({ post, created: runs.length, errors });
}
