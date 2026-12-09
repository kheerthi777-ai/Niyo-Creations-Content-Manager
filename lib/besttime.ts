import type { Channel, Post } from "./types";

// "Muhurat": best time to post. A 7×24 score grid (IST, Mon=0) per channel.
// Baseline = published engagement studies (Sprout Social / Hootsuite / Buffer 2024–2026 roundups,
// shifted to an Indian urban audience), plus a wellness-audience layer (early-morning ritual
// window 6–8 AM and the evening wind-down 8–10 PM). Once posts are published, their measured
// engagement (when the app can read it) is blended in, so the grid learns from Niraamaya itself.

export type Grid = number[][]; // [day 0..6][hour 0..23], 0..1

type Window = { days: number[]; from: number; to: number; w: number };

const WEEKDAYS = [0, 1, 2, 3, 4];
const ALL = [0, 1, 2, 3, 4, 5, 6];

const BASE: Record<Channel, Window[]> = {
  instagram: [
    { days: [1, 2, 3], from: 11, to: 14, w: 0.9 },
    { days: ALL, from: 19, to: 22, w: 1 },
    { days: ALL, from: 7, to: 9, w: 0.65 },
    { days: [5, 6], from: 10, to: 12, w: 0.6 },
  ],
  facebook: [
    { days: WEEKDAYS, from: 9, to: 13, w: 0.85 },
    { days: ALL, from: 19, to: 21, w: 0.8 },
    { days: [5, 6], from: 11, to: 13, w: 0.55 },
  ],
  linkedin: [
    { days: [1, 2, 3], from: 8, to: 11, w: 1 },
    { days: WEEKDAYS, from: 12, to: 14, w: 0.7 },
    { days: WEEKDAYS, from: 17, to: 19, w: 0.55 },
  ],
  x: [
    { days: [1, 2, 3], from: 9, to: 12, w: 0.95 },
    { days: ALL, from: 20, to: 22, w: 0.75 },
    { days: WEEKDAYS, from: 13, to: 15, w: 0.55 },
  ],
  threads: [
    { days: ALL, from: 7, to: 9, w: 0.8 },
    { days: ALL, from: 20, to: 23, w: 0.9 },
    { days: WEEKDAYS, from: 12, to: 14, w: 0.55 },
  ],
  youtube: [
    { days: [3, 4, 5, 6], from: 17, to: 21, w: 1 },
    { days: [5, 6], from: 10, to: 13, w: 0.75 },
    { days: WEEKDAYS, from: 12, to: 14, w: 0.5 },
  ],
  youtube_community: [
    { days: ALL, from: 18, to: 21, w: 0.9 },
    { days: [5, 6], from: 9, to: 12, w: 0.7 },
  ],
  pinterest: [
    { days: ALL, from: 20, to: 23, w: 1 },
    { days: [5, 6], from: 14, to: 17, w: 0.75 },
  ],
};

// Wellness audiences (women 28–45, urban India): morning ritual + bedtime scroll.
const WELLNESS: Window[] = [
  { days: ALL, from: 6, to: 8, w: 0.35 },
  { days: ALL, from: 21, to: 22, w: 0.25 },
  { days: [6], from: 8, to: 11, w: 0.25 },
];

function paint(grid: Grid, windows: Window[], scale = 1) {
  for (const { days, from, to, w } of windows) {
    for (const d of days) {
      for (let h = from - 2; h <= to + 1; h++) {
        if (h < 0 || h > 23) continue;
        // Soft edges: full inside the window, fading over 2h before and 1h after.
        const inside = h >= from && h < to;
        const fall = inside ? 1 : h < from ? Math.max(0, 1 - (from - h) / 2.2) : Math.max(0, 1 - (h - to + 1) / 1.6);
        grid[d][h] = Math.max(grid[d][h], w * fall * scale);
      }
    }
  }
}

export function baselineGrid(ch: Channel): Grid {
  const g: Grid = Array.from({ length: 7 }, () => Array(24).fill(0.04));
  paint(g, BASE[ch]);
  paint(g, WELLNESS, ch === "linkedin" ? 0.4 : 1);
  // Dead of night is never good.
  for (const row of g) for (let h = 0; h < 6; h++) row[h] = Math.min(row[h], 0.05);
  return g;
}

/** Blends in what actually worked for this account: engagement per published slot. */
export function learnedGrid(ch: Channel, history: { at: string; score: number }[]): Grid {
  const g = baselineGrid(ch);
  if (!history.length) return g;
  const max = Math.max(...history.map((h) => h.score), 1);
  for (const { at, score } of history) {
    const { day, hour } = istParts(new Date(at));
    const lift = (score / max) * 0.35;
    for (let dh = -1; dh <= 1; dh++) {
      const h = hour + dh;
      if (h >= 0 && h < 24) g[day][h] = Math.min(1, g[day][h] + lift * (dh === 0 ? 1 : 0.5));
    }
  }
  return g;
}

export function istParts(d: Date) {
  const ist = new Date(d.getTime() + 5.5 * 3600e3);
  return { day: (ist.getUTCDay() + 6) % 7, hour: ist.getUTCHours(), minute: ist.getUTCMinutes() };
}

/** Builds a Date for a given IST calendar date + hour/minute. */
export function istDate(ymd: string, hour: number, minute = 0) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hour, minute) - 5.5 * 3600e3);
}

export function istYmd(d: Date) {
  return new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
}

export interface Slot {
  at: string;
  score: number;
  label: string;
}

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function slotLabel(at: Date) {
  const { day, hour, minute } = istParts(at);
  const h12 = hour % 12 || 12;
  return `${DAY[day]} ${h12}${minute ? ":" + String(minute).padStart(2, "0") : ""} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * Best upcoming slots for a channel, avoiding hours already taken by other scheduled posts on the
 * same channel (posting twice within 3 hours splits attention). Minutes are nudged off the hour
 * (:07, :23, :37…) because most scheduled content lands exactly on :00.
 */
export function bestSlots(ch: Channel, opts: { from?: Date; days?: number; taken?: string[]; count?: number; grid?: Grid; onDate?: string } = {}): Slot[] {
  const grid = opts.grid ?? baselineGrid(ch);
  const from = opts.from ?? new Date();
  const days = opts.days ?? 7;
  const taken = (opts.taken ?? []).map((t) => new Date(t).getTime());
  const out: Slot[] = [];
  const nudges = [7, 23, 37, 52];
  for (let i = 0; i < days * 24; i++) {
    const t = new Date(Math.ceil(from.getTime() / 3600e3) * 3600e3 + i * 3600e3);
    if (opts.onDate && istYmd(t) !== opts.onDate) continue;
    const { day, hour } = istParts(t);
    const score = grid[day][hour];
    if (score < 0.35) continue;
    if (taken.some((x) => Math.abs(x - t.getTime()) < 3 * 3600e3)) continue;
    const at = new Date(t.getTime() + nudges[(day + hour) % nudges.length] * 60e3);
    out.push({ at: at.toISOString(), score, label: slotLabel(at) });
  }
  out.sort((a, b) => b.score - a.score || a.at.localeCompare(b.at));
  // Spread picks so we don't return five slots on the same evening.
  const picked: Slot[] = [];
  for (const s of out) {
    if (picked.some((p) => Math.abs(+new Date(p.at) - +new Date(s.at)) < 6 * 3600e3)) continue;
    picked.push(s);
    if (picked.length >= (opts.count ?? 3)) break;
  }
  return picked;
}

export function takenTimes(posts: Post[], ch: Channel, exceptId?: string) {
  return posts
    .filter((p) => p.id !== exceptId)
    .map((p) => p.variants?.[ch])
    .filter((v) => v?.enabled && v.scheduledAt)
    .map((v) => v!.scheduledAt!);
}
