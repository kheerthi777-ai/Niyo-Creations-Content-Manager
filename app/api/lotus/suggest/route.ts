import { generateJson } from "@/lib/ai";
import { getBrand, voiceBrief } from "@/lib/brandstore";
import { upcomingFestivals } from "@/lib/festivals";
import { listPosts } from "@/lib/store";
import { getDoc } from "@/lib/store";
import type { TrendItem } from "@/lib/trends";

export const runtime = "nodejs";
export const maxDuration = 60;

export interface Suggestion {
  headline: string;
  kicker: string;
  subline: string;
  hook: string;
  caption: string;
  hashtags: string;
  imagePrompt: string;
  kind: "image" | "carousel" | "video" | "story" | "text";
  channels: string[];
  date?: string;
  why: string;
  festivalId?: string;
  pillar: string;
  score: number;
}

// Lotus suggests the next posts: reads upcoming festivals, current trends, what's already planned,
// and the brand voice, then proposes ideas with a reason for each.
export async function POST(req: Request) {
  const started = Date.now();
  const { focus = "", count = 6, festivalId, trend } = await req.json().catch(() => ({}));
  const [b, posts, pulse] = await Promise.all([getBrand(), listPosts(), getDoc<{ google: TrendItem[] }>("pulse-cache")]);
  const fests = upcomingFestivals(new Date(), 45);
  const planned = posts.slice(-30).map((p) => `${p.date ?? p.day}: ${p.headline}`).join("\n");
  const today = new Date().toISOString().slice(0, 10);
  const prompt = `${voiceBrief(b)}

Today is ${today}. You plan social content for this brand across Instagram, LinkedIn, X, Facebook, Threads, YouTube Shorts and YouTube Community.
Upcoming moments (date, name, angle): ${fests.map((f) => `${f.date} ${f.name} [${f.id}] – ${f.angle}`).join("; ")}
${pulse?.google?.length ? `Trending searches in India right now: ${pulse.google.slice(0, 12).map((t) => t.title).join(", ")}. Only use a trend if it genuinely connects to wellbeing.` : ""}
Already planned (avoid repeating): ${planned || "nothing yet"}
${festivalId ? `Focus all ideas on the moment with id ${festivalId}.` : ""}${trend ? `Build ideas that ride this trend tastefully: ${trend}.` : ""}${focus ? `Extra direction: ${focus}` : ""}

Suggest ${count} posts. Mix formats (single image, carousel, reel/video, story, text-first for LinkedIn/X). Mix pillars. Hooks should break the scroll ("Are you living, or on autopilot?" energy). No medical claims.
Return JSON {"ideas":[{"headline": max 8 words for the image, "kicker": 1-3 word label, "subline": max 18 words, "hook": first line of caption, "caption": 60-120 word Instagram caption ending with the CTA, "hashtags": 8-12 hashtags, "imagePrompt": vivid photographic scene, no text in image, "kind": one of image|carousel|video|story|text, "channels": array from [instagram,facebook,linkedin,x,threads,youtube,youtube_community], "date": YYYY-MM-DD suggested publish date within the next 30 days, "why": one sentence on why this will work now, "festivalId": id if tied to a moment else null, "pillar": one of the pillars, "score": 1-100 predicted resonance}]}`;
  try {
    const { data, provider } = await generateJson<{ ideas: Suggestion[] }>(
      prompt,
      undefined,
      // Leave time for the offline fallback below; the route is cut off at 60s.
      Math.max(5_000, 52_000 - (Date.now() - started)),
    );
    return Response.json({ ideas: (data.ideas ?? []).slice(0, count), provider });
  } catch (e) {
    // Offline fallback: festival-led ideas so the screen is never empty.
    const ideas: Suggestion[] = fests.slice(0, count).map((f) => ({
      headline: f.name,
      kicker: f.kind === "wellness" ? "Wellbeing" : "Celebrate",
      subline: f.angle,
      hook: `${f.name} is coming. Here's a gentler way to meet it.`,
      caption: `${f.angle}\n\nBook your Discovery Session to begin your own journey to holistic wellbeing.`,
      hashtags: "#Niraamaya #HolisticWellbeing #MindBodyBalance #WellnessIndia",
      imagePrompt: `A serene ${f.name} scene with lotus, warm gold light and deep purple tones`,
      kind: f.weight === 3 ? "video" : "image",
      channels: ["instagram", "facebook", "linkedin"],
      date: f.date,
      why: `${f.name} falls on ${new Date(f.date).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}, a moment your audience is already thinking about.`,
      festivalId: f.id,
      pillar: "Rituals & festivals",
      score: 60 + f.weight * 10,
    }));
    return Response.json({ ideas, provider: "offline", warning: e instanceof Error ? e.message : String(e) });
  }
}
