import { finish, type Provider } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider as Provider;
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state") ?? "";
  const back = new URL("/channels", u.origin);
  if (!code) {
    back.searchParams.set("error", u.searchParams.get("error_description") || u.searchParams.get("error") || "Sign-in was cancelled.");
    return Response.redirect(back);
  }
  try {
    back.searchParams.set("connected", await finish(req, p, code, state));
  } catch (e) {
    back.searchParams.set("error", e instanceof Error ? e.message : "Couldn't connect.");
  }
  return Response.redirect(back);
}
