import type { NextConfig } from "next";

const architectureWorkerFiles = [
  "./.architecture-worker/lib/architecture/worker.js",
  "./.architecture-worker/lib/architecture/graph-builder.js",
  "./node_modules/@devlaunch/architecture-core/dist/**/*",
  "./packages/architecture-core/dist/**/*",
  "./node_modules/typescript/lib/typescript.js",
  "./node_modules/typescript/package.json",
];

const nextConfig: NextConfig = {
  distDir: process.env.DEVLAUNCH_DIST_DIR || ".next",
  experimental: {
    agentUpgrade: "security",
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.simpleicons.org", pathname: "/**" }],
  },
  outputFileTracingIncludes: {
    "/api/v1/analysis/*/architecture": architectureWorkerFiles,
    "/api/v1/analysis/*/architecture/explain": architectureWorkerFiles,
    "/api/v1/analysis/*/architecture/pull-request": architectureWorkerFiles,
  },
};

export default nextConfig;
