import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Portal pages are prerendered, and Next.js marks them cacheable by shared
  // caches for a year. Azure's edge then answers without running src/proxy.ts,
  // which skips the login redirects, so keep these pages out of shared caches.
  async headers() {
    return [
      {
        source: "/section/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-cache" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
