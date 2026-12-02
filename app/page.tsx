"use client";

import { useCallback, useEffect, useState } from "react";
import type { Post } from "@/lib/types";

type Filter = "all" | "draft" | "approved" | "noimage";

export default function Home() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [status, setStatus] = useState<{ imageGen: boolean; cloudStorage: boolean } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([fetch("/api/posts").then((r) => r.json()), fetch("/api/status").then((r) => r.json())]);
    setPosts(p);
    setStatus(s);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy("upload");
    const res = await fetch("/api/upload", { method: "POST", body: new FormData(e.currentTarget) });
    const json = await res.json();
    setBusy("");
    if (!res.ok) return setErr(json.error);
    setMsg(
      `Added ${json.added} post${json.added === 1 ? "" : "s"} from ${json.sheets.join(", ")}.` +
        (json.kept ? ` ${json.kept} already existed and were left as they are.` : "") +
        (json.skipped ? ` ${json.skipped} rows weren't Instagram single-image posts and were skipped.` : ""),
    );
    e.currentTarget?.reset();
    load();
  }

  async function generateMissing() {
    if (!posts) return;
    const todo = posts.filter((p) => !p.bgUrl);
    setErr("");
    for (let i = 0; i < todo.length; i++) {
      setBusy(`Generating image ${i + 1} of ${todo.length}…`);
      const res = await fetch(`/api/posts/${todo[i].id}/generate`, { method: "POST" });
      if (!res.ok) {
        setErr((await res.json()).error);
        break;
      }
      const updated = (await res.json()) as Post;
      setPosts((cur) => cur?.map((p) => (p.id === updated.id ? updated : p)) ?? null);
    }
    setBusy("");
  }

  async function clearAll() {
    if (!window.confirm("Delete every post and image? This can't be undone.")) return;
    setBusy("clear");
    await fetch("/api/posts", { method: "DELETE" });
    setBusy("");
    load();
  }

  const shown = (posts ?? []).filter((p) =>
    filter === "all" ? true : filter === "noimage" ? !p.bgUrl : p.status === filter,
  );
  const count = (f: Filter) => (posts ?? []).filter((p) => (f === "noimage" ? !p.bgUrl : f === "all" || p.status === f)).length;

  return (
    <>
      <h1>Content calendar</h1>
      <p className="muted">Upload the month's calendar, review each post, and approve it.</p>

      {status && !status.imageGen && (
        <p className="notice">Image generation is off until a Gemini API key is added. Posts use a branded placeholder for now.</p>
      )}
      {status && !status.cloudStorage && (
        <p className="notice">Running with local storage. Connect a Vercel Blob store so posts are saved in the cloud.</p>
      )}

      <form className="card" onSubmit={upload}>
        <h2>Load a calendar</h2>
        <label htmlFor="file">Excel (.xlsx) or CSV file</label>
        <input id="file" name="file" type="file" accept=".xlsx,.csv" />
        <label htmlFor="link">or a Google Sheets link (shared as "anyone with the link")</label>
        <input id="link" name="link" type="url" placeholder="https://docs.google.com/spreadsheets/d/…" />
        <label style={{ fontWeight: 400, color: "inherit" }}>
          <input type="checkbox" name="all" value="1" /> Include every row, not only Instagram single-image posts
        </label>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary" disabled={!!busy}>
            {busy === "upload" ? "Reading…" : "Load calendar"}
          </button>
        </div>
        {msg && <p className="notice" style={{ marginTop: 12 }}>{msg}</p>}
      </form>

      {err && <p className="error">{err}</p>}

      {posts && posts.length > 0 && (
        <>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="tabs">
              {(["all", "draft", "approved", "noimage"] as Filter[]).map((f) => (
                <button key={f} className={`tab ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>
                  {{ all: "All", draft: "To review", approved: "Approved", noimage: "No image yet" }[f]} ({count(f)})
                </button>
              ))}
            </div>
            <div className="row">
              {status?.imageGen && count("noimage") > 0 && (
                <button className="btn gold" disabled={!!busy} onClick={generateMissing}>
                  Generate {count("noimage")} missing image{count("noimage") === 1 ? "" : "s"}
                </button>
              )}
              <button className="btn danger" disabled={!!busy} onClick={clearAll}>
                Clear all
              </button>
            </div>
          </div>
          {busy && busy !== "upload" && busy !== "clear" && <p className="notice">{busy}</p>}
          <div className="grid">
            {shown.map((p) => (
              <a key={p.id} href={`/post/${p.id}`} className="tile">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/render/${p.id}?v=${encodeURIComponent(p.updatedAt)}`} alt={p.headline} loading="lazy" />
                <div className="meta">
                  <span className="muted">Day {p.day.replace(/^day\s*/i, "")}</span>
                  <b>{p.headline}</b>
                  <span className={`pill ${p.status}`}>{p.status === "approved" ? "Approved" : "To review"}</span>
                </div>
              </a>
            ))}
          </div>
        </>
      )}
      {posts && posts.length === 0 && <p className="muted">No posts yet. Load a calendar to start.</p>}
      {!posts && <p className="muted">Loading…</p>}
    </>
  );
}
