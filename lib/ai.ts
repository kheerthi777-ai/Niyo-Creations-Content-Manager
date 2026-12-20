// "Lotus", the studio's writing brain. Tries free text models in order:
//   gemini      GEMINI_API_KEY (the free tier covers text, unlike images)
//   cloudflare  CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (Llama 3.3 70B, free daily allowance)
//   pollinations  free, no key
// Override with TEXT_PROVIDERS. Every caller also has a non-AI fallback so the app never dead-ends.

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

const geminiModels = () =>
  [process.env.GEMINI_TEXT_MODEL, "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"].filter(Boolean) as string[];

async function gemini(prompt: string, json: boolean, images: { mimeType: string; data: string }[] = [], ms = 45_000) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("no key");
  let last = "";
  const end = Date.now() + ms;
  for (const model of geminiModels()) {
    if (Date.now() >= end) break;
    const parts: Part[] = [...images.map((i) => ({ inlineData: i })), { text: prompt }];
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.9, ...(json ? { responseMimeType: "application/json" } : {}) },
      }),
      signal: AbortSignal.timeout(Math.max(1_000, end - Date.now())),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      const text = body?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
      if (text) return text;
    }
    last = body?.error?.message || `Gemini ${model} returned ${res.status}`;
    if (res.status !== 404) break;
  }
  throw new Error(last || "Gemini ran out of time");
}

async function cloudflare(prompt: string, json: boolean, _images: unknown = [], ms = 45_000) {
  const acct = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!acct || !token) throw new Error("no key");
  const model = process.env.CLOUDFLARE_TEXT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [
        { role: "system", content: json ? "Reply with valid JSON only, no prose, no code fences." : "You are a senior social media strategist." },
        { role: "user", content: prompt },
      ],
      max_tokens: 3000,
    }),
    signal: AbortSignal.timeout(ms),
  });
  const body = await res.json().catch(() => ({}));
  const out = body?.result?.response;
  if (!res.ok || !out) throw new Error(body?.errors?.[0]?.message || `Cloudflare returned ${res.status}`);
  return typeof out === "string" ? out : JSON.stringify(out);
}

async function pollinations(prompt: string, json: boolean, _images: unknown = [], ms = 50_000) {
  const res = await fetch("https://text.pollinations.ai/openai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai",
      messages: [
        { role: "system", content: json ? "Reply with valid JSON only." : "You are a senior social media strategist." },
        { role: "user", content: prompt },
      ],
      ...(json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(ms),
  });
  const body = await res.json().catch(() => ({}));
  const out = body?.choices?.[0]?.message?.content;
  if (!res.ok || !out) throw new Error(`Pollinations returned ${res.status}`);
  return out as string;
}

const RUNNERS = { gemini, cloudflare, pollinations } as const;

// Total time all providers together may use. Routes run for at most 60s on Vercel, so the chain
// has to stop early enough for the caller's own fallback to answer instead of the request timing out.
const DEFAULT_BUDGET_MS = 48_000;
const PER_PROVIDER_MS = 30_000;

export async function generateText(
  prompt: string,
  opts: { json?: boolean; images?: { mimeType: string; data: string }[]; budgetMs?: number } = {},
) {
  const deadline = Date.now() + (opts.budgetMs ?? DEFAULT_BUDGET_MS);
  const order = (process.env.TEXT_PROVIDERS || "gemini,cloudflare,pollinations").split(",").map((s) => s.trim()) as (keyof typeof RUNNERS)[];
  const errors: string[] = [];
  for (const name of order) {
    const run = RUNNERS[name];
    if (!run) continue;
    if (opts.images?.length && name !== "gemini") continue; // only Gemini reads images here
    const left = deadline - Date.now();
    if (left < 4_000) {
      errors.push(`${name}: skipped, out of time`);
      break;
    }
    try {
      const text = await run(prompt, Boolean(opts.json), opts.images ?? [], Math.min(PER_PROVIDER_MS, left));
      return { text, provider: name };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg !== "no key") errors.push(`${name}: ${msg.slice(0, 160)}`);
    }
  }
  throw new Error(errors.join(" | ") || "No text model is available.");
}

/** Pulls the first JSON object/array out of a model reply. */
export function parseJson<T>(text: string): T {
  const clean = text.replace(/```(?:json)?/g, "").trim();
  try {
    return JSON.parse(clean);
  } catch {
    const start = clean.search(/[[{]/);
    const end = Math.max(clean.lastIndexOf("}"), clean.lastIndexOf("]"));
    if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
    throw new Error("The model did not return JSON.");
  }
}

export async function generateJson<T>(prompt: string, images?: { mimeType: string; data: string }[], budgetMs?: number) {
  const { text, provider } = await generateText(prompt, { json: true, images, budgetMs });
  return { data: parseJson<T>(text), provider };
}
