import type { Metadata } from "next";

// Not "no-referrer": with it the browser sends "Origin: null" from forms, and they would be refused.
export const privateMetadata: Metadata = { robots: { index: false, follow: false }, referrer: "same-origin" };
