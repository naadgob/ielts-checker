import type { Metadata } from "next";
import { Lexend, Literata } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const ui = Lexend({ subsets: ["latin"], variable: "--font-ui" });
const reading = Literata({ subsets: ["latin"], variable: "--font-reading" });

export const metadata: Metadata = {
  title: "Idea to essay",
  description: "IELTS Writing Task 2 practice",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${reading.variable}`}>
      <body>{children}</body>
    </html>
  );
}
