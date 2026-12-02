/// <reference lib="webworker" />

import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
  type PrecacheEntry,
  type SerwistGlobalConfig,
} from "serwist";
import { z } from "zod";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[];
  }
}

declare const self: ServiceWorkerGlobalScope;

const pushPayloadSchema = z.object({
  title: z.string().min(1),
  body: z.string(),
  url: z.string().min(1),
});

const notificationDataSchema = z.object({
  url: z.string().min(1),
});

export type PushPayload = z.infer<typeof pushPayloadSchema>;

interface JsonPushData {
  json(): unknown;
}

export function parsePushPayload(data: JsonPushData | null): PushPayload | null {
  if (!data) {
    return null;
  }

  try {
    const result = pushPayloadSchema.safeParse(data.json());
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function isBypassedPath(pathname: string): boolean {
  return (
    pathname === "/tv" ||
    pathname.startsWith("/tv/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/")
  );
}

function resolveSafeUrl(url: string): string {
  try {
    const targetUrl = new URL(url, self.location.origin);
    return targetUrl.origin === self.location.origin
      ? targetUrl.href
      : new URL("/app", self.location.origin).href;
  } catch {
    return new URL("/app", self.location.origin).href;
  }
}

if (typeof self !== "undefined") {
  const serwist = new Serwist({
    precacheEntries: self.__SW_MANIFEST,
    skipWaiting: true,
    clientsClaim: true,
    navigationPreload: true,
    runtimeCaching: [
      {
        matcher: ({ request, sameOrigin, url }) =>
          sameOrigin &&
          !isBypassedPath(url.pathname) &&
          (url.pathname.startsWith("/_next/static/") ||
            ["font", "image", "script", "style"].includes(
              request.destination,
            )),
        handler: new CacheFirst({
          cacheName: "open-break-static-v1",
          plugins: [
            new ExpirationPlugin({
              maxEntries: 128,
              maxAgeSeconds: 30 * 24 * 60 * 60,
              maxAgeFrom: "last-used",
            }),
          ],
        }),
      },
      {
        matcher: ({ request, sameOrigin, url }) =>
          sameOrigin &&
          request.mode === "navigate" &&
          !isBypassedPath(url.pathname),
        handler: new NetworkFirst({
          cacheName: "open-break-pages-v1",
          networkTimeoutSeconds: 5,
          plugins: [
            new ExpirationPlugin({
              maxEntries: 32,
              maxAgeSeconds: 24 * 60 * 60,
              maxAgeFrom: "last-used",
            }),
          ],
        }),
      },
    ],
    fallbacks: {
      entries: [
        {
          url: "/offline",
          matcher: ({ request }) => request.mode === "navigate",
        },
      ],
    },
  });

  self.addEventListener("push", (event) => {
    const payload = parsePushPayload(event.data);
    if (!payload) {
      return;
    }

    event.waitUntil(
      self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: "/icons/icon-192.png",
        data: { url: payload.url },
      }),
    );
  });

  self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    const data = notificationDataSchema.safeParse(event.notification.data);
    const requestedUrl = data.success ? data.data.url : "/app";
    const safeUrl = resolveSafeUrl(requestedUrl);

    event.waitUntil(
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then(async (clients) => {
          const matchingClient = clients.find(
            (client) => client.url === safeUrl,
          );
          if (matchingClient) {
            await matchingClient.focus();
            return;
          }

          await self.clients.openWindow(safeUrl);
        }),
    );
  });

  serwist.addEventListeners();
}
