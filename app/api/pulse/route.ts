import { getBrand } from "@/lib/brandstore";
import { getDoc, saveDoc } from "@/lib/store";
import { allTrends } from "@/lib/trends";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Live trends, cached for 3 hours so the phone loads instantly.
export async function GET(req: Request) {
  const refresh = new URL(req.url).searchParams.has("refresh");
  const cached = await getDoc<Awaited<ReturnType<typeof allTrends>>>("pulse-cache");
  if (cached && !refresh && Date.now() - Date.parse(cached.fetchedAt) < 3 * 3600e3) return Response.json(cached);
  const b = await getBrand();
  const fresh = await allTrends(b.keywords);
  if (fresh.google.length || fresh.youtube.length || fresh.reddit.length) await saveDoc("pulse-cache", fresh);
  return Response.json(fresh.google.length || !cached ? fresh : cached);
}
