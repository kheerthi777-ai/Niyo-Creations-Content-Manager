import { checkImageModel, imageGenConfigured, imageProviderNames } from "@/lib/imagegen";

export const dynamic = "force-dynamic";

// Add ?check=gemini to also confirm the Gemini key and model name work (no image is generated).
export async function GET(req: Request) {
  const base = { imageGen: imageGenConfigured(), imageProviders: imageProviderNames(), cloudStorage: Boolean(process.env.BLOB_READ_WRITE_TOKEN) };
  if (new URL(req.url).searchParams.get("check") === "gemini") {
    return Response.json({ ...base, gemini: await checkImageModel() });
  }
  return Response.json(base);
}
