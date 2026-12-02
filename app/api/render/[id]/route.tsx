import { ImageResponse } from "next/og";
import { promises as fs } from "fs";
import path from "path";
import { brand } from "@/lib/brand";
import { getPost, readLocalFile } from "@/lib/store";
import type { Post } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const c = brand.colors;
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 600; style: "normal" | "italic" }[]> | null = null;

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

function Lotus({ size, outline = c.gold }: { size: number; outline?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <path d="M100 150 C70 120 70 80 100 40 C130 80 130 120 100 150Z" fill={c.cream} stroke={outline} strokeWidth="3" />
      <path d="M100 150 C60 140 35 110 30 75 C65 80 90 105 100 150Z" fill="#9B6FC4" stroke={outline} strokeWidth="3" />
      <path d="M100 150 C140 140 165 110 170 75 C135 80 110 105 100 150Z" fill="#9B6FC4" stroke={outline} strokeWidth="3" />
      <path d="M100 150 C75 150 45 145 20 130 C50 118 80 128 100 150Z" fill={c.yellow} stroke={outline} strokeWidth="3" />
      <path d="M100 150 C125 150 155 145 180 130 C150 118 120 128 100 150Z" fill={c.yellow} stroke={outline} strokeWidth="3" />
    </svg>
  );
}

/** Splits the headline so its last word or two is set in italic indigo, as in the style guide. */
function headlineParts(text: string): [string, string] {
  const words = text.trim().split(/\s+/);
  if (words.length < 3) return ["", text];
  const tail = words.length > 5 ? 2 : 1;
  return [words.slice(0, -tail).join(" ") + " ", words.slice(-tail).join(" ")];
}

function headlineSize(text: string) {
  const n = text.length;
  if (n <= 30) return 84;
  if (n <= 50) return 74;
  if (n <= 70) return 64;
  return 56;
}

function PostImage({ post, bg }: { post: Post; bg: string | null }) {
  const [lead, tail] = headlineParts(post.headline);
  const size = headlineSize(post.headline);
  return (
    <div style={{ width: 1080, height: 1350, display: "flex", position: "relative", background: c.cream, fontFamily: "Inter" }}>
      <div style={{ position: "absolute", top: 28, left: 28, right: 28, bottom: 28, border: `2px solid ${c.gold}`, borderRadius: 6, display: "flex" }} />
      {/* Top bar: wordmark and kicker */}
      <div style={{ position: "absolute", top: 60, left: 80, right: 80, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Lotus size={44} />
          <div style={{ fontSize: 24, letterSpacing: 6, fontWeight: 600, color: c.purple }}>NIRAAMAYA</div>
        </div>
        <div style={{ fontSize: 18, letterSpacing: 3, color: c.indigo, maxWidth: 520, textAlign: "right" }}>
          {post.kicker.toUpperCase()}
        </div>
      </div>
      {/* Photo area */}
      <div
        style={{
          position: "absolute",
          top: 130,
          left: 80,
          width: 920,
          height: 614,
          borderRadius: 6,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundImage: `radial-gradient(circle at 70% 25%, rgba(255,210,0,0.55), rgba(255,210,0,0) 45%), linear-gradient(160deg, ${c.indigo} 0%, ${c.purple} 70%)`,
        }}
      >
        {bg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bg} width={920} height={614} style={{ objectFit: "cover", width: 920, height: 614 }} />
        ) : (
          <Lotus size={380} />
        )}
      </div>
      {/* Headline and supporting line */}
      <div style={{ position: "absolute", top: 784, left: 80, right: 80, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", flexWrap: "wrap", fontWeight: 600, fontSize: size, lineHeight: 1.04, color: c.purple }}>
          {/* One span per word: Satori wraps flex items, not inline runs. */}
          {[
            ...lead.split(/\s+/).filter(Boolean).map((w) => ({ w, it: false })),
            ...tail.split(/\s+/).filter(Boolean).map((w) => ({ w, it: true })),
          ].map(({ w, it }, i) => (
            <span
              key={i}
              style={{ fontFamily: it ? "CormorantItalic" : "Cormorant", color: it ? c.indigo : c.purple, marginRight: size * 0.24 }}
            >
              {w}
            </span>
          ))}
        </div>
        {post.subline ? (
          <div style={{ marginTop: 24, fontSize: 27, lineHeight: 1.45, color: c.charcoal, display: "flex" }}>{post.subline}</div>
        ) : null}
      </div>
      {/* Footer: CTA, tagline, handle watermark */}
      <div style={{ position: "absolute", bottom: 62, left: 80, right: 80, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", background: c.purple, color: c.cream, padding: "18px 30px", borderRadius: 40, fontSize: 22, fontWeight: 600 }}>
          {post.cta} ↗
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontFamily: "CormorantItalic", fontWeight: 600, fontSize: 30, color: c.gold }}>{post.tagline}</div>
          <div style={{ fontSize: 18, letterSpacing: 1, color: c.purple }}>{brand.handle}</div>
        </div>
      </div>
    </div>
  );
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await getPost(id);
  if (!post) return new Response("Not found", { status: 404 });
  const [fonts, bg] = await Promise.all([loadFonts(), backgroundDataUri(post.bgUrl)]);
  const download = new URL(req.url).searchParams.has("download");
  return new ImageResponse(<PostImage post={post} bg={bg} />, {
    width: brand.post.width,
    height: brand.post.height,
    fonts,
    headers: {
      "Cache-Control": "private, max-age=0, must-revalidate",
      ...(download ? { "Content-Disposition": `attachment; filename="niraamaya-day-${post.day.replace(/\W+/g, "")}.png"` } : {}),
    },
  });
}
