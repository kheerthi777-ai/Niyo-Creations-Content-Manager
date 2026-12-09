export const runtime = "nodejs";

// Same-origin image/video proxy so the Motion canvas can read pixels (export needs an untainted canvas).
// Only our own storage and fal.ai outputs are allowed.
const ALLOWED = [/\.public\.blob\.vercel-storage\.com$/, /(^|\.)fal\.media$/, /(^|\.)fal\.run$/, /^image\.pollinations\.ai$/];

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("url") ?? "";
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (u.protocol !== "https:" || !ALLOWED.some((r) => r.test(u.hostname))) return new Response("Host not allowed", { status: 403 });
  const res = await fetch(u, { headers: req.headers.get("range") ? { range: req.headers.get("range")! } : {} });
  return new Response(res.body, {
    status: res.status,
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "application/octet-stream",
      ...(res.headers.get("content-length") ? { "Content-Length": res.headers.get("content-length")! } : {}),
      ...(res.headers.get("content-range") ? { "Content-Range": res.headers.get("content-range")! } : {}),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
