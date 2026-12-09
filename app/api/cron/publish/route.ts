import { checkCron } from "@/lib/auth";
import { publishVariant } from "@/lib/publish";
import { listPosts } from "@/lib/store";
import type { Channel } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// The scheduler. Publishes every scheduled channel whose time has come.
// Triggers: an external pinger every 5 minutes (cron-job.org → /api/cron/publish?key=CRON_SECRET),
// plus Vercel's daily cron as a safety net (Hobby plan only allows daily crons).
export async function GET(req: Request) {
  if (!checkCron(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.STUDIO_PASSCODE) return Response.json({ skipped: "Publishing is off until STUDIO_PASSCODE is set." });
  const now = Date.now();
  const posts = await listPosts();
  const done: { id: string; channel: Channel; status: string; error?: string }[] = [];
  for (const post of posts) {
    if (post.status !== "scheduled" && post.status !== "failed") continue;
    for (const [ch, v] of Object.entries(post.variants ?? {}) as [Channel, NonNullable<typeof post.variants>[Channel]][]) {
      if (!v?.enabled || v.status !== "scheduled" || !v.scheduledAt) continue;
      if (Date.parse(v.scheduledAt) > now) continue;
      // Don't fire posts that are more than 2 days late; mark them for a human instead.
      if (now - Date.parse(v.scheduledAt) > 2 * 864e5) {
        v.status = "failed";
        v.error = "Missed its time by more than 2 days (scheduler wasn't running). Reschedule or publish now.";
        continue;
      }
      const updated = await publishVariant(post, ch, req);
      const nv = updated.variants?.[ch];
      done.push({ id: post.id, channel: ch, status: nv?.status ?? "?", error: nv?.error });
    }
  }
  return Response.json({ ran: new Date().toISOString(), published: done });
}
