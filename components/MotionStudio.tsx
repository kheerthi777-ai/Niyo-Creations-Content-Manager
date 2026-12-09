"use client";

import { upload } from "@vercel/blob/client";
import { Download, Film, ImagePlus, Music, Pause, Play, Scissors, Send, Sparkles, Wand2, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { bestSlots } from "@/lib/besttime";
import { api, istYmd, toast } from "@/lib/client";
import { display, ui } from "@/lib/fonts";
import { festivalById, upcomingFestivals } from "@/lib/festivals";
import { ALL_LAYERS, THEME_LAYERS, duration, renderFrame, type CameraMove, type MotionSpec, type ParticleKind, type TextStyle } from "@/lib/motion/engine";
import { bestWindows, energyCurve, exportMp4, type AudioClip } from "@/lib/motion/export";
import type { Post } from "@/lib/types";

type Mode = "loop" | "story" | "clips";
type Draft = { url: string; text: string; sub?: string; motion: CameraMove; seconds: number; prompt?: string; isVideo?: boolean; loading?: boolean };
const FORMATS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1920, 1080] } as const;
type Format = keyof typeof FORMATS;
const MOTIONS: CameraMove[] = ["push", "pull", "pan-left", "pan-right", "drift", "breathe", "still"];

const proxied = (u: string) => (u.startsWith("http") && !u.startsWith(location.origin) && !u.startsWith("blob:") ? `/api/proxy?url=${encodeURIComponent(u)}` : u);

function loadMedia(url: string, isVideo?: boolean): Promise<HTMLImageElement | HTMLVideoElement> {
  return new Promise((res, rej) => {
    if (isVideo) {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.loop = true;
      v.onloadeddata = () => res(v);
      v.onerror = () => rej(new Error("Couldn't load the video"));
      v.src = proxied(url);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Couldn't load the image"));
    img.src = proxied(url);
  });
}

export default function MotionStudio() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>((params.get("mode") as Mode) || "loop");
  const [format, setFormat] = useState<Format>("9:16");
  const [scenes, setScenes] = useState<Draft[]>([{ url: "", text: "Are you living, or on autopilot?", motion: "push", seconds: 10 }]);
  const [media, setMedia] = useState<(HTMLImageElement | HTMLVideoElement | null)[]>([null]);
  const [layers, setLayers] = useState<{ kind: ParticleKind; amount: number }[]>(THEME_LAYERS.lotus);
  const [textStyle, setTextStyle] = useState<TextStyle>("rise");
  const [gradeMode, setGrade] = useState<MotionSpec["grade"]>("dusk");
  const [frame, setFrame] = useState(true);
  const [logo, setLogo] = useState(true);
  const [endCard, setEndCard] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [t, setT] = useState(0);
  const [exporting, setExporting] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [prompt, setPrompt] = useState("");
  const [festId, setFestId] = useState(params.get("festival") ?? "");
  const [audio, setAudio] = useState<AudioClip | null>(null);
  const [audioName, setAudioName] = useState("");
  const [post, setPost] = useState<Post | null>(null);
  const [caption, setCaption] = useState("");
  const [clipSrc, setClipSrc] = useState<{ url: string; isVideo: boolean; name: string } | null>(null);
  const [windows, setWindows] = useState<number[]>([]);
  const [clipText, setClipText] = useState("");
  const [result, setResult] = useState<{ url: string; blobUrl?: string } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const t0 = useRef(performance.now());

  const [W, H] = FORMATS[format];
  const loop = mode === "loop";

  const spec: MotionSpec = useMemo(
    () => ({
      w: W,
      h: H,
      fps: 30,
      scenes: scenes.map((s, i) => ({ media: media[i] ?? null, text: s.text, sub: s.sub, motion: s.motion, seconds: s.seconds, mediaStart: 0 })),
      particles: layers,
      textStyle,
      frame,
      logo,
      endCard,
      grade: gradeMode,
      loop,
      seed: 11,
      fonts: { display: display.style.fontFamily, ui: ui.style.fontFamily },
      cta: "Book your Discovery Session",
      handle: "@niraamaya_wellbeing",
      tagline: "Journey to Holistic Wellbeing",
      energy: audio ? energyCurve(audio, 60, 30) : undefined,
    }),
    [W, H, scenes, media, layers, textStyle, frame, logo, endCard, gradeMode, loop, audio],
  );
  const T = duration(spec);


  // live preview at half resolution
  useEffect(() => {
    let raf = 0;
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    const scale = 0.5;
    cv.width = W * scale;
    cv.height = H * scale;
    const preview = { ...spec, w: W * scale, h: H * scale };
    const tick = () => {
      const now = playing ? ((performance.now() - t0.current) / 1000) % T : t;
      if (playing) setT(now);
      for (const m of media) if (m instanceof HTMLVideoElement && playing && m.paused) m.play().catch(() => {});
      renderFrame(ctx, preview, now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spec, playing, T, W, H, media]); // eslint-disable-line react-hooks/exhaustive-deps

  // load media for scenes
  useEffect(() => {
    let alive = true;
    Promise.all(scenes.map((s) => (s.url ? loadMedia(s.url, s.isVideo).catch(() => null) : Promise.resolve(null)))).then((m) => alive && setMedia(m));
    return () => {
      alive = false;
    };
  }, [scenes.map((s) => s.url).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  // deep links: ?post= (still → loop), ?festival= (storyboard)
  useEffect(() => {
    const pid = params.get("post");
    if (pid) {
      api<Post>(`/api/posts/${pid}`).then((p) => {
        setPost(p);
        setCaption(p.caption);
        setScenes([{ url: p.bgUrl ?? "", text: p.headline, sub: p.subline?.slice(0, 60), motion: "push", seconds: 10 }]);
      });
    }
    const f = festivalById(params.get("festival") ?? undefined);
    if (f) {
      setLayers(THEME_LAYERS[f.motion] ?? THEME_LAYERS.lotus);
      setPrompt(`${f.name}: ${f.angle}`);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode === "story") setEndCard(true);
    if (mode === "loop") setEndCard(false);
  }, [mode]);

  function setScene(i: number, patch: Partial<Draft>) {
    setScenes((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }

  async function genImage(i: number, p: string) {
    setScene(i, { loading: true });
    try {
      const r = await api<{ url: string }>("/api/images", { method: "POST", json: { prompt: p, width: W, height: H } });
      setScene(i, { url: r.url, loading: false, isVideo: false });
    } catch (e) {
      setScene(i, { loading: false });
      toast(e instanceof Error ? e.message : "Image failed", true);
    }
  }

  async function storyboard() {
    setBusy("story");
    try {
      const r = await api<{ title: string; theme: string; caption?: string; scenes: { text: string; sub?: string; imagePrompt: string; motion: CameraMove; seconds: number }[] }>("/api/lotus/storyboard", {
        method: "POST",
        json: { prompt, festivalId: festId || undefined, seconds: 12, scenes: 4 },
      });
      const drafts: Draft[] = r.scenes.map((s) => ({ url: "", text: s.text, sub: s.sub, motion: MOTIONS.includes(s.motion) ? s.motion : "drift", seconds: Math.max(2.4, Math.min(5, s.seconds || 3)), prompt: s.imagePrompt, loading: true }));
      setScenes(drafts);
      setLayers(THEME_LAYERS[r.theme] ?? THEME_LAYERS.lotus);
      if (r.caption) setCaption(r.caption);
      // frames in parallel, same look → consistent film
      await Promise.all(drafts.map((d, i) => genImage(i, d.prompt!)));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Storyboard failed", true);
    } finally {
      setBusy("");
    }
  }

  async function aiMotion(i: number) {
    const s = scenes[i];
    if (!s.url) return toast("Add an image first.", true);
    setBusy("ai");
    try {
      const { job } = await api<{ job: string }>("/api/video/ai", { method: "POST", json: { imageUrl: s.url, prompt: s.prompt ?? s.text, aspect: format === "16:9" ? "16:9" : format === "1:1" ? "1:1" : "9:16" } });
      toast("AI motion is rendering (about a minute)…");
      for (let k = 0; k < 60; k++) {
        await new Promise((r) => setTimeout(r, 4000));
        const st = await api<{ status: string; url?: string }>(`/api/video/ai?job=${encodeURIComponent(job)}`);
        if (st.url) {
          setScene(i, { url: st.url, isVideo: true });
          toast("Real motion added. Particles and type still layer on top.");
          return;
        }
      }
      toast("Still rendering; try again in a minute.", true);
    } catch (e) {
      toast(e instanceof Error ? e.message : "AI motion failed", true);
    } finally {
      setBusy("");
    }
  }

  async function onAudio(file: File) {
    const ctx = new AudioContext();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    ctx.close();
    setAudio({ buffer: buf, offset: 0 });
    setAudioName(file.name);
    return buf;
  }

  async function onClipSource(file: File) {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/");
    setClipSrc({ url, isVideo, name: file.name.replace(/\.[^.]+$/, "") });
    setClipText(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    try {
      const buf = await onAudio(file);
      const wins = bestWindows(buf, 15, Math.min(7, Math.floor(buf.duration / 15)));
      setWindows(wins);
      if (isVideo) setScenes([{ url, isVideo: true, text: "", motion: "still", seconds: 15 }]);
      else {
        setLayers(THEME_LAYERS.song);
        setScenes((s) => [{ ...s[0], seconds: 15, text: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), motion: "breathe" }]);
      }
      if (wins[0] != null) setAudio({ buffer: buf, offset: wins[0] });
      toast(`Found ${wins.length} strong 15-second moments (loudest sections, usually the hook).`);
    } catch {
      toast("Couldn't read the audio in that file.", true);
    }
  }

  async function render(withSpec = spec, clip = audio): Promise<Blob> {
    setExporting(0);
    try {
      return await exportMp4(withSpec, { audio: clip ?? undefined, onProgress: (p) => setExporting(p) });
    } finally {
      setExporting(null);
    }
  }

  async function store(blob: Blob, name: string) {
    try {
      const r = await upload(`clips/${name}.${blob.type.includes("mp4") ? "mp4" : "webm"}`, blob, { access: "public", handleUploadUrl: "/api/video/upload" });
      return r.url;
    } catch (e) {
      toast("Saved on this device only: cloud upload isn't available here.", true);
      return null;
    }
  }

  async function exportOne() {
    const blob = await render();
    const local = URL.createObjectURL(blob);
    setResult({ url: local });
    const url = await store(blob, `niraamaya-${Date.now()}`);
    if (url) setResult({ url: local, blobUrl: url });
  }

  async function attach() {
    if (!result?.blobUrl) return;
    if (post) {
      await api("/api/video/attach", { method: "POST", json: { postId: post.id, videoUrl: result.blobUrl } });
      router.push(`/create/${post.id}`);
    } else {
      const p = await api<Post>("/api/posts", {
        method: "POST",
        json: { headline: scenes[0].text || "New reel", caption, kind: "video", channels: ["instagram", "youtube", "facebook"], source: festId ? "festival" : "manual", festivalId: festId || undefined, imagePrompt: scenes[0].prompt ?? "", status: "draft" },
      });
      await api("/api/video/attach", { method: "POST", json: { postId: p.id, videoUrl: result.blobUrl } });
      router.push(`/create/${p.id}`);
    }
  }

  // Song / video → one reel per strong window, scheduled one a day at Instagram's best slot.
  async function renderAllClips() {
    if (!audio || !windows.length) return;
    setBusy("clips");
    let day = new Date(Date.now() + 864e5);
    let made = 0;
    for (let k = 0; k < windows.length; k++) {
      const start = windows[k];
      const s: MotionSpec = {
        ...spec,
        scenes: spec.scenes.map((sc) => ({ ...sc, mediaStart: start, seconds: 15, text: clipText ? `${clipText}` : sc.text, sub: windows.length > 1 ? `Part ${k + 1}` : sc.sub })),
        loop: false,
        endCard: false,
        energy: energyCurve({ buffer: audio.buffer, offset: start }, 16, 30),
      };
      toast(`Rendering reel ${k + 1} of ${windows.length}…`);
      const blob = await render(s, { buffer: audio.buffer, offset: start });
      const url = await store(blob, `${clipSrc?.name ?? "clip"}-${k + 1}`);
      if (!url) break;
      const ymd = istYmd(day);
      const slotIG = bestSlots("instagram", { from: new Date(Date.parse(ymd) - 5.5 * 3600e3), days: 1, onDate: ymd, count: 1 })[0];
      const slotYT = bestSlots("youtube", { from: new Date(Date.parse(ymd) - 5.5 * 3600e3), days: 1, onDate: ymd, count: 1 })[0];
      const p = await api<Post>("/api/posts", {
        method: "POST",
        json: {
          headline: `${clipText || clipSrc?.name || "Reel"} · Part ${k + 1}`,
          caption: caption || `${clipText}\n\nJourney to Holistic Wellbeing. Book your Discovery Session.`,
          hashtags: "#Niraamaya #HolisticWellbeing #WellnessIndia #Reels #MindBody",
          kind: "video",
          channels: ["instagram", "youtube"],
          date: ymd,
          source: "manual",
          status: "draft",
          variants: { instagram: { scheduledAt: slotIG?.at }, youtube: { scheduledAt: slotYT?.at } },
        },
      });
      await api("/api/video/attach", { method: "POST", json: { postId: p.id, videoUrl: url } });
      made++;
      day = new Date(day.getTime() + 864e5);
    }
    setBusy("");
    toast(`${made} reels are on the calendar, one a day at Instagram's best time. Review them in Plan; they post only once you schedule them.`);
  }

  function addFiles(i: number, file: File) {
    const url = URL.createObjectURL(file);
    setScene(i, { url, isVideo: file.type.startsWith("video/") });
    // upload in the background so a saved clip can reference it later
  }

  const progress = exporting != null ? Math.round(exporting * 100) : null;

  return (
    <div className="studio">
      {/* left: source */}
      <section className="panel stack">
        <div className="seg" style={{ alignSelf: "flex-start" }}>
          {(["loop", "story", "clips"] as Mode[]).map((m) => (
            <button key={m} data-on={mode === m ? 1 : 0} onClick={() => setMode(m)}>
              {m === "loop" ? "Still → loop" : m === "story" ? "Storyboard" : "Song → reels"}
            </button>
          ))}
        </div>

        {mode === "loop" && (
          <>
            <p className="soft" style={{ fontSize: 13 }}>One still, brought to life: a slow camera, particles and kinetic type, built to loop seamlessly.</p>
            <SceneCard d={scenes[0]} i={0} onChange={(p) => setScene(0, p)} onFile={(f) => addFiles(0, f)} onGen={(p) => genImage(0, p)} onAi={() => aiMotion(0)} aiBusy={busy === "ai"} />
            <label className="field">
              <span>Loop length <span className="count">{scenes[0].seconds}s</span></span>
              <input type="range" min={6} max={15} step={1} value={scenes[0].seconds} onChange={(e) => setScene(0, { seconds: Number(e.target.value) })} />
            </label>
          </>
        )}

        {mode === "story" && (
          <>
            <p className="soft" style={{ fontSize: 13 }}>The Niyo way: script → storyboard → frames → film. Lotus writes four scenes, generates each frame in your brand look, and cuts them together.</p>
            <select className="input" value={festId} onChange={(e) => setFestId(e.target.value)} aria-label="Festival">
              <option value="">No festival</option>
              {upcomingFestivals(new Date(), 120).map((f) => <option key={f.id} value={f.id}>{f.name} · {f.date}</option>)}
            </select>
            <textarea className="input" placeholder="What is the clip about? e.g. a gentle Sankranti morning, kites, sesame and new beginnings" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <button className="btn primary" onClick={storyboard} disabled={busy === "story"}>
              {busy === "story" ? <span className="spin" /> : <Wand2 size={16} />} Storyboard 12 seconds
            </button>
            <div className="stack" style={{ gap: 8 }}>
              {scenes.map((s, i) => (
                <SceneCard key={i} d={s} i={i} compact onChange={(p) => setScene(i, p)} onFile={(f) => addFiles(i, f)} onGen={(p) => genImage(i, p)} onAi={() => aiMotion(i)} aiBusy={busy === "ai"} onRemove={scenes.length > 1 ? () => { setScenes(scenes.filter((_, j) => j !== i)); } : undefined} />
              ))}
              <button className="btn sm ghost" onClick={() => setScenes([...scenes, { url: "", text: "", motion: "drift", seconds: 3 }])}>+ Scene</button>
            </div>
          </>
        )}

        {mode === "clips" && (
          <>
            <p className="soft" style={{ fontSize: 13 }}>Drop a song or a long video. The studio finds its strongest 15-second moments and turns each into a branded reel, one a day.</p>
            <label className="btn">
              <Scissors size={16} /> {clipSrc ? clipSrc.name : "Choose song or video"}
              <input type="file" accept="audio/*,video/*" hidden onChange={(e) => e.target.files?.[0] && onClipSource(e.target.files[0])} />
            </label>
            {windows.length > 0 && audio && (
              <div className="stack" style={{ gap: 6 }}>
                {windows.map((w, k) => (
                  <button key={w} className="chip" data-on={audio.offset === w ? 1 : 0} onClick={() => setAudio({ ...audio, offset: w })}>
                    Reel {k + 1} · {Math.floor(w / 60)}:{String(w % 60).padStart(2, "0")}–{Math.floor((w + 15) / 60)}:{String((w + 15) % 60).padStart(2, "0")}
                  </button>
                ))}
              </div>
            )}
            {!clipSrc?.isVideo && clipSrc && (
              <SceneCard d={scenes[0]} i={0} onChange={(p) => setScene(0, p)} onFile={(f) => addFiles(0, f)} onGen={(p) => genImage(0, p)} onAi={() => aiMotion(0)} aiBusy={busy === "ai"} />
            )}
            <label className="field"><span>On-screen title</span><input className="input" value={clipText} onChange={(e) => setClipText(e.target.value)} /></label>
            <button className="btn primary" disabled={!windows.length || busy === "clips"} onClick={renderAllClips}>
              {busy === "clips" ? <span className="spin" /> : <Film size={16} />} Make {windows.length || ""} reels, one a day
            </button>
          </>
        )}
      </section>

      {/* centre: screen */}
      <section>
        <div className="screen">
          <canvas ref={canvas} style={{ aspectRatio: `${W} / ${H}`, width: format === "16:9" ? "100%" : undefined, height: format === "16:9" ? undefined : "min(72vh, 760px)" }} />
        </div>
        <div className="transport">
          <button className="btn icon" onClick={() => { if (!playing) t0.current = performance.now() - t * 1000; setPlaying(!playing); }} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <div className="scrub" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); const nt = ((e.clientX - r.left) / r.width) * T; setT(nt); t0.current = performance.now() - nt * 1000; }}>
            <i style={{ width: `${(t / T) * 100}%` }} />
          </div>
          <span className="tnum muted" style={{ fontSize: 12, minWidth: 64, textAlign: "right" }}>{t.toFixed(1)} / {T.toFixed(1)}s</span>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={exportOne} disabled={progress != null}>
            {progress != null ? <><span className="spin" /> Rendering {progress}%</> : <><Download size={16} /> Export MP4</>}
          </button>
          {result && <a className="btn" href={result.url} download="niraamaya-clip.mp4"><Download size={16} /> Save</a>}
          {result?.blobUrl && <button className="btn" onClick={attach}><Send size={16} /> {post ? "Attach to post" : "Make it a post"}</button>}
        </div>
        {progress != null && <div className="progress" style={{ marginTop: 10 }}><i style={{ width: `${progress}%` }} /></div>}
        {result && <video src={result.url} controls loop playsInline style={{ marginTop: 14, width: 180, borderRadius: 12 }} />}
      </section>

      {/* right: look */}
      <section className="panel stack">
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Format</div>
          <div className="seg">
            {(Object.keys(FORMATS) as Format[]).map((f) => <button key={f} data-on={format === f ? 1 : 0} onClick={() => setFormat(f)}>{f}</button>)}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Mood</div>
          <div className="chips">
            {Object.keys(THEME_LAYERS).map((k) => (
              <button key={k} className="chip tiny" onClick={() => setLayers(THEME_LAYERS[k])}>{k}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>Layers</div>
          {ALL_LAYERS.map(({ kind, label }) => {
            const l = layers.find((x) => x.kind === kind);
            return (
              <div key={kind} className="layer">
                <label>
                  <input type="checkbox" checked={!!l} onChange={(e) => setLayers(e.target.checked ? [...layers, { kind, amount: 0.8 }] : layers.filter((x) => x.kind !== kind))} />
                  {label}
                </label>
                <input type="range" min={0.1} max={1.6} step={0.05} value={l?.amount ?? 0.8} disabled={!l} onChange={(e) => setLayers(layers.map((x) => (x.kind === kind ? { ...x, amount: Number(e.target.value) } : x)))} aria-label={`${label} amount`} />
              </div>
            );
          })}
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Type</div>
          <div className="seg">
            {(["rise", "blur", "type", "none"] as TextStyle[]).map((s) => <button key={s} data-on={textStyle === s ? 1 : 0} onClick={() => setTextStyle(s)}>{s}</button>)}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Grade</div>
          <div className="seg">
            {(["dusk", "gold", "none"] as const).map((g) => <button key={g} data-on={gradeMode === g ? 1 : 0} onClick={() => setGrade(g)}>{g}</button>)}
          </div>
        </div>
        <div className="chips">
          <button className="chip" data-on={frame ? 1 : 0} onClick={() => setFrame(!frame)}>Gold frame</button>
          <button className="chip" data-on={logo ? 1 : 0} onClick={() => setLogo(!logo)}>Wordmark</button>
          <button className="chip" data-on={endCard ? 1 : 0} onClick={() => setEndCard(!endCard)}>CTA end card</button>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Music</div>
          <label className="btn sm">
            <Music size={14} /> {audioName || "Add a track"}
            <input type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && onAudio(e.target.files[0])} />
          </label>
          {audio && (
            <label className="field" style={{ marginTop: 8 }}>
              <span>Start at <span className="count">{audio.offset.toFixed(0)}s</span></span>
              <input type="range" min={0} max={Math.max(0, audio.buffer.duration - T)} step={1} value={audio.offset} onChange={(e) => setAudio({ ...audio, offset: Number(e.target.value) })} />
            </label>
          )}
          {audio && <button className="btn ghost sm" onClick={() => { setAudio(null); setAudioName(""); }}><X size={14} /> Remove</button>}
        </div>
        {(mode !== "clips") && (
          <label className="field"><span>Caption</span><textarea className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Used when you make it a post" /></label>
        )}
      </section>
    </div>
  );
}

function SceneCard({ d, i, onChange, onFile, onGen, onAi, aiBusy, compact, onRemove }: { d: Draft; i: number; onChange: (p: Partial<Draft>) => void; onFile: (f: File) => void; onGen: (p: string) => void; onAi: () => void; aiBusy: boolean; compact?: boolean; onRemove?: () => void }) {
  const [p, setP] = useState(d.prompt ?? "");
  useEffect(() => setP(d.prompt ?? ""), [d.prompt]);
  return (
    <div className="scene">
      <div className={`img ${d.loading ? "run loading" : ""}`} style={{ backgroundImage: d.url && !d.isVideo ? `url(${d.url})` : undefined }}>
        {d.isVideo && <video src={d.url} muted autoPlay loop playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      </div>
      <div className="stack" style={{ gap: 6, minWidth: 0 }}>
        <div className="row between">
          <span className="eyebrow">Scene {i + 1}</span>
          {onRemove && <button className="btn ghost sm icon" onClick={onRemove} aria-label="Remove scene"><X size={14} /></button>}
        </div>
        <input className="input" style={{ padding: "8px 10px", fontSize: 14 }} placeholder="On-screen words" value={d.text} onChange={(e) => onChange({ text: e.target.value })} />
        {!compact && <input className="input" style={{ padding: "8px 10px", fontSize: 13 }} placeholder="Small line (optional)" value={d.sub ?? ""} onChange={(e) => onChange({ sub: e.target.value })} />}
        <select className="input" style={{ padding: "8px 10px", fontSize: 13 }} value={d.motion} onChange={(e) => onChange({ motion: e.target.value as CameraMove })} aria-label="Camera">
          {MOTIONS.map((m) => <option key={m} value={m}>Camera: {m}</option>)}
        </select>
        <div className="row" style={{ gap: 4 }}>
          <input className="input" style={{ padding: "8px 10px", fontSize: 13, flex: 1, minWidth: 0 }} placeholder="Describe the image…" value={p} onChange={(e) => setP(e.target.value)} />
          <button className="btn sm icon" onClick={() => onGen(p || d.text)} aria-label="Generate image" title="Generate in brand look"><Sparkles size={14} /></button>
          <label className="btn sm icon" aria-label="Upload image or video" title="Upload">
            <ImagePlus size={14} />
            <input type="file" accept="image/*,video/*" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          </label>
          <button className="btn sm icon" onClick={onAi} disabled={aiBusy} aria-label="Real AI motion" title="Real AI motion (fal.ai, about $0.15)"><Film size={14} /></button>
        </div>
      </div>
    </div>
  );
}
