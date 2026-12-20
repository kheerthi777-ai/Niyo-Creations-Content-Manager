import { ImageResponse } from "next/og";
import { promises as fs } from "fs";
import path from "path";
import { brand } from "@/lib/brand";
import { channel as channelInfo } from "@/lib/channels";
import { slideView } from "@/lib/slides";
import { getPost, readLocalFile } from "@/lib/store";
import type { Channel, Layout, Post } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Renders a post as an image. ?channel= picks that channel's size, ?layout= overrides the layout,
// ?w=&h= sets a custom size, ?download names the file.
// Layouts: frame (v1 brand frame), fullbleed (photo with text over a purple veil), quote (typographic),
// split (photo beside text; landscape sizes always use split).

const c = brand.colors;
type Font = { name: string; data: Buffer; weight: 400 | 600; style: "normal" | "italic" };
let fontsPromise: Promise<Font[]> | null = null;

function loadFonts() {
  const dir = path.join(process.cwd(), "assets", "fonts");
  fontsPromise ??= Promise.all([
    fs.readFile(path.join(dir, "CormorantGaramond-SemiBold.ttf")).then((data) => ({ name: "Cormorant", data, weight: 600 as const, style: "normal" as const })),
    fs.readFile(path.join(dir, "CormorantGaramond-SemiBoldItalic.ttf")).then((data) => ({ name: "CormorantItalic", data, weight: 600 as const, style: "normal" as const })),
    fs.readFile(path.join(dir, "Inter-Regular.ttf")).then((data) => ({ name: "Inter", data, weight: 400 as const, style: "normal" as const })),
    fs.readFile(path.join(dir, "Inter-SemiBold.ttf")).then((data) => ({ name: "Inter", data, weight: 600 as const, style: "normal" as const })),
  ]);
  return fontsPromise;
}

async function backgroundDataUri(url?: string): Promise<string | null> {
  if (!url) return null;
  try {
    if (url.startsWith("/api/file/")) {
      const buf = await readLocalFile(url.replace("/api/file/", ""));
      return buf ? `data:image/png;base64,${buf.toString("base64")}` : null;
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "image/png";
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

function Lotus({ size, outline = c.gold, opacity = 1 }: { size: number; outline?: string; opacity?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" style={{ opacity }}>
      <path d="M100 150 C70 120 70 80 100 40 C130 80 130 120 100 150Z" fill={c.cream} stroke={outline} strokeWidth="3" />
      <path d="M100 150 C60 140 35 110 30 75 C65 80 90 105 100 150Z" fill="#9B6FC4" stroke={outline} strokeWidth="3" />
      <path d="M100 150 C140 140 165 110 170 75 C135 80 110 105 100 150Z" fill="#9B6FC4" stroke={outline} strokeWidth="3" />
      <path d="M100 150 C75 150 45 145 20 130 C50 118 80 128 100 150Z" fill={c.yellow} stroke={outline} strokeWidth="3" />
      <path d="M100 150 C125 150 155 145 180 130 C150 118 120 128 100 150Z" fill={c.yellow} stroke={outline} strokeWidth="3" />
    </svg>
  );
}

function words(text: string) {
  const all = text.trim().split(/\s+/).filter(Boolean);
  const tail = all.length < 3 ? 0 : all.length > 5 ? 2 : 1;
  return all.map((w, i) => ({ w, it: i >= all.length - tail }));
}

function Headline({ text, size, color = c.purple, accent = c.indigo, align = "left" }: { text: string; size: number; color?: string; accent?: string; align?: "left" | "center" }) {
  // One span per word: Satori wraps flex items, not inline runs.
  return (
    <div style={{ display: "flex", flexWrap: "wrap", fontWeight: 600, fontSize: size, lineHeight: 1.04, color, justifyContent: align === "center" ? "center" : "flex-start" }}>
      {words(text).map(({ w, it }, i) => (
        <span key={i} style={{ fontFamily: it ? "CormorantItalic" : "Cormorant", color: it ? accent : color, marginRight: size * 0.24 }}>
          {w}
        </span>
      ))}
    </div>
  );
}

function fit(text: string, base: number) {
  const n = text.length;
  return Math.round(base * (n <= 30 ? 1 : n <= 50 ? 0.88 : n <= 70 ? 0.76 : 0.67));
}

function Photo({ bg, w, h, radius }: { bg: string | null; w: number; h: number; radius: number }) {
  return (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: radius,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundImage: `radial-gradient(circle at 70% 25%, rgba(255,210,0,0.55), rgba(255,210,0,0) 45%), linear-gradient(160deg, ${c.indigo} 0%, ${c.purple} 70%)`,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {bg ? <img src={bg} width={w} height={h} style={{ objectFit: "cover", width: w, height: h }} /> : <Lotus size={Math.min(w, h) * 0.6} />}
    </div>
  );
}

function Footer({ post, s, dark = false }: { post: Post; s: number; dark?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
      <div style={{ display: "flex", background: dark ? c.yellow : c.purple, color: dark ? c.purple : c.cream, padding: `${18 * s}px ${30 * s}px`, borderRadius: 40 * s, fontSize: 22 * s, fontWeight: 600 }}>
        {post.cta} ↗
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
        <div style={{ fontFamily: "CormorantItalic", fontWeight: 600, fontSize: 30 * s, color: c.gold }}>{post.tagline}</div>
        <div style={{ fontSize: 18 * s, letterSpacing: 1, color: dark ? c.cream : c.purple }}>{brand.handle}</div>
      </div>
    </div>
  );
}

function Wordmark({ s, kicker, dark = false }: { s: number; kicker: string; dark?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 * s }}>
        <Lotus size={44 * s} />
        <div style={{ fontSize: 24 * s, letterSpacing: 6 * s, fontWeight: 600, color: dark ? c.cream : c.purple }}>NIRAAMAYA</div>
      </div>
      <div style={{ fontSize: 18 * s, letterSpacing: 3 * s, color: dark ? c.yellow : c.indigo, maxWidth: 520 * s, textAlign: "right" }}>{kicker.toUpperCase()}</div>
    </div>
  );
}

function render(post: Post, bg: string | null, W: number, H: number, layout: Layout) {
  const s = Math.min(W, H * 0.8) / 1080;
  const m = 80 * s;
  const landscape = W > H * 1.15;
  if (landscape) layout = "split";

  if (layout === "fullbleed") {
    return (
      <div style={{ width: W, height: H, display: "flex", position: "relative", background: c.purple, fontFamily: "Inter" }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex" }}>
          <Photo bg={bg} w={W} h={H} radius={0} />
        </div>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", backgroundImage: `linear-gradient(180deg, rgba(58,30,82,0.55) 0%, rgba(58,30,82,0) 22%, rgba(58,30,82,0) 40%, rgba(40,18,58,0.88) 72%, rgba(30,12,44,0.97) 100%)` }} />
        <div style={{ position: "absolute", top: 28 * s, left: 28 * s, right: 28 * s, bottom: 28 * s, border: `2px solid rgba(212,175,55,0.7)`, borderRadius: 6, display: "flex" }} />
        <div style={{ position: "absolute", top: 60 * s, left: m, right: m, display: "flex" }}>
          <Wordmark s={s} kicker={post.kicker} dark />
        </div>
        <div style={{ position: "absolute", left: m, right: m, bottom: 62 * s, display: "flex", flexDirection: "column", gap: 28 * s }}>
          <Headline text={post.headline} size={fit(post.headline, 92 * s)} color={c.cream} accent={c.yellow} />
          {post.subline ? <div style={{ fontSize: 28 * s, lineHeight: 1.45, color: "rgba(255,253,246,0.86)", display: "flex" }}>{post.subline}</div> : null}
          <div style={{ display: "flex", marginTop: 16 * s }}>
            <Footer post={post} s={s} dark />
          </div>
        </div>
      </div>
    );
  }

  if (layout === "quote") {
    return (
      <div style={{ width: W, height: H, display: "flex", position: "relative", background: c.cream, fontFamily: "Inter", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", top: 28 * s, left: 28 * s, right: 28 * s, bottom: 28 * s, border: `2px solid ${c.gold}`, borderRadius: 6, display: "flex" }} />
        <div style={{ position: "absolute", display: "flex", top: H * 0.5 - 380 * s, left: W / 2 - 380 * s }}>
          <Lotus size={760 * s} opacity={0.07} outline={c.purple} />
        </div>
        <div style={{ position: "absolute", top: 60 * s, left: m, right: m, display: "flex" }}>
          <Wordmark s={s} kicker={post.kicker} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: W - m * 2.4, gap: 34 * s }}>
          {bg ? (
            <div style={{ display: "flex", width: 220 * s, height: 220 * s, borderRadius: 999, overflow: "hidden", border: `3px solid ${c.gold}` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bg} width={220 * s} height={220 * s} style={{ objectFit: "cover" }} />
            </div>
          ) : null}
          <div style={{ fontFamily: "CormorantItalic", fontSize: 120 * s, color: c.gold, lineHeight: 0.5, display: "flex" }}>“</div>
          <Headline text={post.headline} size={fit(post.headline, 100 * s)} align="center" />
          <div style={{ width: 120 * s, height: 2, background: c.gold, display: "flex" }} />
          {post.subline ? <div style={{ fontSize: 28 * s, lineHeight: 1.5, color: c.charcoal, textAlign: "center", display: "flex" }}>{post.subline}</div> : null}
        </div>
        <div style={{ position: "absolute", bottom: 62 * s, left: m, right: m, display: "flex" }}>
          <Footer post={post} s={s} />
        </div>
      </div>
    );
  }

  if (layout === "split") {
    const horizontal = landscape;
    const photoW = horizontal ? W * 0.5 : W;
    const photoH = horizontal ? H : H * 0.5;
    const ts = horizontal ? Math.min(W * 0.5, H) / 900 : s;
    return (
      <div style={{ width: W, height: H, display: "flex", flexDirection: horizontal ? "row" : "column", background: c.cream, fontFamily: "Inter" }}>
        <Photo bg={bg} w={photoW} h={photoH} radius={0} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: horizontal ? W * 0.5 : W, height: horizontal ? H : H * 0.5, padding: `${56 * ts}px ${64 * ts}px`, borderLeft: horizontal ? `6px solid ${c.gold}` : "none", borderTop: horizontal ? "none" : `6px solid ${c.gold}` }}>
          <Wordmark s={ts * 0.9} kicker={post.kicker} />
          <div style={{ display: "flex", flexDirection: "column", gap: 20 * ts }}>
            <Headline text={post.headline} size={fit(post.headline, 84 * ts)} />
            {post.subline ? <div style={{ fontSize: 26 * ts, lineHeight: 1.45, color: c.charcoal, display: "flex" }}>{post.subline}</div> : null}
          </div>
          <Footer post={post} s={ts * 0.9} />
        </div>
      </div>
    );
  }

  // frame (v1)
  const photoH = Math.min(H * 0.455, (W - m * 2) * 0.667) * (H / W > 1.5 ? 1.45 : 1);
  return (
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: c.cream, fontFamily: "Inter" }}>
      <div style={{ position: "absolute", top: 28 * s, left: 28 * s, right: 28 * s, bottom: 28 * s, border: `2px solid ${c.gold}`, borderRadius: 6, display: "flex" }} />
      <div style={{ position: "absolute", top: 60 * s, left: m, right: m, display: "flex" }}>
        <Wordmark s={s} kicker={post.kicker} />
      </div>
      <div style={{ position: "absolute", top: 130 * s, left: m, display: "flex" }}>
        <Photo bg={bg} w={W - m * 2} h={photoH} radius={6} />
      </div>
      <div style={{ position: "absolute", top: 130 * s + photoH + 40 * s, left: m, right: m, display: "flex", flexDirection: "column" }}>
        <Headline text={post.headline} size={fit(post.headline, 84 * s)} />
        {post.subline ? <div style={{ marginTop: 24 * s, fontSize: 27 * s, lineHeight: 1.45, color: c.charcoal, display: "flex" }}>{post.subline}</div> : null}
      </div>
      <div style={{ position: "absolute", bottom: 62 * s, left: m, right: m, display: "flex" }}>
        <Footer post={post} s={s} />
      </div>
    </div>
  );
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const stored = await getPost(id);
  if (!stored) return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  // ?slide=n renders carousel slide n (0 is the cover).
  const slide = Math.max(0, Number(u.searchParams.get("slide")) || 0);
  const post = slideView(stored, slide);
  if (!post) return new Response("No such slide", { status: 404 });
  const ch = u.searchParams.get("channel") as Channel | null;
  const size = ch ? channelInfo(ch)?.size : null;
  const W = Number(u.searchParams.get("w")) || size?.w || brand.post.width;
  const H = Number(u.searchParams.get("h")) || size?.h || brand.post.height;
  const layout = (u.searchParams.get("layout") as Layout) || post.layout || "frame";
  const [fonts, bg] = await Promise.all([loadFonts(), backgroundDataUri(post.bgUrl)]);
  const download = u.searchParams.has("download");
  return new ImageResponse(render(post, bg, Math.min(W, 2000), Math.min(H, 2000), layout), {
    width: Math.min(W, 2000),
    height: Math.min(H, 2000),
    fonts,
    headers: {
      "Cache-Control": "private, max-age=0, must-revalidate",
      ...(download ? { "Content-Disposition": `attachment; filename="niraamaya-${post.id}${ch ? "-" + ch : ""}${slide ? "-" + (slide + 1) : ""}.png"` } : {}),
    },
  });
}
