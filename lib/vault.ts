import crypto from "crypto";
import { getDoc, saveDoc } from "./store";
import type { Channel } from "./types";

// Channel tokens obtained through the in-app Connect buttons are stored encrypted (AES-256-GCM)
// with a key derived from STUDIO_SECRET. Without STUDIO_SECRET, nothing is stored and Connect is off.

export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  /** Account ids the publisher needs (IG user id, page id, person URN, …). */
  account?: Record<string, string>;
  name?: string;
  connectedAt: string;
}

type Vault = Partial<Record<Channel | "meta" | "google", string>>;

const key = () => {
  const s = process.env.STUDIO_SECRET;
  return s ? crypto.createHash("sha256").update(s).digest() : null;
};

export const vaultReady = () => Boolean(key());

function enc(obj: unknown) {
  const k = key()!;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

function dec<T>(s: string): T | null {
  try {
    const k = key()!;
    const [iv, tag, data] = s.split(".").map((p) => Buffer.from(p, "base64"));
    const d = crypto.createDecipheriv("aes-256-gcm", k, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

export async function getTokens(name: keyof Vault): Promise<Tokens | null> {
  if (!key()) return null;
  const v = (await getDoc<Vault>("vault")) ?? {};
  return v[name] ? dec<Tokens>(v[name]!) : null;
}

export async function setTokens(name: keyof Vault, t: Tokens | null) {
  if (!key()) throw new Error("Set STUDIO_SECRET in Vercel first.");
  const v = (await getDoc<Vault>("vault")) ?? {};
  if (t) v[name] = enc(t);
  else delete v[name];
  await saveDoc("vault", v);
}

/** Short-lived signed state for OAuth redirects (CSRF protection + PKCE verifier). */
export function signState(payload: Record<string, string>) {
  const body = Buffer.from(JSON.stringify({ ...payload, t: Date.now() })).toString("base64url");
  const sig = crypto.createHmac("sha256", key()!).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readState(state: string): Record<string, string> | null {
  const [body, sig] = state.split(".");
  if (!body || !sig || !key()) return null;
  const good = crypto.createHmac("sha256", key()!).update(body).digest("base64url");
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  const data = JSON.parse(Buffer.from(body, "base64url").toString());
  if (Date.now() - data.t > 15 * 60e3) return null;
  return data;
}
