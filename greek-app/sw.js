/* Greek Usage Guide app: saves every file of the app on the phone so it
   works with no connection. A new version replaces the old one whole. */
const VERSION = 'c3653a77e7f8';
const CACHE = 'greek-guide-app-' + VERSION;
const FILES = [
 "./",
 "app.css",
 "app.js",
 "data/anchors.json",
 "data/meta.json",
 "data/s/u-a-fortiori-arguments.html",
 "data/s/u-case-usage.html",
 "data/s/u-comparative-sentences.html",
 "data/s/u-conditional-sentences.html",
 "data/s/u-ellipsis-aposiopesis-and-brachylogy.html",
 "data/s/u-gaps-in-coverage-stated-plainly.html",
 "data/s/u-genitive-absolute.html",
 "data/s/u-infinitives.html",
 "data/s/u-manuscript-evidence.html",
 "data/s/u-mood.html",
 "data/s/u-negation.html",
 "data/s/u-particles-and-conjunctions.html",
 "data/s/u-prepositions.html",
 "data/s/u-pronouns.html",
 "data/s/u-selected-vocabulary-in-doctrinal-context.html",
 "data/s/u-the-cognate-accusative.html",
 "data/s/u-the-dative-absolute-the-uncopulated-predicate-nominative-and-the-nominative-absolute.html",
 "data/s/u-the-definite-article.html",
 "data/s/u-the-text-of-romans-manuscript-notes.html",
 "data/s/u-verbal-aspect-the-aorist-tense.html",
 "data/s/u-verbal-aspect-the-future-tense.html",
 "data/s/u-verbal-aspect-the-imperfect-tense.html",
 "data/s/u-verbal-aspect-the-perfect-tense.html",
 "data/s/u-verbal-aspect-the-present-tense.html",
 "data/s/u-vocabulary-distinguishing-related-greek-terms.html",
 "data/s/u-voice.html",
 "data/s/u-word-order-and-rhetorical-devices.html",
 "data/search.json",
 "data/v/1.json",
 "data/v/10.json",
 "data/v/11.json",
 "data/v/12.json",
 "data/v/13.json",
 "data/v/14.json",
 "data/v/15.json",
 "data/v/16.json",
 "data/v/2.json",
 "data/v/3.json",
 "data/v/4.json",
 "data/v/5.json",
 "data/v/6.json",
 "data/v/7.json",
 "data/v/8.json",
 "data/v/9.json",
 "fonts.css",
 "fonts/Cinzel-normal-latin-ext.woff2",
 "fonts/Cinzel-normal-latin.woff2",
 "fonts/EBGaramond-italic-greek-ext.woff2",
 "fonts/EBGaramond-italic-greek.woff2",
 "fonts/EBGaramond-italic-latin-ext.woff2",
 "fonts/EBGaramond-italic-latin.woff2",
 "fonts/EBGaramond-normal-greek-ext.woff2",
 "fonts/EBGaramond-normal-greek.woff2",
 "fonts/EBGaramond-normal-latin-ext.woff2",
 "fonts/EBGaramond-normal-latin.woff2",
 "fonts/Fallback-NotoSansMath.woff2",
 "fonts/Fallback-NotoSerif.woff2",
 "fonts/Fallback-NotoSerifHebrew.woff2",
 "guide.css",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/maskable-192.png",
 "icons/maskable-512.png",
 "index.html",
 "manifest.webmanifest"
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k.startsWith('greek-guide-app-') && k !== CACHE)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'version') event.source.postMessage({ version: VERSION, files: FILES.length });
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(req, { ignoreSearch: true }).then(hit => {
        if (hit) return hit;
        if (req.mode === 'navigate') return cache.match('./');
        return fetch(req);
      })
    )
  );
});
