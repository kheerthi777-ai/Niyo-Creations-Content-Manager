"use client";

import { ArrowUpRight, Clapperboard, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import ByHand from "@/components/ByHand";
import MuhuratDial from "@/components/MuhuratDial";
import { TopBar } from "@/components/Shell";
import { Ribbon, Row, Score } from "@/components/Bits";
import { ChannelGlyph } from "@/components/glyphs";
import { baselineGrid } from "@/lib/besttime";
import { CHANNELS, channel } from "@/lib/channels";
import { api, daysUntil, fmtWhen, istYmd, shineMove, toast, useData, usePosts } from "@/lib/client";
import { festivalsOn, upcomingFestivals } from "@/lib/festivals";
import { enabledChannels, nextSchedule } from "@/lib/normalize";
import type { Channel, Post } from "@/lib/types";

type Idea = {
  headline: string; kicker: string; subline: string; hook: string; caption: string; hashtags: string; imagePrompt: string;
  kind: Post["kind"]; channels: Channel[]; date?: string; why: string; festivalId?: string; pillar: string; score: number;
};

export default function TodayPage() {
  return (
    <Suspense>
      <Today />
    </Suspense>
  );
}

function Today() {
  const { data: posts = [], setData: setPosts } = usePosts();
  const { data: ready } = useData<{ channels: Record<Channel, { ready: boolean }> }>("/api/channels");
  const router = useRouter();
  const params = useSearchParams();
  const [ch, setCh] = useState<Channel>("instagram");
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const [making, setMaking] = useState<number | null>(null);
  const now = new Date();
  const today = istYmd(now);
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  const nowH = ist.getUTCHours() + ist.getUTCMinutes() / 60;
  const dayIdx = (ist.getUTCDay() + 6) % 7;

  const fests = useMemo(() => upcomingFestivals(now, 120), []); // eslint-disable-line react-hooks/exhaustive-deps
  const next = fests.find((f) => f.weight >= 2) ?? fests[0];

  const scheduled = posts.filter((p) => nextSchedule(p) && p.status === "scheduled").sort((a, b) => (nextSchedule(a) ?? "").localeCompare(nextSchedule(b) ?? ""));
  const todays = posts.flatMap((p) =>
    Object.entries(p.variants ?? {})
      .filter(([, v]) => v?.enabled && v.scheduledAt && istYmd(v.scheduledAt) === today)
      .map(([c, v]) => ({ post: p, ch: c as Channel, at: v!.scheduledAt! })),
  );
  // Due within the next 24 hours (or up to 2 days late) on a channel that can't post by itself yet.
  const byHand = posts
    .flatMap((p) =>
      (Object.entries(p.variants ?? {}) as [Channel, NonNullable<Post["variants"]>[Channel]][])
        .filter(([c, v]) => v?.enabled && v.scheduledAt && v.status !== "published" && v.status !== "off" && !ready?.channels?.[c]?.ready)
        .filter(([, v]) => {
          const dt = Date.parse(v!.scheduledAt!) - now.getTime();
          return dt < 864e5 && dt > -2 * 864e5;
        })
        .map(([c, v]) => ({ post: p, ch: c, at: v!.scheduledAt! })),
    )
    .sort((a, b) => a.at.localeCompare(b.at));
  const replacePost = (p: Post) => setPosts((cur) => (cur ?? []).map((x) => (x.id === p.id ? p : x)));
  const needs = posts.filter((p) => p.status === "draft" || p.status === "failed" || p.status === "idea");
  const week = scheduled.filter((p) => Date.parse(nextSchedule(p)!) - now.getTime() < 7 * 864e5).length;
  const grid = useMemo(() => baselineGrid(ch), [ch]);

  async function suggest(focus = params.get("focus") ?? "") {
    setThinking(true);
    try {
      const r = await api<{ ideas: Idea[]; provider: string; warning?: string }>("/api/lotus/suggest", { method: "POST", json: { focus, count: 6 } });
      setIdeas(r.ideas);
      sessionStorage.setItem("ideas", JSON.stringify(r.ideas));
      if (r.provider === "offline") toast("Lotus is offline, so these come from the festival calendar.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lotus couldn't think right now", true);
    } finally {
      setThinking(false);
    }
  }

  useEffect(() => {
    const cached = sessionStorage.getItem("ideas");
    if (cached && !params.get("suggest")) setIdeas(JSON.parse(cached));
    else suggest();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function make(i: number) {
    const idea = ideas![i];
    setMaking(i);
    try {
      const chans = (idea.channels?.length ? idea.channels : ["instagram"]).filter((c) => CHANNELS.some((x) => x.id === c));
      const p = await api<Post>("/api/posts", {
        method: "POST",
        json: { ...idea, concept: idea.hook, channels: chans, source: idea.festivalId ? "festival" : "suggestion", date: idea.date, status: "draft" },
      });
      router.push(`/create/${p.id}?run=1`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't create the post", true);
      setMaking(null);
    }
  }

  const hour = nowH;
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateLabel = now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="page">
      <TopBar />
      <div className="today-grid">
        <section className="panel raised brass sunrise shine" onPointerMove={shineMove}>
          <div className="date">{dateLabel}</div>
          <h1>
            {greet}.<br />
            {todays.length ? (
              <>
                {todays.length} {todays.length === 1 ? "post" : "posts"} <i>bloom</i> today.
              </>
            ) : next ? (
              <>
                {next.name} is <i>{daysUntil(next.date) <= 0 ? "today" : `${daysUntil(next.date)} days`}</i> {daysUntil(next.date) > 0 && "away"}.
              </>
            ) : (
              <>
                A quiet day to <i>create</i>.
              </>
            )}
          </h1>
          <p className="soft">
            {next && daysUntil(next.date) <= 21 && !posts.some((p) => p.festivalId === next.id)
              ? `Nothing is planned for ${next.name} yet. Big moments need about three weeks: a teaser, the day itself and a follow-up.`
              : "Lotus watches the festival calendar, the trends and your audience's hours, so the routine posts take care of themselves."}
          </p>
          <div className="row" style={{ marginTop: 16 }}>
            {next && (
              <Link className="btn primary" href={`/create?festival=${next.id}`}>
                <Wand2 size={16} /> Plan {next.name}
              </Link>
            )}
            {next && (
              <Link className="btn" href={`/motion?mode=story&festival=${next.id}`}>
                <Clapperboard size={16} /> Motion poster
              </Link>
            )}
          </div>
          <div className="kpis">
            <div className="kpi"><b>{week}</b><span>scheduled this week</span></div>
            <div className="kpi"><b>{needs.length}</b><span>need you</span></div>
            <div className="kpi"><b>{posts.filter((p) => p.status === "published").length}</b><span>published</span></div>
            <div className="kpi"><b>{fests.filter((f) => daysUntil(f.date) <= 30).length}</b><span>moments in 30 days</span></div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Muhurat · today</div>
              <h2>When they&rsquo;re listening</h2>
            </div>
            <Link href="/pulse#muhurat">Week view</Link>
          </div>
          <div className="chips" style={{ marginBottom: 8 }}>
            {(["instagram", "linkedin", "x", "youtube", "facebook"] as Channel[]).map((c) => (
              <button key={c} className="chip" data-on={ch === c ? 1 : 0} onClick={() => setCh(c)}>
                <span className="ch" style={{ background: "transparent", boxShadow: "none", width: 14 }}><ChannelGlyph id={c} /></span>
                {channel(c).name.replace(" Page", "").replace(" Shorts", "")}
              </button>
            ))}
          </div>
          <MuhuratDial
            scores={grid[dayIdx]}
            now={nowH}
            marks={todays.filter((t) => t.ch === ch).map((t) => {
              const d = new Date(Date.parse(t.at) + 5.5 * 3600e3);
              return { h: d.getUTCHours() + d.getUTCMinutes() / 60, label: t.post.headline };
            })}
            caption={`best on ${channel(ch).name.replace(" Page", "")}`}
          />
        </section>
      </div>

      {byHand.length > 0 && (
        <section className="panel brass" style={{ margin: "28px 0" }}>
          <div className="panel-head">
            <div>
              <div className="eyebrow">Ready to post</div>
              <h2 className="display" style={{ fontSize: 26 }}>Post these yourself</h2>
            </div>
            <Link href="/channels" className="muted" style={{ fontSize: 13 }}>Turn on auto-posting</Link>
          </div>
          <p className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Copy the caption, share the media to the app, then tap Posted so it never goes out twice.</p>
          <div className="list">
            {byHand.map(({ post: p, ch: c, at }) => (
              <div key={`${p.id}-${c}`} className="item" style={{ gridTemplateColumns: "52px 1fr", alignItems: "start" }}>
                {p.kind === "video" && p.videoUrl ? <video src={p.videoUrl} muted playsInline style={{ width: 52, height: 64, borderRadius: 8, objectFit: "cover" }} /> : <img src={`/api/render/${p.id}?channel=${c}&w=270&h=338&v=${encodeURIComponent(p.updatedAt)}`} alt="" loading="lazy" />}
                <div className="stack" style={{ gap: 6, minWidth: 0 }}>
                  <Link href={`/create/${p.id}`} style={{ minWidth: 0 }}>
                    <b>{p.headline}</b>
                    <small className="row" style={{ gap: 6 }}>
                      <span className="ch"><ChannelGlyph id={c} /></span>
                      {channel(c).name} · {Date.parse(at) < now.getTime() ? `due ${fmtWhen(at)}` : fmtWhen(at)}
                    </small>
                  </Link>
                  <ByHand post={p} ch={c} onChange={replacePost} compact />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section style={{ margin: "28px 0" }}>
        <div className="panel-head">
          <div>
            <div className="eyebrow">Panchang · next 3 weeks</div>
            <h2 className="display" style={{ fontSize: 26 }}>The almanac</h2>
          </div>
          <Link href="/plan" className="muted" style={{ fontSize: 13 }}>Open calendar</Link>
        </div>
        <Ribbon posts={posts} />
      </section>

      <section style={{ margin: "28px 0" }}>
        <div className="panel-head">
          <div>
            <div className="eyebrow">Lotus suggests</div>
            <h2 className="display" style={{ fontSize: 26 }}>Ideas ready to bloom</h2>
          </div>
          <button className="btn sm" onClick={() => suggest()} disabled={thinking}>
            {thinking ? <span className="spin" /> : <RefreshCw size={14} />} {thinking ? "Thinking" : "New ideas"}
          </button>
        </div>
        <div className="scroll-x" style={{ paddingBottom: 8 }}>
          {!ideas &&
            Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="idea run loading" style={{ minHeight: 230, aspectRatio: "auto" }} />
            ))}
          {ideas?.map((idea, i) => (
            <article key={i} className="idea" style={{ ["--i" as string]: i }}>
              <Score v={idea.score} />
              <div className="eyebrow" style={{ color: "var(--brass)", paddingRight: 48 }}>
                {idea.pillar} · {idea.kind}
              </div>
              <h3>{idea.headline}</h3>
              <p className="why">{idea.why}</p>
              <div className="meta">
                {idea.date && <span className="chip tiny brass">{new Date(idea.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}
                <span className="chs">
                  {(idea.channels ?? []).slice(0, 5).map((c) => (
                    <span key={c} className="ch">{CHANNELS.some((x) => x.id === c) && <ChannelGlyph id={c} />}</span>
                  ))}
                </span>
              </div>
              <div style={{ flex: 1 }} />
              <button className="btn primary sm" onClick={() => make(i)} disabled={making !== null}>
                {making === i ? <span className="spin" /> : <Sparkles size={14} />} Make it
              </button>
            </article>
          ))}
        </div>
      </section>

      <div className="grid cols-2" style={{ marginBottom: 24 }}>
        <section className="panel">
          <div className="panel-head">
            <h2>Up next</h2>
            <Link href="/plan">All</Link>
          </div>
          {scheduled.length === 0 ? (
            <div className="empty" style={{ padding: 24 }}>
              <p>Nothing scheduled yet. Pick an idea above, or import the month&rsquo;s Excel calendar.</p>
              <Link className="btn sm" href="/plan?import=1">Import calendar</Link>
            </div>
          ) : (
            <div className="list">
              {scheduled.slice(0, 6).map((p) => <Row key={p.id} p={p} />)}
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>Moments ahead</h2>
            <Link href="/plan">Calendar</Link>
          </div>
          <div className="list">
            {fests.slice(0, 7).map((f) => {
              const d = daysUntil(f.date);
              const planned = posts.some((p) => p.festivalId === f.id);
              return (
                <div key={f.id} className="item" style={{ gridTemplateColumns: "52px 1fr auto" }}>
                  <div style={{ textAlign: "center" }}>
                    <div className="display tnum" style={{ fontSize: 26, lineHeight: 1 }}>{new Date(f.date).getDate()}</div>
                    <small className="muted">{new Date(f.date).toLocaleDateString("en-IN", { month: "short" })}</small>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <b>
                      {f.name} {f.approx && <span className="muted" title="Lunar date, check your local panchang">≈</span>}
                    </b>
                    <small>{planned ? "Planned ✓" : d <= f.lead * 3 ? `Start now · ${d} days` : `${d} days`} · {f.angle.slice(0, 60)}…</small>
                  </div>
                  <Link className="btn sm icon" href={`/create?festival=${f.id}`} aria-label={`Plan ${f.name}`}>
                    <ArrowUpRight size={16} />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

