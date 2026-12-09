"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChannelGlyph } from "@/components/glyphs";
import { fmtWhen, istYmd } from "@/lib/client";
import { festivalsOn } from "@/lib/festivals";
import { enabledChannels, nextSchedule } from "@/lib/normalize";
import type { Post } from "@/lib/types";

export function Score({ v }: { v: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="score" viewBox="0 0 40 40" aria-label={`Predicted resonance ${v}`}>
      <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,253,246,0.1)" strokeWidth="3" />
      <circle cx="20" cy="20" r={r} fill="none" stroke="#FFD200" strokeWidth="3" strokeDasharray={`${(c * v) / 100} ${c}`} transform="rotate(-90 20 20)" strokeLinecap="round" />
      <text x="20" y="21" textAnchor="middle" dominantBaseline="middle">{v}</text>
    </svg>
  );
}

export function Row({ p }: { p: Post }) {
  const at = nextSchedule(p);
  return (
    <Link href={`/create/${p.id}`} className="item">
      {p.bgUrl ? <img src={`/api/render/${p.id}?w=270&h=338`} alt="" loading="lazy" /> : <div className="thumb" />}
      <div style={{ minWidth: 0 }}>
        <b>{p.headline}</b>
        <div className="row" style={{ gap: 6, marginTop: 4 }}>
          <span className="chs">{enabledChannels(p).map((c) => <span key={c} className="ch"><ChannelGlyph id={c} /></span>)}</span>
          <span className={`status ${p.status}`}>{p.status}</span>
        </div>
      </div>
      <div className="when">{at ? fmtWhen(at) : p.date ?? ""}</div>
    </Link>
  );
}

export function Ribbon({ posts, days = 21, onPick }: { posts: Post[]; days?: number; onPick?: (ymd: string) => void }) {
  const router = useRouter();
  const today = istYmd(new Date());
  const cells = Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.parse(today) + i * 864e5);
    const ymd = d.toISOString().slice(0, 10);
    const ps = posts.filter((p) => {
      const at = nextSchedule(p);
      return (at && istYmd(at) === ymd) || (!at && p.date === ymd);
    });
    return { d, ymd, ps, f: festivalsOn(ymd) };
  });
  return (
    <div className="ribbon">
      {cells.map(({ d, ymd, ps, f }, i) => (
        <button
          key={ymd}
          className="day"
          data-today={i === 0 ? 1 : 0}
          data-weekend={d.getUTCDay() % 6 === 0 ? 1 : 0}
          onClick={() => (onPick ? onPick(ymd) : router.push(`/plan?day=${ymd}`))}
          style={{ border: 0, color: "inherit", animation: `rise 420ms var(--ease-out) both`, animationDelay: `${i * 18}ms` }}
        >
          <span className="dow">{d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }).toUpperCase()}</span>
          <span className="dn">{d.getUTCDate()}</span>
          <span className="dots">{ps.slice(0, 6).map((p) => <i key={p.id} className={`dot ${p.status}`} />)}</span>
          {f[0] && <span className="fest">{f[0].name}</span>}
          {f.some((x) => x.weight === 3) && <span className="glow" />}
        </button>
      ))}
    </div>
  );
}
