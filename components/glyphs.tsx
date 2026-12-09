import type { Channel } from "@/lib/types";

// Simple original channel marks (not the platforms' logos), legible at 13–18px.
export function ChannelGlyph({ id }: { id: Channel }) {
  const p = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (id) {
    case "instagram":
      return (<svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" /></svg>);
    case "facebook":
      return (<svg {...p}><path d="M14.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4A21 21 0 0 0 15.3 4c-2.3 0-3.9 1.4-3.9 4v2.5H9v3h2.4V21" /></svg>);
    case "linkedin":
      return (<svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 10.5V16M8 7.8v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.3-2.6s2.2.9 2.2 2.6V16" /></svg>);
    case "x":
      return (<svg {...p}><path d="M4.5 4.5l15 15M19.5 4.5l-6.2 7M10.7 13.5L4.5 19.5" /></svg>);
    case "threads":
      return (<svg {...p}><path d="M16.5 11.2c-.4-2.4-2-3.7-4.3-3.7-2.6 0-4.3 2-4.3 4.6s1.7 4.6 4.3 4.6c2.1 0 3.6-1 3.6-2.7 0-1.9-1.9-2.6-4-2.3-1.6.2-2.4 1-2.4 2" /><path d="M12 21a9 9 0 1 1 8.4-5.8" /></svg>);
    case "youtube":
      return (<svg {...p}><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10.5 9.5v5l4-2.5z" fill="currentColor" /></svg>);
    case "youtube_community":
      return (<svg {...p}><path d="M4 5.5h16v10H9l-5 4z" /><path d="M8.5 10.5h7" /></svg>);
    case "pinterest":
      return (<svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M11 9.5c.4-1 1.3-1.5 2.3-1.3 1.7.3 2.3 2.4 1.3 4-.7 1-2 1.2-2.8.5M11.8 11.5L10 19" /></svg>);
  }
}

export function LotusMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className={className} aria-hidden>
      <path d="M100 150 C70 120 70 80 100 40 C130 80 130 120 100 150Z" fill="#FFFDF6" stroke="#D4AF37" strokeWidth="5" />
      <path d="M100 150 C60 140 35 110 30 75 C65 80 90 105 100 150Z" fill="#9B6FC4" stroke="#D4AF37" strokeWidth="5" />
      <path d="M100 150 C140 140 165 110 170 75 C135 80 110 105 100 150Z" fill="#9B6FC4" stroke="#D4AF37" strokeWidth="5" />
      <path d="M100 150 C75 150 45 145 20 130 C50 118 80 128 100 150Z" fill="#FFD200" stroke="#D4AF37" strokeWidth="5" />
      <path d="M100 150 C125 150 155 145 180 130 C150 118 120 128 100 150Z" fill="#FFD200" stroke="#D4AF37" strokeWidth="5" />
    </svg>
  );
}
