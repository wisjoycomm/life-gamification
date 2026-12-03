import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

// The dom lib types `self` as Window, so the worker manifest is cast here.
const swScope = self as unknown as SerwistGlobalConfig & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

// ponytail: default runtime cache only. Add an offline fallback page when the app shell has one.
const serwist = new Serwist({
  precacheEntries: swScope.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();
