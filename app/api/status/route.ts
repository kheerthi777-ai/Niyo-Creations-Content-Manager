import { imageGenConfigured } from "@/lib/imagegen";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ imageGen: imageGenConfigured(), cloudStorage: Boolean(process.env.BLOB_READ_WRITE_TOKEN) });
}
