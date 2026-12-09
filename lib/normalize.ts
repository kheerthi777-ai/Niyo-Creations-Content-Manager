import type { Channel, Post, PostKind, Variant } from "./types";

// Brings any stored post (v1 or v2) up to the v2 shape without losing anything.

function kindFromFormat(format: string): PostKind {
  const f = (format || "").toLowerCase();
  if (/reel|video|short/.test(f)) return "video";
  if (/carousel/.test(f)) return "carousel";
  if (/story/.test(f)) return "story";
  if (/text|thread|tweet/.test(f)) return "text";
  return "image";
}

export function channelsFromPlatform(platform: string): Channel[] {
  const p = (platform || "").toLowerCase();
  const out: Channel[] = [];
  if (/\big\b|insta/.test(p)) out.push("instagram");
  if (/facebook|\bfb\b/.test(p)) out.push("facebook");
  if (/linkedin/.test(p)) out.push("linkedin");
  if (/twitter|\bx\b/.test(p)) out.push("x");
  if (/threads/.test(p)) out.push("threads");
  if (/youtube|\byt\b|shorts/.test(p)) out.push(/community/.test(p) ? "youtube_community" : "youtube");
  if (/pinterest/.test(p)) out.push("pinterest");
  return out.length ? out : ["instagram"];
}

export function normalizePost(p: Post): Post {
  const post: Post = { ...p };
  post.kind ??= kindFromFormat(post.format);
  post.layout ??= "frame";
  post.runs ??= post.bgUrl
    ? [{ id: "v1", url: post.bgUrl, prompt: post.imagePrompt, provider: "v1", createdAt: post.updatedAt }]
    : [];
  if (!post.variants) {
    post.variants = {};
    for (const c of channelsFromPlatform(post.platform)) {
      const v: Variant = {
        enabled: true,
        text: post.caption,
        hashtags: post.hashtags,
        scheduledAt: post.scheduledAt,
        status: post.scheduledAt ? "scheduled" : "draft",
      };
      post.variants[c] = v;
    }
  }
  if (!["idea", "draft", "approved", "scheduled", "published", "failed"].includes(post.status)) post.status = "draft";
  return post;
}

/** Earliest scheduled time across enabled channels. */
export function nextSchedule(p: Post): string | undefined {
  const times = Object.values(p.variants ?? {})
    .filter((v) => v?.enabled && v.scheduledAt)
    .map((v) => v!.scheduledAt!) as string[];
  times.sort();
  return times[0] ?? p.scheduledAt;
}

export function enabledChannels(p: Post): Channel[] {
  return (Object.entries(p.variants ?? {}) as [Channel, Variant][]).filter(([, v]) => v?.enabled).map(([c]) => c);
}
