import type { Metadata, Viewport } from "next";
import { Commissioner, Literata } from "next/font/google";
import type { ReactNode } from "react";
import { DraftSync } from "@/components/DraftSync/DraftSync";
import "./globals.css";

const ui = Commissioner({ subsets: ["latin", "cyrillic"], variable: "--font-ui" });
const reading = Literata({ subsets: ["latin", "cyrillic"], axes: ["opsz"], variable: "--font-reading" });

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFDD33" },
    { media: "(prefers-color-scheme: dark)", color: "#14171C" },
  ],
};
export const metadata: Metadata = {
  title: "Idea to essay",
  icons: { icon: "data:," },
  description: "IELTS Writing Task 2 practice",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${reading.variable}`}>
      <body><DraftSync />{children}</body>
    </html>
  );
}
