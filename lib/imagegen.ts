import { brand } from "./brand";
import type { BrandPreset } from "./types";

// Image generation with brand looks.
// Providers are tried in order (IMAGE_PROVIDERS, default "fal,cloudflare,pollinations,gemini"); one without
// credentials is skipped, and if one fails the next is tried.
//   fal:          fal.ai FLUX (+ the look's trained LoRA). Paid per image. Needs FAL_KEY. Only used when set.
//   cloudflare:   Cloudflare Workers AI, FLUX.1 schnell. Free daily allowance. Needs CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN.
//   pollinations: image.pollinations.ai, free, no key. Can be slow.
//   gemini:       Gemini image model. Needs GEMINI_API_KEY with billing. Reads the look's reference images.
// Seeds: the same prompt + look + seed recreates the same composition on fal, Cloudflare and Pollinations.

export type Img = { data: Buffer; contentType: string; provider: string; seed?: number };
export interface GenOptions {
  prompt: string;
  preset?: BrandPreset | null;
  seed?: number;
  width?: number;
  height?: number;
  /** Skip the brand look entirely (e.g. raw storyboard frames). */
  raw?: boolean;
}

type Provider = { name: string; configured: () => boolean; run: (o: Required<Pick<GenOptions, "width" | "height">> & GenOptions & { full: string; seed: number }) => Promise<Img> };

export function composePrompt(o: GenOptions) {
  if (o.raw) return o.prompt;
  const p = o.preset;
  const trigger = p?.lora?.status === "ready" ? `${p.lora.trigger}, ` : "";
  const look = p ? `Look: ${p.style}${p.moods.length ? ` Mood: ${p.moods.join(", ")}.` : ""}` : "";
  const avoid = `Avoid: ${p?.avoid || "text, letters, logos, watermarks"}.`;
  return `${trigger}${o.prompt}\n\n${look}\n${brand.imageStyle}\n${avoid}`.trim();
}

const providers: Record<string, Provider> = {
  fal: { name: "fal.ai FLUX", configured: () => Boolean(process.env.FAL_KEY), run: generateWithFal },
  cloudflare: {
    name: "Cloudflare FLUX",
    configured: () => Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
    run: generateWithCloudflare,
  },
  pollinations: { name: "Pollinations", configured: () => true, run: generateWithPollinations },
  gemini: { name: "Gemini", configured: () => Boolean(process.env.GEMINI_API_KEY), run: generateWithGemini },
};

function activeProviders(): Provider[] {
  const order = (process.env.IMAGE_PROVIDERS || "fal,cloudflare,pollinations,gemini").split(",").map((s) => s.trim().toLowerCase());
  return order.map((k) => providers[k]).filter((p): p is Provider => Boolean(p && p.configured()));
}

export const imageGenConfigured = () => activeProviders().length > 0;
export const imageProviderNames = () => activeProviders().map((p) => p.name);

export async function generateImage(o: GenOptions): Promise<Img> {
  const seed = o.seed ?? (o.preset?.lockSeed && o.preset.seed != null ? o.preset.seed : Math.floor(Math.random() * 2_000_000_000));
  const args = { ...o, seed, width: o.width ?? 1536, height: o.height ?? 1024, full: composePrompt(o) };
  const errors: string[] = [];
  for (const p of activeProviders()) {
    try {
      return await p.run(args);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`Image provider ${p.name} failed:`, msg.slice(0, 500));
      errors.push(`${p.name}: ${msg.split("\n")[0].slice(0, 200)}`);
    }
  }
  throw new Error(errors.length ? errors.join(" | ") : "No image service is set up.");
}

/** v1 compatibility. */
export const generateBackground = (prompt: string) => generateImage({ prompt });

async function generateWithFal(a: Parameters<Provider["run"]>[0]): Promise<Img> {
  const lora = a.preset?.lora?.status === "ready" ? a.preset.lora : null;
  const model = lora ? "fal-ai/flux-lora" : process.env.FAL_IMAGE_MODEL || "fal-ai/flux/dev";
  const out = await falRun<{ images: { url: string; content_type?: string }[]; seed?: number }>(model, {
    prompt: a.full.slice(0, 3000),
    image_size: { width: Math.round(a.width / 16) * 16, height: Math.round(a.height / 16) * 16 },
    seed: a.seed,
    num_images: 1,
    enable_safety_checker: true,
    ...(lora ? { loras: [{ path: lora.url, scale: lora.scale }] } : {}),
  });
  const url = out.images?.[0]?.url;
  if (!url) throw new Error("fal returned no image");
  const res = await fetch(url);
  return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") || "image/jpeg", provider: "fal", seed: out.seed ?? a.seed };
}

async function generateWithCloudflare(a: Parameters<Provider["run"]>[0]): Promise<Img> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: a.full.slice(0, 2048), steps: 8, seed: a.seed % 2_147_483_647 }),
  });
  const json = await res.json().catch(() => ({}));
  const image: string | undefined = json?.result?.image;
  if (!res.ok || !image) throw new Error(json?.errors?.[0]?.message || `Cloudflare returned ${res.status}`);
  return { data: Buffer.from(image, "base64"), contentType: "image/jpeg", provider: "cloudflare", seed: a.seed };
}

async function generateWithPollinations(a: Parameters<Provider["run"]>[0]): Promise<Img> {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(a.full.slice(0, 1500))}?width=${a.width}&height=${a.height}&nologo=true&model=flux&seed=${a.seed}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(55_000) });
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`Pollinations returned ${res.status}`);
  return { data: Buffer.from(await res.arrayBuffer()), contentType: type, provider: "pollinations", seed: a.seed };
}

async function toInline(url: string) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    return { mimeType: res.headers.get("content-type") || "image/jpeg", data: Buffer.from(await res.arrayBuffer()).toString("base64") };
  } catch {
    return null;
  }
}

async function generateWithGemini(a: Parameters<Provider["run"]>[0]): Promise<Img> {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const refs = (await Promise.all((a.preset?.references ?? []).slice(0, 3).map(toInline))).filter(Boolean) as { mimeType: string; data: string }[];
  const ratio = a.width > a.height * 1.2 ? "3:2" : a.height > a.width * 1.4 ? "9:16" : a.height > a.width ? "4:5" : "1:1";
  const text = refs.length
    ? `Use the attached reference images only for style, colour grading, lighting and composition language (not their exact content). Create a new image: ${a.full}`
    : a.full;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [...refs.map((r) => ({ inlineData: r })), { text }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: ratio } },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Gemini returned ${res.status}`);
  const parts: { inlineData?: { mimeType: string; data: string } }[] = json?.candidates?.[0]?.content?.parts ?? [];
  const img = parts.find((p) => p.inlineData?.data)?.inlineData;
  if (!img) throw new Error("Gemini returned no image. Try rewording the prompt.");
  return { data: Buffer.from(img.data, "base64"), contentType: img.mimeType || "image/png", provider: "gemini" };
}

// ---- fal queue helper (also used for LoRA training and image-to-video) ----

export async function falSubmit(model: string, input: unknown) {
  const res = await fetch(`https://queue.fal.run/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${process.env.FAL_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.detail?.[0]?.msg || json?.detail || `fal returned ${res.status}`);
  return json as { request_id: string; status_url: string; response_url: string };
}

export async function falStatus(statusUrl: string) {
  const res = await fetch(statusUrl, { headers: { Authorization: `Key ${process.env.FAL_KEY}` } });
  return (await res.json()) as { status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" | string };
}

export async function falResult<T>(responseUrl: string) {
  const res = await fetch(responseUrl, { headers: { Authorization: `Key ${process.env.FAL_KEY}` } });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.detail || `fal returned ${res.status}`);
  return json as T;
}

async function falRun<T>(model: string, input: unknown, timeoutMs = 90_000): Promise<T> {
  const job = await falSubmit(model, input);
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await new Promise((r) => setTimeout(r, 1500));
    const s = await falStatus(job.status_url);
    if (s.status === "COMPLETED") return falResult<T>(job.response_url);
  }
  throw new Error("fal timed out");
}

/** Cheap check (no image is generated): confirms the Gemini key works and the model name exists. */
export async function checkImageModel(): Promise<{ ok: boolean; model: string; message: string }> {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  if (!key) return { ok: false, model, message: "GEMINI_API_KEY is not set." };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}`, { headers: { "x-goog-api-key": key } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, model, message: json?.error?.message || `Gemini returned ${res.status}` };
  return { ok: true, model, message: `Key works and ${json?.displayName || model} is available.` };
}
