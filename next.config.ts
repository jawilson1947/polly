import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // mysql2 is a server-only Node package; keep it out of the bundler.
  serverExternalPackages: ["mysql2"],
  poweredByHeader: false,
  // Polly's address before poll-y.com. Its pages forward to the new one, so old links and
  // printed codes still work. Add-ins installed before the move still load from it, so
  // everything they use (and Clover's payment notices) is left alone.
  async redirects() {
    const moved = {
      has: [{ type: "host" as const, value: "polly.oucsda.org" }],
      permanent: false,
    };
    return [
      { ...moved, source: "/:path((?!api/|addin/|_next/|brand/|fonts/|login).*)", destination: "https://poll-y.com/:path" },
      // The add-in's sign-in window has to finish on the address it started from.
      { ...moved, source: "/login", missing: [{ type: "query", key: "next", value: "/addin/.*" }], destination: "https://poll-y.com/login" },
    ];
  },
  // The add-in download routes read these files at run time.
  outputFileTracingIncludes: {
    "/addin/manifest.xml": ["./addin/*.xml"],
    "/addin/setup-windows": ["./addin/*.xml"],
  },
};

export default nextConfig;
