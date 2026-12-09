import { getBrand, saveBrand } from "@/lib/brandstore";
import type { BrandSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getBrand());
}

export async function PUT(req: Request) {
  const b = (await req.json()) as BrandSettings;
  if (!b?.voice || !Array.isArray(b.presets)) return Response.json({ error: "Invalid brand settings" }, { status: 400 });
  return Response.json(await saveBrand(b));
}
