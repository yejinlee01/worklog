// 설치한 앱이 인터넷 없이도 열리게 한다. 기록 자체는 Firestore가 기기에 따로 보관한다.
const CACHE = "worklog-v2";
const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const ours = (url) => url.startsWith(self.registration.scope) || FONT.test(url);
const put = async (key, res) => {
  if (!res.ok && res.type !== "opaque") return;
  const cache = await caches.open(CACHE);
  await cache.put(key, res);
  const keys = await cache.keys();
  if (keys.length > 80) await cache.delete(keys.find((k) => /\/assets\//.test(k.url)) ?? keys[0]);
};

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(fetch("./", { cache: "no-cache" }).then((r) => put("./", r)));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith("worklog-")) await caches.delete(k);
    await self.clients.claim();
  })());
});
// 처음 열 때 이미 받아 둔 파일도 보관한다.
self.addEventListener("message", (e) => {
  const urls = Array.isArray(e.data) ? e.data.filter((u) => typeof u === "string" && ours(u)) : [];
  e.waitUntil(Promise.allSettled(urls.map(async (u) => {
    if (!(await caches.match(u))) await put(u, await fetch(u, FONT.test(u) ? { mode: "cors" } : undefined));
  })));
});
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !ours(request.url)) return;
  if (request.mode === "navigate" || request.url === self.registration.scope) {
    // 브라우저가 잠시 갖고 있는 옛 화면을 쓰지 않도록 새 버전을 먼저 찾고, 연결이 안 되면 보관해 둔 화면을 연다.
    // 화면을 여는 요청(navigate)은 그대로 넘기면서 설정을 바꿀 수 없어, 주소로 새로 요청한다.
    e.respondWith(fetch(request.url, { cache: "no-cache" }).then((r) => { e.waitUntil(put("./", r.clone())); return r; })
      .catch(async () => (await caches.match("./")) ?? Response.error()));
    return;
  }
  e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((r) => { e.waitUntil(put(request, r.clone())); return r; })));
});
