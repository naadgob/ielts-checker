import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  // Next resolves "server-only" itself; tests need the same empty module.
  resolve: { alias: { "@": path("./src"), "server-only": path("./node_modules/next/dist/compiled/server-only/empty.js") } },
  // Each file starts its own local database: that takes seconds, and many at once do not fit in 8 GB of memory.
  test: { include: ["src/**/*.test.ts", "bench/**/*.test.ts"], maxWorkers: 2, testTimeout: 60_000, hookTimeout: 60_000 },
});
