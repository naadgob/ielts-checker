"use client";

import { Failure } from "@/components/Failure/Failure";
import { fonts } from "./fonts";
import "./globals.css";

/** Shown instead of the root layout, so it brings its own page. */
export default function GlobalError() {
  return <html lang="en" className={fonts}>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>Idea to essay</title>
    </head>
    <body><Failure /></body>
  </html>;
}
