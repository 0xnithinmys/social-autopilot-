import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Azure App Service runs the standalone server (node server.js), like the main CloudSwift site.
  output: "standalone",
  // Native / Node-only packages stay out of the bundle.
  serverExternalPackages: ["pg", "sharp", "opentype.js", "@hyzyla/pdfium", "@electric-sql/pglite", "@electric-sql/pglite-socket"],
  // Brand fonts and logos are read from disk when images are rendered.
  outputFileTracingIncludes: {
    // The PDF reader runs in its own thread, so its files are named here.
    "/**": ["./assets/**/*", "./workers/**/*", "./db/schema.sql", "./node_modules/@electric-sql/pglite/**/*", "./node_modules/@electric-sql/pglite-socket/**/*", "./node_modules/@hyzyla/pdfium/package.json", "./node_modules/@hyzyla/pdfium/dist/index.esm.js", "./node_modules/@hyzyla/pdfium/dist/pdfium.wasm", "./node_modules/@hyzyla/pdfium/dist/vendor/**/*"],
  },
  poweredByHeader: false,
  // Testing Instagram from a computer needs a public address: a Cloudflare quick tunnel (docs/INSTAGRAM_AND_X_SETUP.md). Development only.
  allowedDevOrigins: ["*.trycloudflare.com"],
  // PDFs up to 10 MB, with a little room for the form around them.
  experimental: { serverActions: { bodySizeLimit: "11mb" }, proxyClientMaxBodySize: "11mb" },
  async headers() {
    return [
      {
        // Everything is behind a sign-in: keep it out of search engines.
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
