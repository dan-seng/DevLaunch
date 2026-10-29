import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.simpleicons.org", pathname: "/**" }],
  },
  outputFileTracingIncludes: {
    "/api/v1/analysis/*/architecture": [
      "./.architecture-worker/lib/architecture/worker.js",
      "./.architecture-worker/lib/architecture/graph-builder.js",
      "./.architecture-worker/lib/architecture/parser.js",
      "./.architecture-worker/lib/architecture/resolver.js",
      "./.architecture-worker/lib/architecture/snapshot.js",
      "./.architecture-worker/lib/architecture/cycles.js",
      "./.architecture-worker/lib/architecture/budget.js",
      "./.architecture-worker/lib/architecture/version.js",
      "./.architecture-worker/lib/repository-path.js",
      "./node_modules/typescript/lib/typescript.js",
      "./node_modules/typescript/package.json",
    ],
  },
};

export default nextConfig;
