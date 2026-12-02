import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
};

const offlineSource = readFileSync(
  resolve(process.cwd(), "src/app/offline/page.tsx"),
);
const offlineRevision = createHash("sha256")
  .update(offlineSource)
  .digest("hex");

const withSerwist = withSerwistInit({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  manifestTransforms: [
    async (entries) => ({
      manifest: [
        ...entries,
        {
          url: "/offline",
          revision: offlineRevision,
          size: offlineSource.byteLength,
        },
      ],
      warnings: [],
    }),
  ],
});

export default withSerwist(nextConfig);
