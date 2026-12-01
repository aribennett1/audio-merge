// Same-origin static assets only. Local media, filenames, and announcement text
// never enter this worker's cache or network requests.
const CACHE = 'audio-compilation-v1';
self.addEventListener('install', event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
function isolated(response) {
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !/^https?:$/.test(url.protocol)) return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  const downloadPrefix = new URL('__download__/', self.registration.scope).pathname;
  if (url.pathname.startsWith(downloadPrefix)) {
    const name = url.pathname.slice(downloadPrefix.length);
    if (!/^compilation-[a-f0-9-]+\.mp3$/.test(name)) { event.respondWith(new Response('Not found', { status: 404 })); return; }
    event.respondWith((async () => {
      const root = await navigator.storage.getDirectory();
      let file;
      try { file = await (await root.getFileHandle(name)).getFile(); }
      catch { return new Response('Download expired. Export again.', { status: 404 }); }
      const reader = file.stream().getReader();
      const cleanup = () => root.removeEntry(name).catch(() => {});
      const stream = new ReadableStream({
        async pull(controller) {
          try {
            const { value, done } = await reader.read();
            if (done) { reader.releaseLock(); await cleanup(); controller.close(); }
            else controller.enqueue(value);
          } catch (error) { await cleanup(); controller.error(error); }
        },
        async cancel() { await reader.cancel(); reader.releaseLock(); await cleanup(); },
      });
      return new Response(stream, { headers: {
        'Content-Type': 'audio/mpeg', 'Content-Length': String(file.size),
        'Content-Disposition': `attachment; filename="${/^Combined Shiurim(?: \d+)?\.mp3$/.test(url.searchParams.get('filename')) ? url.searchParams.get('filename') : 'Combined Shiurim.mp3'}"`,
        'Cache-Control': 'no-store',
      } });
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const shell = new URL('./', self.location.href);
    const key = request.mode === 'navigate' && (url.pathname === shell.pathname || url.pathname === shell.pathname + 'index.html') ? shell.href : request;
    // All cached resources are public same-origin static assets. Match across
    // fetch modes even when a static host adds Vary: Origin.
    const cached = await cache.match(key, { ignoreVary: true });
    // Model revisions and Vite hashes make these assets immutable.
    if (cached && /\/(models|runtime|ffmpeg|assets)\//.test(url.pathname)) return isolated(cached);
    try {
      const response = await fetch(request);
      if (!response.ok) { if (cached) return isolated(cached); return response; }
      // Range responses cannot be cached as complete resources.
      if (response.status === 200 && !request.headers.has('range')) await cache.put(key, response.clone()).catch(() => {});
      return isolated(response);
    } catch (error) { if (cached) return isolated(cached); throw error; }
  })());
});
