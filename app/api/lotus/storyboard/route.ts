import { generateJson } from "@/lib/ai";
import { getBrand, voiceBrief } from "@/lib/brandstore";
import { festivalById } from "@/lib/festivals";

export const runtime = "nodejs";
export const maxDuration = 60;

export interface Scene {
  text: string;
  sub?: string;
  imagePrompt: string;
  motion: "push" | "pull" | "pan-left" | "pan-right" | "drift" | "breathe";
  seconds: number;
}

// Script → storyboard, the way Niyo works: Lotus writes the scenes (on-screen words, image prompt,
// camera move, timing); the client then generates each frame and animates them into one clip.
export async function POST(req: Request) {
  const { prompt = "", festivalId, seconds = 12, scenes = 4 } = await req.json();
  const f = festivalById(festivalId);
  const b = await getBrand();
  const brief = f ? `A ${seconds}-second reel for ${f.name} (${f.date}). Angle: ${f.angle}. ${prompt}` : prompt;
  if (!brief.trim()) return Response.json({ error: "Describe the clip, or pick a festival." }, { status: 400 });
  try {
    const { data } = await generateJson<{ title: string; scenes: Scene[]; theme?: string; caption?: string }>(
      `${voiceBrief(b)}
Write a storyboard for a vertical 9:16 short video: ${brief}
Exactly ${scenes} scenes totalling ${seconds} seconds. The last scene is a calm end card with the CTA "Book your Discovery Session".
On-screen text: max 7 words per scene, poetic and clear. Image prompts: photographic, consistent subject and light across scenes so it feels like one film, vertical composition, no text in image, no faces of a founder.
Return JSON {"title": short title, "theme": one of diya|colors|petals|sun|moon|stars|snow|kite|lotus|breath|leaves|rain (particle mood), "caption": a 60-word caption with hashtags, "scenes":[{"text": on-screen words, "sub": optional small line, "imagePrompt": "...", "motion": one of push|pull|pan-left|pan-right|drift|breathe, "seconds": number}]}`,
    );
    return Response.json({ ...data, theme: data.theme ?? f?.motion ?? "lotus" });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Lotus couldn't storyboard right now." }, { status: 502 });
  }
}
