import type { Post } from "./types";

// Carousel helpers. Slide 0 is the cover (the post as designed); slides 1..n come from post.slides.

export const MAX_SLIDES = 10;

export function isCarousel(p: Post) {
  return p.kind === "carousel" && (p.slides?.length ?? 0) > 0;
}

/** How many images the post goes out with: 1, or the cover plus its slides (Instagram's limit is 10). */
export function slideCount(p: Post) {
  return isCarousel(p) ? Math.min(MAX_SLIDES, 1 + p.slides!.length) : 1;
}

/** The post as it should render for slide n. Text-only slides use the typographic quote layout. */
export function slideView(p: Post, n: number): Post | null {
  if (n <= 0) return p;
  const s = p.slides?.[n - 1];
  if (!s) return null;
  const total = slideCount(p);
  return {
    ...p,
    kicker: `${n + 1} / ${total}`,
    headline: s.text,
    subline: "",
    bgUrl: s.bgUrl ?? (p.layout === "quote" ? undefined : p.bgUrl),
    layout: s.bgUrl ? (p.layout === "quote" ? "fullbleed" : p.layout) : "quote",
  };
}

/** Pulls a numbered list ("1. … 2. …" or "1) …") out of a caption, one slide per item. */
export function slidesFromCaption(caption: string): string[] {
  const parts = caption.split(/(?:^|\s)(\d{1,2})[.)]\s+/);
  // split gives [before, "1", text1, "2", text2, …]
  const out: string[] = [];
  let expect = 1;
  for (let i = 1; i + 1 < parts.length; i += 2) {
    if (Number(parts[i]) !== expect) continue;
    expect++;
    let t = parts[i + 1].trim();
    // The last item often runs into the call to action: keep its first sentence only.
    if (i + 2 >= parts.length - 1) t = (t.match(/^[^.!?]+[.!?]?/) ?? [t])[0].trim();
    out.push(t.replace(/[.;,]$/, ""));
  }
  return out.length >= 2 ? out.slice(0, MAX_SLIDES - 1) : [];
}
