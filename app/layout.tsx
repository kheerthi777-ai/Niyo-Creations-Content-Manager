import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Niraamaya Studio", description: "Content calendar to Instagram posts" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#3A1E52" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="bar">
          <a href="/" className="brand">
            NIRAAMAYA <span>Studio</span>
          </a>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
