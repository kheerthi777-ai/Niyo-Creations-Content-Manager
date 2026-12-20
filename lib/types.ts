// Content model. One "Post" is one idea; it can go out on several channels, each with its own
// copy, schedule and publishing state ("variants"). Older v1 posts (Instagram only) still load:
// missing fields are filled in by normalizePost().

export type Channel =
  | "instagram"
  | "facebook"
  | "linkedin"
  | "x"
  | "threads"
  | "youtube"
  | "youtube_community"
  | "pinterest";

/** Lifecycle, named after the lotus: seed (idea) → bud (draft) → bloom (approved) → offered (scheduled/published). */
export type PostStatus = "idea" | "draft" | "approved" | "scheduled" | "published" | "failed";

export type PostKind = "image" | "carousel" | "story" | "video" | "text";

export type Layout = "frame" | "fullbleed" | "quote" | "split";

export type VariantStatus = "off" | "draft" | "scheduled" | "publishing" | "published" | "failed" | "manual";

export interface Variant {
  enabled: boolean;
  text: string;
  hashtags?: string;
  /** For YouTube: the video title. For X: extra tweets of a thread, split by a line with "---". */
  title?: string;
  scheduledAt?: string;
  status: VariantStatus;
  publishedId?: string;
  publishedUrl?: string;
  publishedAt?: string;
  error?: string;
}

/** One extra carousel slide after the cover. Text-only slides use the quote layout. */
export interface Slide {
  text: string;
  bgUrl?: string;
}

export interface ImageRun {
  id: string;
  url: string;
  prompt: string;
  seed?: number;
  provider: string;
  presetId?: string;
  createdAt: string;
  /** 1 = keep (teaches the brand look), -1 = reject. */
  rating?: 1 | -1;
}

export interface Post {
  id: string;
  day: string;
  date?: string;
  phase: string;
  platform: string;
  format: string;
  concept: string;
  kicker: string;
  headline: string;
  subline: string;
  caption: string;
  hashtags: string;
  cta: string;
  tagline: string;
  imagePrompt: string;
  bgUrl?: string;
  status: PostStatus;
  scheduledAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;

  // v2
  kind?: PostKind;
  layout?: Layout;
  presetId?: string;
  seed?: number;
  runs?: ImageRun[];
  videoUrl?: string;
  festivalId?: string;
  source?: "calendar" | "suggestion" | "manual" | "festival" | "trend";
  variants?: Partial<Record<Channel, Variant>>;
  /** Carousel slides after the cover (the cover is the post itself). Instagram takes up to 10 in all. */
  slides?: Slide[];
}

export const EDITABLE_KEYS = [
  "kicker",
  "headline",
  "subline",
  "caption",
  "hashtags",
  "cta",
  "tagline",
  "imagePrompt",
  "status",
  "scheduledAt",
  "notes",
  "kind",
  "layout",
  "presetId",
  "seed",
  "variants",
  "bgUrl",
  "videoUrl",
  "date",
  "phase",
  "concept",
  "runs",
  "slides",
] as const satisfies readonly (keyof Post)[];

export type EditableFields = Pick<Post, (typeof EDITABLE_KEYS)[number]>;

export const STATUSES: PostStatus[] = ["idea", "draft", "approved", "scheduled", "published", "failed"];

/** A saved "look": how the brand's images should feel, learned from kept images and references. */
export interface BrandPreset {
  id: string;
  name: string;
  /** Style description added to every prompt that uses this look. */
  style: string;
  /** Things to keep out. */
  avoid: string;
  /** Mood words shown as chips. */
  moods: string[];
  /** Fixed seed: same prompt + same seed gives the same composition (Cloudflare, Pollinations, fal). */
  seed?: number;
  lockSeed: boolean;
  layout: Layout;
  /** Reference image URLs (kept runs and uploads). Used by Gemini / fal for reference conditioning. */
  references: string[];
  /** Trained LoRA (fal.ai), if any. */
  lora?: { url: string; trigger: string; scale: number; trainedAt: string; requestId?: string; status?: "training" | "ready" | "failed" };
  /** Palette pulled from references (hex). */
  palette?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BrandVoice {
  /** 0..100 sliders */
  calmEnergetic: number;
  clinicalSpiritual: number;
  playfulSerious: number;
  conciseRich: number;
  words: string[];
  avoidWords: string[];
  audience: string;
  pillars: string[];
}

export interface BrandSettings {
  voice: BrandVoice;
  presets: BrandPreset[];
  activePresetId?: string;
  competitors: { handle: string; channel: Channel; note?: string }[];
  keywords: string[];
  updatedAt: string;
}
