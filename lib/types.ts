export type PostStatus = "draft" | "approved";

export interface Post {
  id: string;
  day: string;
  date?: string;
  phase: string;
  platform: string;
  format: string;
  /** Full "Concept & Hook" text from the calendar. */
  concept: string;
  /** Small label above the headline, e.g. "The Awakening". */
  kicker: string;
  /** Big text on the image. */
  headline: string;
  /** Short supporting line on the image. */
  subline: string;
  caption: string;
  hashtags: string;
  cta: string;
  tagline: string;
  imagePrompt: string;
  /** URL of the generated background image, if any. */
  bgUrl?: string;
  status: PostStatus;
  scheduledAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type EditableFields = Pick<
  Post,
  | "kicker"
  | "headline"
  | "subline"
  | "caption"
  | "hashtags"
  | "cta"
  | "tagline"
  | "imagePrompt"
  | "status"
  | "scheduledAt"
  | "notes"
>;

export const EDITABLE_KEYS: (keyof EditableFields)[] = [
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
];
