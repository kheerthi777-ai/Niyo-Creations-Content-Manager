import { channel } from "./channels";
import type { Channel, Variant } from "./types";

// The exact text that goes out on a channel: the post text plus hashtags in that channel's style.
// Shared by the publisher and the "post by hand" copy button, so both give the same caption.
export function captionFor(v: Pick<Variant, "text" | "hashtags">, ch: Channel) {
  const tags = v.hashtags?.trim();
  const style = channel(ch).hashtagStyle;
  const body = v.text.trim();
  if (!tags || style === "none") return body;
  if (style === "few") return `${body}\n\n${tags.split(/\s+/).filter((t) => t.startsWith("#")).slice(0, 4).join(" ")}`;
  return `${body}\n\n${tags}`;
}
