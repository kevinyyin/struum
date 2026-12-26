// "Keep songs on this device": saves the page and every song in the browser's cache, and sw.js answers from it without a signal.
export const CACHE = "strum"; // as in sw.js
export const PAGE = ["/", "/api/config", "/static/guitar.json", "/static/manifest.webmanifest", "/static/style.css",
  ...["app", "chords", "count", "keep", "motion", "sections", "settings", "spotify", "stars", "starview", "themes", "tidy", "tuner"].map((n) => `/static/${n}.js`),
  ...["figtree-latin", "figtree-latin-ext"].map((n) => `/static/fonts/${n}.woff2`),
  ...["apple-touch-icon", "icon-32", "icon-192", "icon-512"].map((n) => `/static/icons/${n}.png`)];
const HOUR = 3600000;
const SONG = ["audio.mp3", "sheet.json"];

// store: get and set, as text. now(): {songs: [{video_id, duration}], lists: {address: value}, covers(id): [addresses]}, what
// the page shows. draw(): something here changed.
export function songKeeper(store, now, draw) {
  let on = false, running = null, last = 0, problem = "", turning = Promise.resolve();
  let kept = new Set(); // the songs that are here, sheet and audio

  const wrap = (body, type, version = "") => new Response(body, {headers: {"content-type": type, "x-version": version}});
  const count = async () => {
    const paths = new Set((await (await caches.open(CACHE)).keys()).map((r) => new URL(r.url).pathname));
    kept = new Set(now().songs.map((s) => s.video_id).filter((id) => SONG.every((f) => paths.has(`/data/${id}/${f}`))));
  };

  async function round(signal) {
    const cache = await caches.open(CACHE);
    const ask = async (path) => {
      const r = await fetch(`${path}?keep`, {signal});
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r;
    };
    const load = async (path) => { const r = await ask(path); return [await r.blob(), r.headers.get("content-type") ?? ""]; };
    const save = async (key, response) => { signal.throwIfAborted(); await cache.put(key, response); };

    // All of the page or none of it: a new file must not end up beside an old one.
    const page = await Promise.all(PAGE.map(async (path) => [path, wrap(...await load(path))]));
    for (const [path, response] of page) await save(path, response);

    const {songs, lists, covers} = now(), want = new Set(PAGE);
    for (const [path, value] of Object.entries(lists)) { want.add(path); await save(path, wrap(JSON.stringify(value), "application/json")); }
    const there = await (await ask("/api/versions")).json();
    const ids = songs.map((s) => s.video_id).filter((id) => SONG.every((f) => there[id]?.[f]));
    for (const id of ids) {
      for (const file of SONG) {
        const path = `/data/${id}/${file}`;
        want.add(path);
        if ((await cache.match(path))?.headers.get("x-version") === there[id][file]) continue;
        await save(path, wrap(...await load(path), there[id][file]));
      }
      for (const cover of covers(id)) {
        want.add(cover);
        if (await cache.match(cover)) continue;
        const r = await fetch(cover, {signal}).catch(() => null); // a song without its cover is still a song
        if (r?.ok) await save(cover, wrap(await r.blob(), r.headers.get("content-type") ?? ""));
      }
      if (!kept.has(id)) { kept.add(id); draw(); }
    }
    if (!ids.length) return; // an empty list is more likely a hiccup than no songs
    for (const {url} of await cache.keys()) { // deleted songs, old covers
      const {origin, pathname} = new URL(url);
      if (!want.has(origin === location.origin ? pathname : url)) await cache.delete(url);
    }
    await count();
  }

  // Saves what is new, when it was not all here or the last look is an hour ago.
  function refresh() {
    if (!on || running || (!problem && Date.now() - last < HOUR)) return;
    const stop = new AbortController();
    running = {stop, done: round(stop.signal).then(() => { problem = ""; last = Date.now(); }, (e) => {
      problem = e?.name === "QuotaExceededError" ? "full" : "stopped";
    }).then(() => { running = null; draw(); })};
    draw();
  }
  const register = () => navigator.serviceWorker.register("/sw.js");

  return {
    possible: "serviceWorker" in navigator && "caches" in globalThis,
    get on() { return on; },
    has: (id) => on && kept.has(id),
    // Before the first song opens: which songs are here.
    async start() {
      on = this.possible && store.get("strum_keep") === "on";
      if (!on) return;
      try { await count(); } catch { on = false; return; } // storage is blocked
      register().catch(() => {}); // no signal: the one from before is still there
    },
    refresh,
    turn(want) {
      on = want;
      store.set("strum_keep", on ? "on" : "off");
      running?.stop.abort();
      draw();
      return turning = turning.then(async () => { // one at a time: off deletes what on is saving
        await running?.done;
        if (want !== on) return; // changed your mind meanwhile
        if (on) {
          navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear them by itself
          register().catch(() => {}); // the next opening tries again
          problem = ""; last = 0;
          return refresh();
        }
        kept = new Set();
        await (await navigator.serviceWorker.getRegistration("/"))?.unregister();
        await caches.delete(CACHE);
        draw();
      });
    },
    // The page has something newer than what is saved: a list it just loaded, chords just edited.
    async put(path, value) {
      if (!on || (path.startsWith("/data/") && !kept.has(path.split("/")[2]))) return;
      const text = JSON.stringify(value);
      try {
        const cache = await caches.open(CACHE), copy = await cache.match(path);
        if (!copy || JSON.stringify(await copy.json()) !== text) await cache.put(path, wrap(text, "application/json")); // the same: it keeps its version
      } catch { /* the next look fetches it */ }
    },
    text() {
      const {songs} = now(), all = songs.length, n = kept.size;
      if (!on) return `Opens and plays with no signal. ${Math.round(songs.reduce((sum, s) => sum + (s.duration ?? 0), 0) * .016)}\u00a0MB.`; // 128 kbit/s
      if (running && n < all) return `Saving… ${n} of ${all}`;
      if (problem === "full") return `${n} of ${all} saved. This device has no room for more.`;
      if (problem && n < all) return `${n} of ${all} saved. The rest follow when you're online.`;
      return n < all ? `${n} of ${all} saved.` : `All ${all} songs open and play with no signal.`;
    },
  };
}
