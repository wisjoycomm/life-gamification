import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { languageScript } from "../config/language";
import { buildCsp } from "../csp";
import { isApp } from "../platform";
import "./globals.css";
import "../config/themes/themes.css";
import "../ui/primitives/primitives.css";

export const metadata: Metadata = {
  title: "LifeOS RPG",
  description: "Focus, grow a tree, and keep what matters to you.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "LifeOS RPG", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f4efe6",
  width: "device-width",
  initialScale: 1,
  // The phone app reaches behind the clock and the navigation bar. The styles keep the edges free (safe-area-inset).
  ...(isApp && { viewportFit: "cover" }),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* On the web the server sends this as a header (proxy.ts). The phone app has no server. */}
        {isApp && <meta httpEquiv="Content-Security-Policy" content={buildCsp(true)} />}
        <script dangerouslySetInnerHTML={{ __html: languageScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
