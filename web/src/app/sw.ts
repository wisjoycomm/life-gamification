import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

// The dom lib types `self` as Window, so the worker manifest is cast here.
const swScope = self as unknown as SerwistGlobalConfig & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

const serwist = new Serwist({
  precacheEntries: swScope.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // The default rules keep a copy of API answers, which would outlive the sign-in on a shared computer.
    { matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"), handler: new NetworkOnly() },
    ...defaultCache,
  ],
  // Pages come from the network first. Without one, any page opens the app, which is all on the start page. It has
  // its own address here: stored as "/", the copy would also answer online and keep showing the previous version.
  fallbacks: { entries: [{ url: "/?offline", matcher: ({ request }) => request.destination === "document" }] },
});

serwist.addEventListeners();
