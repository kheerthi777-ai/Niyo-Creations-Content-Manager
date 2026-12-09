import { falResult, falStatus, falSubmit } from "@/lib/imagegen";

export const runtime = "nodejs";
export const maxDuration = 30;

// Optional hosted open video model (Wan 2.2 5B on fal.ai, ~$0.15 a clip): still → 5s of real
// generated motion, which the Motion studio can then loop, layer and brand. Needs FAL_KEY.
export async function POST(req: Request) {
  if (!process.env.FAL_KEY) return Response.json({ error: "AI motion needs a fal.ai key (FAL_KEY in Vercel). About $0.15 per clip." }, { status: 400 });
  const { imageUrl, prompt, aspect = "9:16" } = await req.json();
  const model = process.env.FAL_VIDEO_MODEL || "fal-ai/wan/v2.2-5b/image-to-video";
  try {
    const job = await falSubmit(model, { image_url: imageUrl, prompt: `${prompt}. Slow, calm, cinematic motion. Gentle camera drift.`, aspect_ratio: aspect, resolution: "720p", num_frames: 121, frames_per_second: 24 });
    return Response.json({ job: `${job.status_url}|${job.response_url}` });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "fal error" }, { status: 502 });
  }
}

export async function GET(req: Request) {
  const job = new URL(req.url).searchParams.get("job") ?? "";
  const [s, r] = job.split("|");
  if (!s?.startsWith("https://queue.fal.run/") || !r?.startsWith("https://queue.fal.run/")) return Response.json({ error: "Bad job" }, { status: 400 });
  const st = await falStatus(s);
  if (st.status !== "COMPLETED") return Response.json({ status: st.status });
  const out = await falResult<{ video: { url: string } }>(r);
  return Response.json({ status: "COMPLETED", url: out.video.url });
}
