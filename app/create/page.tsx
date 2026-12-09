"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Row } from "@/components/Bits";
import { TopBar } from "@/components/Shell";
import { ChannelGlyph } from "@/components/glyphs";
import { CHANNELS } from "@/lib/channels";
import { api, toast, usePosts } from "@/lib/client";
import { festivalById, upcomingFestivals } from "@/lib/festivals";
import type { Channel, Post, PostKind } from "@/lib/types";

type Idea = { headline: string; kicker: string; subline: string; hook: string; caption: string; hashtags: string; imagePrompt: string; kind: PostKind; channels: Channel[]; date?: string; festivalId?: string };

const KINDS: { id: PostKind; label: string }[] = [
  { id: "image", label: "Image" },
  { id: "carousel", label: "Carousel" },
  { id: "video", label: "Reel / Short" },
  { id: "story", label: "Story" },
  { id: "text", label: "Text-first" },
];

export default function CreatePage() {
  return (
    <Suspense>
      <Create />
    </Suspense>
  );
}

function Create() {
  const router = useRouter();
  const params = useSearchParams();
  const fest = festivalById(params.get("festival") ?? undefined);
  const [idea, setIdea] = useState("");
  const [kind, setKind] = useState<PostKind>("image");
  const [chans, setChans] = useState<Channel[]>(["instagram", "facebook", "linkedin"]);
  const [busy, setBusy] = useState("");
  const { data: posts = [] } = usePosts();

  useEffect(() => {
    if (fest) setIdea(`${fest.name}: ${fest.angle}`);
  }, [fest]);

  async function start(withLotus: boolean) {
    if (!idea.trim()) return toast("Write the idea in a line first.", true);
    setBusy(withLotus ? "lotus" : "blank");
    try {
      let body: Partial<Idea> & { headline: string } = { headline: idea.slice(0, 80) };
      if (withLotus) {
        const r = await api<{ ideas: Idea[] }>("/api/lotus/suggest", { method: "POST", json: { focus: `Write exactly this idea as one post: ${idea}. Format: ${kind}.`, count: 1, festivalId: fest?.id } });
        if (r.ideas[0]) body = r.ideas[0];
      }
      const p = await api<Post>("/api/posts", {
        method: "POST",
        json: { ...body, concept: idea, kind, channels: chans, festivalId: fest?.id ?? body.festivalId, date: fest?.date ?? body.date, source: fest ? "festival" : "manual", status: "draft" },
      });
      router.push(`/create/${p.id}?run=1`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't start the post", true);
      setBusy("");
    }
  }

  const drafts = posts.filter((p) => p.status === "draft" || p.status === "idea" || p.status === "approved").slice(-12).reverse();

  return (
    <div className="page">
      <TopBar />
      <div className="hero-head">
        <div className="eyebrow">{fest ? `For ${fest.name}` : "New post"}</div>
        <h1>
          One idea, <i>every</i> channel.
        </h1>
        <p>Say it in a line. Lotus writes the hook, caption and scene, runs four images in your brand look, and drafts native copy for each channel.</p>
      </div>

      <section className="panel raised brass" style={{ maxWidth: 820 }}>
        <textarea
          className="input"
          style={{ fontFamily: "var(--display)", fontSize: 26, minHeight: 110, background: "transparent", boxShadow: "none", padding: 4 }}
          placeholder="Are you living, or on autopilot?"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          autoFocus
        />
        <div className="hr" />
        <div className="stack">
          <div className="seg" style={{ alignSelf: "flex-start", flexWrap: "wrap" }}>
            {KINDS.map((k) => (
              <button key={k.id} data-on={kind === k.id ? 1 : 0} onClick={() => setKind(k.id)}>{k.label}</button>
            ))}
          </div>
          <div className="chips">
            {CHANNELS.map((c) => {
              const on = chans.includes(c.id);
              return (
                <button key={c.id} className="chip" data-on={on ? 1 : 0} onClick={() => setChans(on ? chans.filter((x) => x !== c.id) : [...chans, c.id])}>
                  <span style={{ width: 14, height: 14, display: "inline-grid" }}><ChannelGlyph id={c.id} /></span>
                  {c.name}
                </button>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn primary" onClick={() => start(true)} disabled={!!busy}>
              {busy === "lotus" ? <span className="spin" /> : <Sparkles size={16} />} Let Lotus write it
            </button>
            <button className="btn ghost" onClick={() => start(false)} disabled={!!busy}>
              Start blank <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      <div className="grid cols-2" style={{ marginTop: 28 }}>
        <section className="panel">
          <div className="panel-head"><h2>Coming up</h2></div>
          <div className="chips">
            {upcomingFestivals(new Date(), 60).slice(0, 10).map((f) => (
              <button key={f.id} className="chip" onClick={() => router.push(`/create?festival=${f.id}`)}>
                {f.name} · {new Date(f.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </button>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>In progress</h2></div>
          {drafts.length ? <div className="list">{drafts.map((p) => <Row key={p.id} p={p} />)}</div> : <p className="muted">No drafts yet.</p>}
        </section>
      </div>
    </div>
  );
}
