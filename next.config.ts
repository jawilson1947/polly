import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // mysql2 is a server-only Node package; keep it out of the bundler.
  serverExternalPackages: ["mysql2"],
  poweredByHeader: false,
  // The manifest download route reads these files at run time.
  outputFileTracingIncludes: { "/addin/manifest.xml": ["./addin/*.xml"] },
};

export default nextConfig;
