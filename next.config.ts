import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // mysql2 is a server-only Node package; keep it out of the bundler.
  serverExternalPackages: ["mysql2"],
  poweredByHeader: false,
};

export default nextConfig;
