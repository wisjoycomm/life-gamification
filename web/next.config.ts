import { randomUUID } from "node:crypto";
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

/** `LIFEOS_APP=1`: files for the phone app (mobile/), which has them inside and needs no web server. */
const phoneApp = process.env.LIFEOS_APP === "1";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: phoneApp || process.env.NODE_ENV !== "production",
  // The default reloads the page when the connection returns, which throws away text the player is typing.
  // The app syncs by itself then (src/store/syncWorker.ts).
  reloadOnOnline: false,
  // The page to open without a connection (src/app/sw.ts). A new ID in every build, because it names that build's files.
  additionalPrecacheEntries: [{ url: "/?offline", revision: randomUUID() }],
});

const nextConfig: NextConfig = {
  // "standalone" is only for the Docker image: a server that carries its own packages. `next start` does not support it.
  output: phoneApp ? "export" : process.env.NEXT_STANDALONE ? "standalone" : undefined,
  // A folder of its own, so that it does not replace a build of the web app.
  distDir: phoneApp ? "out-app" : undefined,
  // Read by src/platform. The build puts the value in the code, so the web app carries nothing of the phone app.
  env: { NEXT_PUBLIC_LIFEOS_APP: phoneApp ? "1" : "" },
  reactStrictMode: true,
  allowedDevOrigins: ["192.168.1.26", "192.168.100.10"],
  devIndicators: false,
};

export default withSerwist(nextConfig);
