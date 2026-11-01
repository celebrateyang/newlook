import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permit isolated verification without replacing a running dev server's .next directory.
  distDir: process.env.NEWSELF_BUILD_DIR === "build" ? "build" : ".next",
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
      ],
    }];
  },
};

export default nextConfig;
