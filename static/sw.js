// The website without a signal. It is here only while "Keep songs on this device" is on, and it only reads: keep.js saves.
// The network goes first, so a new version is never stuck behind a saved one.
const CACHE = "strum"; // as in keep.js
const WAIT = 3000; // a weak signal: after this long the saved copy is shown
const PAGE = /^\/($|static\/|api\/(library|playlists|config)$|data\/[\w-]+\/sheet\.json$)/;
const COVERS = /^(i\.scdn\.co|i\.ytimg\.com)$/;

const saved = async (request) => (await caches.open(CACHE)).match(request, {ignoreSearch: true});

let weakUntil = 0; // one request has waited in vain: the others that come with it don't each wait too
async function newest(request) {
  const copy = await saved(request);
  if (!copy) return fetch(request);
  if (Date.now() < weakUntil) return copy;
  let timer;
  const late = new Promise((done) => { timer = setTimeout(done, WAIT, "late"); });
  const r = await Promise.race([fetch(request).catch(() => null), late]);
  clearTimeout(timer);
  if (r === "late") weakUntil = Date.now() + WAIT;
  return r && r !== "late" && r.status < 500 ? r : copy; // a 401 is an answer: the passcode is asked again
}

// The part of a file a Range header asks for: [first, last], null for all of it, or false when it is outside the file.
function piece(range, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  const first = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const last = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return first <= last && first < size ? [first, last] : false;
}

// iPhones ask for audio in pieces and play nothing when they get it whole.
async function audio(request) {
  const copy = await saved(request);
  if (!copy) return Response.error(); // cleared by the phone: the page then asks the website
  const all = await copy.blob(), part = piece(request.headers.get("range"), all.size);
  if (part === false) return new Response(null, {status: 416, headers: {"content-range": `bytes */${all.size}`}});
  const [first, last] = part ?? [0, all.size - 1];
  return new Response(part ? all.slice(first, last + 1) : all, {status: part ? 206 : 200, headers: {
    "content-type": "audio/mpeg", "accept-ranges": "bytes", "content-length": String(last - first + 1),
    ...(part && {"content-range": `bytes ${first}-${last}/${all.size}`})}});
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const {request} = e, url = new URL(request.url);
  if (request.method !== "GET" || url.searchParams.has("keep")) return; // ?keep: keep.js is saving it
  if (url.origin !== location.origin) {
    if (COVERS.test(url.hostname)) e.respondWith(saved(request).then((copy) => copy ?? fetch(request)));
  } else if (url.pathname.endsWith("/audio.mp3")) {
    if (url.searchParams.has("saved")) e.respondWith(audio(request)); // the page knows which songs it has
  } else if (PAGE.test(url.pathname)) e.respondWith(newest(request));
});
