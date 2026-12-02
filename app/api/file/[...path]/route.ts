import { readLocalFile } from "@/lib/store";

export const runtime = "nodejs";

// Serves locally stored images in development (in the cloud, images live in Vercel Blob).
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const rel = (await params).path.join("/");
  const buf = await readLocalFile(rel);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": rel.endsWith(".jpg") ? "image/jpeg" : "image/png" } });
}
