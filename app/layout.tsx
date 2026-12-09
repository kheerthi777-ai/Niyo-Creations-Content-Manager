import type { Metadata, Viewport } from "next";
import Shell from "@/components/Shell";
import { display, ui } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Niraamaya Studio",
  description: "Plan, create, animate and publish Niraamaya's content everywhere.",
  appleWebApp: { capable: true, title: "Niraamaya", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#120a1c", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${ui.variable}`}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
