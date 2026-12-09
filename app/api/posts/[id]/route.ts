import { deletePost, getPost, savePost } from "@/lib/store";
import { EDITABLE_KEYS, STATUSES, type Post } from "@/lib/types";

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
  if (!STATUSES.includes(next.status)) next.status = post.status;
  // Never let a client overwrite publishing results.
  for (const [ch, v] of Object.entries(next.variants ?? {})) {
    const old = post.variants?.[ch as keyof typeof post.variants];
    if (old?.status === "published" && v) Object.assign(v, { status: "published", publishedId: old.publishedId, publishedUrl: old.publishedUrl, publishedAt: old.publishedAt });
    else if (v && v.status !== "manual") v.status = v.enabled && v.scheduledAt ? "scheduled" : v.enabled ? "draft" : "off";
  }
  const anyScheduled = Object.values(next.variants ?? {}).some((v) => v?.status === "scheduled");
  if (anyScheduled && (next.status === "approved" || next.status === "draft")) next.status = "scheduled";
  next.updatedAt = new Date().toISOString();
  return Response.json(await savePost(next));
}

// Images are kept: they may be references in a brand look.
export async function DELETE(_: Request, { params }: Ctx) {
  const post = await getPost((await params).id);
  if (post) await deletePost(post.id);
  return Response.json({ ok: true });
}
