import { deleteImage, deletePost, listPosts } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await listPosts());
}

// Clears every post (used before loading a new month).
export async function DELETE() {
  const posts = await listPosts();
  for (const p of posts) {
    await deleteImage(p.bgUrl);
    await deletePost(p.id);
  }
  return Response.json({ deleted: posts.length });
}
