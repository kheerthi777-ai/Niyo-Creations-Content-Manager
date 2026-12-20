"use client";

import { ArrowLeft, Check, Clapperboard, Clock, Copy, Dice5, Download, Heart, Lock, Send, Sparkles, ThumbsDown, Trash2, Unlock, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ByHand from "@/components/ByHand";
import { ChannelGlyph, LotusMark } from "@/components/glyphs";
import { CHANNELS, channel } from "@/lib/channels";
import { api, fmtWhen, toast, useData } from "@/lib/client";
import { festivalById } from "@/lib/festivals";
import { MAX_SLIDES, slidesFromCaption } from "@/lib/slides";
import type { BrandSettings, Channel, Layout, Post, PostKind, Slide, Variant } from "@/lib/types";

type Slot = { at: string; score: number; label: string };
const KINDS: { id: PostKind; label: string }[] = [
  { id: "image", label: "Image" },
  { id: "carousel", label: "Carousel" },
  { id: "video", label: "Reel" },
  { id: "story", label: "Story" },
  { id: "text", label: "Text" },
];
const LAYOUTS: { id: Layout; label: string }[] = [
  { id: "frame", label: "Frame" },
  { id: "fullbleed", label: "Full bleed" },
  { id: "quote", label: "Quote" },
  { id: "split", label: "Split" },
];

function toLocalInput(iso?: string) {
  if (!iso) return "";
  return new Date(Date.parse(iso) + 5.5 * 3600e3).toISOString().slice(0, 16);
}
function fromLocalInput(v: string) {
  return v ? new Date(Date.parse(v + ":00Z") - 5.5 * 3600e3).toISOString() : undefined;
}

export default function Composer({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [post, setPost] = useState<Post | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState("");
  const [pending, setPending] = useState(0);
  const [stamp, setStamp] = useState(0);
  const [want, setWant] = useState("");
  const [crafted, setCrafted] = useState("");
  const { data: brand, setData: setBrand } = useData<BrandSettings>("/api/brand");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Post | null>(null);

  useEffect(() => {
    api<Post>(`/api/posts/${id}`)
      .then((p) => {
        setPost(p);
        latest.current = p;
        if (params.get("run") === "1" && !p.bgUrl) runImages(4, p);
      })
      .catch((e) => toast(e.message, true));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(async (p: Post) => {
    setSaving(true);
    try {
      const out = await api<Post>(`/api/posts/${p.id}`, { method: "PATCH", json: p });
      // Accept the server copy only if nothing was typed while saving.
      if (latest.current === p) {
        latest.current = out;
        setPost(out);
      }
      setStamp(Date.now());
    } catch (e) {
      toast(e instanceof Error ? e.message : "Save failed", true);
    } finally {
      setSaving(false);
    }
  }, []);

  function edit(patch: Partial<Post>, now = false) {
    setPost((cur) => {
      if (!cur) return cur;
      const next = { ...cur, ...patch };
      latest.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => save(next), now ? 0 : 900);
      return next;
    });
  }

  function editVariant(ch: Channel, patch: Partial<Variant>) {
    if (!post) return;
    const v = post.variants?.[ch] ?? { enabled: true, text: post.caption, hashtags: post.hashtags, status: "draft" as const };
    edit({ variants: { ...post.variants, [ch]: { ...v, ...patch } } });
  }

  function posted(p: Post) {
    if (timer.current) clearTimeout(timer.current);
    latest.current = p;
    setPost(p);
    setStamp(Date.now());
  }

  function setSlides(slides: Slide[]) {
    edit({ slides: slides.slice(0, MAX_SLIDES - 1) });
  }

  async function runImages(count: number, base = post, opts: { seed?: number } = {}) {
    if (!base) return;
    if (timer.current) {
      clearTimeout(timer.current);
      await save(latest.current ?? base);
    }
    setPending(count);
    try {
      const r = await api<{ post: Post; errors: string[] }>(`/api/posts/${base.id}/generate`, { method: "POST", json: { count, presetId: (latest.current ?? base).presetId, seed: opts.seed, layout: (latest.current ?? base).layout } });
      setPost(r.post);
      latest.current = r.post;
      setStamp(Date.now());
      if (r.errors.length) toast(`${r.errors.length} of ${count} runs failed: ${r.errors[0].slice(0, 120)}`, true);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Image generation failed", true);
    } finally {
      setPending(0);
    }
  }

  async function rateRun(runId: string, rating?: 1 | -1 | 0, select?: boolean) {
    if (!post) return;
    const p = await api<Post>(`/api/posts/${post.id}/runs`, { method: "PATCH", json: { runId, rating, select } });
    setPost(p);
    latest.current = p;
    setStamp(Date.now());
    if (rating === 1) toast("Kept. This image now teaches the look.");
  }

  async function craftPrompt() {
    if (!post || !want.trim()) return toast("Describe the look you want first.", true);
    setBusy("prompt");
    try {
      const r = await api<{ prompt: string; provider: string }>("/api/lotus/prompt", { method: "POST", json: { want, presetId: post.presetId ?? brand?.activePresetId, headline: post.headline } });
      setCrafted(r.prompt);
      if (r.provider === "template") toast("No text model answered, so this is a template. Edit it freely.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't write the prompt", true);
    } finally {
      setBusy("");
    }
  }

  async function adapt() {
    if (!post) return;
    const chans = Object.entries(post.variants ?? {}).filter(([, v]) => v?.enabled).map(([c]) => c);
    setBusy("adapt");
    try {
      const r = await api<Record<string, { text: string; hashtags?: string; title?: string }>>("/api/lotus/adapt", { method: "POST", json: { headline: post.headline, caption: post.caption, concept: post.concept, channels: chans } });
      const variants = { ...post.variants };
      for (const c of chans as Channel[]) if (r[c]) variants[c] = { ...variants[c]!, text: r[c].text, hashtags: r[c].hashtags ?? variants[c]!.hashtags, title: r[c].title ?? variants[c]!.title };
      edit({ variants }, true);
      toast("Lotus rewrote it natively for each channel.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lotus couldn't write", true);
    } finally {
      setBusy("");
    }
  }

  async function publishNow(ch: Channel) {
    if (!post) return;
    if (!confirm(`Publish to ${channel(ch).name} now? This posts publicly.`)) return;
    setBusy(`pub-${ch}`);
    try {
      await save(latest.current ?? post);
      const p = await api<Post>(`/api/publish/${post.id}`, { method: "POST", json: { channel: ch } });
      setPost(p);
      latest.current = p;
      const v = p.variants?.[ch];
      if (v?.status === "published") toast(`Live on ${channel(ch).name}.`);
      else if (v?.status === "manual") toast(`${channel(ch).name} has no API. Text copied; opening YouTube Studio.`);
      else toast(v?.error ?? "Publishing failed", true);
      if (ch === "youtube_community") {
        navigator.clipboard.writeText(v?.text ?? "");
        window.open("https://studio.youtube.com/channel/UC/community", "_blank");
      }
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "bad_passcode" || err.code === "no_passcode") {
        toast(err.message, true);
        router.push("/channels");
      } else toast(err.message, true);
    } finally {
      setBusy("");
    }
  }

  async function scheduleAll() {
    if (!post) return;
    setBusy("schedule");
    const variants = { ...post.variants };
    for (const [c, v] of Object.entries(variants) as [Channel, Variant][]) {
      if (!v?.enabled || v.scheduledAt || v.status === "published") continue;
      const r = await api<Record<string, { slots: Slot[] }>>(`/api/besttime?channel=${c}${post.date ? `&date=${post.date}` : ""}&exclude=${post.id}`);
      const s = r[c]?.slots?.[0] ?? (await api<Record<string, { slots: Slot[] }>>(`/api/besttime?channel=${c}&exclude=${post.id}`))[c]?.slots?.[0];
      if (s) variants[c] = { ...v, scheduledAt: s.at };
    }
    edit({ variants, status: "scheduled" }, true);
    setBusy("");
    toast("Scheduled at each channel's best open slot.");
  }

  async function remove() {
    if (!post || !confirm("Delete this post?")) return;
    await api(`/api/posts/${post.id}`, { method: "DELETE" });
    router.push("/plan");
  }

  if (!post) {
    return (
      <div className="empty">
        <LotusMark size={48} className="lotus-load" />
        <p>Opening…</p>
      </div>
    );
  }

  const presets = brand?.presets ?? [];
  const activePreset = presets.find((p) => p.id === (post.presetId ?? brand?.activePresetId));
  const enabled = CHANNELS.filter((c) => post.variants?.[c.id]?.enabled);
  const fest = festivalById(post.festivalId);
  const v = `${post.updatedAt}-${stamp}`;

  async function togglePresetSeed() {
    if (!brand || !activePreset) return;
    const presetsNext = brand.presets.map((p) => (p.id === activePreset.id ? { ...p, lockSeed: !p.lockSeed, seed: p.seed ?? post!.seed ?? 777 } : p));
    const b = await api<BrandSettings>("/api/brand", { method: "PUT", json: { ...brand, presets: presetsNext } });
    setBrand(b);
    toast(b.presets.find((p) => p.id === activePreset.id)?.lockSeed ? "Seed locked: every run in this look keeps the same composition." : "Seed unlocked.");
  }

  return (
    <div className="page">
      <div className="topbar">
        <Link href="/plan" className="btn ghost sm"><ArrowLeft size={16} /> Plan</Link>
        <div className="row">
          <span className={`status ${post.status}`}>{post.status}</span>
          <span className="muted" style={{ fontSize: 12 }}>{saving ? "Saving…" : "Saved"}</span>
          <button className="btn ghost sm icon danger" onClick={remove} aria-label="Delete post"><Trash2 size={16} /></button>
        </div>
      </div>

      <div className="composer">
        <div className="stack" style={{ gap: 16 }}>
          {fest && (
            <div className="note">
              For <b>{fest.name}</b> on {new Date(fest.date).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}{fest.approx ? " (lunar date, check your panchang)" : ""}. {fest.angle}
            </div>
          )}
          <section className="panel">
            <div className="eyebrow" style={{ marginBottom: 10 }}>The idea</div>
            <div className="stack">
              <textarea className="input headline" rows={2} style={{ minHeight: 0, resize: "none", lineHeight: 1.1 }} value={post.headline} onChange={(e) => edit({ headline: e.target.value })} placeholder="Headline on the image" aria-label="Headline" />
              <div className="grid cols-2" style={{ gap: 10 }}>
                <label className="field"><span>Label</span><input className="input" value={post.kicker} onChange={(e) => edit({ kicker: e.target.value })} /></label>
                <label className="field"><span>Button</span><input className="input" value={post.cta} onChange={(e) => edit({ cta: e.target.value })} /></label>
              </div>
              <label className="field"><span>Supporting line</span><input className="input" value={post.subline} onChange={(e) => edit({ subline: e.target.value })} /></label>
              <label className="field"><span>Master caption <span className="count">{post.caption.length}</span></span><textarea className="input" value={post.caption} onChange={(e) => edit({ caption: e.target.value })} /></label>
              <label className="field"><span>Hashtags</span><input className="input" value={post.hashtags} onChange={(e) => edit({ hashtags: e.target.value })} /></label>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head" style={{ marginBottom: 12 }}>
              <div className="eyebrow">Format</div>
              <div className="seg" role="tablist" aria-label="Format">
                {KINDS.map((k) => (
                  <button key={k.id} data-on={(post.kind ?? "image") === k.id ? 1 : 0} onClick={() => edit({ kind: k.id }, true)}>{k.label}</button>
                ))}
              </div>
            </div>
            {post.kind === "carousel" ? (
              <div className="stack" style={{ gap: 10 }}>
                <p className="muted" style={{ fontSize: 13 }}>Slide 1 is the image below. Each slide after it is a card in the brand type. Instagram takes up to {MAX_SLIDES} slides; Facebook posts them as a photo album.</p>
                {(post.slides ?? []).map((sl, i) => (
                  <div key={i} className="row" style={{ alignItems: "flex-start", gap: 10 }}>
                    <img src={`/api/render/${post.id}?channel=instagram&slide=${i + 1}&w=216&h=270&v=${encodeURIComponent(v)}`} alt={`Slide ${i + 2}`} style={{ width: 72, height: 90, borderRadius: 8, objectFit: "cover", flex: "none" }} />
                    <label className="field" style={{ flex: 1 }}>
                      <span>Slide {i + 2}</span>
                      <textarea className="input" style={{ minHeight: 56 }} value={sl.text} onChange={(e) => setSlides((post.slides ?? []).map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                    </label>
                    <button className="btn ghost sm icon danger" aria-label={`Remove slide ${i + 2}`} onClick={() => setSlides((post.slides ?? []).filter((_, j) => j !== i))}><Trash2 size={15} /></button>
                  </div>
                ))}
                <div className="row">
                  <button className="btn sm" disabled={(post.slides?.length ?? 0) >= MAX_SLIDES - 1} onClick={() => setSlides([...(post.slides ?? []), { text: "" }])}>Add slide</button>
                  <button
                    className="btn sm"
                    onClick={() => {
                      const pts = slidesFromCaption(post.caption);
                      if (!pts.length) return toast("The caption has no numbered list (1. … 2. …) to split.", true);
                      setSlides(pts.map((text) => ({ text })));
                      toast(`${pts.length} slides made from the caption's list.`);
                    }}
                  >
                    <Wand2 size={14} /> Slides from caption
                  </button>
                </div>
                {!post.slides?.length && <p className="muted" style={{ fontSize: 12.5 }}>With no slides it goes out as a single image.</p>}
              </div>
            ) : post.kind === "video" ? (
              <p className="muted" style={{ fontSize: 13 }}>{post.videoUrl ? "The reel is attached (see the previews)." : "No video yet. Make the reel in Motion, then it attaches here."} <Link href={`/motion?mode=loop&post=${post.id}`} style={{ color: "var(--marigold)" }}>Open Motion</Link></p>
            ) : null}
          </section>

          <section className="panel">
            <div className="panel-head" style={{ marginBottom: 12 }}>
              <div className="eyebrow">Visual</div>
              <div className="seg" role="tablist" aria-label="Layout">
                {LAYOUTS.map((l) => (
                  <button key={l.id} data-on={(post.layout ?? "frame") === l.id ? 1 : 0} onClick={() => edit({ layout: l.id }, true)}>{l.label}</button>
                ))}
              </div>
            </div>
            <div className="chips" style={{ marginBottom: 12 }}>
              {presets.map((p) => (
                <button key={p.id} className="chip" data-on={activePreset?.id === p.id ? 1 : 0} onClick={() => edit({ presetId: p.id }, true)}>
                  <span className="swatches" style={{ marginRight: 2 }}>{(p.palette ?? []).slice(0, 3).map((c) => <i key={c} style={{ background: c, width: 12, height: 12, boxShadow: "none", marginRight: -3 }} />)}</span>
                  {p.name}{p.lora?.status === "ready" ? " · LoRA" : ""}
                </button>
              ))}
              <Link className="chip brass" href="/brand">Train looks</Link>
            </div>
            <div className="promptgen">
              <label className="field">
                <span>Prompt helper <span className="count">say the look, get a refined prompt</span></span>
                <textarea className="input" style={{ minHeight: 56 }} value={want} onChange={(e) => setWant(e.target.value)} placeholder="Slow Sunday morning, tea and a lotus on linen, lots of calm space" />
              </label>
              <div className="row" style={{ margin: "10px 0" }}>
                <button className="btn sm" onClick={craftPrompt} disabled={busy === "prompt"}>
                  {busy === "prompt" ? <span className="spin" /> : <Wand2 size={14} />} Refine prompt
                </button>
              </div>
              {crafted && (
                <>
                  <label className="field">
                    <span>Refined prompt (edit freely) <span className="count">{crafted.length}</span></span>
                    <textarea className="input" style={{ minHeight: 120 }} value={crafted} onChange={(e) => setCrafted(e.target.value)} />
                  </label>
                  <div className="row" style={{ margin: "10px 0" }}>
                    <button className="btn sm" onClick={() => { navigator.clipboard.writeText(crafted); toast("Prompt copied."); }}><Copy size={14} /> Copy</button>
                    <button className="btn primary sm" onClick={() => { edit({ imagePrompt: crafted }, true); toast("Moved into Scene. Run it when ready."); }}>Use as scene</button>
                  </div>
                </>
              )}
            </div>
            <label className="field">
              <span>Scene <span className="count">{activePreset ? `+ ${activePreset.name} look` : ""}</span></span>
              <textarea className="input" style={{ minHeight: 76 }} value={post.imagePrompt} onChange={(e) => edit({ imagePrompt: e.target.value })} />
            </label>
            <div className="row" style={{ margin: "12px 0" }}>
              <button className="btn primary sm" onClick={() => runImages(4)} disabled={!!pending}>
                {pending ? <span className="spin" /> : <Sparkles size={14} />} Run ×4
              </button>
              <button className="btn sm" onClick={() => runImages(1)} disabled={!!pending}><Dice5 size={14} /> One more</button>
              {post.seed != null && (
                <button className="btn sm" onClick={() => runImages(1, post, { seed: post.seed })} disabled={!!pending} title="Same prompt, same seed: recreate this composition">
                  Rerun seed {post.seed}
                </button>
              )}
              {activePreset && (
                <button className="btn ghost sm icon" onClick={togglePresetSeed} aria-label={activePreset.lockSeed ? "Unlock seed" : "Lock seed"} title={activePreset.lockSeed ? "Seed locked for this look" : "Lock this seed for the look"}>
                  {activePreset.lockSeed ? <Lock size={15} /> : <Unlock size={15} />}
                </button>
              )}
            </div>
            <div className="runs">
              {Array.from({ length: pending }, (_, i) => <div key={`l${i}`} className="run loading" />)}
              {(post.runs ?? []).slice(0, 16).map((r) => (
                <div key={r.id} className="run" data-on={post.bgUrl === r.url ? 1 : 0} onClick={() => rateRun(r.id, undefined, true)} style={{ opacity: r.rating === -1 ? 0.35 : 1 }}>
                  <img src={r.url} alt="" loading="lazy" />
                  {r.seed != null && <span className="seed">{r.provider.slice(0, 5)} · {r.seed}</span>}
                  <div className="acts" onClick={(e) => e.stopPropagation()}>
                    <button aria-label="Reject" data-on={r.rating === -1 ? 1 : 0} onClick={() => rateRun(r.id, r.rating === -1 ? 0 : -1)}><ThumbsDown size={13} /></button>
                    <button aria-label="Keep: teach the look" data-on={r.rating === 1 ? 1 : 0} onClick={() => rateRun(r.id, r.rating === 1 ? 0 : 1)}><Heart size={13} fill={r.rating === 1 ? "currentColor" : "none"} /></button>
                  </div>
                </div>
              ))}
            </div>
            {!post.runs?.length && !pending && <p className="muted" style={{ fontSize: 13 }}>Run the look to get four takes. Tap one to use it, and heart the ones that feel like Niraamaya: they train the look.</p>}
          </section>

          <section className="panel">
            <div className="panel-head" style={{ marginBottom: 12 }}>
              <div className="eyebrow">Channels</div>
              <button className="btn sm" onClick={adapt} disabled={busy === "adapt"}>
                {busy === "adapt" ? <span className="spin" /> : <Wand2 size={14} />} Write for each channel
              </button>
            </div>
            <div className="chips" style={{ marginBottom: 14 }}>
              {CHANNELS.map((c) => {
                const on = !!post.variants?.[c.id]?.enabled;
                return (
                  <button key={c.id} className="chip" data-on={on ? 1 : 0} onClick={() => editVariant(c.id, { enabled: !on })}>
                    <span style={{ width: 14, height: 14, display: "inline-grid" }}><ChannelGlyph id={c.id} /></span>
                    {c.name}
                  </button>
                );
              })}
            </div>
            <div className="stack">
              {enabled.map((c) => (
                <VariantCard key={c.id} post={post} ch={c.id} onChange={(patch) => editVariant(c.id, patch)} onPublish={() => publishNow(c.id)} onPosted={posted} busy={busy === `pub-${c.id}`} />
              ))}
            </div>
          </section>

          <div className="row actionbar" style={{ position: "sticky", bottom: "calc(var(--dock-h) + 24px)", zIndex: 5, padding: 10, borderRadius: 999, background: "rgba(25,14,39,.88)", backdropFilter: "blur(14px)", boxShadow: "inset 0 0 0 1px var(--hair-2)", justifyContent: "space-between" }}>
            <div className="row">
              {post.status !== "approved" && post.status !== "scheduled" && post.status !== "published" && (
                <button className="btn sm" onClick={() => edit({ status: "approved" }, true)}><Check size={14} /> Approve</button>
              )}
              <button className="btn primary sm" onClick={scheduleAll} disabled={busy === "schedule"}>
                {busy === "schedule" ? <span className="spin" /> : <Clock size={14} />} Schedule at best times
              </button>
            </div>
            <div className="row">
              <Link className="btn sm icon" href={`/motion?mode=loop&post=${post.id}`} aria-label="Make a clip"><Clapperboard size={16} /></Link>
              <a className="btn sm icon" href={`/api/render/${post.id}?download`} aria-label="Download image"><Download size={16} /></a>
            </div>
          </div>
        </div>

        <div className="previews">
          <div className="eyebrow" style={{ marginBottom: 10 }}>Live previews</div>
          <div className="stage-wrap">
            {(enabled.length ? enabled : [channel("instagram")]).map((c, i) => (
              <DevicePreview key={c.id} post={post} ch={c.id} v={v} i={i} />
            ))}
          </div>
          {post.videoUrl && (
            <div className="panel" style={{ marginTop: 16 }}>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Attached clip</div>
              <video src={post.videoUrl} controls loop playsInline style={{ width: "100%", maxWidth: 280, borderRadius: 14 }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function VariantCard({ post, ch, onChange, onPublish, onPosted, busy }: { post: Post; ch: Channel; onChange: (p: Partial<Variant>) => void; onPublish: () => void; onPosted: (p: Post) => void; busy: boolean }) {
  const info = channel(ch);
  const v = post.variants![ch]!;
  const { data } = useData<Record<string, { slots: Slot[] }>>(`/api/besttime?channel=${ch}&exclude=${post.id}${post.date ? `&date=${post.date}` : ""}`);
  const slots = data?.[ch]?.slots ?? [];
  const len = v.text.length + (info.hashtagStyle === "many" && v.hashtags ? v.hashtags.length + 2 : 0);
  const published = v.status === "published";
  return (
    <div className="variant">
      <div className="row between">
        <div className="row">
          <span className="ch lg" data-on="1"><ChannelGlyph id={ch} /></span>
          <div>
            <b style={{ fontSize: 14 }}>{info.name}</b>
            <div className="muted" style={{ fontSize: 11.5 }}>{info.size.label} · {info.mode === "assist" ? "assisted (no API)" : "direct publish"}</div>
          </div>
        </div>
        <span className={`status ${v.status}`}>{v.status}</span>
      </div>
      {(ch === "youtube" || ch === "pinterest") && <input className="input" placeholder="Title" value={v.title ?? ""} onChange={(e) => onChange({ title: e.target.value })} />}
      <label className="field">
        <span>
          {ch === "x" ? "Thread (split tweets with a line of ---)" : "Post text"} <span className={`count ${len > info.limit ? "over" : ""}`}>{len}/{info.limit}</span>
        </span>
        <textarea className="input" value={v.text} onChange={(e) => onChange({ text: e.target.value })} style={{ minHeight: ch === "linkedin" ? 140 : 96 }} />
      </label>
      {info.hashtagStyle !== "none" && <input className="input" placeholder="#hashtags" value={v.hashtags ?? ""} onChange={(e) => onChange({ hashtags: e.target.value })} />}
      {published ? (
        <div className="note"><ByHand post={post} ch={ch} onChange={onPosted} /></div>
      ) : (
        <>
          <div className="row" style={{ gap: 6 }}>
            {slots.map((s) => (
              <button key={s.at} className="slot" data-on={v.scheduledAt === s.at ? 1 : 0} onClick={() => onChange({ scheduledAt: v.scheduledAt === s.at ? undefined : s.at })}>
                <b>{s.label}</b>
                <small>{"★".repeat(Math.max(1, Math.round(s.score * 3)))} muhurat</small>
              </button>
            ))}
          </div>
          <div className="row">
            <input type="datetime-local" className="input" style={{ flex: 1, minWidth: 200 }} value={toLocalInput(v.scheduledAt)} onChange={(e) => onChange({ scheduledAt: fromLocalInput(e.target.value) })} aria-label="Schedule (IST)" />
            <button className="btn sm" onClick={onPublish} disabled={busy}>
              {busy ? <span className="spin" /> : info.mode === "assist" ? <Copy size={14} /> : <Send size={14} />} {info.mode === "assist" ? "Assist" : "Post now"}
            </button>
          </div>
          {v.error && <div className="note err">{v.error}</div>}
          {info.mode === "api" && (
            <div className="stack" style={{ gap: 6, paddingTop: 4, borderTop: "1px solid var(--hair)" }}>
              <span className="muted" style={{ fontSize: 12 }}>Or post it yourself from your phone</span>
              <ByHand post={post} ch={ch} onChange={onPosted} compact />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DevicePreview({ post, ch, v, i }: { post: Post; ch: Channel; v: string; i: number }) {
  const info = channel(ch);
  const variant = post.variants?.[ch];
  const text = variant?.text || post.caption;
  const dark = ch === "x" || ch === "threads";
  const isVideo = (ch === "youtube" || post.kind === "video") && post.videoUrl;
  const img = `/api/render/${post.id}?channel=${ch}&v=${encodeURIComponent(v)}`;
  return (
    <div style={{ ["--i" as string]: i }}>
      <div className="device-label"><span className="ch"><ChannelGlyph id={ch} /></span>{info.name}</div>
      <div className={`device ${dark ? "dark" : ""}`}>
        <div className="bar">
          <div className="av"><LotusMark size={20} /></div>
          <div style={{ flex: 1 }}>
            <div className="nm">{ch === "linkedin" ? "Niraamaya" : "niraamaya_wellbeing"}</div>
            <div className="sub">{ch === "linkedin" ? "Holistic wellbeing · Promoted by you" : variant?.scheduledAt ? fmtWhen(variant.scheduledAt) : "Draft"}</div>
          </div>
        </div>
        {(ch === "linkedin" || ch === "x" || ch === "threads" || ch === "facebook" || ch === "youtube_community") && <div className="txt" style={{ paddingTop: 0 }}>{ch === "x" ? text.split(/\n-{3,}\n/)[0] : text}</div>}
        {isVideo ? <video className="media" src={post.videoUrl} muted loop autoPlay playsInline style={{ width: "100%", display: "block" }} /> : <img className="media" src={img} alt={`${info.name} preview`} />}
        <div className="acts"><span>♡</span><span>💬</span><span>↗</span></div>
        {(ch === "instagram" || ch === "pinterest" || ch === "youtube") && (
          <div className="txt">
            <b>niraamaya_wellbeing</b> {text}
            {variant?.hashtags ? `\n\n${variant.hashtags}` : ""}
          </div>
        )}
      </div>
    </div>
  );
}
