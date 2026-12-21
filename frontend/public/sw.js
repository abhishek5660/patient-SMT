// MedCare service worker. It does two small things and nothing else:
//  1. when there is no internet, a page opens as a short "you are offline" message
//  2. the app's own files (/assets/, named by content, so they never change) load from the phone
// It never touches the server (API), other websites, or anything that is not a plain GET.
const CACHE = 'medcare-v2';
const OFFLINE = '/offline.html';
const MAX_FILES = 80;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.add(new Request(OFFLINE, { cache: 'reload' })))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

// Keep the saved files from growing for ever: the oldest go first
const trim = async (cache) => {
    const keys = await cache.keys();
    const files = keys.filter((request) => new URL(request.url).pathname.startsWith('/assets/'));
    await Promise.all(files.slice(0, Math.max(0, files.length - MAX_FILES)).map((request) => cache.delete(request)));
};

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Pages: always from the internet, so a new version shows at once
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
        return;
    }

    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(caches.open(CACHE).then(async (cache) => {
            const saved = await cache.match(request);
            if (saved) return saved;
            const response = await fetch(request);
            if (response.ok) {
                cache.put(request, response.clone()).then(() => trim(cache)).catch(() => {});
            }
            return response;
        }));
    }
});
