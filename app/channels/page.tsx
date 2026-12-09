"use client";

import { Check, ExternalLink, KeyRound, Link2, Unplug } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { TopBar } from "@/components/Shell";
import { ChannelGlyph } from "@/components/glyphs";
import { CHANNELS } from "@/lib/channels";
import { api, passcode, setPasscode, toast, useData } from "@/lib/client";
import type { Channel } from "@/lib/types";

type Ready = { ready: boolean; account?: string; how: string; appKeys: boolean; expiresAt?: string };
type Status = { channels: Record<Channel, Ready>; passcode: boolean; vault: boolean; scheduler: { cronSecret: boolean }; ai: Record<string, boolean> };

const PROVIDER: Partial<Record<Channel, "meta" | "linkedin" | "x" | "google">> = { instagram: "meta", facebook: "meta", linkedin: "linkedin", x: "x", youtube: "google" };

export default function ChannelsPage() {
  return (
    <Suspense>
      <Channels />
    </Suspense>
  );
}

function Channels() {
  const params = useSearchParams();
  const { data, reload } = useData<Status>("/api/channels");
  const [key, setKey] = useState("");
  const [open, setOpen] = useState<Channel | null>(null);

  useEffect(() => {
    setKey(passcode());
    if (params.get("connected")) toast(`Connected: ${params.get("connected")}`);
    if (params.get("error")) toast(params.get("error")!, true);
  }, [params]);

  async function connect(ch: Channel) {
    const p = PROVIDER[ch];
    if (!p) return setOpen(ch);
    try {
      const r = await api<{ url: string }>(`/api/connect/${p}/start`, { method: "POST" });
      location.href = r.url;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Can't connect yet", true);
      setOpen(ch);
    }
  }
  async function disconnect(ch: Channel) {
    const p = PROVIDER[ch];
    if (!p || !confirm("Disconnect this account?")) return;
    await api(`/api/channels?provider=${p}`, { method: "DELETE" }).catch((e) => toast(e.message, true));
    reload();
  }

  const ready = data ? Object.values(data.channels).filter((c) => c.ready).length : 0;

  return (
    <div className="page">
      <TopBar />
      <div className="hero-head">
        <div className="eyebrow">Channels</div>
        <h1>
          Everywhere, <i>at once</i>.
        </h1>
        <p>
          {ready} of {CHANNELS.length} channels can publish right now. Each one below says exactly what to set up. Nothing ever posts until a post is scheduled or you tap Post now.
        </p>
      </div>

      <section className="panel brass" style={{ marginBottom: 16 }}>
        <div className="panel-head"><h2>Safety switch</h2>{data?.passcode ? <span className="status published">On</span> : <span className="status failed">Publishing off</span>}</div>
        <p className="soft" style={{ fontSize: 14, marginBottom: 12 }}>
          The studio is open to anyone with the link, so connecting accounts and publishing need a passcode. Add <code>STUDIO_PASSCODE</code> (any phrase), <code>STUDIO_SECRET</code> (long random text, encrypts tokens) and <code>CRON_SECRET</code> (for the scheduler) in Vercel → Settings → Environment Variables, then redeploy.
        </p>
        <div className="row">
          <input className="input" style={{ maxWidth: 280 }} type="password" placeholder="Studio passcode on this device" value={key} onChange={(e) => setKey(e.target.value)} />
          <button className="btn" onClick={() => { setPasscode(key); toast("Saved on this device."); }}><KeyRound size={15} /> Remember</button>
        </div>
        <div className="row" style={{ marginTop: 12, gap: 14, fontSize: 12.5 }}>
          <Flag ok={!!data?.passcode} label="STUDIO_PASSCODE" />
          <Flag ok={!!data?.vault} label="STUDIO_SECRET" />
          <Flag ok={!!data?.scheduler.cronSecret} label="CRON_SECRET" />
          <Flag ok={!!data?.ai.gemini} label="Gemini (Lotus)" />
          <Flag ok={!!data?.ai.cloudflare} label="Cloudflare (images)" />
          <Flag ok={!!data?.ai.fal} label="fal.ai (LoRA, AI motion)" />
          <Flag ok={!!data?.ai.youtubeData} label="YouTube trends" />
        </div>
        <details style={{ marginTop: 12 }}>
          <summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>How scheduled posts go out on the free Vercel plan</summary>
          <p className="soft" style={{ fontSize: 13, marginTop: 8 }}>
            Vercel&rsquo;s free plan only runs its own timer once a day, so add a free pinger: at cron-job.org create a job every 5 minutes for <code>https://niyo-creations-content-manager.vercel.app/api/cron/publish?key=YOUR_CRON_SECRET</code>. The daily Vercel run stays as a safety net.
          </p>
        </details>
      </section>

      <div className="grid cols-2">
        {CHANNELS.map((c, i) => {
          const r = data?.channels[c.id];
          return (
            <section key={c.id} className="panel chan" style={{ animation: "rise 460ms var(--ease-out) both", animationDelay: `${i * 50}ms` }}>
              <div className="row between">
                <div className="row">
                  <span className="ch lg" data-on={r?.ready ? 1 : 0}><ChannelGlyph id={c.id} /></span>
                  <div>
                    <b>{c.name}</b>
                    <div className="muted" style={{ fontSize: 12 }}>{r?.ready ? r.account ?? "Ready" : c.mode === "assist" ? "Assisted" : r?.appKeys ? "App keys set · tap Connect" : "Needs setup"}</div>
                  </div>
                </div>
                {c.mode === "assist" ? (
                  <span className="status manual">assist</span>
                ) : r?.ready ? (
                  <div className="row">
                    <span className="status published">connected</span>
                    {PROVIDER[c.id] && r.how === "oauth" && <button className="btn ghost sm icon" onClick={() => disconnect(c.id)} aria-label="Disconnect"><Unplug size={14} /></button>}
                  </div>
                ) : (
                  <button className="btn sm primary" onClick={() => connect(c.id)}><Link2 size={14} /> {c.oauth ? "Connect" : "Setup"}</button>
                )}
              </div>
              {r?.expiresAt && <div className="muted" style={{ fontSize: 12 }}>Token renews by {new Date(r.expiresAt).toLocaleDateString("en-IN")}; reconnect before then.</div>}
              {c.cost && <div className="note">{c.cost}</div>}
              {(open === c.id || !r?.ready) && (
                <ol>
                  {c.setup.map((s) => <li key={s}>{s}</li>)}
                </ol>
              )}
              <div className="row" style={{ fontSize: 12 }}>
                {c.env.map((e) => <code key={e}>{e}</code>)}
                <a href={c.docs} target="_blank" rel="noreferrer" className="muted" style={{ marginLeft: "auto", display: "inline-flex", gap: 4, alignItems: "center" }}>Docs <ExternalLink size={12} /></a>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: ok ? "var(--brass)" : "var(--ink-4)" }}>
      {ok ? <Check size={13} /> : <span style={{ width: 13, textAlign: "center" }}>·</span>} {label}
    </span>
  );
}
