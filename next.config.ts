import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // mysql2 is a server-only Node package; keep it out of the bundler.
  serverExternalPackages: ["mysql2"],
  poweredByHeader: false,
  // The add-in download routes read these files at run time.
  outputFileTracingIncludes: {
    "/addin/manifest.xml": ["./addin/*.xml"],
    "/addin/setup-windows": ["./addin/*.xml"],
  },
};

export default nextConfig;
