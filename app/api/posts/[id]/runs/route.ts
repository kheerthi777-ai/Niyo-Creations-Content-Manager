import { getBrand, saveBrand } from "@/lib/brandstore";
import { getPost, savePost } from "@/lib/store";

export const runtime = "nodejs";

// Pick a run as the post's image, and/or rate it. A kept run (rating 1) becomes a reference image
// of its brand look, which is how the look "learns": references feed Distill, Gemini conditioning and LoRA training.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await getPost((await params).id);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  const { runId, rating, select } = (await req.json()) as { runId: string; rating?: 1 | -1 | 0; select?: boolean };
  const run = post.runs?.find((r) => r.id === runId);
  if (!run) return Response.json({ error: "Run not found" }, { status: 404 });
  if (select) {
    post.bgUrl = run.url;
    post.seed = run.seed;
    post.imagePrompt = run.prompt;
  }
  if (rating !== undefined) {
    run.rating = rating === 0 ? undefined : rating;
    const b = await getBrand();
    const preset = b.presets.find((p) => p.id === (run.presetId ?? post.presetId ?? b.activePresetId));
    if (preset) {
      preset.references = preset.references.filter((u) => u !== run.url);
      if (rating === 1) preset.references = [run.url, ...preset.references].slice(0, 30);
      preset.updatedAt = new Date().toISOString();
      await saveBrand(b);
    }
  }
  post.updatedAt = new Date().toISOString();
  return Response.json(await savePost(post));
}
