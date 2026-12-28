import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// Precache static app shell, icons, manifest, and offline fallback page
precacheAndRoute(self.__WB_MANIFEST || []);

const STATIC_MEDIA_CACHE = 'majed-static-media-v1';
const OFFLINE_FALLBACK_CACHE = 'majed-offline-fallback-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_FALLBACK_CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .catch(() => {})
  );
});

function isApiRequest(url) {
  const host = url.hostname.toLowerCase();
  const pathname = url.pathname.toLowerCase();

  // Never cache same-origin or external API endpoints
  if (pathname.startsWith('/api/') || pathname.includes('/api/')) {
    return true;
  }
  if (
    host === 'api.alquran.cloud' ||
    host === 'api.aladhan.com' ||
    host === 'firestore.googleapis.com' ||
    host === 'identitytoolkit.googleapis.com' ||
    host === 'securetoken.googleapis.com' ||
    (host.endsWith('.googleapis.com') && !host.startsWith('fonts.'))
  ) {
    return true;
  }

  return false;
}

function isStaticMediaOrFont(url) {
  const host = url.hostname.toLowerCase();
  return (
    host === 'fonts.googleapis.com' ||
    host === 'fonts.gstatic.com' ||
    host === 'files.quran.app' ||
    host === 'cdn.quran.ws' ||
    (host === 'newapi.hefzmoyaser.net' && url.pathname.startsWith('/storage/mushaf_images/'))
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Strictly bypass Service Worker cache for all API requests
  if (isApiRequest(url)) {
    return;
  }

  // App navigation: serve precached shell quickly, or show simple offline.html if offline and uncached
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const cachedIndex = await matchPrecache('/index.html');
          if (cachedIndex) {
            return cachedIndex;
          }
          const networkResponse = await fetch(request);
          return networkResponse;
        } catch {
          const precachedOffline = await matchPrecache(OFFLINE_URL);
          if (precachedOffline) {
            return precachedOffline;
          }
          const offlineCache = await caches.open(OFFLINE_FALLBACK_CACHE);
          const cachedOffline = await offlineCache.match(OFFLINE_URL);
          if (cachedOffline) {
            return cachedOffline;
          }
          return new Response(
            '<html lang="ar" dir="rtl"><body style="font-family:sans-serif;text-align:center;padding:40px;background:#F7F2E7;color:#0E3B2E"><h2>لا يوجد اتصال بالإنترنت</h2><p>يرجى التحقق من الاتصال والمحاولة مرة أخرى.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // Same-origin static assets: cache-first for fast startup (skipping Vite dev HMR module URLs)
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const precached = await matchPrecache(request.url);
        if (precached) return precached;
        const cache = await caches.open(STATIC_MEDIA_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const networkResponse = await fetch(request);
          const isDevModule =
            url.pathname.startsWith('/src/') ||
            url.pathname.startsWith('/node_modules/') ||
            url.pathname.startsWith('/@');
          if (networkResponse && networkResponse.ok && !isDevModule) {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return Response.error();
        }
      })()
    );
    return;
  }

  // Fonts & static Mushaf page assets (non-API)
  if (isStaticMediaOrFont(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_MEDIA_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return cached || Response.error();
        }
      })()
    );
  }
});
