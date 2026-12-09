"use client";

import { useCallback, useEffect, useState } from "react";
import type { Post } from "./types";

// Client helpers: JSON fetch with the studio passcode attached, a tiny toast bus, and data hooks.

export function passcode() {
  return typeof window === "undefined" ? "" : localStorage.getItem("studio-key") || "";
}
export function setPasscode(v: string) {
  localStorage.setItem("studio-key", v);
}

export async function api<T = unknown>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  const key = passcode();
  if (key) headers["x-studio-key"] = key;
  const res = await fetch(url, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (${res.status})`) as Error & { code?: string };
    err.code = body?.code;
    throw err;
  }
  return body as T;
}

type Toast = { id: number; text: string; err?: boolean };
let listeners: ((t: Toast | null) => void)[] = [];
export function toast(text: string, err = false) {
  const t = { id: Date.now(), text, err };
  listeners.forEach((l) => l(t));
}
export function useToast() {
  const [t, setT] = useState<Toast | null>(null);
  useEffect(() => {
    const l = (x: Toast | null) => setT(x);
    listeners.push(l);
    return () => {
      listeners = listeners.filter((y) => y !== l);
    };
  }, []);
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => setT(null), t.err ? 6000 : 3200);
    return () => clearTimeout(h);
  }, [t]);
  return t;
}

const cache: Record<string, unknown> = {};
export function useData<T>(url: string | null, initial?: T) {
  const [data, setData] = useState<T | undefined>((url ? (cache[url] as T | undefined) : undefined) ?? initial);
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    try {
      const d = await api<T>(url);
      cache[url] = d;
      setData(d);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, setData, loading, error, reload: load };
}

export const usePosts = () => useData<Post[]>("/api/posts", []);

// IST helpers for display
export function istYmd(d: Date | string) {
  return new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
}
export function fmtWhen(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
export function fmtTime(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
}
export function daysUntil(ymd: string) {
  const today = istYmd(new Date());
  return Math.round((Date.parse(ymd) - Date.parse(today)) / 864e5);
}

/** Pointer-follow shine for .shine surfaces. */
export function shineMove(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}
