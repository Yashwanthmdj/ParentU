import { cssVariables, palette } from "@parentos/design-tokens";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
export const metadata: Metadata = { title: "ParentOS admin", robots: { index: false, follow: false }, icons: { icon: "/icon.svg" } };
const css = `:root{${cssVariables(palette.light)}}@media(prefers-color-scheme:dark){:root{${cssVariables(palette.dark)}}}`;
export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
