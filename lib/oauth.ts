import crypto from "crypto";
import { appUrl } from "./auth";
import { readState, setTokens, signState } from "./vault";

// One-tap Connect flows. Each provider: build the consent URL, then trade the code for tokens and
// look up the account ids publishing needs. Tokens go to the encrypted vault.

export type Provider = "meta" | "linkedin" | "x" | "google";

const GRAPH = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v23.0"}`;
const redirect = (req: Request, p: Provider) => `${appUrl(req)}/api/connect/${p}/callback`;

async function j(res: Response) {
  const b = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(b?.error?.message || b?.error_description || b?.error || `HTTP ${res.status}`);
  return b;
}

export function authUrl(req: Request, p: Provider): string {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const state = signState({ p, v: verifier });
  const r = encodeURIComponent(redirect(req, p));
  switch (p) {
    case "meta": {
      const scope = "instagram_basic,instagram_content_publish,instagram_manage_insights,pages_show_list,pages_read_engagement,pages_manage_posts,business_management";
      return `https://www.facebook.com/${process.env.META_GRAPH_VERSION || "v23.0"}/dialog/oauth?client_id=${process.env.META_APP_ID}&redirect_uri=${r}&state=${state}&scope=${scope}`;
    }
    case "linkedin":
      return `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${process.env.LINKEDIN_CLIENT_ID}&redirect_uri=${r}&state=${state}&scope=${encodeURIComponent("openid profile w_member_social")}`;
    case "x": {
      const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
      return `https://x.com/i/oauth2/authorize?response_type=code&client_id=${process.env.X_CLIENT_ID}&redirect_uri=${r}&state=${state}&scope=${encodeURIComponent("tweet.read tweet.write users.read media.write offline.access")}&code_challenge=${challenge}&code_challenge_method=S256`;
    }
    case "google":
      return `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&access_type=offline&prompt=consent&client_id=${process.env.GOOGLE_CLIENT_ID}&redirect_uri=${r}&state=${state}&scope=${encodeURIComponent("https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly")}`;
  }
}

export function missingKeys(p: Provider): string[] {
  const need: Record<Provider, string[]> = {
    meta: ["META_APP_ID", "META_APP_SECRET"],
    linkedin: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
    x: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
    google: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  };
  return need[p].filter((k) => !process.env[k]);
}

export async function finish(req: Request, p: Provider, code: string, state: string): Promise<string> {
  const s = readState(state);
  if (!s || s.p !== p) throw new Error("This sign-in link expired. Try Connect again.");
  const now = new Date().toISOString();
  const r = redirect(req, p);
  if (p === "meta") {
    const short = await j(await fetch(`${GRAPH()}/oauth/access_token?client_id=${process.env.META_APP_ID}&client_secret=${process.env.META_APP_SECRET}&redirect_uri=${encodeURIComponent(r)}&code=${code}`));
    const long = await j(await fetch(`${GRAPH()}/oauth/access_token?grant_type=fb_exchange_token&client_id=${process.env.META_APP_ID}&client_secret=${process.env.META_APP_SECRET}&fb_exchange_token=${short.access_token}`));
    const pages = await j(await fetch(`${GRAPH()}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token=${long.access_token}`));
    const page = (pages.data ?? []).find((x: { instagram_business_account?: unknown }) => x.instagram_business_account) ?? pages.data?.[0];
    if (!page) throw new Error("No Facebook Page found on this account. Create a Page and link the Instagram account to it.");
    await setTokens("meta", {
      accessToken: long.access_token,
      connectedAt: now,
      name: page.name,
      account: { pageId: page.id, pageName: page.name, pageToken: page.access_token, igUserId: page.instagram_business_account?.id ?? "", igName: page.instagram_business_account?.username ?? "" },
    });
    return page.instagram_business_account ? `Instagram @${page.instagram_business_account.username} and ${page.name}` : page.name;
  }
  if (p === "linkedin") {
    const t = await j(await fetch("https://www.linkedin.com/oauth/v2/accessToken", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: r, client_id: process.env.LINKEDIN_CLIENT_ID!, client_secret: process.env.LINKEDIN_CLIENT_SECRET! }) }));
    const me = await j(await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } }));
    await setTokens("linkedin", { accessToken: t.access_token, expiresAt: new Date(Date.now() + t.expires_in * 1000).toISOString(), connectedAt: now, name: me.name, account: { urn: `urn:li:person:${me.sub}` } });
    return `LinkedIn (${me.name})`;
  }
  if (p === "x") {
    const basic = Buffer.from(`${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`).toString("base64");
    const t = await j(await fetch("https://api.x.com/2/oauth2/token", { method: "POST", headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: r, code_verifier: s.v }) }));
    const me = await j(await fetch("https://api.x.com/2/users/me", { headers: { Authorization: `Bearer ${t.access_token}` } }));
    await setTokens("x", { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: new Date(Date.now() + t.expires_in * 1000).toISOString(), connectedAt: now, name: `@${me.data.username}` });
    return `X (@${me.data.username})`;
  }
  const t = await j(await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: r, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET! }) }));
  const ch = await j(await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${t.access_token}` } }));
  const name = ch.items?.[0]?.snippet?.title ?? "YouTube";
  await setTokens("google", { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: new Date(Date.now() + t.expires_in * 1000).toISOString(), connectedAt: now, name });
  return `YouTube (${name})`;
}
