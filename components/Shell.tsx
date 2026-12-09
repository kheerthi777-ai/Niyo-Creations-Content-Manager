"use client";

import { Activity, CalendarDays, Clapperboard, Flower2, Plus, Radio, Search, Sparkles, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { upcomingFestivals } from "@/lib/festivals";
import { useToast } from "@/lib/client";
import { LotusMark } from "./glyphs";

const NAV = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/create", label: "Create", icon: Plus, create: true },
  { href: "/motion", label: "Motion", icon: Clapperboard },
  { href: "/pulse", label: "Pulse", icon: Activity },
  { href: "/brand", label: "Brand", icon: Flower2 },
  { href: "/channels", label: "Channels", icon: Radio },
];

const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const t = useToast();

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const ext = () => setOpen(true);
    window.addEventListener("keydown", k);
    window.addEventListener("open-palette", ext);
    return () => {
      window.removeEventListener("keydown", k);
      window.removeEventListener("open-palette", ext);
    };
  }, []);

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <Link href="/" className="logo" aria-label="Niraamaya Studio">
          <LotusMark size={34} />
        </Link>
        {NAV.map(({ href, label, icon: Icon, create }) => (
          <Link key={href} href={href} data-on={isOn(path, href) ? 1 : 0} className={create ? "create" : ""} aria-label={label}>
            <Icon size={create ? 22 : 20} strokeWidth={create ? 2.4 : 1.8} />
            {!create && label}
          </Link>
        ))}
        <div className="spacer" />
        <button className="btn ghost icon" onClick={() => setOpen(true)} aria-label="Ask Lotus (Ctrl K)">
          <Sparkles size={18} />
        </button>
      </nav>

      <div className="stage">{children}</div>

      <nav className="dock" aria-label="Main">
        {NAV.filter((n) => ["/", "/plan", "/create", "/motion", "/pulse"].includes(n.href)).map(({ href, label, icon: Icon, create }) => (
          <Link key={href} href={href} data-on={isOn(path, href) ? 1 : 0} className={create ? "orb" : ""} aria-label={label}>
            <Icon size={create ? 26 : 21} strokeWidth={create ? 2.4 : 1.8} />
          </Link>
        ))}
      </nav>

      {open && <Palette onClose={() => setOpen(false)} />}
      {t && (
        <div key={t.id} className={`toast ${t.err ? "err" : ""}`} role="status">
          {t.text}
        </div>
      )}
    </div>
  );
}

export function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <Link href="/" className="mark">
        <LotusMark size={26} />
        <b>NIRAAMAYA</b>
        <span>Studio</span>
      </Link>
      <div className="row">
        {children}
        <button className="ask" onClick={() => window.dispatchEvent(new Event("open-palette"))}>
          <Search size={16} /> <span>Ask Lotus</span> <kbd>⌘K</kbd>
        </button>
      </div>
    </header>
  );
}

type Cmd = { group: string; label: string; hint?: string; run: () => void };

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const go = (href: string) => () => {
    router.push(href);
    onClose();
  };
  const cmds: Cmd[] = useMemo(() => {
    const fest = upcomingFestivals(new Date(), 90).slice(0, 8);
    return [
      { group: "Make", label: "New post for every channel", hint: "Create", run: go("/create") },
      { group: "Make", label: "Turn a still into a looping clip", hint: "Motion", run: go("/motion?mode=loop") },
      { group: "Make", label: "Storyboard a 12-second reel from a prompt", hint: "Motion", run: go("/motion?mode=story") },
      { group: "Make", label: "Cut a song into daily 15-second reels", hint: "Motion", run: go("/motion?mode=clips") },
      { group: "Make", label: "Suggest this week's posts", hint: "Lotus", run: go("/?suggest=1") },
      ...fest.map((f) => ({ group: "Festivals", label: `Plan for ${f.name}`, hint: f.date, run: go(`/create?festival=${f.id}`) })),
      ...fest.slice(0, 4).map((f) => ({ group: "Festivals", label: `${f.name} motion poster`, hint: f.date, run: go(`/motion?mode=story&festival=${f.id}`) })),
      { group: "Know", label: "Best time to post", hint: "Pulse", run: go("/pulse#muhurat") },
      { group: "Know", label: "What's trending in India", hint: "Pulse", run: go("/pulse#trends") },
      { group: "Know", label: "What the field wants", hint: "Pulse", run: go("/pulse#field") },
      { group: "Go", label: "Plan calendar", run: go("/plan") },
      { group: "Go", label: "Brand looks and voice", run: go("/brand") },
      { group: "Go", label: "Connect channels", run: go("/channels") },
      { group: "Go", label: "Import the Excel calendar", run: go("/plan?import=1") },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const list = cmds.filter((c) => !q || (c.label + " " + c.group + " " + (c.hint ?? "")).toLowerCase().includes(q.toLowerCase()));
  const ask = q.trim().length > 3 ? [{ group: "Ask Lotus", label: `Ideas for “${q.trim()}”`, hint: "AI", run: go(`/?suggest=1&focus=${encodeURIComponent(q.trim())}`) }] : [];
  const all = [...ask, ...list];

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="palette" role="dialog" aria-label="Ask Lotus">
        <Sparkles size={20} className="ic" />
        <input
          ref={input}
          value={q}
          placeholder="Ask Lotus, or jump anywhere…"
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setSel((s) => Math.min(all.length - 1, s + 1));
            if (e.key === "ArrowUp") setSel((s) => Math.max(0, s - 1));
            if (e.key === "Enter") all[sel]?.run();
          }}
        />
        <ul>
          {all.map((c, i) => (
            <div key={c.group + c.label}>
              {(i === 0 || all[i - 1].group !== c.group) && <div className="group">{c.group}</div>}
              <li data-on={i === sel ? 1 : 0} onMouseEnter={() => setSel(i)} onClick={c.run}>
                {c.label}
                {c.hint && <small>{c.hint}</small>}
              </li>
            </div>
          ))}
        </ul>
      </div>
    </>
  );
}
