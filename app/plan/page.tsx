"use client";

import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Row } from "@/components/Bits";
import { TopBar } from "@/components/Shell";
import { ChannelGlyph } from "@/components/glyphs";
import { bestSlots } from "@/lib/besttime";
import { CHANNELS } from "@/lib/channels";
import { api, istYmd, toast, usePosts } from "@/lib/client";
import { festivalsOn } from "@/lib/festivals";
import { nextSchedule } from "@/lib/normalize";
import type { Channel, Post } from "@/lib/types";

export default function PlanPage() {
  return (
    <Suspense>
      <Plan />
    </Suspense>
  );
}

function dayOf(p: Post) {
  const at = nextSchedule(p);
  return at ? istYmd(at) : p.date;
}

function Plan() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: posts = [], reload, setData } = usePosts();
  const today = istYmd(new Date());
  const [cursor, setCursor] = useState(() => today.slice(0, 7));
  const [filter, setFilter] = useState<Channel | "all">("all");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  const day = params.get("day");
  const importing = params.get("import") === "1";

  const cells = useMemo(() => {
    const [y, m] = cursor.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1, 1 - offset + i));
      return { ymd: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === m - 1, n: d.getUTCDate() };
    });
  }, [cursor]);

  const visible = posts.filter((p) => filter === "all" || p.variants?.[filter]?.enabled);
  const byDay = new Map<string, Post[]>();
  for (const p of visible) {
    const d = dayOf(p);
    if (d) byDay.set(d, [...(byDay.get(d) ?? []), p]);
  }
  const unscheduled = visible.filter((p) => !dayOf(p));

  function shift(n: number) {
    const [y, m] = cursor.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setCursor(d.toISOString().slice(0, 7));
  }

  // Drop a post on a day: keep each channel's time of day, or use that day's best slot.
  async function moveTo(id: string, ymd: string) {
    const p = posts.find((x) => x.id === id);
    if (!p) return;
    const variants = { ...p.variants };
    for (const [c, v] of Object.entries(variants) as [Channel, NonNullable<Post["variants"]>[Channel]][]) {
      if (!v?.enabled || v.status === "published") continue;
      if (v.scheduledAt) {
        const t = new Date(Date.parse(v.scheduledAt) + 5.5 * 3600e3).toISOString().slice(11, 19);
        variants[c] = { ...v, scheduledAt: new Date(Date.parse(`${ymd}T${t}Z`) - 5.5 * 3600e3).toISOString() };
      } else if (p.status === "scheduled" || p.status === "approved") {
        const s = bestSlots(c, { from: new Date(Date.parse(ymd) - 5.5 * 3600e3), days: 1, onDate: ymd, count: 1 })[0];
        if (s) variants[c] = { ...v, scheduledAt: s.at };
      }
    }
    const next = { ...p, date: ymd, variants };
    setData(posts.map((x) => (x.id === id ? next : x)));
    try {
      await api(`/api/posts/${id}`, { method: "PATCH", json: next });
      toast(`Moved to ${new Date(ymd).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Move failed", true);
      reload();
    }
  }

  async function fill() {
    setFilling(true);
    try {
      const r = await api<{ ideas: (Partial<Post> & { channels: Channel[]; hook: string })[] }>("/api/lotus/suggest", { method: "POST", json: { count: 6, focus: "Fill the empty days of the next two weeks. Spread dates so no two ideas share a day." } });
      for (const idea of r.ideas) {
        await api("/api/posts", { method: "POST", json: { ...idea, concept: idea.hook, status: "idea", source: "suggestion" } });
      }
      toast(`Lotus pencilled in ${r.ideas.length} ideas. Open one to make it.`);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't fill the calendar", true);
    } finally {
      setFilling(false);
    }
  }

  const monthLabel = new Date(cursor + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  return (
    <div className="page">
      <TopBar>
        <Link href="/plan?import=1" className="btn sm"><FileSpreadsheet size={15} /> Import</Link>
      </TopBar>
      <div className="row between" style={{ marginBottom: 16 }}>
        <div className="row">
          <button className="btn sm icon ghost" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
          <h1 className="display" style={{ fontSize: 40, minWidth: 220, textAlign: "center" }}>{monthLabel}</h1>
          <button className="btn sm icon ghost" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={18} /></button>
          <button className="btn sm ghost" onClick={() => setCursor(today.slice(0, 7))}>Today</button>
        </div>
        <button className="btn sm" onClick={fill} disabled={filling}>
          {filling ? <span className="spin" /> : <Sparkles size={14} />} Fill the next 2 weeks
        </button>
      </div>
      <div className="chips" style={{ marginBottom: 14 }}>
        <button className="chip" data-on={filter === "all" ? 1 : 0} onClick={() => setFilter("all")}>All channels</button>
        {CHANNELS.map((c) => (
          <button key={c.id} className="chip" data-on={filter === c.id ? 1 : 0} onClick={() => setFilter(c.id)}>
            <span style={{ width: 14, height: 14, display: "inline-grid" }}><ChannelGlyph id={c.id} /></span>
            {c.short}
          </button>
        ))}
      </div>

      <div className="month">
        {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((d) => <div key={d} className="wd">{d}</div>)}
        {cells.map((c) => {
          const fs = festivalsOn(c.ymd);
          const ps = byDay.get(c.ymd) ?? [];
          return (
            <div
              key={c.ymd}
              className={`cell ${c.inMonth ? "" : "out"} ${c.ymd === today ? "today" : ""} ${over === c.ymd ? "drop" : ""}`}
              onClick={() => router.push(`/plan?day=${c.ymd}`, { scroll: false })}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(c.ymd);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                if (drag) moveTo(drag, c.ymd);
                setDrag(null);
              }}
            >
              <span className="n">{c.n}</span>
              {fs.slice(0, 1).map((f) => <span key={f.id} className={`f ${f.kind === "wellness" ? "wellness" : ""}`}>{f.name}</span>)}
              {ps.slice(0, 3).map((p) => (
                <Link
                  key={p.id}
                  href={`/create/${p.id}`}
                  className={`pill ${p.status}`}
                  draggable
                  onDragStart={() => setDrag(p.id)}
                  onClick={(e) => e.stopPropagation()}
                  title={p.headline}
                >
                  <span>{p.headline}</span>
                </Link>
              ))}
              {ps.length > 3 && <span className="muted" style={{ fontSize: 10 }}>+{ps.length - 3}</span>}
            </div>
          );
        })}
      </div>

      {unscheduled.length > 0 && (
        <section className="panel" style={{ marginTop: 24 }}>
          <div className="panel-head"><h2>Not on the calendar yet</h2><span className="muted" style={{ fontSize: 12 }}>Drag onto a day</span></div>
          <div className="list">
            {unscheduled.map((p) => (
              <div key={p.id} draggable onDragStart={() => setDrag(p.id)}>
                <Row p={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {day && <DaySheet ymd={day} posts={byDay.get(day) ?? []} onClose={() => router.push("/plan", { scroll: false })} />}
      {importing && <ImportSheet onClose={() => router.push("/plan", { scroll: false })} onDone={reload} />}
    </div>
  );
}

function DaySheet({ ymd, posts, onClose }: { ymd: string; posts: Post[]; onClose: () => void }) {
  const fs = festivalsOn(ymd);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={ymd}>
        <div className="row between">
          <h2 className="display" style={{ fontSize: 30 }}>{new Date(ymd).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</h2>
          <button className="btn ghost sm icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {fs.map((f) => (
          <div key={f.id} className="note" style={{ marginTop: 10 }}>
            <b>{f.name}</b>{f.approx ? " (≈ lunar date)" : ""}: {f.angle}
            <div className="row" style={{ marginTop: 8 }}>
              <Link className="btn sm primary" href={`/create?festival=${f.id}`}>Plan a post</Link>
              <Link className="btn sm" href={`/motion?mode=story&festival=${f.id}`}>Motion poster</Link>
            </div>
          </div>
        ))}
        <div className="list" style={{ marginTop: 12 }}>
          {posts.map((p) => <Row key={p.id} p={p} />)}
        </div>
        {!posts.length && <p className="muted" style={{ margin: "16px 0" }}>Nothing planned for this day.</p>}
        <Link className="btn" href={`/create`} style={{ marginTop: 12 }}><Plus size={16} /> New post</Link>
      </div>
    </>
  );
}

function ImportSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/upload", { method: "POST", body: new FormData(e.currentTarget) });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg(j.error);
    setMsg(`Added ${j.added} posts from ${j.sheets.join(", ")}.${j.kept ? ` ${j.kept} were already here and kept as they are.` : ""}${j.skipped ? ` ${j.skipped} skipped.` : ""}`);
    onDone();
  }
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <form className="sheet stack" onSubmit={submit}>
        <div className="row between">
          <h2 className="display" style={{ fontSize: 30 }}>Import the calendar</h2>
          <button type="button" className="btn ghost sm icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p className="soft">The Niyo playbook layout works as it is (Day, Phase, Platform, Format, Concept & Hook, Caption, Hashtags, Script, Image Prompt). Every row becomes a post: Reels become video posts, Carousels become carousels with one slide per numbered point, and so on. Rows go to Instagram + Facebook unless you pick the Platform column below.</p>
        <label className="field"><span>Excel or CSV</span><input className="input" type="file" name="file" accept=".xlsx,.csv" /></label>
        <label className="field"><span>or a Google Sheets link (shared as anyone with the link)</span><input className="input" type="url" name="link" placeholder="https://docs.google.com/spreadsheets/…" /></label>
        <details className="stack" open>
          <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Launch week options</summary>
          <p className="muted" style={{ fontSize: 12.5 }}>For the Niraamaya launch: tab &ldquo;Discovery&rdquo;, 7 days, Day 1 on 21 December, Instagram + Facebook, scheduled at each channel&rsquo;s best time.</p>
          <div className="grid cols-2" style={{ gap: 10 }}>
            <label className="field"><span>Only the tab named</span><input className="input" name="sheet" placeholder="Discovery" /></label>
            <label className="field"><span>First how many days</span><input className="input" name="days" type="number" min={1} max={60} placeholder="All" /></label>
            <label className="field"><span>Day 1 falls on</span><input className="input" name="start" type="date" /></label>
            <label className="field"><span>Post to</span>
              <select className="input" name="channels" defaultValue="igfb">
                <option value="igfb">Instagram + Facebook</option>
                <option value="sheet">The sheet&rsquo;s Platform column</option>
              </select>
            </label>
          </div>
          <label className="row" style={{ fontSize: 13, color: "var(--ink-2)" }}><input type="checkbox" name="schedule" value="1" defaultChecked /> Schedule each post at its channel&rsquo;s best time that day (needs &ldquo;Day 1 falls on&rdquo;)</label>
        </details>
        <label className="row" style={{ fontSize: 13, color: "var(--ink-2)" }}><input type="checkbox" name="igonly" value="1" /> Only Instagram single-image posts (v1 behaviour)</label>
        <button className="btn primary" disabled={busy}>{busy ? <span className="spin" /> : <FileSpreadsheet size={16} />} Import</button>
        {msg && <div className="note">{msg}</div>}
      </form>
    </>
  );
}
