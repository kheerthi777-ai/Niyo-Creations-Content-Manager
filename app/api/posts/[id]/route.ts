import { deleteImage, deletePost, getPost, savePost } from "@/lib/store";
import { EDITABLE_KEYS, type Post } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const post = await getPost((await params).id);
  return post ? Response.json(post) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const post = await getPost((await params).id);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json()) as Partial<Post>;
  const next: Post = { ...post };
  for (const k of EDITABLE_KEYS) {
    if (k in body) (next as unknown as Record<string, unknown>)[k] = body[k];
  }
  if (next.status !== "draft" && next.status !== "approved") next.status = post.status;
  next.updatedAt = new Date().toISOString();
  return Response.json(await savePost(next));
}

export async function DELETE(_: Request, { params }: Ctx) {
  const post = await getPost((await params).id);
  if (post) {
    await deleteImage(post.bgUrl);
    await deletePost(post.id);
  }
  return Response.json({ ok: true });
}
