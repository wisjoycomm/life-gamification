import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { languageScript } from "../config/language";
import { defaultTheme } from "../config/themes";
import "./globals.css";
import "../config/themes/themes.css";
import "../ui/primitives/primitives.css";

export const metadata: Metadata = {
  title: "LifeOS RPG",
  description: "Local-first real-life RPG and habit tracker.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "LifeOS RPG", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f4efe6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme={defaultTheme} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: languageScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
