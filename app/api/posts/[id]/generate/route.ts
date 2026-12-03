import { generateBackground } from "@/lib/imagegen";
import { deleteImage, getPost, saveImage, savePost } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 120;

// Generates (or regenerates) the background image from the post's image prompt.
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await getPost((await params).id);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const img = await generateBackground(post.imagePrompt);
    const url = await saveImage(post.id, img.data, img.contentType);
    const old = post.bgUrl;
    post.bgUrl = url;
    post.updatedAt = new Date().toISOString();
    await savePost(post);
    await deleteImage(old);
    return Response.json(post);
  } catch (e) {
    console.error("Image generation failed for", post.id, e instanceof Error ? e.message : e);
    return Response.json({ error: e instanceof Error ? e.message : "Image generation failed" }, { status: 502 });
  }
}
