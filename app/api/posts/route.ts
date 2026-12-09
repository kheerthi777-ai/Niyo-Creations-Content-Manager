import { deleteImage, deletePost, listPosts, savePost } from "@/lib/store";
import { normalizePost } from "@/lib/normalize";
import { brand } from "@/lib/brand";
import type { Channel, Post } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await listPosts());
}

// Creates a post from the composer, a Lotus suggestion, a festival or a trend.
export async function POST(req: Request) {
  const b = (await req.json()) as Partial<Post> & { channels?: Channel[] };
  const now = new Date().toISOString();
  const id = `${(b.source ?? "manual").slice(0, 4)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const channels: Channel[] = b.channels?.length ? b.channels : ["instagram"];
  const caption = b.caption ?? "";
  const post: Post = normalizePost({
    id,
    day: b.day ?? "",
    date: b.date,
    phase: b.phase ?? "",
    platform: channels.join(", "),
    format: b.kind ?? "image",
    concept: b.concept ?? b.headline ?? "",
    kicker: b.kicker ?? "",
    headline: b.headline ?? "Untitled idea",
    subline: b.subline ?? "",
    caption,
    hashtags: b.hashtags ?? "",
    cta: b.cta ?? brand.defaultCta,
    tagline: b.tagline ?? brand.tagline,
    imagePrompt: b.imagePrompt ?? `A calm editorial wellness image that evokes: ${b.headline ?? "balance"}`,
    status: b.status ?? "draft",
    createdAt: now,
    updatedAt: now,
    kind: b.kind ?? "image",
    layout: b.layout ?? "frame",
    presetId: b.presetId,
    festivalId: b.festivalId,
    source: b.source ?? "manual",
    variants: Object.fromEntries(
      channels.map((c) => [c, { enabled: true, text: b.variants?.[c]?.text ?? caption, hashtags: b.variants?.[c]?.hashtags ?? b.hashtags ?? "", scheduledAt: b.variants?.[c]?.scheduledAt, status: b.variants?.[c]?.scheduledAt ? "scheduled" : "draft" }]),
    ),
  } as Post);
  return Response.json(await savePost(post));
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
