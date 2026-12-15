import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Keep the dev overlay out of screenshots and screen recordings.
  devIndicators: false,
  // Pin the workspace root: this project lives inside a home directory that has
  // its own stray package-lock.json, which Turbopack would otherwise treat as
  // the root.
  turbopack: {
    root: fileURLToPath(new URL(".", import.meta.url)),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "microphone=(), camera=(), geolocation=(self)",
      },
    ];
    // Clickjacking protection is set per page, not globally: the agentic page's
    // action bridge under /agent/bridge/ is loaded in a hidden frame by other
    // agentic sites, so it must stay frameable.
    const page = [
      ...base,
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      { source: "/", headers: page },
      { source: "/architecture", headers: page },
      { source: "/console", headers: page },
      { source: "/dashboard", headers: page },
      { source: "/ask", headers: page },
      { source: "/reports/:publicId", headers: page },
      // Public agent files: readable by any origin's browser, so another agentic
      // site can load and run this network (Open Agentic Web spec section 3.3).
      ...[
        "/agent-manifest.json",
        "/civicpulse.network.json",
        "/links.json",
        "/agent-mcp.json",
        "/.well-known/:path*",
      ].map((source) => ({
        source,
        headers: [
          ...base,
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
        ],
      })),
      // The action bridge runs on this site's origin, inside a partner's hidden frame.
      {
        source: "/bridge/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Content-Security-Policy", value: "frame-ancestors *" },
        ],
      },
    ];
  },
};

export default nextConfig;
