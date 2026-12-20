import { cssVariables, palette } from "@parentos/design-tokens";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import type { ReactNode } from "react";
import { site } from "@/lib/site";
import "./globals.css";
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "ParentOS: every part of your child's world, together", template: "%s | ParentOS" },
  description: "One private place for school notices, pickups, records, expenses and the people you trust.",
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
  openGraph: { siteName: "ParentOS", type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: palette.light.bg },
    { media: "(prefers-color-scheme: dark)", color: palette.dark.bg },
  ],
};
const css = `:root{${cssVariables(palette.light)}}@media(prefers-color-scheme:dark){:root:not([data-theme=light]){${cssVariables(palette.dark)}}}:root[data-theme=dark]{${cssVariables(palette.dark)};color-scheme:dark}:root[data-theme=light]{color-scheme:light}`;
export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={display.variable} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
