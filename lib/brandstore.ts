import { brand } from "./brand";
import { getDoc, saveDoc } from "./store";
import type { BrandPreset, BrandSettings } from "./types";

const now = () => new Date().toISOString();

export const DEFAULT_PRESETS: BrandPreset[] = [
  {
    id: "dusk-ritual",
    name: "Dusk Ritual",
    style:
      "Editorial still life at golden dusk. Deep royal purple and indigo shadows, a single warm gold light source, soft haze, brass and cream ceramics, lotus petals, linen textures. Shallow depth of field, 50mm, film grain, calm and premium.",
    avoid: "text, letters, logos, watermarks, faces looking at camera, clutter, neon, oversaturation",
    moods: ["serene", "warm", "premium", "grounded"],
    lockSeed: false,
    layout: "frame",
    references: [],
    palette: [brand.colors.purple, brand.colors.indigo, brand.colors.gold, brand.colors.yellow, brand.colors.cream],
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: "morning-light",
    name: "Morning Light",
    style:
      "Airy sunrise light through sheer curtains, cream and soft yellow tones with lavender accents, fresh fruit, herbal tea, a yoga mat corner, minimal Indian home interior. Bright, hopeful, natural, overhead or eye level, 35mm.",
    avoid: "text, logos, harsh shadows, dark mood, clutter",
    moods: ["hopeful", "fresh", "light"],
    lockSeed: false,
    layout: "fullbleed",
    references: [],
    palette: [brand.colors.cream, brand.colors.yellow, "#C9B3E0", brand.colors.gold],
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: "lotus-abstract",
    name: "Lotus Abstract",
    style:
      "Abstract macro of lotus petals and water ripples, flowing silk in indigo and violet, gold leaf flecks, luminous centre glow, symmetrical, meditative, mandala-like composition.",
    avoid: "text, logos, people, busy backgrounds",
    moods: ["meditative", "spiritual", "symmetrical"],
    lockSeed: true,
    seed: 777,
    layout: "quote",
    references: [],
    palette: [brand.colors.indigo, brand.colors.purple, brand.colors.gold],
    createdAt: now(),
    updatedAt: now(),
  },
];

export const DEFAULT_SETTINGS: BrandSettings = {
  voice: {
    calmEnergetic: 25,
    clinicalSpiritual: 55,
    playfulSerious: 60,
    conciseRich: 45,
    words: ["autopilot", "holistic", "gentle", "clarity", "nourish", "balance", "Discovery Session"],
    avoidWords: ["cure", "miracle", "guaranteed", "detox tea", "hustle"],
    audience: "Urban Indian adults 28–45, women prioritised, high-achievers living on autopilot, curious about holistic health.",
    pillars: ["Mind & emotional health", "Customized nutrition", "Physical wellbeing", "Rituals & festivals", "Behind the practice"],
  },
  presets: DEFAULT_PRESETS,
  activePresetId: "dusk-ritual",
  competitors: [
    { handle: "@thehealthpatternco", channel: "instagram", note: "Holistic nutrition, Hinglish reels" },
    { handle: "@nutritionist_rashi", channel: "instagram", note: "Women's hormones" },
    { handle: "@luke_coutinho", channel: "instagram", note: "Integrative lifestyle" },
  ],
  keywords: ["holistic wellness", "mental health India", "gut health", "stress", "burnout", "hormone health", "ayurveda", "mindfulness"],
  updatedAt: now(),
};

export async function getBrand(): Promise<BrandSettings> {
  const doc = await getDoc<BrandSettings>("brand");
  if (!doc) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...doc, voice: { ...DEFAULT_SETTINGS.voice, ...doc.voice } };
}

export async function saveBrand(b: BrandSettings) {
  b.updatedAt = now();
  return saveDoc("brand", b);
}

export function voiceBrief(b: BrandSettings) {
  const v = b.voice;
  const tone = [
    v.calmEnergetic < 40 ? "calm and unhurried" : v.calmEnergetic > 60 ? "energetic" : "warm",
    v.clinicalSpiritual < 40 ? "evidence-led" : v.clinicalSpiritual > 60 ? "spiritual and soulful" : "balancing science with soul",
    v.playfulSerious > 60 ? "grounded and serious" : v.playfulSerious < 40 ? "playful" : "friendly",
    v.conciseRich < 40 ? "very concise" : v.conciseRich > 60 ? "rich and descriptive" : "clear",
  ].join(", ");
  return `Brand: ${brand.name} (${brand.handle}), tagline "${brand.tagline}". CTA: "${brand.defaultCta}". Founder is anonymous: never name or show a founder.
Audience: ${v.audience}
Tone: ${tone}. Use words like: ${v.words.join(", ")}. Never use: ${v.avoidWords.join(", ")}. No medical claims.
Content pillars: ${v.pillars.join("; ")}.`;
}
