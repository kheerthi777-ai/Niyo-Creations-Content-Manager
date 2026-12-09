import { checkPasscode } from "@/lib/auth";
import { authUrl, missingKeys, type Provider } from "@/lib/oauth";
import { vaultReady } from "@/lib/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Returns the consent URL; the client navigates there. Needs the passcode, the app keys and STUDIO_SECRET.
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const denied = checkPasscode(req);
  if (denied) return denied;
  const p = (await params).provider as Provider;
  if (!["meta", "linkedin", "x", "google"].includes(p)) return Response.json({ error: "Unknown provider" }, { status: 404 });
  if (!vaultReady()) return Response.json({ error: "Add STUDIO_SECRET (any long random text) in Vercel so tokens can be stored encrypted." }, { status: 400 });
  const missing = missingKeys(p);
  if (missing.length) return Response.json({ error: `Add ${missing.join(" and ")} in Vercel first, then redeploy.` }, { status: 400 });
  return Response.json({ url: authUrl(req, p) });
}
