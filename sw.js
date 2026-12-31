"use strict";
/* Keeps the app on the device, so that it opens without internet. It only touches its own folder and its own store ("kibaro-...").
   Every file has a fingerprint. All files are fetched and checked first; only then is anything written, and nothing is ever deleted here.
   So a failed or changed file can never take away the good copy that is already on the device. */
const VERSION = "kibaro-460717b15846", FILES = {
 "index.html": "d1cc4cad4b2bf28b4636377877948ead9de10df1117f058b68e01008c7109c3d",
 "manifest.webmanifest": "ea94aab1300f8935e98780728c892a90e330db8060951a1de54154cb9f2ceb5a",
 "icon-192.png": "af5adf38410ab9014f815a926fa788450e25b35a76dae802e393026ae0c94111",
 "icon-512.png": "3fd68181149af1f6ec2402504896d6babb1a8ca225093e8f61835dbc5eeb3ebd",
 "icon-maskable-512.png": "e9f87f4b20fd5d22dde6d51f0df51b80118c44bf2671d66e8656e2ec95c8f214",
 "apple-touch-icon.png": "391355b61d7080f2d6d91c9e7e22b54f738d694649523feb0db8c419c63debc8"
};
async function get(f) {
  const r = await fetch(f === "index.html" ? "./" : f, { cache: "no-cache" });       // the page was just loaded under this name: nothing is sent twice
  if (!r.ok) throw new Error(f + ": " + r.status);
  const body = await r.arrayBuffer(), print = [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (print !== FILES[f]) throw new Error(f + " is not the file that was built");
  return [f, body, r.headers.get("Content-Type") || "application/octet-stream"];
}
async function fill() {
  const all = await Promise.all(Object.keys(FILES).map(get)), c = await caches.open(VERSION);
  for (const [f, body, type] of all) for (const n of f === "index.html" ? ["./", "index.html"] : [f]) await c.put(n, new Response(body, { status: 200, headers: { "Content-Type": type } }));
}
self.addEventListener("install", (e) => e.waitUntil(fill().then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("kibaro-") && n !== VERSION).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin || !u.href.startsWith(self.registration.scope)) return;
  const kept = caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true, ignoreVary: true }));
  e.respondWith(kept.then((hit) => hit || fetch(e.request)));
  if (e.request.mode === "navigate") e.waitUntil(kept.then((hit) => hit || fill()).catch(() => {}));       // the store was lost: fill it again
});
