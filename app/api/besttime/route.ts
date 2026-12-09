import { bestSlots, learnedGrid, takenTimes } from "@/lib/besttime";
import { CHANNEL_IDS } from "@/lib/channels";
import { listPosts } from "@/lib/store";
import type { Channel } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Muhurat grid + best open slots for each channel. ?channel=instagram&date=YYYY-MM-DD&exclude=postId
export async function GET(req: Request) {
  const u = new URL(req.url);
  const only = u.searchParams.get("channel") as Channel | null;
  const date = u.searchParams.get("date") ?? undefined;
  const exclude = u.searchParams.get("exclude") ?? undefined;
  const posts = await listPosts();
  const out: Record<string, unknown> = {};
  for (const ch of only ? [only] : CHANNEL_IDS) {
    const history = posts
      .map((p) => p.variants?.[ch])
      .filter((v) => v?.status === "published" && v.publishedAt)
      .map((v) => ({ at: v!.publishedAt!, score: 1 }));
    const grid = learnedGrid(ch, history);
    out[ch] = {
      grid,
      learnedFrom: history.length,
      slots: bestSlots(ch, { grid, taken: takenTimes(posts, ch, exclude), count: 4, onDate: date, days: date ? 60 : 7 }),
    };
  }
  return Response.json(out);
}
