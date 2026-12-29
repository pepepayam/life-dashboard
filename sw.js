/* Service Worker: فقط فایل‌های ثابت خود برنامه؛ هیچ داده یا URL پارامتردار ذخیره نمی‌شود. */
const scope = self.registration.scope;
const PREFIX = 'lifedashboard-' + new URL(scope).pathname + '-';
const CACHE = PREFIX + 'qa-v25-accounting-reference';
const FILES = ['./', './index.html', './styles.css', './manifest.webmanifest', './icon.svg', './apple-touch-icon.png', './icon-192.png', './icon-512.png', './icon-maskable.png', './js/app.js', './js/updates.js', './js/search.js', './js/search-page.js', './js/assistant.js', './js/assistant-cloud.js', './js/assistant-page.js', './js/backups.js', './js/charts.js', './js/credentials.js', './js/crypto.js', './js/finance.js', './js/coldstore.js', './js/coldstore-ui.js', './js/github.js', './js/jalali.js', './js/onedrive.js', './js/pages-biz.js', './js/pages-core.js', './js/reports.js', './js/settings.js', './js/sms.js', './js/store.js', './js/ui.js', './js/util.js', './js/voice.js'];
const assets = new Set(FILES.map(path => new URL(path, scope).href));
const shell = new URL('./index.html', scope).href;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(path => new Request(new URL(path, scope), {cache: 'reload'})))));
});
// Update becomes active only on an explicit action from a window in this scope.
self.addEventListener('message', e => {
  if (e.data?.type !== 'LD_ACTIVATE_UPDATE' || e.source?.type !== 'window' ||
      !e.source.url.startsWith(scope)) return;
  e.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith(PREFIX) || /^lifedashboard-\d{12}$/.test(k)) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || req.headers.has('Authorization')) return;
  const isShell = url.pathname === new URL(scope).pathname || url.pathname === new URL(shell).pathname;
  // OAuth و اشتراک پیامک: از شبکه بگیر، ولی پاسخ و URL را در Cache Storage ننویس.
  if (url.search) {
    if (req.mode === 'navigate' && isShell) e.respondWith(fetch(req, {cache: 'no-store'}).catch(async () => (await caches.open(CACHE)).match(shell)));
    return;
  }
  if (!assets.has(url.href)) return;
  // همه فایل‌های نسخه نصب‌شده از یک کش ثابت؛ به‌روزرسانی فقط از نصب SW جدید.
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(req)) || fetch(req)));
});
