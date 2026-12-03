import { brand } from "./brand";

// Background image generation. The image fills the photo area of the post, which is roughly 3:2.
// Providers are tried in order (IMAGE_PROVIDERS, default "cloudflare,pollinations,gemini"; Cloudflare is skipped until its keys are set); a provider
// without credentials is skipped, and if one fails (for example Gemini's free tier has no image quota)
// the next one is tried.
//   cloudflare:   Cloudflare Workers AI, FLUX.1 schnell. Free daily allowance. Needs CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN.
//   gemini:       Google Gemini image model ("Nano Banana"). Needs GEMINI_API_KEY with billing enabled.
//   pollinations: image.pollinations.ai, free, no key. Community service, can be slow.

type Img = { data: Buffer; contentType: string };
type Provider = { name: string; configured: () => boolean; run: (prompt: string) => Promise<Img> };

const fullPrompt = (prompt: string) => `${prompt}\n\n${brand.imageStyle}`;

const providers: Record<string, Provider> = {
  cloudflare: {
    name: "Cloudflare Workers AI",
    configured: () => Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
    run: generateWithCloudflare,
  },
  gemini: { name: "Gemini", configured: () => Boolean(process.env.GEMINI_API_KEY), run: generateWithGemini },
  pollinations: { name: "Pollinations", configured: () => true, run: generateWithPollinations },
};

function activeProviders(): Provider[] {
  const order = (process.env.IMAGE_PROVIDERS || "cloudflare,pollinations,gemini")
    .split(",")
    .map((s) => s.trim().toLowerCase());
  return order.map((k) => providers[k]).filter((p): p is Provider => Boolean(p && p.configured()));
}

export const imageGenConfigured = () => activeProviders().length > 0;
export const imageProviderNames = () => activeProviders().map((p) => p.name);

export async function generateBackground(prompt: string): Promise<Img> {
  const errors: string[] = [];
  for (const p of activeProviders()) {
    try {
      return await p.run(prompt);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`Image provider ${p.name} failed:`, msg.slice(0, 500));
      errors.push(`${p.name}: ${msg.split("\n")[0].slice(0, 200)}`);
    }
  }
  throw new Error(errors.length ? errors.join(" | ") : "No image service is set up.");
}

async function generateWithCloudflare(prompt: string): Promise<Img> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: fullPrompt(prompt).slice(0, 2048), steps: 8 }),
    },
  );
  const json = await res.json().catch(() => ({}));
  const image: string | undefined = json?.result?.image;
  if (!res.ok || !image) throw new Error(json?.errors?.[0]?.message || `Cloudflare returned ${res.status}`);
  return { data: Buffer.from(image, "base64"), contentType: "image/jpeg" };
}

async function generateWithPollinations(prompt: string): Promise<Img> {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt(prompt).slice(0, 1500))}?width=1536&height=1024&nologo=true&model=flux&seed=${Math.floor(Math.random() * 1e6)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(50_000) });
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`Pollinations returned ${res.status}`);
  return { data: Buffer.from(await res.arrayBuffer()), contentType: type };
}

async function generateWithGemini(prompt: string): Promise<Img> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set, so images can't be generated yet.");
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: fullPrompt(prompt) }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:2" } },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Gemini image error", res.status, JSON.stringify(json?.error ?? json).slice(0, 500));
    throw new Error(json?.error?.message || `Gemini returned ${res.status}`);
  }
  const parts: { inlineData?: { mimeType: string; data: string } }[] = json?.candidates?.[0]?.content?.parts ?? [];
  const img = parts.find((p) => p.inlineData?.data)?.inlineData;
  if (!img) {
    console.error("Gemini returned no image", JSON.stringify(json).slice(0, 500));
    throw new Error("Gemini returned no image. Try rewording the prompt.");
  }
  return { data: Buffer.from(img.data, "base64"), contentType: img.mimeType || "image/png" };
}

/** Cheap check (no image is generated): confirms the key works and the model name exists. */
export async function checkImageModel(): Promise<{ ok: boolean; model: string; message: string }> {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  if (!key) return { ok: false, model, message: "GEMINI_API_KEY is not set." };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}`, {
    headers: { "x-goog-api-key": key },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, model, message: json?.error?.message || `Gemini returned ${res.status}` };
  return { ok: true, model, message: `Key works and ${json?.displayName || model} is available.` };
}
