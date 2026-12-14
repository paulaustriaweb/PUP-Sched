import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // Dev-only "N" bubble: keep it off the sidebar's signed-in user card.
  devIndicators: { position: "bottom-right" },
  experimental: {
    agentUpgrade: false,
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
