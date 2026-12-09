import localFont from "next/font/local";

// Self-hosted (same files the post renderer uses), so builds never depend on Google Fonts being reachable.
export const display = localFont({
  src: [
    { path: "../assets/fonts/CormorantGaramond-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../assets/fonts/CormorantGaramond-SemiBoldItalic.ttf", weight: "600", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
});

export const ui = localFont({
  src: [
    { path: "../assets/fonts/Inter-Regular.ttf", weight: "400", style: "normal" },
    { path: "../assets/fonts/Inter-SemiBold.ttf", weight: "600", style: "normal" },
  ],
  variable: "--font-ui",
  display: "swap",
});
