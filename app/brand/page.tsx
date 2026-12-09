"use client";

import { Brain, Lock, Plus, Sparkles, Trash2, Unlock, Upload } from "lucide-react";
import { upload } from "@vercel/blob/client";
import { useEffect, useState } from "react";
import { TopBar } from "@/components/Shell";
import { api, toast, useData } from "@/lib/client";
import type { BrandPreset, BrandSettings, Layout } from "@/lib/types";

const SLIDERS: { key: keyof BrandSettings["voice"]; left: string; right: string }[] = [
  { key: "calmEnergetic", left: "Calm", right: "Energetic" },
  { key: "clinicalSpiritual", left: "Evidence-led", right: "Spiritual" },
  { key: "playfulSerious", left: "Playful", right: "Grounded" },
  { key: "conciseRich", left: "Concise", right: "Rich" },
];

export default function BrandPage() {
  const { data, setData } = useData<BrandSettings>("/api/brand");
  const [sel, setSel] = useState<string>("");
  const [busy, setBusy] = useState("");
  const [preview, setPreview] = useState<string>("");
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    if (data && !sel) setSel(data.activePresetId ?? data.presets[0]?.id ?? "");
  }, [data, sel]);

  // poll LoRA training
  const training = data?.presets.find((p) => p.lora?.status === "training");
  useEffect(() => {
    if (!training) return;
    const h = setInterval(async () => {
      const r = await api<{ status: string; preset?: BrandPreset }>(`/api/brand/train?presetId=${training.id}`);
      if (r.preset && r.preset.lora?.status !== "training") {
        setData((d) => d && { ...d, presets: d.presets.map((p) => (p.id === r.preset!.id ? r.preset! : p)) });
        toast(r.preset.lora?.status === "ready" ? `${r.preset.name} LoRA is trained. New runs in this look use it.` : "LoRA training failed.", r.preset.lora?.status !== "ready");
      }
    }, 20000);
    return () => clearInterval(h);
  }, [training?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="page"><TopBar /><div className="run loading" style={{ height: 300, aspectRatio: "auto" }} /></div>;
  const preset = data.presets.find((p) => p.id === sel) ?? data.presets[0];

  function change(next: BrandSettings) {
    setData(next);
    setSaved(false);
  }
  function changePreset(patch: Partial<BrandPreset>) {
    change({ ...data!, presets: data!.presets.map((p) => (p.id === preset.id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)) });
  }
  async function save(next = data!) {
    setBusy("save");
    try {
      setData(await api<BrandSettings>("/api/brand", { method: "PUT", json: next }));
      setSaved(true);
      toast("Brand saved.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Save failed", true);
    } finally {
      setBusy("");
    }
  }
  async function distill() {
    await save();
    setBusy("distill");
    try {
      const r = await api<{ preset: BrandPreset; summary: string }>("/api/brand/distill", { method: "POST", json: { presetId: preset.id } });
      setData({ ...data!, presets: data!.presets.map((p) => (p.id === r.preset.id ? r.preset : p)) });
      toast(r.summary || "Look updated from your kept images.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Distill failed", true);
    } finally {
      setBusy("");
    }
  }
  async function train() {
    if (!confirm("Train a LoRA for this look on fal.ai? It costs about $2 and takes around 5 minutes.")) return;
    await save();
    setBusy("train");
    try {
      const r = await api<{ preset: BrandPreset }>("/api/brand/train", { method: "POST", json: { presetId: preset.id } });
      setData({ ...data!, presets: data!.presets.map((p) => (p.id === r.preset.id ? r.preset : p)) });
      toast("Training started. You can leave this page.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Training failed", true);
    } finally {
      setBusy("");
    }
  }
  async function test() {
    setBusy("test");
    try {
      await save();
      const r = await api<{ url: string }>("/api/images", { method: "POST", json: { prompt: "A quiet wellness still life that sums up this brand", presetId: preset.id, width: 1080, height: 1350 } });
      setPreview(r.url);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Test failed", true);
    } finally {
      setBusy("");
    }
  }
  async function addRefs(files: FileList) {
    setBusy("upload");
    const urls: string[] = [];
    for (const f of Array.from(files).slice(0, 12)) {
      try {
        const r = await upload(`refs/${f.name}`, f, { access: "public", handleUploadUrl: "/api/video/upload" });
        urls.push(r.url);
      } catch {
        toast("Uploads need cloud storage (works on the live site).", true);
        break;
      }
    }
    if (urls.length) changePreset({ references: [...urls, ...preset.references].slice(0, 30) });
    setBusy("");
  }
  function newLook() {
    const id = `look-${Date.now().toString(36)}`;
    const p: BrandPreset = { ...preset, id, name: "New look", references: [], lora: undefined, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    change({ ...data!, presets: [...data!.presets, p] });
    setSel(id);
  }

  const v = data.voice;
  const palette = preset.palette ?? [];

  return (
    <div className="page">
      <TopBar>
        <button className="btn sm primary" onClick={() => save()} disabled={saved || busy === "save"}>{saved ? "Saved" : "Save"}</button>
      </TopBar>
      <div className="hero-head">
        <div className="eyebrow">Brand DNA</div>
        <h1>
          Teach it your <i>look</i>.
        </h1>
        <p>Each look is a recipe: a style description, a locked seed for repeatable compositions, reference images and optionally a trained LoRA (think of it as a LUT for the generator). Every image you heart in the composer becomes a reference, and Distill rewrites the recipe from what you kept.</p>
      </div>

      <div className="grid cols-3" style={{ marginBottom: 16 }}>
        {data.presets.map((p, i) => (
          <button key={p.id} className="look" data-on={p.id === preset.id ? 1 : 0} onClick={() => setSel(p.id)} style={{ animation: "rise 480ms var(--ease-out) both", animationDelay: `${i * 60}ms` }}>
            <div className="row between">
              <h3>{p.name}</h3>
              {data.activePresetId === p.id && <span className="chip tiny brass">Default</span>}
            </div>
            <div className="swatches">{(p.palette ?? []).map((c) => <i key={c} style={{ background: c }} />)}</div>
            <div className="refs" style={{ gridTemplateColumns: "repeat(5, 1fr)" }}>
              {p.references.slice(0, 5).map((u) => <img key={u} src={u} alt="" loading="lazy" />)}
            </div>
            <span className="muted" style={{ fontSize: 12 }}>{p.references.length} kept · {p.lockSeed ? `seed ${p.seed}` : "free seed"} · {p.lora?.status === "ready" ? "LoRA ready" : p.lora?.status === "training" ? "LoRA training…" : "no LoRA"}</span>
          </button>
        ))}
        <button className="look" onClick={newLook} style={{ alignItems: "center", justifyContent: "center", minHeight: 160 }}>
          <Plus size={22} /> New look
        </button>
      </div>

      <div className="grid cols-2">
        <section className="panel stack">
          <div className="row between">
            <input className="input headline" style={{ maxWidth: 320 }} value={preset.name} onChange={(e) => changePreset({ name: e.target.value })} aria-label="Look name" />
            <button className="btn sm" onClick={() => change({ ...data, activePresetId: preset.id })} disabled={data.activePresetId === preset.id}>Make default</button>
          </div>
          <label className="field"><span>Style recipe</span><textarea className="input" style={{ minHeight: 130 }} value={preset.style} onChange={(e) => changePreset({ style: e.target.value })} /></label>
          <label className="field"><span>Keep out</span><input className="input" value={preset.avoid} onChange={(e) => changePreset({ avoid: e.target.value })} /></label>
          <label className="field"><span>Moods</span><input className="input" value={preset.moods.join(", ")} onChange={(e) => changePreset({ moods: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} /></label>
          <div className="row">
            <button className="btn sm" onClick={() => changePreset({ lockSeed: !preset.lockSeed, seed: preset.seed ?? Math.floor(Math.random() * 1e6) })}>
              {preset.lockSeed ? <Lock size={14} /> : <Unlock size={14} />} {preset.lockSeed ? `Seed locked · ${preset.seed}` : "Lock a seed"}
            </button>
            {preset.lockSeed && <input className="input" style={{ width: 120 }} type="number" value={preset.seed ?? 0} onChange={(e) => changePreset({ seed: Number(e.target.value) })} aria-label="Seed" />}
            <div className="seg">
              {(["frame", "fullbleed", "quote", "split"] as Layout[]).map((l) => <button key={l} data-on={preset.layout === l ? 1 : 0} onClick={() => changePreset({ layout: l })}>{l}</button>)}
            </div>
          </div>
          <div className="row">
            <span className="eyebrow">Palette</span>
            <div className="swatches">{palette.map((c) => <i key={c} style={{ background: c }} title={c} />)}</div>
          </div>
          <div className="hr" />
          <div className="row between">
            <span className="eyebrow">Kept images ({preset.references.length})</span>
            <label className="btn sm"><Upload size={14} /> Add references<input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && addRefs(e.target.files)} /></label>
          </div>
          <div className="refs">
            {preset.references.map((u) => (
              <div key={u} style={{ position: "relative" }}>
                <img src={u} alt="" loading="lazy" />
                <button className="btn sm icon" style={{ position: "absolute", top: 4, right: 4, width: 26, height: 26 }} onClick={() => changePreset({ references: preset.references.filter((x) => x !== u) })} aria-label="Remove reference"><Trash2 size={12} /></button>
              </div>
            ))}
          </div>
          {!preset.references.length && <p className="muted" style={{ fontSize: 13 }}>Heart images in the composer, or upload the agency&rsquo;s best past posts.</p>}
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn primary" onClick={distill} disabled={busy === "distill"}>{busy === "distill" ? <span className="spin" /> : <Brain size={16} />} Distill the look</button>
            <button className="btn" onClick={test} disabled={busy === "test"}>{busy === "test" ? <span className="spin" /> : <Sparkles size={16} />} Test it</button>
            <button className="btn ghost" onClick={train} disabled={busy === "train" || preset.lora?.status === "training"}>Train LoRA · ~$2</button>
          </div>
          {preset.lora && <div className="note">LoRA {preset.lora.status}{preset.lora.status === "ready" ? `: trigger word ${preset.lora.trigger}, used automatically when fal.ai is on.` : ""}</div>}
          {preview && <img src={preview} alt="Test of this look" className="post-paper" style={{ maxWidth: 320 }} />}
        </section>

        <section className="panel stack">
          <h2>Voice</h2>
          {SLIDERS.map((s) => (
            <div key={s.key} className="slider">
              <span>{s.left}</span>
              <input type="range" min={0} max={100} value={v[s.key] as number} onChange={(e) => change({ ...data, voice: { ...v, [s.key]: Number(e.target.value) } })} aria-label={`${s.left} to ${s.right}`} />
              <span>{s.right}</span>
            </div>
          ))}
          <label className="field"><span>Audience</span><textarea className="input" value={v.audience} onChange={(e) => change({ ...data, voice: { ...v, audience: e.target.value } })} /></label>
          <label className="field"><span>Words we love</span><input className="input" value={v.words.join(", ")} onChange={(e) => change({ ...data, voice: { ...v, words: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } })} /></label>
          <label className="field"><span>Never say</span><input className="input" value={v.avoidWords.join(", ")} onChange={(e) => change({ ...data, voice: { ...v, avoidWords: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } })} /></label>
          <label className="field"><span>Content pillars</span><textarea className="input" style={{ minHeight: 80 }} value={v.pillars.join("\n")} onChange={(e) => change({ ...data, voice: { ...v, pillars: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) } })} /></label>
          <div className="hr" />
          <h2>Watch list</h2>
          <label className="field"><span>Trend keywords</span><input className="input" value={data.keywords.join(", ")} onChange={(e) => change({ ...data, keywords: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
          <label className="field"><span>Competitors (handle, one per line)</span><textarea className="input" style={{ minHeight: 80 }} value={data.competitors.map((c) => c.handle + (c.note ? ` | ${c.note}` : "")).join("\n")} onChange={(e) => change({ ...data, competitors: e.target.value.split("\n").filter(Boolean).map((l) => { const [h, n] = l.split("|"); return { handle: h.trim(), note: n?.trim(), channel: "instagram" as const }; }) })} /></label>
        </section>
      </div>
    </div>
  );
}
