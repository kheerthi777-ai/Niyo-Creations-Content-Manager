import { getPost, savePost } from "@/lib/store";

export const runtime = "nodejs";

// Attach a rendered clip to a post (turns it into a Reel / Short).
export async function POST(req: Request) {
  const { postId, videoUrl } = await req.json();
  const post = await getPost(postId);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  post.videoUrl = videoUrl;
  post.kind = "video";
  post.updatedAt = new Date().toISOString();
  return Response.json(await savePost(post));
}
