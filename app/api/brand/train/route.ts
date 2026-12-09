import JSZip from "jszip";
import { getBrand, saveBrand } from "@/lib/brandstore";
import { falResult, falStatus, falSubmit } from "@/lib/imagegen";
import { saveImage } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

// Trains a FLUX style LoRA for a look on fal.ai from its kept images (about $2 per run, needs FAL_KEY).
// POST starts training; GET ?presetId= checks progress and stores the LoRA when it's done.
export async function POST(req: Request) {
  if (!process.env.FAL_KEY) return Response.json({ error: "LoRA training needs a fal.ai key (FAL_KEY in Vercel). Each training run costs about $2." }, { status: 400 });
  const { presetId } = await req.json();
  const b = await getBrand();
  const preset = b.presets.find((p) => p.id === presetId);
  if (!preset) return Response.json({ error: "Look not found" }, { status: 404 });
  if (preset.references.length < 6) return Response.json({ error: `Keep at least 6 images in this look first (you have ${preset.references.length}).` }, { status: 400 });
  const zip = new JSZip();
  await Promise.all(
    preset.references.slice(0, 25).map(async (u, i) => {
      const r = await fetch(u);
      zip.file(`img_${i}.jpg`, Buffer.from(await r.arrayBuffer()));
    }),
  );
  const buf = await zip.generateAsync({ type: "nodebuffer" });
  const zipUrl = await saveImage(`lora-${preset.id}`, buf, "application/zip");
  const trigger = `nrmy_${preset.id.replace(/\W/g, "")}`;
  const job = await falSubmit("fal-ai/flux-lora-fast-training", { images_data_url: zipUrl, trigger_word: trigger, is_style: true, steps: 1000 });
  preset.lora = { url: "", trigger, scale: 1, trainedAt: new Date().toISOString(), requestId: `${job.status_url}|${job.response_url}`, status: "training" };
  await saveBrand(b);
  return Response.json({ preset });
}

export async function GET(req: Request) {
  const presetId = new URL(req.url).searchParams.get("presetId");
  const b = await getBrand();
  const preset = b.presets.find((p) => p.id === presetId);
  if (!preset?.lora?.requestId) return Response.json({ status: "none" });
  if (preset.lora.status !== "training") return Response.json({ status: preset.lora.status, preset });
  const [statusUrl, responseUrl] = preset.lora.requestId.split("|");
  const s = await falStatus(statusUrl);
  if (s.status !== "COMPLETED") return Response.json({ status: s.status });
  try {
    const out = await falResult<{ diffusers_lora_file: { url: string } }>(responseUrl);
    preset.lora = { ...preset.lora, url: out.diffusers_lora_file.url, status: "ready", trainedAt: new Date().toISOString() };
  } catch (e) {
    preset.lora = { ...preset.lora, status: "failed" };
  }
  await saveBrand(b);
  return Response.json({ status: preset.lora.status, preset });
}
