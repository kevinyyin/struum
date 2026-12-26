// How each song is played: capo, transpose, easy chords and the section names given by hand. Kept on this device first, so
// the page never waits, then shared with your other devices (/api/settings). For each song the newest change wins.
const KEY = "strum_settings", OLD = "strum_capo";
const PLAIN = {capo: 0, transpose: 0, easy: false, parts: null};
const WAIT = 3000; // after the last change: ten taps on the capo are one upload

// store: get and set, as text. news(ids): another device's changes to these songs have arrived.
export function songSettings(store, news, wait = WAIT) {
  const read = (key) => { try { return JSON.parse(store.get(key)) ?? {}; } catch { return {}; } };
  const all = () => read(KEY); // read each time, so two open tabs don't undo each other
  if (store.get(KEY) === null) { // capos from before they were shared. As old as can be: any real change beats them
    store.set(KEY, JSON.stringify(Object.fromEntries(Object.entries(read(OLD)).map(([id, [capo, transpose]]) => [id, {...PLAIN, capo, transpose, at: 1}]))));
  }
  let shared = null; // {id: at} of what the server has; null until it has answered
  let timer = 0, line = Promise.resolve();

  // The server's songs. sent: those just sent to it, so its answer is the last word unless you changed them again meanwhile.
  function take(songs, sent = {}) {
    shared = Object.fromEntries(Object.entries(songs).map(([id, s]) => [id, s.at]));
    const mine = all(), changed = [];
    for (const [id, s] of Object.entries(songs)) {
      const here = mine[id];
      if (here && here.at > s.at && here.at !== sent[id]?.at) continue;
      if (JSON.stringify({...here, at: 0}) !== JSON.stringify({...s, at: 0})) changed.push(id);
      mine[id] = s;
    }
    store.set(KEY, JSON.stringify(mine));
    if (changed.length) news(changed);
  }
  async function ask(options) {
    try {
      const r = await fetch("/api/settings", options);
      return r.ok ? (await r.json()).songs : null;
    } catch { return null; } // nothing is lost: it is on this device, and goes with the next change or visit
  }
  async function load() {
    const songs = await ask();
    if (songs) take(songs);
  }
  async function send() {
    if (!shared) await load();
    if (!shared) return;
    const mine = all(), sent = Object.fromEntries(Object.entries(mine).filter(([id, s]) => s.at > (shared[id] ?? 0)));
    if (!Object.keys(sent).length) return;
    const songs = await ask({method: "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify({songs: sent}), keepalive: true}); // also while the page closes
    if (songs) take(songs, sent);
  }
  const next = (job) => (line = line.then(job)); // one at a time

  return {
    of: (id) => ({...PLAIN, ...all()[id]}),
    set(id, change) {
      const mine = all(), was = {...PLAIN, ...mine[id]}, now = {...was, ...change};
      if (JSON.stringify(was) === JSON.stringify(now)) return;
      mine[id] = {...now, at: Math.max(Date.now(), (was.at ?? 0) + 1)};
      store.set(KEY, JSON.stringify(mine));
      clearTimeout(timer);
      timer = setTimeout(() => next(send), wait);
    },
    // What other devices changed, then what this one still has to send.
    sync: () => next(async () => { await load(); await send(); }),
    // Send now what is waiting: you leave the song or the page.
    flush() { if (timer) { clearTimeout(timer); timer = 0; next(send); } },
  };
}
