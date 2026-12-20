import { getPost, savePost } from "@/lib/store";
import type { Channel } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// "Posted by hand": records that a channel's version went out from the phone, so the scheduler
// never posts it a second time. { channel, url? } marks it; { channel, undo: true } puts it back.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await getPost((await params).id);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { channel?: Channel; url?: string; undo?: boolean };
  const v = b.channel ? post.variants?.[b.channel] : undefined;
  if (!v) return Response.json({ error: "That channel isn't on this post." }, { status: 400 });

  if (b.undo) {
    if (v.publishedId !== "by-hand") return Response.json({ error: "Only a post marked by hand can be unmarked." }, { status: 400 });
    v.status = v.enabled && v.scheduledAt ? "scheduled" : v.enabled ? "draft" : "off";
    v.publishedId = v.publishedUrl = v.publishedAt = undefined;
  } else {
    if (v.status === "published" && v.publishedId !== "by-hand") return Response.json({ error: "This one was already published by the app." }, { status: 400 });
    const url = (b.url ?? "").trim();
    if (url && !/^https:\/\/[^\s]+$/i.test(url)) return Response.json({ error: "The link should start with https://" }, { status: 400 });
    v.status = "published";
    v.publishedId = "by-hand";
    v.publishedUrl = url || undefined;
    v.publishedAt = new Date().toISOString();
    v.error = undefined;
  }

  const all = Object.values(post.variants ?? {}).filter((x) => x?.enabled);
  if (all.length && all.every((x) => x!.status === "published" || x!.status === "manual")) post.status = "published";
  else if (all.some((x) => x!.status === "scheduled")) post.status = "scheduled";
  else if (post.status === "published") post.status = "approved";
  post.updatedAt = new Date().toISOString();
  return Response.json(await savePost(post));
}
