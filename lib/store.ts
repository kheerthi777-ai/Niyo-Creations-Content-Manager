import { promises as fs } from "fs";
import path from "path";
import { del, list, put } from "@vercel/blob";
import type { Post } from "./types";
import { normalizePost } from "./normalize";

// Storage: Vercel Blob in the cloud, a local ./.data folder in development.
// Each save writes a new uniquely named JSON file and removes the older ones, so reads
// never hit a stale CDN cache.

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const LOCAL = path.join(process.cwd(), ".data");

async function listAll(prefix: string) {
  const blobs: { pathname: string; url: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const res = await list({ prefix, cursor, limit: 1000 });
    blobs.push(...res.blobs);
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor);
  return blobs;
}

export async function listPosts(): Promise<Post[]> {
  let posts: Post[] = [];
  if (useBlob()) {
    const blobs = await listAll("posts/");
    const latest = new Map<string, (typeof blobs)[number]>();
    for (const b of blobs) {
      const id = b.pathname.split("/")[1];
      const cur = latest.get(id);
      if (!cur || b.uploadedAt > cur.uploadedAt) latest.set(id, b);
    }
    posts = await Promise.all(
      [...latest.values()].map(async (b) => (await fetch(b.url, { cache: "no-store" })).json() as Promise<Post>),
    );
  } else {
    const dir = path.join(LOCAL, "posts");
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    posts = await Promise.all(
      files.filter((f) => f.endsWith(".json")).map(async (f) => JSON.parse(await fs.readFile(path.join(dir, f), "utf8"))),
    );
  }
  posts = posts.map(normalizePost);
  return posts.sort((a, b) => dayNum(a.day) - dayNum(b.day) || a.id.localeCompare(b.id));
}

function dayNum(day: string) {
  const n = parseInt(String(day).replace(/\D+/g, ""), 10);
  return Number.isFinite(n) ? n : 9999;
}

export async function getPost(id: string): Promise<Post | null> {
  if (useBlob()) {
    const blobs = await listAll(`posts/${id}/`);
    if (!blobs.length) return null;
    blobs.sort((a, b) => +b.uploadedAt - +a.uploadedAt);
    return normalizePost(await (await fetch(blobs[0].url, { cache: "no-store" })).json());
  }
  try {
    return normalizePost(JSON.parse(await fs.readFile(path.join(LOCAL, "posts", `${id}.json`), "utf8")));
  } catch {
    return null;
  }
}

export async function savePost(post: Post): Promise<Post> {
  if (useBlob()) {
    const old = await listAll(`posts/${post.id}/`);
    await put(`posts/${post.id}/${Date.now()}.json`, JSON.stringify(post), {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: true,
    });
    if (old.length) await del(old.map((b) => b.url));
  } else {
    await fs.mkdir(path.join(LOCAL, "posts"), { recursive: true });
    await fs.writeFile(path.join(LOCAL, "posts", `${post.id}.json`), JSON.stringify(post, null, 2));
  }
  return post;
}

export async function deletePost(id: string) {
  if (useBlob()) {
    const blobs = await listAll(`posts/${id}/`);
    if (blobs.length) await del(blobs.map((b) => b.url));
  } else {
    await fs.rm(path.join(LOCAL, "posts", `${id}.json`), { force: true });
  }
}

/** Stores an image and returns a URL the app can load it from. */
export async function saveImage(name: string, data: Buffer, contentType: string): Promise<string> {
  if (useBlob()) {
    const res = await put(`images/${name}`, data, { access: "public", contentType, addRandomSuffix: true });
    return res.url;
  }
  const dir = path.join(LOCAL, "images");
  await fs.mkdir(dir, { recursive: true });
  const ext = contentType.includes("jpeg") ? "jpg" : "png";
  const file = `${name}-${Date.now()}.${ext}`;
  await fs.writeFile(path.join(dir, file), data);
  return `/api/file/images/${file}`;
}

export async function deleteImage(url?: string) {
  if (!url) return;
  if (url.startsWith("/api/file/")) {
    await fs.rm(path.join(LOCAL, url.replace("/api/file/", "")), { force: true });
  } else if (useBlob()) {
    await del(url).catch(() => {});
  }
}

export async function readLocalFile(rel: string): Promise<Buffer | null> {
  const full = path.join(LOCAL, rel);
  if (!full.startsWith(LOCAL + path.sep)) return null;
  return fs.readFile(full).catch(() => null);
}

// Generic JSON documents (brand settings, encrypted channel tokens, caches), versioned the same way as posts.
export async function getDoc<T>(key: string): Promise<T | null> {
  if (useBlob()) {
    const blobs = await listAll(`docs/${key}/`);
    if (!blobs.length) return null;
    blobs.sort((a, b) => +b.uploadedAt - +a.uploadedAt);
    return (await fetch(blobs[0].url, { cache: "no-store" })).json();
  }
  try {
    return JSON.parse(await fs.readFile(path.join(LOCAL, "docs", `${key}.json`), "utf8"));
  } catch {
    return null;
  }
}

export async function saveDoc<T>(key: string, value: T): Promise<T> {
  if (useBlob()) {
    const old = await listAll(`docs/${key}/`);
    await put(`docs/${key}/${Date.now()}.json`, JSON.stringify(value), {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: true,
    });
    if (old.length) await del(old.map((b) => b.url));
  } else {
    await fs.mkdir(path.join(LOCAL, "docs"), { recursive: true });
    await fs.writeFile(path.join(LOCAL, "docs", `${key}.json`), JSON.stringify(value, null, 2));
  }
  return value;
}

export const cloudStorage = useBlob;
