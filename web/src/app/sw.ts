import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry } from "serwist";
import { NetworkOnly, Serwist } from "serwist";
import { readReminder } from "../store/reminder-text";

type WorkerEvent = Event & { waitUntil: (work: Promise<unknown>) => void; notification: Notification };
type AppWindow = { focus: () => Promise<unknown> };
// The dom lib types `self` as Window, so what the worker has instead is cast here.
const swScope = self as unknown as {
  registration: ServiceWorkerRegistration;
  clients: { matchAll: (options: { type: "window" }) => Promise<AppWindow[]>; openWindow: (url: string) => Promise<unknown> };
  addEventListener: (type: "push" | "notificationclick", listener: (event: WorkerEvent) => void) => void;
};

const serwist = new Serwist({
  // The build looks for the text "self.__SW_MANIFEST" and puts the list of files there, so `self` has no other name here.
  precacheEntries: (self as unknown as { __SW_MANIFEST?: (PrecacheEntry | string)[] }).__SW_MANIFEST,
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

// The server only says that it is time (server/internal/api/push.go). What to say is known on this device alone.
swScope.addEventListener("push", (event) => event.waitUntil(readReminder().then(({ lang, body }) =>
  // `renotify`: it rings again when yesterday's is still there, whose place it takes.
  swScope.registration.showNotification("LifeOS RPG",
    { body, lang, icon: "/icons/icon-192.png", tag: "reminder", renotify: true } as NotificationOptions))));

swScope.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // An open app stays where it is: leaving a Focus session costs its tree.
  event.waitUntil(swScope.clients.matchAll({ type: "window" }).then(([open]) => open ? open.focus() : swScope.clients.openWindow("/#plan")));
});
