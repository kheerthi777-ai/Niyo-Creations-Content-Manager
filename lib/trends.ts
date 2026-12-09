// "Pulse": what's moving right now. Free public sources first; each one is optional and fails quietly.
//   Google Trends daily RSS for India (no key)
//   YouTube search for the brand's keywords, last 14 days, by views (YOUTUBE_API_KEY, free quota)
//   Reddit hot posts in wellness subreddits (no key; often blocked from cloud servers)

export interface TrendItem {
  title: string;
  source: "google" | "youtube" | "reddit";
  traffic?: string;
  url?: string;
  related?: string[];
  metric?: number;
  published?: string;
}

const strip = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();

export async function googleTrends(geo = "IN"): Promise<TrendItem[]> {
  try {
    const res = await fetch(`https://trends.google.com/trending/rss?geo=${geo}`, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0 StudioBot" } });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 25).map((m) => {
      const it = m[1];
      const get = (tag: string) => strip(it.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? "");
      return {
        title: get("title"),
        source: "google" as const,
        traffic: get("ht:approx_traffic"),
        url: get("ht:news_item_url") || undefined,
        related: [...it.matchAll(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/g)].map((x) => strip(x[1])).slice(0, 2),
        published: get("pubDate"),
      };
    });
  } catch {
    return [];
  }
}

export async function youtubeTrends(keywords: string[]): Promise<TrendItem[]> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return [];
  const after = new Date(Date.now() - 14 * 864e5).toISOString();
  const out: TrendItem[] = [];
  await Promise.all(
    keywords.slice(0, 3).map(async (kw) => {
      try {
        const q = new URLSearchParams({ part: "snippet", q: kw, type: "video", order: "viewCount", publishedAfter: after, regionCode: "IN", maxResults: "5", key });
        const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${q}`, { signal: AbortSignal.timeout(8000) });
        const j = await r.json();
        for (const it of j.items ?? []) {
          out.push({ title: strip(it.snippet.title), source: "youtube", url: `https://youtube.com/watch?v=${it.id.videoId}`, related: [kw, it.snippet.channelTitle], published: it.snippet.publishedAt });
        }
      } catch {}
    }),
  );
  return out;
}

export async function redditTrends(subs = ["wellness", "Ayurveda", "Meditation", "IndianFood"]): Promise<TrendItem[]> {
  const out: TrendItem[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        const r = await fetch(`https://www.reddit.com/r/${s}/top.json?t=week&limit=5`, { headers: { "User-Agent": "niraamaya-studio/2.0" }, signal: AbortSignal.timeout(6000) });
        if (!r.ok) return;
        const j = await r.json();
        for (const c of j.data?.children ?? []) {
          out.push({ title: c.data.title, source: "reddit", url: `https://reddit.com${c.data.permalink}`, metric: c.data.ups, related: [`r/${s}`] });
        }
      } catch {}
    }),
  );
  return out.sort((a, b) => (b.metric ?? 0) - (a.metric ?? 0)).slice(0, 10);
}

export async function allTrends(keywords: string[]) {
  const [google, youtube, reddit] = await Promise.all([googleTrends(), youtubeTrends(keywords), redditTrends()]);
  return { google, youtube, reddit, fetchedAt: new Date().toISOString() };
}
