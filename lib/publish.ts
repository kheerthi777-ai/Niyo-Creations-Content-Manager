import sharp from "sharp";
import { appUrl } from "./auth";
import { captionFor } from "./caption";
import { isCarousel, slideCount } from "./slides";
import { saveImage, savePost } from "./store";
import type { Channel, Post, Variant } from "./types";
import { getTokens, setTokens, type Tokens } from "./vault";

// Direct publishing to each channel's official API. Every function takes the post + its variant and
// returns the published id/url, or throws an Error whose message is shown to the person as-is.

const GRAPH = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v23.0"}`;

type Result = { id: string; url?: string };

// ---------- media ----------

/** Renders the post for a channel and stores it as a public JPEG (Instagram accepts only JPEG). */
export async function mediaFor(post: Post, ch: Channel, origin: string, slide = 0): Promise<{ url: string; buf: Buffer }> {
  const res = await fetch(`${origin}/api/render/${post.id}?channel=${ch}${slide ? `&slide=${slide}` : ""}&v=${Date.now()}`);
  if (!res.ok) throw new Error(`Couldn't render ${slide ? `slide ${slide + 1}` : "the image"} (${res.status}).`);
  const png = Buffer.from(await res.arrayBuffer());
  const jpg = await sharp(png).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  const url = await saveImage(`publish-${post.id}-${ch}${slide ? `-s${slide}` : ""}`, jpg, "image/jpeg");
  return { url: url.startsWith("/") ? origin + url : url, buf: jpg };
}

const text = (v: Variant, ch: Channel) => captionFor(v, ch);

async function j(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.error?.message || body?.message || body?.detail || body?.title || JSON.stringify(body).slice(0, 300);
    throw new Error(`${res.status}: ${msg}`);
  }
  return body;
}

// ---------- credentials ----------

async function meta() {
  if (process.env.META_ACCESS_TOKEN) {
    return {
      token: process.env.META_ACCESS_TOKEN,
      igUser: process.env.IG_USER_ID,
      pageId: process.env.FB_PAGE_ID,
      pageToken: process.env.FB_PAGE_TOKEN || process.env.META_ACCESS_TOKEN,
    };
  }
  const t = await getTokens("meta");
  if (!t) throw new Error("Instagram and Facebook aren't connected yet. Open Channels to connect them.");
  return { token: t.account?.pageToken || t.accessToken, igUser: t.account?.igUserId, pageId: t.account?.pageId, pageToken: t.account?.pageToken };
}

// ---------- Instagram ----------

async function igWait(container: string, token: string, maxMs = 50_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const s = await j(await fetch(`${GRAPH()}/${container}?fields=status_code,status&access_token=${token}`));
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR") throw new Error(`Instagram couldn't process the media: ${s.status}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("Instagram is still processing the video; it will be retried on the next scheduler run.");
}

async function instagram(post: Post, v: Variant, origin: string): Promise<Result> {
  const m = await meta();
  if (!m.igUser) throw new Error("No Instagram business account is linked to the connected Facebook Page.");
  const caption = text(v, "instagram");
  let params: Record<string, string>;
  if (post.kind === "video" || (post.kind === "story" && post.videoUrl)) {
    if (!post.videoUrl) throw new Error("This post has no video yet. Make one in Motion first.");
    params = { media_type: post.kind === "story" ? "STORIES" : "REELS", video_url: post.videoUrl, caption, share_to_feed: "true" };
  } else if (isCarousel(post)) {
    // Carousel: one child container per slide (cover first), then the album container.
    const children: string[] = [];
    for (let i = 0; i < slideCount(post); i++) {
      const { url } = await mediaFor(post, "instagram", origin, i);
      const child = await j(await fetch(`${GRAPH()}/${m.igUser}/media`, { method: "POST", body: new URLSearchParams({ image_url: url, is_carousel_item: "true", access_token: m.token }) }));
      children.push(child.id);
    }
    for (const id of children) await igWait(id, m.token);
    params = { media_type: "CAROUSEL", children: children.join(","), caption };
  } else {
    const { url } = await mediaFor(post, "instagram", origin);
    params = post.kind === "story" ? { media_type: "STORIES", image_url: url } : { image_url: url, caption };
  }
  const c = await j(await fetch(`${GRAPH()}/${m.igUser}/media`, { method: "POST", body: new URLSearchParams({ ...params, access_token: m.token }) }));
  await igWait(c.id, m.token);
  const pub = await j(await fetch(`${GRAPH()}/${m.igUser}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: m.token }) }));
  const link = await fetch(`${GRAPH()}/${pub.id}?fields=permalink&access_token=${m.token}`).then((r) => r.json()).catch(() => ({}));
  return { id: pub.id, url: link?.permalink };
}

// ---------- Facebook Page ----------

async function facebook(post: Post, v: Variant, origin: string): Promise<Result> {
  const m = await meta();
  if (!m.pageId || !m.pageToken) throw new Error("No Facebook Page is connected.");
  const message = text(v, "facebook");
  let out;
  if (post.kind === "video" && post.videoUrl) {
    out = await j(await fetch(`${GRAPH()}/${m.pageId}/videos`, { method: "POST", body: new URLSearchParams({ file_url: post.videoUrl, description: message, access_token: m.pageToken }) }));
  } else if (post.kind === "text") {
    out = await j(await fetch(`${GRAPH()}/${m.pageId}/feed`, { method: "POST", body: new URLSearchParams({ message, access_token: m.pageToken }) }));
  } else if (isCarousel(post)) {
    // Multi-photo post: upload each slide unpublished, then one feed post that attaches them all.
    const body = new URLSearchParams({ message, access_token: m.pageToken });
    for (let i = 0; i < slideCount(post); i++) {
      const { url } = await mediaFor(post, "facebook", origin, i);
      const photo = await j(await fetch(`${GRAPH()}/${m.pageId}/photos`, { method: "POST", body: new URLSearchParams({ url, published: "false", access_token: m.pageToken }) }));
      body.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: photo.id }));
    }
    out = await j(await fetch(`${GRAPH()}/${m.pageId}/feed`, { method: "POST", body }));
  } else {
    const { url } = await mediaFor(post, "facebook", origin);
    out = await j(await fetch(`${GRAPH()}/${m.pageId}/photos`, { method: "POST", body: new URLSearchParams({ url, message, access_token: m.pageToken }) }));
  }
  const id = out.post_id || out.id;
  return { id, url: `https://www.facebook.com/${id}` };
}

// ---------- LinkedIn ----------

async function linkedin(post: Post, v: Variant, origin: string): Promise<Result> {
  const t = process.env.LINKEDIN_ACCESS_TOKEN
    ? { accessToken: process.env.LINKEDIN_ACCESS_TOKEN, account: { urn: process.env.LINKEDIN_AUTHOR_URN || "" } }
    : await getTokens("linkedin");
  if (!t?.accessToken) throw new Error("LinkedIn isn't connected yet. Open Channels to connect it.");
  const author = t.account?.urn;
  if (!author) throw new Error("LinkedIn author is unknown. Reconnect LinkedIn.");
  const headers = {
    Authorization: `Bearer ${t.accessToken}`,
    "LinkedIn-Version": process.env.LINKEDIN_VERSION || "202510",
    "X-Restli-Protocol-Version": "2.0.0",
    "Content-Type": "application/json",
  };
  let content: unknown;
  if (post.kind !== "text") {
    const { buf } = await mediaFor(post, "linkedin", origin);
    const init = await j(await fetch("https://api.linkedin.com/rest/images?action=initializeUpload", { method: "POST", headers, body: JSON.stringify({ initializeUploadRequest: { owner: author } }) }));
    const up = await fetch(init.value.uploadUrl, { method: "PUT", headers: { Authorization: `Bearer ${t.accessToken}` }, body: new Uint8Array(buf) });
    if (!up.ok) throw new Error(`LinkedIn image upload failed (${up.status}).`);
    content = { media: { id: init.value.image, altText: post.headline } };
  }
  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers,
    body: JSON.stringify({
      author,
      commentary: text(v, "linkedin").replace(/[(){}[\]<>@|~_*#]/g, (c) => (c === "#" ? "#" : `\\${c}`)),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
      ...(content ? { content } : {}),
    }),
  });
  if (!res.ok) await j(res);
  const id = res.headers.get("x-restli-id") || "";
  return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : undefined };
}

// ---------- X ----------

async function xToken(): Promise<string> {
  const t = await getTokens("x");
  if (!t) throw new Error("X isn't connected yet. Open Channels to connect it.");
  if (t.expiresAt && Date.parse(t.expiresAt) - Date.now() > 60e3) return t.accessToken;
  if (!t.refreshToken) return t.accessToken;
  const basic = Buffer.from(`${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`).toString("base64");
  const r = await j(
    await fetch("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refreshToken }),
    }),
  );
  const next: Tokens = { ...t, accessToken: r.access_token, refreshToken: r.refresh_token || t.refreshToken, expiresAt: new Date(Date.now() + r.expires_in * 1000).toISOString() };
  await setTokens("x", next);
  return next.accessToken;
}

async function x(post: Post, v: Variant, origin: string): Promise<Result> {
  const token = await xToken();
  const parts = text(v, "x").split(/\n-{3,}\n/).map((s) => s.trim()).filter(Boolean);
  let mediaId: string | undefined;
  if (post.kind !== "text") {
    const { buf } = await mediaFor(post, "x", origin);
    const form = new FormData();
    form.append("media", new Blob([new Uint8Array(buf)], { type: "image/jpeg" }), "post.jpg");
    form.append("media_category", "tweet_image");
    const up = await j(await fetch("https://api.x.com/2/media/upload", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form }));
    mediaId = up?.data?.id || up?.media_id_string;
  }
  let first = "";
  let prev = "";
  for (let i = 0; i < parts.length; i++) {
    const body: Record<string, unknown> = { text: parts[i].slice(0, 280) };
    if (i === 0 && mediaId) body.media = { media_ids: [mediaId] };
    if (prev) body.reply = { in_reply_to_tweet_id: prev };
    const r = await j(await fetch("https://api.x.com/2/tweets", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    prev = r.data.id;
    if (!first) first = prev;
  }
  return { id: first, url: `https://x.com/i/web/status/${first}` };
}

// ---------- Threads ----------

async function threads(post: Post, v: Variant, origin: string): Promise<Result> {
  const token = process.env.THREADS_ACCESS_TOKEN;
  const user = process.env.THREADS_USER_ID;
  if (!token || !user) throw new Error("Threads needs THREADS_ACCESS_TOKEN and THREADS_USER_ID in Vercel.");
  const base = "https://graph.threads.net/v1.0";
  const params: Record<string, string> = { text: text(v, "threads").slice(0, 500), access_token: token };
  if (post.kind === "video" && post.videoUrl) Object.assign(params, { media_type: "VIDEO", video_url: post.videoUrl });
  else if (post.kind !== "text") Object.assign(params, { media_type: "IMAGE", image_url: (await mediaFor(post, "threads", origin)).url });
  else params.media_type = "TEXT";
  const c = await j(await fetch(`${base}/${user}/threads`, { method: "POST", body: new URLSearchParams(params) }));
  await new Promise((r) => setTimeout(r, post.kind === "video" ? 20000 : 4000));
  const p = await j(await fetch(`${base}/${user}/threads_publish`, { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: token }) }));
  return { id: p.id };
}

// ---------- YouTube ----------

async function googleToken(): Promise<string> {
  const t = await getTokens("google");
  if (!t?.refreshToken) throw new Error("YouTube isn't connected yet. Open Channels to connect it.");
  if (t.expiresAt && Date.parse(t.expiresAt) - Date.now() > 60e3) return t.accessToken;
  const r = await j(
    await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, refresh_token: t.refreshToken, grant_type: "refresh_token" }),
    }),
  );
  await setTokens("google", { ...t, accessToken: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000).toISOString() });
  return r.access_token;
}

async function youtube(post: Post, v: Variant): Promise<Result> {
  if (!post.videoUrl) throw new Error("YouTube Shorts need a video. Make one in Motion first.");
  const token = await googleToken();
  const video = Buffer.from(await (await fetch(post.videoUrl)).arrayBuffer());
  const title = (v.title || post.headline).slice(0, 95) + " #Shorts";
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(video.length) },
    body: JSON.stringify({
      snippet: { title, description: text(v, "youtube"), categoryId: "26", tags: (v.hashtags || "").replace(/#/g, "").split(/\s+/).filter(Boolean).slice(0, 15) },
      status: { privacyStatus: process.env.YOUTUBE_PRIVACY || "public", selfDeclaredMadeForKids: false },
    }),
  });
  if (!init.ok) await j(init);
  const up = await j(await fetch(init.headers.get("location")!, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: new Uint8Array(video) }));
  return { id: up.id, url: `https://youtube.com/shorts/${up.id}` };
}

// ---------- Pinterest ----------

async function pinterest(post: Post, v: Variant, origin: string): Promise<Result> {
  const token = process.env.PINTEREST_ACCESS_TOKEN;
  const board = process.env.PINTEREST_BOARD_ID;
  if (!token || !board) throw new Error("Pinterest needs PINTEREST_ACCESS_TOKEN and PINTEREST_BOARD_ID in Vercel.");
  const { url } = await mediaFor(post, "pinterest", origin);
  const r = await j(
    await fetch("https://api.pinterest.com/v5/pins", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ board_id: board, title: post.headline.slice(0, 100), description: v.text.slice(0, 500), alt_text: post.headline, link: process.env.BOOKING_URL || undefined, media_source: { source_type: "image_url", url } }),
    }),
  );
  return { id: r.id, url: `https://www.pinterest.com/pin/${r.id}` };
}

// ---------- dispatcher ----------

const PUBLISHERS: Partial<Record<Channel, (p: Post, v: Variant, origin: string) => Promise<Result>>> = {
  instagram,
  facebook,
  linkedin,
  x,
  threads,
  youtube,
  pinterest,
};

export async function publishVariant(post: Post, ch: Channel, req?: Request): Promise<Post> {
  const v = post.variants?.[ch];
  if (!v) throw new Error("That channel isn't on this post.");
  const fn = PUBLISHERS[ch];
  if (!fn) {
    v.status = "manual";
    v.error = undefined;
    await savePost(post);
    return post;
  }
  v.status = "publishing";
  try {
    const r = await fn(post, v, appUrl(req));
    v.status = "published";
    v.publishedId = r.id;
    v.publishedUrl = r.url;
    v.publishedAt = new Date().toISOString();
    v.error = undefined;
  } catch (e) {
    v.status = "failed";
    v.error = e instanceof Error ? e.message : String(e);
  }
  const all = Object.values(post.variants ?? {}).filter((x) => x?.enabled);
  if (all.every((x) => x!.status === "published" || x!.status === "manual")) post.status = "published";
  else if (all.some((x) => x!.status === "failed")) post.status = "failed";
  post.updatedAt = new Date().toISOString();
  await savePost(post);
  return post;
}

/** Which channels can publish right now (credentials present), without calling any API. */
export async function channelReadiness(): Promise<Record<Channel, { ready: boolean; account?: string; how: "env" | "oauth" | "none" | "assist"; appKeys: boolean; expiresAt?: string }>> {
  const [m, li, xx, g] = await Promise.all([getTokens("meta"), getTokens("linkedin"), getTokens("x"), getTokens("google")]);
  const e = process.env;
  return {
    instagram: { ready: Boolean(e.META_ACCESS_TOKEN && e.IG_USER_ID) || Boolean(m?.account?.igUserId), account: m?.account?.igName, how: e.META_ACCESS_TOKEN ? "env" : m ? "oauth" : "none", appKeys: Boolean(e.META_APP_ID && e.META_APP_SECRET) },
    facebook: { ready: Boolean(e.META_ACCESS_TOKEN && e.FB_PAGE_ID) || Boolean(m?.account?.pageId), account: m?.account?.pageName, how: e.META_ACCESS_TOKEN ? "env" : m ? "oauth" : "none", appKeys: Boolean(e.META_APP_ID && e.META_APP_SECRET) },
    linkedin: { ready: Boolean(e.LINKEDIN_ACCESS_TOKEN && e.LINKEDIN_AUTHOR_URN) || Boolean(li), account: li?.name, how: e.LINKEDIN_ACCESS_TOKEN ? "env" : li ? "oauth" : "none", appKeys: Boolean(e.LINKEDIN_CLIENT_ID && e.LINKEDIN_CLIENT_SECRET), expiresAt: li?.expiresAt },
    x: { ready: Boolean(xx), account: xx?.name, how: xx ? "oauth" : "none", appKeys: Boolean(e.X_CLIENT_ID && e.X_CLIENT_SECRET) },
    threads: { ready: Boolean(e.THREADS_ACCESS_TOKEN && e.THREADS_USER_ID), how: e.THREADS_ACCESS_TOKEN ? "env" : "none", appKeys: true },
    youtube: { ready: Boolean(g?.refreshToken), account: g?.name, how: g ? "oauth" : "none", appKeys: Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET) },
    youtube_community: { ready: true, how: "assist", appKeys: true },
    pinterest: { ready: Boolean(e.PINTEREST_ACCESS_TOKEN && e.PINTEREST_BOARD_ID), how: e.PINTEREST_ACCESS_TOKEN ? "env" : "none", appKeys: true },
  };
}
