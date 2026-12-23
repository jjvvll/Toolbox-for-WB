import type { NextConfig } from "next";

// Sent with every page and file. No script rules here: captured elements are previewed with their own
// scripts, and a preview inside a page has to follow that page's rules (the same goes for <base> and forms).
const SECURITY_HEADERS = [
  // No other site can show the Toolbox inside itself (the second line is for older browsers).
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  // Files are only used as the type the server says they are.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites see which site a visit came from (YouTube's player needs that), never the page.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // The background-save worker (public/sw.js): never cached, so a new version is picked up.
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  partialPrefetching: true,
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
