import { generateJson } from "@/lib/ai";
import { getBrand, voiceBrief } from "@/lib/brandstore";
import { getDoc, saveDoc } from "@/lib/store";
import type { TrendItem } from "@/lib/trends";

export const runtime = "nodejs";
export const maxDuration = 60;

export interface FieldReport {
  headline: string;
  wants: { title: string; detail: string }[];
  working: { format: string; why: string; signal: "rising" | "steady" | "cooling" }[];
  notWorking: { format: string; why: string }[];
  gaps: string[];
  competitors: { handle: string; read: string }[];
  generatedAt: string;
  provider: string;
}

// "The field": what the wellness audience wants and which formats are working. AI analysis from
// live trends + the model's knowledge of the category; labelled as such in the UI. Cached 12h.
export async function POST(req: Request) {
  const { refresh } = await req.json().catch(() => ({}));
  const cached = await getDoc<FieldReport>("field-report");
  if (cached && !refresh && Date.now() - Date.parse(cached.generatedAt) < 12 * 3600e3) return Response.json(cached);
  const [b, pulse] = await Promise.all([getBrand(), getDoc<{ google: TrendItem[]; youtube: TrendItem[]; reddit: TrendItem[] }>("pulse-cache")]);
  const signals = [
    ...(pulse?.google ?? []).slice(0, 15).map((t) => `search: ${t.title}`),
    ...(pulse?.youtube ?? []).slice(0, 10).map((t) => `youtube: ${t.title}`),
    ...(pulse?.reddit ?? []).slice(0, 8).map((t) => `reddit: ${t.title}`),
  ];
  try {
    const { data, provider } = await generateJson<Omit<FieldReport, "generatedAt" | "provider">>(
      `${voiceBrief(b)}
You are a social strategist for the Indian holistic-wellness category (nutrition, mental health, mindfulness, Ayurveda, women's health). Date: ${new Date().toISOString().slice(0, 10)}.
Live signals: ${signals.join(" | ") || "none available"}
Competitors to read: ${b.competitors.map((c) => c.handle + (c.note ? ` (${c.note})` : "")).join(", ")}
Return JSON {"headline": one sentence on the state of the field this month, "wants": 4 things this audience wants right now [{"title","detail"}], "working": 5 formats/content types working now [{"format","why","signal": rising|steady|cooling}], "notWorking": 3 [{"format","why"}], "gaps": 3 white-space opportunities for this brand, "competitors": [{"handle","read": one-line read of their strategy, framed as general knowledge, not live data}]}`,
    );
    const report: FieldReport = { ...data, generatedAt: new Date().toISOString(), provider };
    await saveDoc("field-report", report);
    return Response.json(report);
  } catch (e) {
    if (cached) return Response.json(cached);
    return Response.json({ error: e instanceof Error ? e.message : "Field report failed" }, { status: 502 });
  }
}
