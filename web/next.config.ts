import { randomUUID } from "node:crypto";
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  // The default reloads the page when the connection returns, which throws away text the player is typing.
  // The app syncs by itself then (src/store/syncWorker.ts).
  reloadOnOnline: false,
  // The page to open without a connection (src/app/sw.ts). A new ID in every build, because it names that build's files.
  additionalPrecacheEntries: [{ url: "/?offline", revision: randomUUID() }],
});

const nextConfig: NextConfig = {
  // Only for the Docker image: a server that carries its own packages. `next start` does not support it.
  output: process.env.NEXT_STANDALONE ? "standalone" : undefined,
  reactStrictMode: true,
  allowedDevOrigins: ["192.168.1.26", "192.168.100.10"],
  devIndicators: false,
};

export default withSerwist(nextConfig);
