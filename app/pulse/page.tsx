"use client";

import { ArrowUpRight, RefreshCw, TrendingDown, TrendingUp, Minus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { TopBar } from "@/components/Shell";
import { ChannelGlyph } from "@/components/glyphs";
import { CHANNELS, channel } from "@/lib/channels";
import { api, toast, useData } from "@/lib/client";
import type { Channel } from "@/lib/types";

type Trend = { title: string; source: string; traffic?: string; url?: string; related?: string[]; metric?: number };
type Pulse = { google: Trend[]; youtube: Trend[]; reddit: Trend[]; fetchedAt: string };
type Field = {
  headline: string; wants: { title: string; detail: string }[]; working: { format: string; why: string; signal: string }[];
  notWorking: { format: string; why: string }[]; gaps: string[]; competitors: { handle: string; read: string }[]; generatedAt: string; provider: string; error?: string;
};
type Best = Record<string, { grid: number[][]; slots: { at: string; label: string; score: number }[]; learnedFrom: number }>;

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function PulsePage() {
  const [ch, setCh] = useState<Channel>("instagram");
  const { data: best } = useData<Best>("/api/besttime");
  const { data: pulse, reload: reloadPulse, loading: pl } = useData<Pulse>("/api/pulse");
  const [field, setField] = useState<Field | null>(null);
  const [fl, setFl] = useState(false);

  async function loadField(refresh = false) {
    setFl(true);
    try {
      setField(await api<Field>("/api/lotus/field", { method: "POST", json: { refresh } }));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Field report failed", true);
    } finally {
      setFl(false);
    }
  }
  if (!field && !fl) loadField();

  const g = best?.[ch];

  return (
    <div className="page">
      <TopBar />
      <div className="hero-head">
        <div className="eyebrow">Pulse</div>
        <h1>
          Read the <i>room</i>.
        </h1>
        <p>When your audience is present, what India is searching right now, and what the wellness field wants this month.</p>
      </div>

      <section id="muhurat" className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head">
          <div>
            <div className="eyebrow">Muhurat · IST</div>
            <h2>Best time to post</h2>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>{g?.learnedFrom ? `Learning from ${g.learnedFrom} published posts` : "Research baseline · learns as you publish"}</span>
        </div>
        <div className="chips" style={{ marginBottom: 14 }}>
          {CHANNELS.map((c) => (
            <button key={c.id} className="chip" data-on={ch === c.id ? 1 : 0} onClick={() => setCh(c.id)}>
              <span style={{ width: 14, height: 14, display: "inline-grid" }}><ChannelGlyph id={c.id} /></span>
              {c.name}
            </button>
          ))}
        </div>
        {g && (
          <div style={{ overflowX: "auto" }}>
            <div className="heat" style={{ minWidth: 620 }}>
              <span />
              {Array.from({ length: 24 }, (_, h) => <span key={h} className="h">{h % 3 === 0 ? (h % 12 || 12) + (h < 12 ? "a" : "p") : ""}</span>)}
              {g.grid.map((row, d) => (
                <div key={d} style={{ display: "contents" }}>
                  <span className="d">{DAYS[d]}</span>
                  {row.map((s, h) => (
                    <span
                      key={h}
                      className="c"
                      title={`${DAYS[d]} ${h}:00 · ${Math.round(s * 100)}`}
                      style={{ background: s > 0.78 ? `rgba(255,210,0,${0.35 + s * 0.6})` : `rgba(212,175,55,${0.05 + s * 0.6})`, animation: `fade 400ms var(--ease-out) both`, animationDelay: `${(d * 24 + h) * 2}ms` }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="row" style={{ marginTop: 14 }}>
          <span className="eyebrow">Next best on {channel(ch).name}</span>
          {g?.slots.map((s) => <span key={s.at} className="slot"><b>{s.label}</b><small>{"★".repeat(Math.max(1, Math.round(s.score * 3)))}</small></span>)}
        </div>
      </section>

      <div className="grid cols-2">
        <section id="trends" className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Live · India</div>
              <h2>Trending now</h2>
            </div>
            <button className="link" onClick={() => api("/api/pulse?refresh=1").then(reloadPulse)}>{pl ? "Loading…" : "Refresh"}</button>
          </div>
          {pulse && !pulse.google.length && !pulse.youtube.length && <p className="muted">Trend sources didn&rsquo;t answer just now. Try refresh in a minute.</p>}
          <div className="list">
            {(pulse?.google ?? []).slice(0, 12).map((t, i) => (
              <div key={i} className="item" style={{ gridTemplateColumns: "28px 1fr auto" }}>
                <span className="display tnum muted" style={{ fontSize: 20 }}>{i + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <b>{t.title}</b>
                  <small>{t.traffic ? `${t.traffic} searches` : ""}{t.related?.[0] ? ` · ${t.related[0]}` : ""}</small>
                </div>
                <Link className="btn sm icon ghost" href={`/?suggest=1&focus=${encodeURIComponent(`Ride the trend "${t.title}" only if it connects to wellbeing`)}`} aria-label={`Ideas from ${t.title}`}>
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            ))}
          </div>
          {!!pulse?.youtube.length && (
            <>
              <div className="hr" />
              <div className="eyebrow" style={{ marginBottom: 8 }}>Rising on YouTube in your niche</div>
              <div className="list">
                {pulse.youtube.slice(0, 6).map((t, i) => (
                  <a key={i} className="item" href={t.url} target="_blank" rel="noreferrer" style={{ gridTemplateColumns: "1fr auto" }}>
                    <div style={{ minWidth: 0 }}><b>{t.title}</b><small>{t.related?.join(" · ")}</small></div>
                    <ArrowUpRight size={14} />
                  </a>
                ))}
              </div>
            </>
          )}
          {!pulse?.youtube.length && <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Add a free YOUTUBE_API_KEY to also see what&rsquo;s rising on YouTube for your keywords.</p>}
        </section>

        <section id="field" className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">The field · AI read</div>
              <h2>What they want</h2>
            </div>
            <button className="link" onClick={() => loadField(true)} disabled={fl}>{fl ? "Thinking…" : <RefreshCw size={14} />}</button>
          </div>
          {!field && <div className="run loading" style={{ height: 240, aspectRatio: "auto" }} />}
          {field && (
            <div className="stack">
              <p className="display" style={{ fontSize: 22, lineHeight: 1.2 }}>{field.headline}</p>
              <div className="grid cols-2" style={{ gap: 10 }}>
                {field.wants?.map((w) => (
                  <div key={w.title} className="variant" style={{ gap: 4 }}>
                    <b style={{ fontSize: 14 }}>{w.title}</b>
                    <span className="muted" style={{ fontSize: 12.5 }}>{w.detail}</span>
                  </div>
                ))}
              </div>
              <div className="eyebrow" style={{ marginTop: 6 }}>Working</div>
              {field.working?.map((w) => (
                <div key={w.format} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                  {w.signal === "rising" ? <TrendingUp size={16} color="#FFD200" /> : w.signal === "cooling" ? <TrendingDown size={16} color="#e58a8a" /> : <Minus size={16} color="#D4AF37" />}
                  <div><b style={{ fontSize: 13.5 }}>{w.format}</b> <span className="muted" style={{ fontSize: 12.5 }}>{w.why}</span></div>
                </div>
              ))}
              <div className="eyebrow" style={{ marginTop: 6 }}>Not working</div>
              {field.notWorking?.map((w) => (
                <div key={w.format} style={{ fontSize: 13 }}><b>{w.format}</b> <span className="muted">{w.why}</span></div>
              ))}
              <div className="eyebrow" style={{ marginTop: 6 }}>White space for Niraamaya</div>
              <div className="chips">{field.gaps?.map((g) => <Link key={g} className="chip brass" href={`/?suggest=1&focus=${encodeURIComponent(g)}`} style={{ height: "auto", padding: "6px 12px", whiteSpace: "normal" }}>{g}</Link>)}</div>
              <div className="eyebrow" style={{ marginTop: 6 }}>Competitors</div>
              {field.competitors?.map((c) => <div key={c.handle} style={{ fontSize: 13 }}><b>{c.handle}</b> <span className="muted">{c.read}</span></div>)}
              <p className="muted" style={{ fontSize: 11 }}>AI analysis from live search trends and general category knowledge, not live competitor data. Updated {new Date(field.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
