import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { DraftSync } from "@/components/DraftSync/DraftSync";
import { barColours, themeScript } from "@/lib/theme";
import { getStudent } from "@/server/auth/request";
import { fonts } from "./fonts";
import "./globals.css";

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: barColours.light },
    { media: "(prefers-color-scheme: dark)", color: barColours.dark },
  ],
};
export const metadata: Metadata = {
  title: "Idea to essay",
  icons: { icon: "data:," },
  description: "IELTS Writing practice",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The browser keeps and sends the work under this id. If the database fails here,
  // the failure page is shown: a page without the id would look as if all the work was gone.
  const student = await getStudent();
  return (
    // The head script may add data-theme before React takes the page over.
    <html lang="en" className={fonts} data-student={student?.id} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><DraftSync />{children}</body>
    </html>
  );
}
