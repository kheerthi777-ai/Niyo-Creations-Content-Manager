import { generateText } from "@/lib/ai";
import { brand } from "@/lib/brand";
import { getBrand } from "@/lib/brandstore";

export const runtime = "nodejs";
export const maxDuration = 60;

// Turns a plain-words look ("calm morning, tea, lotus") into a refined image-generation prompt
// in the Niraamaya brand look. Writes nothing and generates no image: the person edits the result
// and chooses to use it. Falls back to a rule-based prompt if no text model answers.
export async function POST(req: Request) {
  const { want, presetId, headline } = (await req.json().catch(() => ({}))) as { want?: string; presetId?: string; headline?: string };
  const text = (want ?? "").trim().slice(0, 800);
  if (!text) return Response.json({ error: "Describe the look you want first." }, { status: 400 });
  const b = await getBrand();
  const preset = b.presets.find((p) => p.id === (presetId ?? b.activePresetId));
  const look = preset ? `Brand look "${preset.name}": ${preset.style}` : "";
  const c = brand.colors;
  const instruction = `You write prompts for text-to-image models (Flux, Stable Diffusion, Imagen style) for Niraamaya, a holistic wellbeing brand in India. Visual direction: "Dusk Almanac". Posts sit on soft cream (${c.cream}). Palette: royal purple ${c.purple}, indigo ${c.indigo}, sunny yellow ${c.yellow}, warm gold ${c.gold}. Signature motif: a designer lotus. Calm, premium, editorial, with empty space where headline text will be placed later.
${look}
${headline ? `Post headline (context only, never render it): ${headline}` : ""}
The person wants: """${text}"""
Write ONE refined prompt, 60 to 110 words, as a single paragraph in this order: subject and action, setting, composition and negative space, lighting, colour palette (use the brand colours by name), lens and texture, mood. Be concrete and visual, no fluff, no instructions to the model, no quotation marks. The image must contain no text, letters, numbers, logos or watermarks, and no founder or recognisable face. Reply with the prompt only.`;
  try {
    const { text: out, provider } = await generateText(instruction);
    const prompt = out.replace(/^["'`\s]+|["'`\s]+$/g, "").replace(/^prompt:\s*/i, "");
    if (!prompt) throw new Error("empty");
    return Response.json({ prompt, provider });
  } catch {
    const prompt = `${text}. Editorial, calm, premium wellness photography on a soft cream ${c.cream} ground, generous negative space for headline text. Deep royal purple ${c.purple} and indigo ${c.indigo} shadows, warm gold ${c.gold} light, touches of sunny yellow ${c.yellow}, a designer lotus as the quiet focal motif. Soft natural light, shallow depth of field, 50mm, fine film grain. No text, letters, logos or watermarks.`;
    return Response.json({ prompt, provider: "template" });
  }
}
