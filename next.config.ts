import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: import.meta.dirname },
  // Otherwise "next dev" rewrites our AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The local database loads its own files, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // The dev log must not show students' codes or names.
  logging: { serverFunctions: false, incomingRequests: { ignore: [/\/join\//] } },
};

export default config;
