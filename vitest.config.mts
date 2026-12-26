import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  // Next resolves "server-only" itself; tests need the same empty module.
  resolve: { alias: { "@": path("./src"), "server-only": path("./node_modules/next/dist/compiled/server-only/empty.js") } },
  // The first start of the local database takes seconds.
  test: { include: ["src/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 30_000 },
});
