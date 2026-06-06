import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / CJS server libs that must load from node_modules at runtime
  // (pdfkit reads its built-in font data via __dirname; sharp ships native binaries).
  serverExternalPackages: ["pdfkit", "sharp"],
};

export default nextConfig;
