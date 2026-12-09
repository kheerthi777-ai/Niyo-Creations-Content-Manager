import { checkPasscode, passcodeSet } from "@/lib/auth";
import { channelReadiness } from "@/lib/publish";
import { setTokens, vaultReady } from "@/lib/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    channels: await channelReadiness(),
    passcode: passcodeSet(),
    vault: vaultReady(),
    scheduler: { cronSecret: Boolean(process.env.CRON_SECRET) },
    ai: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      cloudflare: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
      fal: Boolean(process.env.FAL_KEY),
      youtubeData: Boolean(process.env.YOUTUBE_API_KEY),
    },
  });
}

// Disconnect: DELETE ?provider=meta|linkedin|x|google
export async function DELETE(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  const p = new URL(req.url).searchParams.get("provider") as "meta" | "linkedin" | "x" | "google";
  await setTokens(p, null);
  return Response.json({ ok: true });
}
