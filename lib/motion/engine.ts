// Motion engine: draws one frame of a branded clip at time t on a 2D canvas.
// Everything is a pure function of t, so the same spec renders identically in the live preview and in
// the frame-by-frame MP4 export, and loops are seamless: every periodic motion completes a whole
// number of cycles in the clip's duration.

export type ParticleKind =
  | "dust"
  | "petals"
  | "fireflies"
  | "bokeh"
  | "embers"
  | "powder"
  | "snow"
  | "stars"
  | "rays"
  | "mandala"
  | "breath"
  | "leaves"
  | "kites"
  | "rain"
  | "wave";

export type CameraMove = "push" | "pull" | "pan-left" | "pan-right" | "drift" | "breathe" | "still";
export type TextStyle = "rise" | "blur" | "type" | "none";

export interface SceneSpec {
  /** Image or video element (already loaded). */
  media: HTMLImageElement | HTMLVideoElement | null;
  /** Source start offset in seconds (videos only). */
  mediaStart?: number;
  text: string;
  sub?: string;
  motion: CameraMove;
  seconds: number;
}

export interface MotionSpec {
  w: number;
  h: number;
  fps: number;
  scenes: SceneSpec[];
  particles: { kind: ParticleKind; amount: number }[];
  textStyle: TextStyle;
  frame: boolean;
  logo: boolean;
  endCard: boolean;
  grade: "dusk" | "gold" | "none";
  loop: boolean;
  seed: number;
  fonts: { display: string; ui: string };
  cta: string;
  handle: string;
  tagline: string;
  /** Per-frame audio loudness 0..1 (for wave/reactive particles), indexed by frame. */
  energy?: number[];
}

export const BRAND = {
  purple: "#3A1E52",
  indigo: "#582C83",
  yellow: "#FFD200",
  gold: "#D4AF37",
  cream: "#FFFDF6",
  charcoal: "#2E282A",
  lilac: "#9B6FC4",
};

export function duration(spec: MotionSpec) {
  const xfade = spec.scenes.length > 1 ? 0.6 : 0;
  const body = spec.scenes.reduce((a, s) => a + s.seconds, 0) - xfade * (spec.scenes.length - 1);
  return Math.max(1, body + (spec.endCard ? 2.2 : 0));
}

// Deterministic random
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const TAU = Math.PI * 2;
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---------- lotus mark ----------
const LOTUS_PATHS: [string, string][] = [
  ["M100 150 C70 120 70 80 100 40 C130 80 130 120 100 150Z", BRAND.cream],
  ["M100 150 C60 140 35 110 30 75 C65 80 90 105 100 150Z", BRAND.lilac],
  ["M100 150 C140 140 165 110 170 75 C135 80 110 105 100 150Z", BRAND.lilac],
  ["M100 150 C75 150 45 145 20 130 C50 118 80 128 100 150Z", BRAND.yellow],
  ["M100 150 C125 150 155 145 180 130 C150 118 120 128 100 150Z", BRAND.yellow],
];
let lotusCache: Path2D[] | null = null;
function lotus(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha = 1, bloom = 1) {
  lotusCache ??= LOTUS_PATHS.map(([d]) => new Path2D(d));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 200, size / 200);
  lotusCache.forEach((p, i) => {
    ctx.save();
    if (i > 0) {
      // petals open from the centre stem
      const dir = i % 2 ? -1 : 1;
      ctx.translate(100, 150);
      ctx.rotate(dir * (1 - bloom) * 0.5);
      ctx.translate(-100, -150);
    }
    ctx.fillStyle = LOTUS_PATHS[i][1];
    ctx.strokeStyle = BRAND.gold;
    ctx.lineWidth = 3;
    ctx.fill(p);
    ctx.stroke(p);
    ctx.restore();
  });
  ctx.restore();
}

// ---------- camera ----------
function drawMedia(ctx: CanvasRenderingContext2D, spec: MotionSpec, scene: SceneSpec, p: number, loopPhase: number | null) {
  const { w, h } = spec;
  const m = scene.media;
  if (!m) {
    const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
    g.addColorStop(0, BRAND.indigo);
    g.addColorStop(1, "#1d0d2b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const r = ctx.createRadialGradient(w * 0.7, h * 0.25, 0, w * 0.7, h * 0.25, w * 0.8);
    r.addColorStop(0, "rgba(255,210,0,0.45)");
    r.addColorStop(1, "rgba(255,210,0,0)");
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, w, h);
    lotus(ctx, w / 2, h * 0.45, w * 0.5, 0.95, 0.85 + 0.15 * Math.sin(TAU * (loopPhase ?? p)));
    return;
  }
  const mw = m instanceof HTMLVideoElement ? m.videoWidth : m.naturalWidth;
  const mh = m instanceof HTMLVideoElement ? m.videoHeight : m.naturalHeight;
  if (!mw || !mh) return;
  let zoom = 1.06;
  let dx = 0;
  let dy = 0;
  const lp = loopPhase;
  switch (scene.motion) {
    case "push":
      zoom = lp != null ? 1.1 + 0.07 * Math.sin(TAU * lp - Math.PI / 2) : 1.04 + 0.16 * easeInOut(p);
      break;
    case "pull":
      zoom = lp != null ? 1.1 - 0.07 * Math.sin(TAU * lp - Math.PI / 2) : 1.2 - 0.16 * easeInOut(p);
      break;
    case "pan-left":
      zoom = 1.18;
      dx = lp != null ? Math.sin(TAU * lp) * 0.06 : (0.5 - easeInOut(p)) * 0.12;
      break;
    case "pan-right":
      zoom = 1.18;
      dx = lp != null ? -Math.sin(TAU * lp) * 0.06 : (easeInOut(p) - 0.5) * 0.12;
      break;
    case "drift": {
      const ph = lp ?? p * 0.5;
      zoom = 1.12 + 0.03 * Math.sin(TAU * ph);
      dx = 0.035 * Math.sin(TAU * ph);
      dy = 0.025 * Math.cos(TAU * ph);
      break;
    }
    case "breathe": {
      const ph = lp ?? p;
      zoom = 1.08 + 0.05 * (0.5 - 0.5 * Math.cos(TAU * ph * (lp != null ? 1 : 1)));
      break;
    }
    default:
      zoom = 1.02;
  }
  const cover = Math.max(w / mw, h / mh) * zoom;
  const dw = mw * cover;
  const dh = mh * cover;
  ctx.drawImage(m, (w - dw) / 2 + dx * w, (h - dh) / 2 + dy * h, dw, dh);
}

function grade(ctx: CanvasRenderingContext2D, spec: MotionSpec) {
  const { w, h } = spec;
  if (spec.grade !== "none") {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = spec.grade === "dusk" ? "rgba(88,44,131,0.55)" : "rgba(212,175,55,0.45)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  // Vignette + bottom veil for legibility
  const v = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(20,8,30,0)");
  v.addColorStop(1, "rgba(20,8,30,0.55)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  const b = ctx.createLinearGradient(0, h * 0.45, 0, h);
  b.addColorStop(0, "rgba(30,12,44,0)");
  b.addColorStop(1, "rgba(30,12,44,0.82)");
  ctx.fillStyle = b;
  ctx.fillRect(0, h * 0.45, w, h * 0.55);
}

// ---------- particles ----------
interface P {
  x: number;
  y: number;
  r: number;
  ph: number;
  k: number;
  c: number;
  rot: number;
  amp: number;
}
const pcache = new Map<string, P[]>();
function pool(kind: ParticleKind, n: number, seed: number) {
  const key = `${kind}-${n}-${seed}`;
  if (!pcache.has(key)) {
    const r = rng(seed + kind.length * 7919);
    pcache.set(
      key,
      Array.from({ length: n }, () => ({ x: r(), y: r(), r: r(), ph: r() * TAU, k: 1 + Math.floor(r() * 2), c: r(), rot: r() * TAU, amp: r() })),
    );
  }
  return pcache.get(key)!;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace("A", String(a)));
  g.addColorStop(1, color.replace("A", "0"));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawParticles(ctx: CanvasRenderingContext2D, spec: MotionSpec, t: number, T: number) {
  const { w, h } = spec;
  const ph = t / T; // 0..1 loop phase
  const u = Math.min(w, h) / 1080;
  const energy = spec.energy?.[Math.floor(t * spec.fps)] ?? 0;
  for (const { kind, amount } of spec.particles) {
    if (amount <= 0) continue;
    ctx.save();
    const n = Math.round(amount * ({ dust: 90, petals: 22, fireflies: 40, bokeh: 14, embers: 60, powder: 8, snow: 120, stars: 110, rays: 1, mandala: 1, breath: 1, leaves: 18, kites: 5, rain: 140, wave: 1 }[kind] ?? 40));
    const ps = pool(kind, n, spec.seed);
    switch (kind) {
      case "dust":
        ctx.globalCompositeOperation = "lighter";
        for (const p of ps) {
          const y = ((p.y - ph * p.k + 10) % 1) * h;
          const x = p.x * w + Math.sin(TAU * ph * p.k + p.ph) * 30 * u * p.amp;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(TAU * ph * p.k * 2 + p.ph));
          glow(ctx, x, y, (3 + p.r * 9) * u * (1 + energy), "rgba(255,214,90,A)", 0.55 * tw);
        }
        break;
      case "fireflies":
        ctx.globalCompositeOperation = "lighter";
        for (const p of ps) {
          const x = (p.x + 0.06 * Math.sin(TAU * ph * p.k + p.ph)) * w;
          const y = (0.35 + p.y * 0.6 + 0.05 * Math.cos(TAU * ph * p.k + p.ph * 2)) * h;
          const fl = Math.pow(0.5 + 0.5 * Math.sin(TAU * ph * (p.k + 2) + p.ph), 3);
          glow(ctx, x, y, (10 + p.r * 16) * u, "rgba(255,226,90,A)", 0.85 * fl);
        }
        break;
      case "bokeh":
        ctx.globalCompositeOperation = "screen";
        for (const p of ps) {
          const x = (p.x + 0.04 * Math.sin(TAU * ph + p.ph)) * w;
          const y = (p.y + 0.03 * Math.cos(TAU * ph + p.ph)) * h;
          const r = (60 + p.r * 140) * u;
          ctx.globalAlpha = 0.12 + 0.12 * (0.5 + 0.5 * Math.sin(TAU * ph + p.ph));
          ctx.fillStyle = p.c > 0.5 ? BRAND.gold : BRAND.lilac;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
        }
        break;
      case "petals":
      case "leaves":
        for (const p of ps) {
          const y = ((p.y + ph * p.k + 10) % 1) * (h * 1.2) - h * 0.1;
          const x = p.x * w + Math.sin(TAU * ph * p.k * 2 + p.ph) * 60 * u;
          const s = (18 + p.r * 22) * u;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(p.rot + TAU * ph * p.k);
          ctx.scale(1, 0.45 + 0.4 * Math.sin(TAU * ph * p.k * 2 + p.ph));
          ctx.globalAlpha = 0.85;
          const colors = kind === "petals" ? ["#E9D7FF", BRAND.lilac, "#FFE680", "#FFF6E0"] : ["#C9A227", "#8DA36A", "#D4AF37", "#B98E3E"];
          ctx.fillStyle = colors[Math.floor(p.c * 4)];
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.8, 0, 0, s);
          ctx.quadraticCurveTo(-s * 0.8, 0, 0, -s);
          ctx.fill();
          ctx.restore();
        }
        break;
      case "embers":
        ctx.globalCompositeOperation = "lighter";
        for (const p of ps) {
          const y = (1 - ((p.y + ph * p.k) % 1)) * h;
          const x = p.x * w + Math.sin(TAU * ph * p.k * 3 + p.ph) * 18 * u;
          const life = (p.y + ph * p.k) % 1;
          glow(ctx, x, y, (4 + p.r * 7) * u, "rgba(255,170,40,A)", 0.9 * (1 - life));
        }
        // a row of diya glows along the bottom
        for (let i = 0; i < 5; i++) {
          const x = ((i + 0.5) / 5) * w;
          const fl = 0.8 + 0.2 * Math.sin(TAU * ph * (6 + i) + i);
          glow(ctx, x, h * 0.93, 120 * u * fl, "rgba(255,180,50,A)", 0.45);
          glow(ctx, x, h * 0.925, 22 * u * fl, "rgba(255,240,180,A)", 0.95);
        }
        break;
      case "powder": {
        ctx.globalCompositeOperation = "screen";
        const cols = ["rgba(255,210,0,A)", "rgba(155,111,196,A)", "rgba(255,105,180,A)", "rgba(88,44,131,A)", "rgba(80,200,170,A)"];
        for (const p of ps) {
          const burst = (ph * p.k + p.y) % 1;
          const r = (120 + 380 * ease(burst)) * u;
          const x = p.x * w + Math.cos(p.ph) * 120 * u * burst;
          const y = (0.2 + p.r * 0.6) * h + Math.sin(p.ph) * 120 * u * burst;
          glow(ctx, x, y, r, cols[Math.floor(p.c * cols.length)], 0.55 * (1 - burst));
        }
        break;
      }
      case "snow":
        ctx.fillStyle = "rgba(255,253,246,0.85)";
        for (const p of ps) {
          const y = ((p.y + ph * p.k) % 1) * h;
          const x = (p.x + 0.02 * Math.sin(TAU * ph * p.k * 2 + p.ph)) * w;
          ctx.beginPath();
          ctx.arc(x, y, (1.5 + p.r * 3.5) * u, 0, TAU);
          ctx.fill();
        }
        break;
      case "rain":
        ctx.strokeStyle = "rgba(220,210,255,0.35)";
        ctx.lineWidth = 1.5 * u;
        for (const p of ps) {
          const y = ((p.y + ph * p.k * 3) % 1) * h;
          const x = p.x * w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 6 * u, y + 40 * u);
          ctx.stroke();
        }
        break;
      case "stars":
        ctx.globalCompositeOperation = "lighter";
        for (const p of ps) {
          const tw = Math.pow(0.5 + 0.5 * Math.sin(TAU * ph * (p.k + 1) + p.ph), 2);
          const x = p.x * w;
          const y = p.y * h * 0.7;
          ctx.fillStyle = `rgba(255,248,220,${0.2 + 0.8 * tw})`;
          ctx.beginPath();
          ctx.arc(x, y, (0.8 + p.r * 2.2) * u, 0, TAU);
          ctx.fill();
          if (p.r > 0.85) glow(ctx, x, y, 14 * u, "rgba(255,230,150,A)", 0.5 * tw);
        }
        break;
      case "rays": {
        ctx.globalCompositeOperation = "screen";
        const cx = w * 0.82;
        const cy = -h * 0.05;
        ctx.translate(cx, cy);
        ctx.rotate(Math.sin(TAU * ph) * 0.06);
        for (let i = 0; i < 9; i++) {
          const a = 1.75 + i * 0.12;
          const g = ctx.createLinearGradient(0, 0, Math.cos(a) * h * 1.3, Math.sin(a) * h * 1.3);
          const al = 0.1 + 0.07 * Math.sin(TAU * ph * 2 + i);
          g.addColorStop(0, `rgba(255,220,120,${al})`);
          g.addColorStop(1, "rgba(255,220,120,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a - 0.03) * h * 1.4, Math.sin(a - 0.03) * h * 1.4);
          ctx.lineTo(Math.cos(a + 0.03) * h * 1.4, Math.sin(a + 0.03) * h * 1.4);
          ctx.fill();
        }
        break;
      }
      case "mandala": {
        // 12-fold symmetric: rotating 30° per loop is seamless.
        ctx.translate(w / 2, h * 0.42);
        ctx.rotate((ph * TAU) / 12);
        ctx.strokeStyle = `rgba(212,175,55,${0.22 * amount})`;
        ctx.lineWidth = 1.6 * u;
        const R = Math.min(w, h) * 0.42;
        for (let ring = 1; ring <= 4; ring++) {
          const rr = (R * ring) / 4;
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, TAU);
          ctx.stroke();
          for (let i = 0; i < 12; i++) {
            ctx.save();
            ctx.rotate((i * TAU) / 12 + (ring % 2 ? 0 : TAU / 24));
            ctx.beginPath();
            ctx.moveTo(rr * 0.75, 0);
            ctx.quadraticCurveTo(rr * 0.88, rr * 0.13, rr, 0);
            ctx.quadraticCurveTo(rr * 0.88, -rr * 0.13, rr * 0.75, 0);
            ctx.stroke();
            ctx.restore();
          }
        }
        break;
      }
      case "breath": {
        // Breath guide: 4s in, 4s out (rounded so it fits whole cycles in the loop).
        const cycles = Math.max(1, Math.round(T / 8));
        const b = 0.5 - 0.5 * Math.cos(TAU * ph * cycles);
        const R = Math.min(w, h) * (0.16 + 0.14 * b);
        ctx.translate(w / 2, h * 0.42);
        for (let i = 3; i >= 1; i--) {
          ctx.beginPath();
          ctx.arc(0, 0, R * (1 + i * 0.18), 0, TAU);
          ctx.strokeStyle = `rgba(212,175,55,${0.12 * (4 - i)})`;
          ctx.lineWidth = 2 * u;
          ctx.stroke();
        }
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        g.addColorStop(0, "rgba(255,210,0,0.35)");
        g.addColorStop(1, "rgba(88,44,131,0.05)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, TAU);
        ctx.fill();
        ctx.fillStyle = BRAND.cream;
        ctx.font = `500 ${34 * u}px ${spec.fonts.ui}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const inhale = Math.sin(TAU * ph * cycles) > 0;
        ctx.globalAlpha = 0.9;
        ctx.fillText(inhale ? "breathe in" : "breathe out", 0, 0);
        break;
      }
      case "kites":
        for (const p of ps) {
          const x = (p.x * 0.8 + 0.1 + 0.05 * Math.sin(TAU * ph * p.k + p.ph)) * w;
          const y = (0.1 + p.y * 0.4 + 0.03 * Math.cos(TAU * ph * p.k * 2 + p.ph)) * h;
          const s = (30 + p.r * 30) * u;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(0.3 * Math.sin(TAU * ph * p.k * 2 + p.ph));
          ctx.fillStyle = [BRAND.yellow, BRAND.lilac, "#FF7A59", BRAND.gold][Math.floor(p.c * 4)];
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.7, 0);
          ctx.lineTo(0, s * 1.1);
          ctx.lineTo(-s * 0.7, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "rgba(255,253,246,0.5)";
          ctx.lineWidth = 1 * u;
          ctx.beginPath();
          ctx.moveTo(0, s * 1.1);
          ctx.bezierCurveTo(s, s * 3, -s, s * 5, s * 0.5, s * 7);
          ctx.stroke();
          ctx.restore();
        }
        break;
      case "wave": {
        // Audio-reactive ring (song reels)
        const bars = 72;
        const R = Math.min(w, h) * 0.2;
        ctx.translate(w / 2, h * 0.42);
        for (let i = 0; i < bars; i++) {
          const f = Math.floor(t * spec.fps) - (i % 12);
          const e = spec.energy?.[Math.max(0, f)] ?? 0.3 + 0.3 * Math.sin(TAU * (ph * 4 + i / 12));
          const len = R * (0.08 + 0.55 * e * (0.6 + 0.4 * Math.sin(i * 1.7)));
          ctx.save();
          ctx.rotate((i / bars) * TAU);
          ctx.fillStyle = i % 3 ? "rgba(212,175,55,0.8)" : "rgba(255,210,0,0.95)";
          ctx.fillRect(R, -2 * u, len, 4 * u);
          ctx.restore();
        }
        break;
      }
    }
    ctx.restore();
  }
}

// ---------- text ----------
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[][] = [[]];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    const test = [...cur, w].join(" ");
    if (ctx.measureText(test).width > maxW && cur.length) lines.push([w]);
    else cur.push(w);
  }
  return lines;
}

function drawText(ctx: CanvasRenderingContext2D, spec: MotionSpec, scene: SceneSpec, local: number, len: number) {
  if (!scene.text || spec.textStyle === "none") return;
  const { w, h } = spec;
  const u = Math.min(w, h) / 1080;
  const size = (scene.text.length > 40 ? 84 : scene.text.length > 24 ? 100 : 118) * u;
  const inStart = spec.loop && spec.scenes.length === 1 ? len * 0.08 : 0.25;
  const outStart = spec.loop && spec.scenes.length === 1 ? len * 0.84 : len - 0.45;
  const outP = clamp((local - outStart) / (spec.loop ? len * 0.12 : 0.45));
  ctx.save();
  ctx.font = `600 ${size}px ${spec.fonts.display}`;
  const lines = wrap(ctx, scene.text, w * 0.82);
  const lineH = size * 1.06;
  const blockH = lines.length * lineH;
  let y = h * 0.7 - blockH / 2;
  const totalWords = lines.flat().length;
  let wi = 0;
  ctx.textBaseline = "top";
  for (const line of lines) {
    // measure the line to centre it
    const widths = line.map((word, i) => {
      const italic = wi + i >= totalWords - (totalWords > 4 ? 2 : totalWords > 2 ? 1 : 0);
      ctx.font = `${italic ? "italic " : ""}600 ${size}px ${spec.fonts.display}`;
      return ctx.measureText(word + " ").width;
    });
    let x = (w - widths.reduce((a, b) => a + b, 0)) / 2;
    line.forEach((word, i) => {
      const idx = wi + i;
      const italic = idx >= totalWords - (totalWords > 4 ? 2 : totalWords > 2 ? 1 : 0);
      const appear = ease((local - inStart - idx * 0.09) / 0.6);
      const a = appear * (1 - outP);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `${italic ? "italic " : ""}600 ${size}px ${spec.fonts.display}`;
      ctx.fillStyle = italic ? BRAND.yellow : BRAND.cream;
      ctx.shadowColor = "rgba(20,8,30,0.6)";
      ctx.shadowBlur = 24 * u;
      let oy = 0;
      if (spec.textStyle === "rise") oy = (1 - appear) * 40 * u + outP * -20 * u;
      if (spec.textStyle === "blur") ctx.filter = `blur(${(1 - appear) * 12 * u + outP * 8 * u}px)`;
      if (spec.textStyle === "type" && appear < 0.5) ctx.globalAlpha = 0;
      ctx.fillText(word, x, y + oy);
      ctx.restore();
      x += widths[i];
    });
    wi += line.length;
    y += lineH;
  }
  if (scene.sub) {
    const a = ease((local - inStart - totalWords * 0.09 - 0.2) / 0.6) * (1 - outP);
    ctx.globalAlpha = a * 0.9;
    ctx.font = `400 ${34 * u}px ${spec.fonts.ui}`;
    ctx.fillStyle = BRAND.cream;
    ctx.textAlign = "center";
    ctx.fillText(scene.sub, w / 2, y + 24 * u);
  }
  ctx.restore();
}

function drawFrameOverlay(ctx: CanvasRenderingContext2D, spec: MotionSpec, t: number, T: number) {
  const { w, h } = spec;
  const u = Math.min(w, h) / 1080;
  if (spec.frame) {
    ctx.save();
    ctx.strokeStyle = "rgba(212,175,55,0.75)";
    ctx.lineWidth = 2 * u;
    const m = 28 * u;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    // a light sweeping along the frame
    const ph = (t / T) % 1;
    const per = 2 * (w + h - m * 4);
    let d = ph * per;
    const pts: [number, number][] = [];
    const seg = (x1: number, y1: number, x2: number, y2: number) => {
      const L = Math.hypot(x2 - x1, y2 - y1);
      if (d <= L && pts.length === 0) pts.push([x1 + ((x2 - x1) * d) / L, y1 + ((y2 - y1) * d) / L]);
      d -= L;
    };
    seg(m, m, w - m, m);
    seg(w - m, m, w - m, h - m);
    seg(w - m, h - m, m, h - m);
    seg(m, h - m, m, m);
    if (pts[0]) {
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, pts[0][0], pts[0][1], 40 * u, "rgba(255,220,100,A)", 0.9);
    }
    ctx.restore();
  }
  if (spec.logo) {
    ctx.save();
    const s = 46 * u;
    lotus(ctx, 80 * u + s / 2, 80 * u + s / 2, s);
    ctx.fillStyle = BRAND.cream;
    ctx.font = `600 ${24 * u}px ${spec.fonts.ui}`;
    ctx.textBaseline = "middle";
    ctx.letterSpacing = `${6 * u}px`;
    ctx.fillText("NIRAAMAYA", 80 * u + s + 14 * u, 80 * u + s / 2);
    ctx.letterSpacing = "0px";
    ctx.font = `400 ${22 * u}px ${spec.fonts.ui}`;
    ctx.globalAlpha = 0.85;
    ctx.textAlign = "center";
    ctx.fillText(spec.handle, w / 2, h - 70 * u);
    ctx.restore();
  }
}

function drawEndCard(ctx: CanvasRenderingContext2D, spec: MotionSpec, p: number) {
  const { w, h } = spec;
  const u = Math.min(w, h) / 1080;
  ctx.save();
  ctx.globalAlpha = ease(p / 0.25);
  const g = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.8);
  g.addColorStop(0, BRAND.indigo);
  g.addColorStop(1, "#1b0b28");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const bloom = ease((p - 0.1) / 0.5);
  lotus(ctx, w / 2, h * 0.38, 300 * u * (0.8 + 0.2 * bloom), 1, bloom);
  ctx.textAlign = "center";
  ctx.fillStyle = BRAND.gold;
  ctx.font = `italic 600 ${50 * u}px ${spec.fonts.display}`;
  ctx.globalAlpha = ease((p - 0.25) / 0.3);
  ctx.fillText(spec.tagline, w / 2, h * 0.53);
  const a2 = ease((p - 0.4) / 0.3);
  ctx.globalAlpha = a2;
  const bw = 560 * u;
  const bh = 92 * u;
  const by = h * 0.6 + (1 - a2) * 20 * u;
  ctx.fillStyle = BRAND.yellow;
  ctx.beginPath();
  ctx.roundRect(w / 2 - bw / 2, by, bw, bh, bh / 2);
  ctx.fill();
  ctx.fillStyle = BRAND.purple;
  ctx.font = `600 ${32 * u}px ${spec.fonts.ui}`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${spec.cta} ↗`, w / 2, by + bh / 2);
  ctx.fillStyle = BRAND.cream;
  ctx.font = `400 ${26 * u}px ${spec.fonts.ui}`;
  ctx.fillText(spec.handle, w / 2, by + bh + 60 * u);
  ctx.restore();
}

function grain(ctx: CanvasRenderingContext2D, spec: MotionSpec, t: number) {
  // cheap animated film grain: a few hundred faint specks
  const r = rng(Math.floor(t * spec.fps) + 1);
  const { w, h } = spec;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.035)";
  for (let i = 0; i < 260; i++) ctx.fillRect(r() * w, r() * h, 1.6, 1.6);
  ctx.restore();
}

export function renderFrame(ctx: CanvasRenderingContext2D, spec: MotionSpec, t: number) {
  const T = duration(spec);
  const { w, h } = spec;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#1b0b28";
  ctx.fillRect(0, 0, w, h);
  const xfade = spec.scenes.length > 1 ? 0.6 : 0;
  const bodyEnd = T - (spec.endCard ? 2.2 : 0);
  const single = spec.scenes.length === 1;
  let start = 0;
  spec.scenes.forEach((scene, i) => {
    const end = start + scene.seconds;
    if (t >= start - 0.001 && t <= end + 0.001 && t <= bodyEnd + xfade) {
      const local = t - start;
      const p = clamp(local / scene.seconds);
      const fadeIn = i === 0 ? 1 : clamp(local / xfade);
      ctx.save();
      ctx.globalAlpha = fadeIn;
      drawMedia(ctx, spec, scene, p, single && spec.loop ? t / bodyEnd : null);
      ctx.restore();
    }
    start = end - xfade;
  });
  grade(ctx, spec);
  drawParticles(ctx, spec, t, single && spec.loop ? bodyEnd : T);
  start = 0;
  spec.scenes.forEach((scene) => {
    const end = start + scene.seconds;
    if (t >= start && t < end) drawText(ctx, spec, scene, t - start, scene.seconds);
    start = end - xfade;
  });
  drawFrameOverlay(ctx, spec, t, T);
  if (spec.endCard && t > bodyEnd) drawEndCard(ctx, spec, (t - bodyEnd) / 2.2);
  grain(ctx, spec, t);
  ctx.restore();
}

export const THEME_LAYERS: Record<string, { kind: ParticleKind; amount: number }[]> = {
  diya: [{ kind: "embers", amount: 1 }, { kind: "dust", amount: 0.6 }, { kind: "bokeh", amount: 0.5 }],
  colors: [{ kind: "powder", amount: 1 }, { kind: "petals", amount: 0.6 }],
  petals: [{ kind: "petals", amount: 1 }, { kind: "dust", amount: 0.7 }],
  sun: [{ kind: "rays", amount: 1 }, { kind: "dust", amount: 0.9 }],
  moon: [{ kind: "stars", amount: 1 }, { kind: "bokeh", amount: 0.4 }, { kind: "mandala", amount: 0.6 }],
  stars: [{ kind: "stars", amount: 1 }, { kind: "fireflies", amount: 0.5 }],
  snow: [{ kind: "snow", amount: 1 }, { kind: "bokeh", amount: 0.6 }],
  kite: [{ kind: "kites", amount: 1 }, { kind: "rays", amount: 0.6 }, { kind: "dust", amount: 0.5 }],
  lotus: [{ kind: "petals", amount: 0.7 }, { kind: "dust", amount: 0.8 }, { kind: "mandala", amount: 0.7 }],
  breath: [{ kind: "breath", amount: 1 }, { kind: "dust", amount: 0.6 }],
  leaves: [{ kind: "leaves", amount: 1 }, { kind: "rays", amount: 0.5 }],
  rain: [{ kind: "rain", amount: 1 }, { kind: "bokeh", amount: 0.5 }],
  song: [{ kind: "wave", amount: 1 }, { kind: "dust", amount: 0.8 }, { kind: "bokeh", amount: 0.4 }],
};

export const ALL_LAYERS: { kind: ParticleKind; label: string }[] = [
  { kind: "dust", label: "Gold dust" },
  { kind: "petals", label: "Lotus petals" },
  { kind: "fireflies", label: "Fireflies" },
  { kind: "bokeh", label: "Bokeh" },
  { kind: "rays", label: "Light rays" },
  { kind: "mandala", label: "Mandala" },
  { kind: "breath", label: "Breath guide" },
  { kind: "embers", label: "Diya embers" },
  { kind: "powder", label: "Holi colours" },
  { kind: "stars", label: "Stars" },
  { kind: "snow", label: "Snow" },
  { kind: "leaves", label: "Leaves" },
  { kind: "kites", label: "Kites" },
  { kind: "rain", label: "Rain" },
  { kind: "wave", label: "Sound ring" },
];
