import { checkPasscode } from "@/lib/auth";
import { publishVariant } from "@/lib/publish";
import { getPost } from "@/lib/store";
import type { Channel } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

// Publish now. Needs the studio passcode.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  const post = await getPost((await params).id);
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  const { channel } = (await req.json()) as { channel: Channel };
  const out = await publishVariant(post, channel, req);
  return Response.json(out);
}
