"use client";

import { use, useEffect, useState } from "react";
import type { Post } from "@/lib/types";

const FIELDS: { key: keyof Post; label: string; long?: boolean; hint?: string }[] = [
  { key: "kicker", label: "Small label (top right)" },
  { key: "headline", label: "Headline on the image", hint: "The last word or two are set in italics." },
  { key: "subline", label: "Supporting line on the image", long: true },
  { key: "cta", label: "Call to action button" },
  { key: "tagline", label: "Tagline" },
  { key: "caption", label: "Instagram caption", long: true },
  { key: "hashtags", label: "Hashtags", long: true },
  { key: "imagePrompt", label: "Image prompt (for the background)", long: true },
  { key: "notes", label: "Review notes", long: true },
];

export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [post, setPost] = useState<Post | null>(null);
  const [draft, setDraft] = useState<Partial<Post>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/posts/${id}`)
      .then((r) => r.json())
      .then((p) => {
        if (p.error) setErr(p.error);
        else {
          setPost(p);
          setDraft(p);
        }
      });
  }, [id]);

  const dirty = post && FIELDS.some((f) => (draft[f.key] ?? "") !== (post[f.key] ?? ""));

  async function save(extra: Partial<Post> = {}) {
    setBusy("save");
    setErr("");
    const res = await fetch(`/api/posts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...draft, ...extra }),
    });
    const json = await res.json();
    setBusy("");
    if (!res.ok) return setErr(json.error);
    setPost(json);
    setDraft(json);
  }

  async function regenerate() {
    if (dirty) await save();
    setBusy("gen");
    setErr("");
    const res = await fetch(`/api/posts/${id}/generate`, { method: "POST" });
    const json = await res.json();
    setBusy("");
    if (!res.ok) return setErr(json.error);
    setPost(json);
    setDraft(json);
  }

  async function copyCaption() {
    if (!post) return;
    await navigator.clipboard.writeText(`${post.caption}\n\n${post.hashtags}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (err && !post) return <p className="error">{err}</p>;
  if (!post) return <p className="muted">Loading…</p>;

  const approved = post.status === "approved";
  return (
    <>
      <p className="muted" style={{ margin: "4px 0" }}>
        <a href="/">← All posts</a>
      </p>
      <h1>
        Day {post.day.replace(/^day\s*/i, "")} · {post.format}
      </h1>
      <p className="muted">{post.phase}</p>
      {err && <p className="error">{err}</p>}

      <div className="editor">
        <div className="preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/render/${post.id}?v=${encodeURIComponent(post.updatedAt)}`} alt={post.headline} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn gold" disabled={!!busy} onClick={regenerate}>
              {busy === "gen" ? "Generating…" : post.bgUrl ? "New image" : "Generate image"}
            </button>
            <a className="btn" href={`/api/render/${post.id}?download=1`}>
              Download PNG
            </a>
            <button className="btn" onClick={copyCaption}>
              {copied ? "Copied" : "Copy caption"}
            </button>
          </div>
          <div className="card" style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>
            <b>Caption preview</b>
            {"\n"}
            {post.caption}
            {"\n\n"}
            <span style={{ color: "var(--indigo)" }}>{post.hashtags}</span>
          </div>
        </div>

        <div>
          <span className={`pill ${post.status}`}>{approved ? "Approved" : "To review"}</span>
          {FIELDS.map((f) => (
            <div key={f.key}>
              <label htmlFor={f.key}>{f.label}</label>
              {f.long ? (
                <textarea id={f.key} value={String(draft[f.key] ?? "")} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
              ) : (
                <input id={f.key} type="text" value={String(draft[f.key] ?? "")} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
              )}
              {f.hint && <span className="muted">{f.hint}</span>}
            </div>
          ))}
          <label htmlFor="scheduledAt">Planned posting time (used when scheduling is added)</label>
          <input
            id="scheduledAt"
            type="datetime-local"
            value={draft.scheduledAt ?? ""}
            onChange={(e) => setDraft({ ...draft, scheduledAt: e.target.value })}
          />
          <div className="stickybar row">
            <button className="btn primary" disabled={!!busy || !dirty} onClick={() => save()}>
              {busy === "save" ? "Saving…" : "Save changes"}
            </button>
            <button className="btn" disabled={!!busy} onClick={() => save({ status: approved ? "draft" : "approved" })}>
              {approved ? "Move back to review" : "Approve"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
