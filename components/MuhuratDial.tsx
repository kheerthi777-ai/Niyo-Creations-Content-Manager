"use client";

import { useRef } from "react";

// The Muhurat dial: the day drawn as the sun's path, 5 AM on the left to 11 PM on the right.
// The arc glows where the audience is most present; scheduled posts sit on it as lotus buds;
// drag along the arc to choose a time (snaps to 15 minutes).

const START = 5;
const END = 23;
const CX = 200;
const CY = 210;
const R = 168;

const angleFor = (h: number) => Math.PI * (1 - (h - START) / (END - START));
const pt = (h: number, r = R) => {
  const a = angleFor(h);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const;
};

export function hourLabel(h: number) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const h12 = hh % 12 || 12;
  return `${h12}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${hh < 12 ? "AM" : "PM"}`;
}

export default function MuhuratDial({
  scores,
  marks = [],
  now,
  value,
  onPick,
  caption,
}: {
  /** 24 scores, 0..1, for the day shown */
  scores: number[];
  /** hours (decimal, IST) of posts already on this day */
  marks?: { h: number; label?: string }[];
  /** current hour (decimal), if the day is today */
  now?: number;
  /** selected hour (decimal) */
  value?: number;
  onPick?: (h: number) => void;
  caption?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const best = scores.slice(START, END).reduce((b, s, i) => (s > scores[b] ? i + START : b), START);
  const shown = value ?? best + 0.25;
  const score = scores[Math.floor(shown)] ?? 0;

  function pick(e: React.PointerEvent) {
    if (!onPick || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 400 - CX;
    const y = CY - ((e.clientY - r.top) / r.height) * 240;
    let a = Math.atan2(Math.max(0, y), x);
    if (a < 0) a = 0;
    const h = START + (1 - a / Math.PI) * (END - START);
    onPick(Math.round(h * 4) / 4);
  }

  const segs = [];
  for (let h = START; h < END; h += 0.25) {
    const s = scores[Math.floor(h)] ?? 0;
    const [x1, y1] = pt(h);
    const [x2, y2] = pt(h + 0.25);
    segs.push(
      <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} stroke={s > 0.75 ? "#FFD200" : "#D4AF37"} strokeOpacity={0.12 + s * 0.88} strokeWidth={6 + s * 16} strokeLinecap="butt" />,
    );
  }
  const [sx, sy] = pt(shown, R);
  const label = score > 0.8 ? "prime" : score > 0.55 ? "good" : score > 0.35 ? "quiet" : "asleep";

  return (
    <div className="dial">
      <svg
        ref={ref}
        viewBox="0 0 400 240"
        className={onPick ? "dial-hit" : ""}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => e.buttons && pick(e)}
        role={onPick ? "slider" : "img"}
        aria-label={`Best time to post. Selected ${hourLabel(shown)}, ${label}.`}
        aria-valuenow={shown}
        aria-valuemin={START}
        aria-valuemax={END}
        tabIndex={onPick ? 0 : -1}
        onKeyDown={(e) => {
          if (!onPick) return;
          if (e.key === "ArrowRight") onPick(Math.min(END, shown + 0.25));
          if (e.key === "ArrowLeft") onPick(Math.max(START, shown - 0.25));
        }}
      >
        <defs>
          <radialGradient id="sunglow">
            <stop offset="0" stopColor="#FFD200" stopOpacity="0.9" />
            <stop offset="1" stopColor="#FFD200" stopOpacity="0" />
          </radialGradient>
          <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {/* horizon */}
        <line x1={14} y1={CY} x2={386} y2={CY} stroke="rgba(255,253,246,0.12)" />
        {/* inner guide */}
        <path d={`M ${pt(START, R - 26)[0]} ${pt(START, R - 26)[1]} A ${R - 26} ${R - 26} 0 0 1 ${pt(END, R - 26)[0]} ${pt(END, R - 26)[1]}`} fill="none" stroke="rgba(255,253,246,0.07)" strokeDasharray="2 6" />
        <g filter="url(#soft)" opacity={0.7}>
          {segs}
        </g>
        <g>{segs}</g>
        {[6, 9, 12, 15, 18, 21].map((h) => {
          const [x, y] = pt(h, R + 22);
          return (
            <text key={h} x={x} y={y} className="tick" textAnchor="middle" dominantBaseline="middle">
              {h === 12 ? "noon" : hourLabel(h).replace(":00", "")}
            </text>
          );
        })}
        {marks.map((m, i) => {
          const [x, y] = pt(m.h, R - 26);
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <circle r="7" fill="#120a1c" stroke="#D4AF37" strokeWidth="1.5" />
              <circle r="3" fill="#D4AF37" />
              {m.label && <title>{m.label}</title>}
            </g>
          );
        })}
        {now != null && now >= START && now <= END && (
          <g>
            <line x1={pt(now, R - 14)[0]} y1={pt(now, R - 14)[1]} x2={pt(now, R + 12)[0]} y2={pt(now, R + 12)[1]} stroke="#FFFDF6" strokeWidth="1.5" />
            <text x={pt(now, R - 40)[0]} y={pt(now, R - 40)[1]} className="now-label" textAnchor="middle">
              NOW
            </text>
          </g>
        )}
        {/* the sun = selected time */}
        <circle cx={sx} cy={sy} r="34" fill="url(#sunglow)" />
        <circle cx={sx} cy={sy} r="11" fill="#FFD200" stroke="#120a1c" strokeWidth="3" style={{ transition: "cx 120ms, cy 120ms" }} />
      </svg>
      <div className="readout">
        <b>{hourLabel(shown)}</b>
        <span>
          {caption ?? "IST"} · <em>{label}</em>
        </span>
      </div>
    </div>
  );
}
