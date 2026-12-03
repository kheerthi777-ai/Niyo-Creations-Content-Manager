import { brand } from "./brand";

// Background image generation with Google's Gemini image model ("Nano Banana").
// The image fills the photo area of the post, which is roughly 3:2.

export const imageGenConfigured = () => Boolean(process.env.GEMINI_API_KEY);

export async function generateBackground(prompt: string): Promise<{ data: Buffer; contentType: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set, so images can't be generated yet.");
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${prompt}\n\n${brand.imageStyle}` }] }],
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
