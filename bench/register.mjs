// Node runs TypeScript itself, but does not know "@/" or imports without ".ts". Same as scripts/compare-reviews.mjs.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
const bench = new URL("./", import.meta.url).href;
const ours = [src.href, bench];

registerHooks({
  resolve(specifier, context, next) {
    const path = specifier.startsWith("@/") ? new URL(specifier.slice(2), src)
      : specifier.startsWith(".") && ours.some(root => context.parentURL?.startsWith(root))
        ? new URL(specifier, context.parentURL) : null;
    const file = path && [".ts", "/index.ts"].map(end => path.href + end).find(href => existsSync(new URL(href)));
    if (file) return { url: file, format: "module-typescript", shortCircuit: true };
    const result = next(specifier, context);
    // The script that is started: without this Node warns that package.json names no module type.
    return result.url.startsWith(bench) && result.url.endsWith(".ts") ? { ...result, format: "module-typescript" } : result;
  },
});
