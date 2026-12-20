"use client";

import { Check, Copy, Download, ExternalLink, Share2, Undo2 } from "lucide-react";
import { useState } from "react";
import { captionFor } from "@/lib/caption";
import { channel } from "@/lib/channels";
import { api, fmtWhen, toast } from "@/lib/client";
import { slideCount } from "@/lib/slides";
import type { Channel, Post } from "@/lib/types";

// "Post by hand": everything needed to post a channel's version from the phone while direct
// publishing isn't connected yet. Copy the caption, share or download the media, then mark it
// posted so the scheduler never posts it a second time.

const OPEN: Partial<Record<Channel, string>> = {
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  linkedin: "https://www.linkedin.com/feed/",
  x: "https://x.com/compose/post",
  threads: "https://www.threads.net/",
  youtube: "https://studio.youtube.com/",
  pinterest: "https://www.pinterest.com/pin-creation-tool/",
};

export function mediaUrls(post: Post, ch: Channel) {
  if ((post.kind === "video" || ch === "youtube") && post.videoUrl) return [post.videoUrl];
  return Array.from({ length: slideCount(post) }, (_, i) => `/api/render/${post.id}?channel=${ch}${i ? `&slide=${i}` : ""}&v=${encodeURIComponent(post.updatedAt)}`);
}

export default function ByHand({ post, ch, onChange, compact = false }: { post: Post; ch: Channel; onChange: (p: Post) => void; compact?: boolean }) {
  const v = post.variants?.[ch];
  const [busy, setBusy] = useState("");
  if (!v) return null;
  const caption = captionFor(v, ch);
  const needsVideo = post.kind === "video" && !post.videoUrl;
  const urls = mediaUrls(post, ch);
  const isVideo = urls[0] === post.videoUrl && !!post.videoUrl;

  async function copy() {
    try {
      await navigator.clipboard.writeText(caption);
      toast(`${channel(ch).name} caption copied.`);
    } catch {
      toast("Couldn't copy. Long-press the caption to copy it.", true);
    }
  }

  async function share() {
    setBusy("share");
    try {
      await navigator.clipboard.writeText(caption).catch(() => {});
      const files = await Promise.all(
        urls.map(async (u, i) => {
          const blob = await (await fetch(u)).blob();
          const ext = isVideo ? "mp4" : "png";
          return new File([blob], `niraamaya-${post.id}-${i + 1}.${ext}`, { type: blob.type || (isVideo ? "video/mp4" : "image/png") });
        }),
      );
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files });
        toast("Caption is copied: paste it in the app.");
      } else {
        download();
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast("Sharing didn't work here, so use Download.", true);
    } finally {
      setBusy("");
    }
  }

  function download() {
    urls.forEach((u, i) => {
      const a = document.createElement("a");
      a.href = isVideo ? u : `${u}&download`;
      a.download = `niraamaya-${post.id}-${i + 1}`;
      a.target = "_blank";
      a.rel = "noreferrer";
      document.body.appendChild(a);
      setTimeout(() => {
        a.click();
        a.remove();
      }, i * 400);
    });
  }

  async function mark(undo = false) {
    let url = "";
    if (!undo) {
      const got = window.prompt(`Marked as posted on ${channel(ch).name}. Paste the post's link if you have it (optional):`, "");
      if (got === null) return;
      url = got.trim();
    }
    setBusy("mark");
    try {
      const p = await api<Post>(`/api/posts/${post.id}/posted`, { method: "POST", json: { channel: ch, url: url || undefined, undo } });
      onChange(p);
      toast(undo ? "Back on the schedule." : `Marked as posted on ${channel(ch).name}.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save that", true);
    } finally {
      setBusy("");
    }
  }

  if (v.status === "published") {
    return (
      <div className="row" style={{ gap: 6, fontSize: 13 }}>
        <span className="muted">{v.publishedId === "by-hand" ? "Posted by hand" : "Published"} {fmtWhen(v.publishedAt)}</span>
        {v.publishedUrl && <a href={v.publishedUrl} target="_blank" rel="noreferrer" style={{ color: "var(--marigold)" }}>View ↗</a>}
        {v.publishedId === "by-hand" && (
          <button className="btn ghost sm" onClick={() => mark(true)} disabled={busy === "mark"}><Undo2 size={14} /> Undo</button>
        )}
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      {needsVideo && <div className="note">This is a reel with no video yet. Make it in Motion first, or post an image instead.</div>}
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        <button className="btn sm" onClick={copy}><Copy size={14} /> {compact ? "Caption" : "Copy caption"}</button>
        {!needsVideo && (
          <button className="btn sm" onClick={share} disabled={busy === "share"}>
            {busy === "share" ? <span className="spin" /> : <Share2 size={14} />} Share{urls.length > 1 ? ` ${urls.length}` : ""}
          </button>
        )}
        {!needsVideo && <button className="btn sm icon" onClick={download} aria-label="Download media"><Download size={15} /></button>}
        {OPEN[ch] && <a className="btn sm icon" href={OPEN[ch]} target="_blank" rel="noreferrer" aria-label={`Open ${channel(ch).name}`}><ExternalLink size={15} /></a>}
        <button className="btn primary sm" onClick={() => mark()} disabled={busy === "mark"}>
          {busy === "mark" ? <span className="spin" /> : <Check size={14} />} Posted
        </button>
      </div>
    </div>
  );
}
