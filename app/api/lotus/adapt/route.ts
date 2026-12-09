import { generateJson } from "@/lib/ai";
import { getBrand, voiceBrief } from "@/lib/brandstore";
import { CHANNELS } from "@/lib/channels";
import type { Channel } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// One idea → native copy for each channel (IG caption, LinkedIn story, X thread, YT Shorts title, …).
export async function POST(req: Request) {
  const { headline, caption, concept, channels } = (await req.json()) as { headline: string; caption: string; concept?: string; channels: Channel[] };
  const b = await getBrand();
  const specs = CHANNELS.filter((c) => channels.includes(c.id)).map((c) => {
    const rules: Record<Channel, string> = {
      instagram: "120-220 words, line breaks, emoji sparingly, end with CTA, 10-15 hashtags separately",
      facebook: "80-150 words, conversational, a question to invite comments, 2-3 hashtags",
      linkedin: "Professional storytelling, 120-220 words, short paragraphs, a contrarian or data-led first line, lessons for high-achievers, 3 hashtags, no emoji walls",
      x: "A thread of 2-4 tweets, each under 270 characters, separated by a line containing only ---, punchy first tweet, no links",
      threads: "Under 450 characters, warm and conversational, no hashtags",
      youtube: "Shorts description 2-3 lines plus a 'title' field under 70 characters",
      youtube_community: "Community post under 400 characters, ideally a question or poll-style prompt with 2-4 options listed",
      pinterest: "Pin description under 400 characters, keyword-rich, plus a 'title' under 90 characters",
    };
    return `${c.id}: ${rules[c.id]} (max ${c.limit} chars)`;
  });
  try {
    const { data } = await generateJson<Record<string, { text: string; hashtags?: string; title?: string }>>(
      `${voiceBrief(b)}
Adapt this one idea into native posts for each channel. Same message, written the way each platform's best creators write.
Headline: ${headline}
Concept: ${concept ?? ""}
Source caption: ${caption}
Channel rules:
${specs.join("\n")}
Return JSON keyed by channel id: {"instagram": {"text": "...", "hashtags": "#a #b"}, "x": {"text": "tweet1\\n---\\ntweet2"}, "youtube": {"text": "...", "title": "..."}, ...}`,
    );
    return Response.json(data);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Lotus couldn't write right now." }, { status: 502 });
  }
}
