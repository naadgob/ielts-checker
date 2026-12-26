import { Commissioner, Literata } from "next/font/google";

const ui = Commissioner({ subsets: ["latin", "cyrillic"], variable: "--font-ui" });
const reading = Literata({ subsets: ["latin", "cyrillic"], axes: ["opsz"], variable: "--font-reading" });

export const fonts = `${ui.variable} ${reading.variable}`;
