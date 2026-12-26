import {SHARP, CHORD, transpose, spelling, retime, suggestCapo, basic, easyName, easyRows, findFingering, diagramSvg} from "/static/chords.js";
import {sections, spans} from "/static/sections.js";
import {songSettings} from "/static/settings.js";
import {songKeeper} from "/static/keep.js";
import {clicks, countIn, wakeClicks} from "/static/count.js";
import {tidy} from "/static/tidy.js";
import {listen, STRINGS, IN_TUNE} from "/static/tuner.js";
import {THEMES, themeId, swatch, constellation, paintTheme} from "/static/themes.js";
import {starView} from "/static/starview.js";
import {move, cascade, fly, glide, liftCover, ring, fadePage, mark, draggable, slidable, pullDown} from "/static/motion.js";

const current = {sheet: null, shift: 0};

export const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text; // text from Spotify and YouTube is untrusted: textContent only
  return e;
};
const link = (href, text) => { const a = el("a", "", text); a.href = href; return a; };
const li = (child) => { const e = el("li"); e.append(child); return e; };

const CJK = /[぀-ヿ㐀-鿿가-힯]/;
const VID = /^[\w-]{6,20}$/;
const audio = $("audio");
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

document.addEventListener("touchstart", () => {}, {passive: true}); // iPhones show :active only on a page that listens for touches
document.addEventListener("dblclick", (e) => { if (!e.target.closest("input")) e.preventDefault(); }); // iPhones zoom in on two quick taps, whatever touch-action says

// A question in the page's own look, in place of confirm(). Resolves to true for `yes`; Cancel, Escape and a press beside it are a no.
function ask(title, body, yes) {
  const box = el("dialog", "ask"), row = el("div"), no = el("button", "pill", "Cancel"), go = el("button", "pill ink", yes);
  const head = el("h2", "", title);
  head.id = "ask-title";
  box.setAttribute("aria-labelledby", head.id);
  row.append(no, go);
  box.append(head, ...(body ? [el("p", "", body)] : []), row);
  no.onclick = () => box.close();
  go.onclick = () => box.close("yes");
  box.onclick = (e) => { if (e.target === box) box.close(); };
  for (const k of ["keydown", "keyup"]) box.addEventListener(k, (e) => e.stopPropagation()); // no shortcuts of the page behind it
  document.body.append(box);
  box.showModal();
  return new Promise((done) => {
    box.onclose = () => { done(box.returnValue === "yes"); setTimeout(() => box.remove(), 500); }; // once it has slid away
  });
}

// localStorage can throw (blocked storage), so every access is guarded.
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// The background is remembered on this device, like covers or list.
let theme = themeId(store.get("strum_theme"));
paintTheme(theme);

// How you play each song: capo, transpose, easy chords, section names. Shared by your devices.
const settings = songSettings(store, (ids) => {
  drawLibrary(); // a song's capo is in the list
  if (ids.includes(current.sheet?.video_id) && !editing) { readSettings(); redrawSheet(); }
});

let rowEls = [], chordEls = [], segEls = [];
let activeRow = -1, activeChord = null;
let parts = []; // the song's sections, [{name, from, to}], row indices like the loop's
let loop = null; // {from, to} row indices, inclusive
let scale = SHARP; // spelling follows the displayed key; set in refresh
let db = null;
fetch("/static/guitar.json").then((r) => r.json()).then((j) => { db = j; drawInfo(); }).catch(() => {});

const setError = (s) => { $("error-text").textContent = s; $("error").hidden = !s; };
$("error-close").onclick = () => setError("");

// Local server: can_make true. Hosted copy (Vercel): false, and the library sits behind a passcode.
export const config = fetch("/api/config").then((r) => r.json()).catch(() => ({}));
let canMake = true;
export const canMakeSongs = () => canMake;
config.then((c) => { canMake = c.can_make !== false; document.body.classList.toggle("hosted", !canMake); });
let locked = false;

// The website without a signal: what still works comes from keep.js. For the rest, says so; true when there is no signal.
const NO_SIGNAL = "You're offline.";
const isOffline = () => !canMake && !navigator.onLine; // the Mac's own server needs no internet
const needsSignal = (what) => { if (isOffline()) setError(`${NO_SIGNAL} ${what} when you're back online.`); return isOffline(); };
const keep = songKeeper(store, () => ({
  songs: library,
  lists: {"/api/library": library, ...(plEtag && {"/api/playlists": {playlists: stored, etag: plEtag}})},
  covers: (id) => [...new Set([coverOf(id), coverOf(id, true)])],
}), () => { if ($("keep-note")) $("keep-note").textContent = keep.text(); });

/* ---------- library ---------- */

let library = [];

/* ---------- the website's queue (hosted copy only): songs your Mac makes ---------- */

let queue = [];
const pending = (x) => x.status === "waiting" || x.status === "making";
const QUEUE_TEXT = {waiting: "Waiting for your Mac", making: "Making on your Mac…", failed: "Couldn't make it"};

// "waiting" / "making" when this song is queued, else null.
export function queuedAs(title, artist) {
  return queue.find((x) => pending(x) && x.title === title && x.artist === artist)?.status ?? null;
}

async function loadQueue() {
  if (canMake || locked) return;
  try {
    const r = await fetch("/api/queue");
    if (!r.ok) throw new Error(r.status);
    const before = new Set(queue.filter(pending).map((x) => x.id));
    queue = (await r.json()).filter((x) => x.type !== "pull"); // a pull is an edited sheet on its way to the Mac, not a song
    const finished = queue.filter((x) => x.status === "done" && before.has(x.id));
    if (finished.length) {
      finished.forEach((x) => fresh.add(x.video_id));
      saveFresh();
      await loadLibrary(); // pulls in the new songs
    }
  } catch { /* try again on the next tick */ }
  drawLibrary();
  window.dispatchEvent(new Event("library"));
  watchQueue();
}

// Each check is a Blob read (free plan: 10,000 a month): every 30 s, only while something is pending and the
// page is visible, and for at most 20 minutes after the last request.
let queueTimer = 0, queueSince = 0;
function watchQueue() {
  clearTimeout(queueTimer);
  if (!queue.some(pending) || Date.now() - queueSince > 20 * 60 * 1000) return;
  queueTimer = setTimeout(() => (document.hidden ? watchQueue() : loadQueue()), 30000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && queue.some(pending)) loadQueue(); });

export async function requestSong(song) {
  setError("");
  if (needsSignal("Songs can be added")) return;
  let r;
  try {
    r = await fetch("/api/queue", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(song)});
  } catch {
    return setError("Could not reach the server.");
  }
  if (!r.ok) return setError((await r.json().catch(() => ({}))).error || "Could not queue that song.");
  const item = await r.json();
  queue = [...queue.filter((x) => x.id !== item.id), item];
  queueSince = Date.now();
  drawLibrary();
  window.dispatchEvent(new Event("library"));
  watchQueue();
}
const sheets = new Map();
const fresh = new Set(JSON.parse(store.get("strum_fresh") || "[]"));
const saveFresh = () => store.set("strum_fresh", JSON.stringify([...fresh]));
const norm = (s) => (s || "").toLowerCase().replace(/\s*[([].*?[)\]]\s*/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// The saved song a Spotify track already became, if any.
export function findSong(title, artist) {
  const t = norm(title), a = norm(artist);
  return library.find((s) => norm(s.title) === t && norm(s.artist) === a)?.video_id ?? null;
}

// Spotify names a cover's size in its address: songs keep the 640 px one, lists only need the 300 px one.
const smallArt = (url) => url.replace("/ab67616d0000b273", "/ab67616d00001e02");
const seen = new Set(); // covers that have been on screen: a list drawn again does not fade them in again
function picture(src) {
  const img = el("img", seen.has(src) ? "in" : "");
  img.alt = "";
  img.loading = "lazy"; // before src: pages that are not showing load nothing
  img.onload = () => { seen.add(src); img.classList.add("in"); };
  if (src) img.src = src;
  img.onerror = () => { img.removeAttribute("src"); }; // the plain tile behind it shows instead
  return img;
}
export const tile = (...pictures) => { const box = el("span", "fld"); box.append(...pictures.map((src) => picture(src))); return box; };
const coverOf = (id, big = false) => {
  const art = songById(id)?.art; // a Spotify pick keeps its cover
  return (big ? art : art && smallArt(art)) || `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
};
const thumb = (id, big) => tile(coverOf(id, big));

// A song's second line in lists: the artist, and the capo you use if any.
const who = (s) => { const {capo} = settings.of(s.video_id); return (tidy(s.title, s.artist).artist || "YouTube") + (capo ? ` · Capo ${capo}` : ""); };

function songLink(s, cls, bigCover = false) {
  const a = el("a", cls);
  a.href = `#/song/${s.video_id}`;
  a.dataset.id = s.video_id;
  const {title, artist} = tidy(s.title, s.artist);
  const text = el("div");
  const name = el("b", "", title || "Untitled");
  if (fresh.has(s.video_id)) { const d = el("i", "dot"); d.title = "New"; name.prepend(d); }
  text.append(name, el("span", "who", who(s)));
  a.append(thumb(s.video_id, bigCover), text);
  return a;
}

// Songs on their way: the one this page is making, then the website's queue, with any that failed.
function makingRows() {
  const row = (tag, title, note, art, busy) => {
    const a = el(tag, "item"), text = el("div");
    text.append(el("b", "", title), el("span", "who", note));
    a.append(art ? tile(art) : tile(), text);
    if (busy) a.append(el("i", "dot busy"));
    return a;
  };
  const rows = [];
  if (job) {
    const a = row("a", job.title, job.cancelling ? "Stopping…" : `Making… ${job.step + 1} of ${job.steps}`, job.art, true);
    a.href = "#/job";
    rows.push(a);
  }
  const retried = (q) => queue.some((x) => x.title === q.title && x.artist === q.artist && x.at > q.at);
  for (const q of queue) {
    if (pending(q)) rows.push(row("div", q.title, QUEUE_TEXT[q.status], q.art, true));
    else if (q.status === "failed" && !retried(q)) rows.push(row("div", q.title, `${QUEUE_TEXT.failed}: ${q.error || ""}`, q.art, false));
  }
  return rows.map(li);
}

function drawLibrary() {
  $("making").replaceChildren(...makingRows());
  $("making-link").hidden = !job;
  $("making-link").textContent = job ? (job.cancelling ? "Stopping…" : `Making… ${job.step + 1} of ${job.steps}`) : "";
  $("songs-search").hidden = $("songs-view").hidden = !library.length;
  drawSongs();
  drawPlaylists();
}

// The songs page, narrowed by its search box: title and artist, ignoring case, accents and punctuation.
const fold = (s) => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function drawSongs() {
  const q = fold($("songs-q").value);
  const shown = q ? library.filter((s) => fold(`${s.title} ${s.artist}`).includes(q)) : library;
  const list = $("songs-list"), grid = list.classList.contains("grid");
  const last = q ? null : songById(recent().find(songById)); // the song you played last leads, as a card
  // drawn again only when something in it changed: a new row would cut a press or a movement short
  const key = JSON.stringify([q, grid, last?.video_id, libraryFailed, $("making").childElementCount, library.length,
    shown.map((s) => [s, who(s), fresh.has(s.video_id)])]);
  if (list.dataset.key === key) return;
  list.dataset.key = key;
  list.replaceChildren(...shown.filter((s) => s !== last).map((s) => {
    const li = el("li");
    const a = songLink(s, "item", grid);
    a.append(el("span", "t", s.duration ? fmt(s.duration) : ""));
    li.append(a);
    return li;
  }));
  if (last) {
    const a = songLink(last, "item", true);
    a.querySelector("div").append(el("span", "pill ink", "Keep playing"));
    const li = el("li", "keep");
    li.style.setProperty("--keep", constellation(last.video_id, 335, 140));
    li.append(a);
    list.prepend(li);
  }
  if (!library.length && libraryFailed) list.append(el("li", "empty", "Could not load your songs. Reload to try again."));
  else if (!library.length && !$("making").childElementCount) {
    const li = el("li", "empty", "No songs yet. Paste a YouTube link or pick a song from Spotify, and its chord sheet shows up here.");
    const go = link("#/add", "Add a song");
    go.className = "pill ink big";
    li.append(go);
    list.append(li);
  }
  else if (library.length && !shown.length) list.append(el("li", "empty", `None of your songs match "${$("songs-q").value.trim()}".`));
}
// The song you tapped breathes until its sheet is here. Then its cover leaves the list for the song's page.
let lifted = null; // {src, box}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href^='#/song/']");
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; // those open a tab or window of their own
  const item = a.closest(".item") ?? a, img = item.querySelector(".fld:not(.strip) img");
  item.classList.add("opening");
  lifted = img?.naturalWidth ? {src: img.src, box: img.getBoundingClientRect()} : null;
});
$("songs-q").addEventListener("input", drawSongs);
$("songs-search").addEventListener("submit", (e) => e.preventDefault());
$("songs-q").addEventListener("keydown", (e) => { if (e.key === "Escape" && $("songs-q").value) { $("songs-q").value = ""; drawSongs(); } });

// A grid of covers or a list; the choice is remembered.
function setSongsView(v) {
  $("songs-list").classList.toggle("grid", v !== "list");
  store.set("strum_songs_layout", v);
  drawSongs(); // the grid shows larger covers
}

// The Look sheet on the Songs page, and the theme part of it in a song's More menu. Drawn when opened. The choices are
// native radio buttons, so the arrow keys and screen readers work without any code here.
function choices(name, legend, options, chosen, pick) {
  const box = el("fieldset", name), few = el("div", options[0][2] ? "" : "few"); // few: a pill marks the choice, and can be dragged
  if (few.className) draggable(few);
  box.append(el("legend", "", legend), few);
  for (const [value, text, art] of options) {
    const label = el("label"), input = el("input", "sr");
    Object.assign(input, {type: "radio", name, value, checked: value === chosen, onchange: () => { if (!art) mark(few, label); pick(value); }});
    label.append(input);
    if (art) { const i = el("i"); i.style.setProperty("--art", art); label.append(i); }
    label.append(text);
    few.append(label);
  }
  return box;
}
function onOff(id, text, on, change) {
  const b = el("button", "opt", text);
  Object.assign(b, {type: "button", id, onclick: () => { on = !on; b.setAttribute("aria-checked", String(on)); change(on); }});
  b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", String(on));
  b.prepend($("easy").firstElementChild.cloneNode(true));
  return b;
}
const themeChoices = () => choices("themes", "Theme", Object.entries(THEMES).map(([id, t]) => [id, t.name, swatch(id)]), theme, (id) => {
  theme = id;
  store.set("strum_theme", id);
  paintTheme(id, fadePage);
});
$("songs-view").onclick = () => {
  if (!$("look-menu").hidden) return closeMenu();
  const layout = $("songs-list").classList.contains("grid") ? "grid" : "list";
  $("look-menu").replaceChildren(choices("layout", "Show songs as", [["grid", "Covers"], ["list", "List"]], layout, setSongsView), themeChoices());
  if (!canMake && keep.possible) $("look-menu").append(keepSwitch());
  openMenu("look-menu");
};
$("pick-theme").onclick = () => { $("theme-menu").replaceChildren(themeChoices()); openMenu("theme-menu"); };

// On the website only: the Mac has the songs already.
function keepSwitch() {
  const box = el("div", "keepbox"), b = onOff("keep-songs", "Keep songs on this device", keep.on, (on) => keep.turn(on));
  const note = el("p", "", keep.text());
  note.id = "keep-note";
  note.setAttribute("role", "status");
  b.setAttribute("aria-describedby", note.id);
  box.append(b, note);
  return box;
}

let libraryFailed = false;
async function loadLibrary() {
  try {
    const r = await fetch("/api/library");
    locked = r.status === 401;
    if (!r.ok && !locked) throw new Error(r.status);
    if (r.ok) { library = await r.json(); keep.put("/api/library", library); }
    libraryFailed = false;
  } catch { libraryFailed = true; } // and keep the last list
  document.body.classList.toggle("locked", locked);
  await config; // hosted or local is known before anything shows
  document.body.classList.remove("booting");
  drawLibrary();
  window.dispatchEvent(new Event("library"));
}


/* ---------- playlists (shared by the Mac and the website: /api/playlists) ---------- */

let playlists = []; // what the page shows: saved, plus the changes still on their way
let stored = [], plEtag = null; // what the server has
let saving = Promise.resolve(), unsent = 0; // saves run one at a time, each on top of the one before
let plNote = "Loading your playlists…"; // why there may be none to show; "" once they are here
let inList = null; // the playlist the open song was opened from
let shownPl = null; // the playlist page's id
let autoplay = false; // set when a playlist moves on to its next song
let undo = null; // the last song removed from a playlist: {pl, songs before, title}
let held = null; // the song a playlist stopped in front of, because the capo has to move first
const ICON = {plus: `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5v7M2.5 6h7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`, back: `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 3 4.5 6l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`, up: `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 7.5 6 4.5l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`, down: `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`, x: `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 3.5l5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`, check: `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2 4.2 7.4 8 2.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`};
export const svg = (name) => { const s = el("span"); s.innerHTML = ICON[name]; return s.firstChild; }; // fixed markup only
const plById = (id) => playlists.find((p) => p.id === id);
const songById = (id) => library.find((s) => s.video_id === id);
const listSongs = (p) => p.songs.filter((id) => songById(id));
const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

async function loadPlaylists() {
  try {
    const r = await fetch("/api/playlists");
    if (!r.ok) throw new Error(r.status);
    ({playlists: stored, etag: plEtag} = await r.json());
    keepLists();
    plNote = "";
  } catch { plNote = "Could not load your playlists. Reload to try again."; } // and keep what we have
  if (!unsent) playlists = stored;
  drawPlaylists();
}
const keepLists = () => { if (plEtag) keep.put("/api/playlists", {playlists: stored, etag: plEtag}); };
const reloadPlaylists = () => (saving = saving.then(loadPlaylists));

// change(list) returns the new list. It may run again on a newer list, so it must only depend on what it is given.
async function savePlaylists(change) {
  if (needsSignal("Playlists can be changed")) return false;
  unsent++;
  playlists = change(playlists);
  drawPlaylists();
  const ok = await (saving = saving.then(async () => {
    let r = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const next = change(stored);
      try {
        r = await fetch("/api/playlists", {method: "PUT", headers: {"Content-Type": "application/json"},
          body: JSON.stringify({playlists: next, etag: plEtag})});
      } catch { r = null; }
      if (r?.ok) {
        plEtag = (await r.json().catch(() => ({}))).etag;
        stored = next;
        keepLists();
        return true;
      }
      if (r?.status !== 409) break;
      await loadPlaylists(); // changed on another device: put this change on top of the new list
    }
    const body = await r?.json().catch(() => ({}));
    setError(body?.error || body?.detail || "Could not save your playlists.");
    return false;
  }));
  unsent--;
  if ((!ok || !unsent) && JSON.stringify(playlists) !== JSON.stringify(stored)) { playlists = stored; drawPlaylists(); }
  return ok;
}

const edit = (id, change) => savePlaylists((all) => all.map((p) => (p.id === id ? change(p) : p)));
const withSong = (id) => (p) => (p.songs.includes(id) ? p : {...p, songs: [...p.songs, id]});
const withoutSong = (id) => (p) => ({...p, songs: p.songs.filter((s) => s !== id)});

async function createPlaylist(name, songs = []) {
  const p = {id: crypto.randomUUID(), name: name.trim().slice(0, 80), songs};
  if (!p.name) return null;
  return (await savePlaylists((all) => [...all, p])) ? p : null;
}

// A playlist is a strip of its first songs' covers.
function strip(p) {
  const box = tile(...listSongs(p).slice(0, 6).map((id) => coverOf(id)));
  box.classList.add("strip");
  return box;
}

function drawPlaylists() {
  $("pls-list").replaceChildren(...playlists.map((p) => {
    const a = el("a", "item");
    a.href = `#/playlist/${p.id}`;
    const text = el("div");
    text.append(el("b", "", p.name), el("span", "who", plural(listSongs(p).length, "song")));
    a.append(strip(p), text);
    return li(a);
  }));
  if (!playlists.length) $("pls-list").append(el("li", "empty", plNote || "No playlists yet. Name one above, then add songs from its page or from any song."));
  if (view === "playlist") drawPlaylistPage();
  if (current.sheet) { drawContext(); if (!$("pl-menu").hidden) drawMenu(); }
}

const recent = () => { try { return JSON.parse(store.get("strum_recent") || "[]"); } catch { return []; } }; // song ids, last opened first

function drawPlaylistPage() {
  const p = plById(shownPl);
  if (!p) { location.hash = "#/playlists"; return; }
  if ($("pl-rename").hidden) $("pl-title").textContent = p.name;
  $("pl-strip").replaceChildren(strip(p));
  const ids = listSongs(p);
  const total = ids.reduce((sum, id) => sum + (songById(id).duration || 0), 0);
  $("pl-sub").textContent = ids.length ? `${plural(ids.length, "song")} · ${fmt(total)}` : "No songs yet. Add some below.";
  if (undo?.pl === p.id) {
    const back = el("button", "pill", `Undo removing “${undo.title}”`);
    back.type = "button";
    back.onclick = () => { const {songs} = undo; undo = null; edit(p.id, (q) => ({...q, songs})); };
    $("pl-sub").append(back);
  }
  $("pl-play").hidden = !ids.length;
  if (ids.length) $("pl-play").href = `#/song/${ids[0]}/in/${p.id}`;

  const settled = glide($("pl-songs"));
  $("pl-songs").replaceChildren(...ids.map((id, i) => {
    const s = songById(id), {title, artist} = tidy(s.title, s.artist);
    const row = el("li", "item");
    row.dataset.id = id;
    const a = link(`#/song/${id}/in/${p.id}`, "");
    a.className = "rowlink";
    a.append(el("b", "", title || "Untitled"), el("span", "who", who(s)));
    row.onclick = (e) => { if (!e.target.closest("button, a")) a.click(); };
    const tools = el("span", "tools");
    const tool = (icon, label, disabled, run) => {
      const b = el("button", "ico small");
      b.type = "button";
      b.append(svg(icon));
      b.setAttribute("aria-label", label);
      b.title = label;
      b.disabled = disabled;
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); run(); };
      tools.append(b);
    };
    const move = (d) => {
      undo = null;
      edit(p.id, (q) => {
        const songs = [...q.songs], a2 = songs.indexOf(id), b2 = songs.indexOf(ids[i + d]);
        if (a2 < 0 || b2 < 0) return q; // one of them was removed on another device
        [songs[a2], songs[b2]] = [songs[b2], songs[a2]];
        return {...q, songs};
      });
    };
    tool("up", "Move up", i === 0, () => move(-1));
    tool("down", "Move down", i === ids.length - 1, () => move(1));
    tool("x", "Remove from playlist", false, () => {
      undo = {pl: p.id, songs: p.songs, title: title || "Untitled"};
      edit(p.id, withoutSong(id));
    });
    row.append(thumb(id), a, tools);
    return row;
  }));
  settled();

  const rest = library.filter((s) => !p.songs.includes(s.video_id));
  $("pl-add-head").hidden = !rest.length;
  $("pl-add").replaceChildren(...rest.map((s) => {
    const row = el("li", "item");
    const {title, artist} = tidy(s.title, s.artist);
    const text = el("div");
    text.append(el("b", "", title || "Untitled"), el("span", "who", who(s)));
    const b = el("button", "act", "Add");
    b.type = "button";
    b.onclick = (e) => { e.stopPropagation(); undo = null; edit(p.id, withSong(s.video_id)); };
    row.append(thumb(s.video_id), text, b);
    row.onclick = () => b.click();
    return row;
  }));
}

$("pl-new").addEventListener("submit", async (e) => {
  e.preventDefault();
  const p = await createPlaylist($("pl-new-name").value);
  if (p) { $("pl-new-name").value = ""; location.hash = `#/playlist/${p.id}`; }
});
$("pl-rename-btn").onclick = () => {
  const p = plById(shownPl);
  $("pl-rename-name").value = p.name;
  $("pl-rename").hidden = false;
  $("pl-title").hidden = true;
  $("pl-rename-name").focus();
};
const endRename = () => { $("pl-rename").hidden = true; $("pl-title").hidden = false; };
$("pl-rename").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("pl-rename-name").value.trim();
  if (name && await edit(shownPl, (q) => ({...q, name}))) { endRename(); drawPlaylistPage(); }
});
$("pl-rename-name").addEventListener("keydown", (e) => { if (e.key === "Escape") endRename(); });
$("pl-delete").onclick = async () => {
  const p = plById(shownPl);
  if (needsSignal("Playlists can be changed")) return;
  if (p && await ask(`Delete "${p.name}"?`, "Its songs stay in Songs.", "Delete")
      && await savePlaylists((all) => all.filter((q) => q.id !== p.id))) location.hash = "#/playlists";
};

// The open song's place in its playlist: "Warm-up · 2 of 5" with previous / next.
const neighbor = (d) => {
  const p = inList && plById(inList);
  if (!p || !current.sheet) return null;
  const ids = listSongs(p), i = ids.indexOf(current.sheet.video_id);
  return i < 0 ? null : ids[i + d] ?? null;
};

const capoFirst = () => (ctl.capo ? `Move the capo to ${ctl.capo}, then press play` : "Take the capo off, then press play");
function drawContext() {
  const box = $("pl-context");
  const p = inList && plById(inList);
  const ids = p ? listSongs(p) : [];
  const i = current.sheet ? ids.indexOf(current.sheet.video_id) : -1;
  box.hidden = i < 0;
  $("back").href = i < 0 ? "#/" : `#/playlist/${p.id}`;
  $("back").setAttribute("aria-label", `Back to ${i < 0 ? "songs" : p.name}`);
  $("back-name").textContent = i < 0 ? "Songs" : p.name;
  noteStars();
  if (i < 0) return;
  const step = el("span", "pills");
  for (const [d, label] of [[-1, "Previous"], [1, "Next song"]]) {
    const id = neighbor(d);
    const a = el(id ? "a" : "span", "pill", label);
    if (id) a.href = `#/song/${id}/in/${p.id}`; else a.setAttribute("aria-disabled", "true");
    step.append(a);
  }
  box.replaceChildren(el("span", "", `${p.name}, ${i + 1} of ${ids.length}`), step);
  if (held === current.sheet.video_id) {
    const go = el("button", "pill ink", capoFirst());
    go.type = "button";
    go.onclick = play;
    box.append(go);
  }
}

// Add to playlist: tick the playlists this song is in, or start a new one.
function drawMenu() {
  const id = current.sheet.video_id, menu = $("pl-menu");
  const stops = () => [...menu.querySelectorAll("button, input")]; // redrawn while open: keep the focus and the typed name
  const typed = menu.querySelector("input")?.value ?? "", at = stops().indexOf(document.activeElement);
  menu.replaceChildren(...playlists.map((p) => {
    const b = el("button", "opt");
    b.type = "button";
    b.setAttribute("role", "checkbox");
    const on = p.songs.includes(id);
    b.setAttribute("aria-checked", String(on));
    const box = el("span", "check");
    if (on) box.append(svg("check"));
    b.append(box, p.name);
    b.onclick = () => edit(p.id, on ? withoutSong(id) : withSong(id));
    return b;
  }));
  if (!playlists.length) menu.append(el("p", "none", "No playlists yet."));
  const form = el("form", "field");
  const input = el("input");
  input.placeholder = "New playlist";
  input.value = typed;
  input.maxLength = 80;
  input.required = true;
  input.setAttribute("aria-label", "New playlist name");
  const go = el("button", "", "Create");
  go.type = "submit";
  form.append(input, go);
  form.onsubmit = (e) => { e.preventDefault(); const name = input.value; input.value = ""; createPlaylist(name, [id]); };
  menu.append(form);
  if (at >= 0) (stops()[at] ?? input).focus();
}
// Every menu and the button that opens it. One "More" button holds the things you do now and then; Add to playlist and
// Theme swap its menu for their own.
const MENUS = {"more-menu": "more", "pl-menu": "more", "theme-menu": "more", "look-menu": "songs-view", "speed-menu": "rate"};
const openedMenu = () => Object.keys(MENUS).find((id) => !$(id).hidden);
const closeMenu = () => {
  for (const [id, button] of Object.entries(MENUS)) {
    if ($(id).contains(document.activeElement)) document.activeElement.blur(); // it is still seen going: the keys are the page's again
    $(id).hidden = true;
    $(button).setAttribute("aria-expanded", "false");
  }
};
const openMenu = (id) => {
  closeMenu();
  $(id).hidden = false;
  $(MENUS[id]).setAttribute("aria-expanded", "true");
  for (const few of $(id).querySelectorAll(".few")) mark(few, few.querySelector("label:has(:checked)"));
  ($(id).querySelector("input:checked") ?? $(id).querySelector("button, a, input"))?.focus();
};
$("more").onclick = () => (openedMenu() ? closeMenu() : openMenu("more-menu"));
$("add-pl").onclick = () => { drawMenu(); openMenu("pl-menu"); };
$("more-menu").addEventListener("click", (e) => { const o = e.target.closest(".opt"); if (o && !o.hasAttribute("aria-haspopup")) closeMenu(); });
// A press beside an open menu closes it and does nothing else. First in line, so what lies under it never hears of the press.
document.addEventListener("click", (e) => {
  const id = openedMenu();
  if (!id || e.target.closest(`#${id}, #${MENUS[id]}`)) return;
  closeMenu();
  if (e.detail) { e.preventDefault(); e.stopPropagation(); } // click number 0 comes from a key: that button was chosen
}, true);
for (const id of Object.keys(MENUS)) pullDown($(id), closeMenu);
for (const menu of [$("more-menu"), $("pl-menu")]) menu.addEventListener("keydown", (e) => {
  const d = {ArrowDown: 1, ArrowUp: -1}[e.key];
  if (!d) return;
  e.preventDefault();
  const stops = [...menu.querySelectorAll("button, a, input")].filter((x) => x.offsetParent);
  stops[(stops.indexOf(document.activeElement) + d + stops.length) % stops.length].focus();
});

// The two exits for a sheet that came out wrong (on the Mac only; the website's menu hides them).
$("remake").onclick = async () => {
  const s = current.sheet, {title, artist} = tidy(s.title, s.artist);
  if (job) return setError("One song at a time: wait for the current one to finish.");
  if (!await ask(`Make "${title || "Untitled"}" again?`, "It uses the same video and takes about a minute. The new sheet replaces this one, "
    + "with any chords you changed. The old sheet goes to the data/trash folder.", "Make again")) return;
  startSong(null, {title: title || "Untitled", by: artist}, `/api/songs/${s.video_id}/remake`);
};
$("delete-song").onclick = async () => {
  const id = current.sheet.video_id, {title} = tidy(current.sheet.title, current.sheet.artist);
  if (!await ask(`Delete "${title || "Untitled"}"?`, "It leaves Songs and your playlists. "
    + "Its files move to the data/trash folder, so you can get it back.", "Delete")) return;
  let r = null;
  try { r = await fetch(`/api/songs/${id}`, {method: "DELETE"}); } catch { /* reported below */ }
  if (!r?.ok) return setError((await r?.json().catch(() => ({})))?.detail || "Could not delete that song.");
  if (editing) stopEditing(); // nothing left to save them to
  sheets.delete(id);
  if (fresh.delete(id)) saveFresh();
  settings.set(id, {capo: 0, transpose: 0, easy: false, parts: null});
  current.sheet = null;
  await Promise.all([loadLibrary(), reloadPlaylists()]); // the server took it out of the playlists too
  location.hash = "#/";
};
document.addEventListener("keydown", (e) => {
  const open = e.key === "Escape" && openedMenu();
  if (open) { e.preventDefault(); closeMenu(); $(MENUS[open]).focus(); } // prevented: the chord editor leaves this Escape alone
});

/* ---------- tuner ---------- */

const label = (s) => (s.octave === 4 ? "e" : s.name); // guitarists' shorthand: high e
$("tn-strings").replaceChildren(...STRINGS.map((s) => {
  const x = el("li", "", label(s));
  x.title = `${s.name}${s.octave} · ${s.freq} Hz`;
  return x;
}));
let stopTuning = null;

function showReading(r) {
  const dial = $("tn-dial"), meter = $("tn-meter"), strings = [...$("tn-strings").children];
  const idle = !r, ok = r && Math.abs(r.cents) <= IN_TUNE;
  dial.classList.toggle("idle", idle);
  dial.classList.toggle("ok", !!ok);
  meter.classList.toggle("idle", idle);
  meter.classList.toggle("ok", !!ok);
  strings.forEach((x, i) => {
    const on = r && STRINGS[i].freq === r.string.freq;
    x.classList.toggle("on", !!on && !ok);
    x.classList.toggle("ok", !!on && !!ok);
  });
  if (idle) { $("tn-read").textContent = "Listening… play one string."; return; }
  $("tn-note").textContent = label(r.string);
  const off = clamp(r.cents, -50, 50);
  $("tn-needle").style.transform = `translateX(${(off / 50) * (meter.clientWidth / 2 - 6)}px)`;
  const read = $("tn-read");
  read.replaceChildren();
  const c = Math.round(Math.abs(r.cents));
  if (ok) read.append(el("b", "", "In tune"), ` · ${label(r.string)} string`);
  else read.append(el("b", "", `${c} cents ${r.cents < 0 ? "flat" : "sharp"}`), ` · ${r.cents < 0 ? "tighten" : "loosen"} the ${label(r.string)} string`);
}

function stopTuner() {
  if (!stopTuning) return;
  stopTuning();
  stopTuning = null;
  $("tn-start").textContent = "Start tuner";
  $("tn-note").textContent = "–";
  showReading(null);
  $("tn-read").textContent = "Press Start, then play one string at a time.";
}

$("tn-start").onclick = async () => {
  if (stopTuning) return stopTuner();
  setError("");
  $("tn-start").disabled = true; // a second press while the browser asks would open a second microphone
  try {
    const stop = await listen(showReading);
    if (view !== "tuner") return stop(); // you left while the browser was asking
    stopTuning = stop;
    $("tn-start").textContent = "Stop";
    showReading(null);
  } catch (e) {
    setError(e?.name === "NotAllowedError" ? "Strum needs the microphone to hear your guitar. Allow it for this site in your browser, then press Start again."
      : e?.name === "NotFoundError" ? "No microphone found. Plug one in or check your sound settings."
      : "Could not start the microphone.");
  } finally { $("tn-start").disabled = false; }
};


/* ---------- chord editing ---------- */

// While editing, the sheet is drawn from a working copy; nothing is saved until Save sends the changed slots.
let editing = null; // {rows, names: first row of each section -> its name, sel: {r, w, i} | {part: row} | null}
let sending = null; // the edit whose Save is on its way to the server
const slotChords = (rows, r, w) => (w === null ? rows[r].chords : rows[r].words[w].chords);
const slotKey = (r, w) => `${r}:${w ?? "-"}`;

const written = (chords) => chords.map((c) => c.name + (c.unsure ? "?" : "")).join("|");
// The chords Strum was not sure of, in the order of the song: [{r, w, i, time}].
const unsureChords = () => editing.rows.flatMap((row, r) => (row.type === "instrumental" ? [null] : row.words.map((_, k) => k))
  .flatMap((w) => slotChords(editing.rows, r, w).flatMap((c, i) => (c.unsure ? [{r, w, i, time: c.time}] : []))));

function changedSlots() {
  const out = new Map(); // key -> names
  if (!editing) return out;
  editing.rows.forEach((row, r) => {
    const slots = row.type === "instrumental" ? [null] : row.words.map((_, k) => k);
    for (const w of slots) {
      const now = slotChords(editing.rows, r, w), was = slotChords(current.sheet.rows, r, w);
      if (written(now) !== written(was)) out.set(slotKey(r, w), {r, w, names: now.map((c) => c.name), unsure: now.flatMap((c, i) => (c.unsure ? [i] : []))});
    }
  });
  return out;
}

const PART_NAMES = ["Intro", "Verse", "Pre-chorus", "Chorus", "Bridge", "Instrumental", "Outro"];
const partNames = (list) => new Map(list.map((p) => [p.from, p.name]));
const ownNames = () => partNames(sections(current.sheet.rows, settings.of(current.sheet.video_id).parts));
// The rows whose section name was given, changed or taken away in this edit.
function changedParts() {
  if (!editing) return [];
  const was = ownNames(), now = editing.names;
  return [...new Set([...was.keys(), ...now.keys()])].filter((r) => was.get(r) !== now.get(r));
}

function startEditing() {
  if (sending) return setError("Your last chord changes are still being saved. Try again in a moment.");
  editing = {rows: structuredClone(current.sheet.rows), names: ownNames(), sel: null};
  lastUnsure = -1;
  hideChord();
  pause();
  document.body.classList.add("editing-chords");
  $("player").hidden = true;
  $("editbar").hidden = false;
  move($("editbar"), {translate: "0 100%"}, 420);
  redrawEditing();
}

function stopEditing() {
  editing = null;
  document.body.classList.remove("editing-chords");
  $("editbar").hidden = true;
  $("player").hidden = view !== "song";
  move($("player"), {translate: "0 100%"}, 420);
  readSettings(); // another device may have changed them meanwhile
  redrawSheet();
}

function redrawSheet() {
  drawRows(current.sheet.rows);
  refresh();
  buildTrack();
  drawLoop();
  activeRow = -2;
  highlight(audio.currentTime);
}

function redrawEditing() {
  drawRows(editing.rows);
  refresh();
  activeRow = -2; // the rows are new: mark the playing line again
  highlight(audio.currentTime);
  const n = changedSlots().size + changedParts().length;
  $("eb-msg").textContent = n ? `${n} ${n === 1 ? "change" : "changes"} not saved yet. Tap a chord, a word or a section name to keep going.`
    : "Tap a chord or a section name to change it, or a word to add a chord.";
  const left = unsureChords().length;
  $("eb-next").hidden = !left;
  if (left && !n) $("eb-msg").textContent = `${left} unsure ${left === 1 ? "chord" : "chords"}, marked ?. Tap anything to change it.`;
  $("eb-idle").hidden = !!editing.sel;
  $("eb-edit").hidden = !editing.sel;
}

function selectSlot(r, w, i) {
  if (sending) return; // what is being saved must stay as it is
  editing.sel = {r, w, i};
  redrawEditing();
  const c = slotChords(editing.rows, r, w)[i];
  // quick picks: the chords already in this song, as shown
  openField("Chord", c && shownName(c.name), [...new Set(chordEls.map((x) => x.textContent))].slice(0, 12));
  if (editing.names.has(r)) return;
  const start = el("button", "part", "Start a section here");
  start.type = "button";
  start.onclick = () => selectPart(r);
  $("eb-chips").prepend(start);
}

// The section that starts at row r: rename it, take its name away, or start one.
function selectPart(r) {
  if (sending) return;
  editing.sel = {part: r};
  redrawEditing();
  openField("Section", editing.names.get(r), PART_NAMES);
}

function openField(what, value, picks) {
  const field = $("eb-name"), chord = what === "Chord";
  $("eb-what").textContent = chord ? "Chord" : "Section name";
  field.placeholder = chord ? "C, Am7, G/B" : "Verse";
  field.maxLength = chord ? 14 : 24;
  field.autocapitalize = chord ? "characters" : "words";
  field.value = value ?? "";
  field.removeAttribute("aria-invalid");
  $("eb-remove").hidden = !value;
  $("eb-chips").setAttribute("aria-label", chord ? "Chords in this song" : "Section names");
  $("eb-chips").replaceChildren(...picks.map((name) => {
    const b = el("button", "", name);
    b.type = "button";
    b.onclick = () => { field.value = name; $("eb-edit").requestSubmit(); };
    return b;
  }));
  $("eb-chips").scrollLeft = 0;
  field.focus();
}

function setPart(name) {
  const {part} = editing.sel;
  if (name) editing.names.set(part, name); else editing.names.delete(part);
  editing.sel = null;
  redrawEditing();
}

// names: what the slot now holds. The chord you had picked has been looked at, so it loses its mark; the others keep theirs.
function setSlot(names) {
  const {r, w, i} = editing.sel;
  const row = editing.rows[r], holder = w === null ? row : row.words[w];
  // shown while editing only; the server sets the saved times, in the same way
  const marks = new Set(holder.chords.filter((c, k) => c.unsure && k !== i).map((c) => `${c.time} ${c.name}`));
  holder.chords = retime(holder.chords, names, holder.start ?? row.start, (w === null ? null : row.words[w + 1]?.start) ?? row.end)
    .map((c) => (marks.has(`${c.time} ${c.name}`) ? {...c, unsure: true} : c));
  editing.sel = null;
  hearing = 0;
  redrawEditing();
}
// To the next unsure chord after the last one, and plays the song around it. Done says it is right as it is.
let lastUnsure = -1, hearing = 0; // hearing: where that playing stops by itself
$("eb-next").onclick = () => {
  const all = unsureChords(), next = all.find((c) => c.time > lastUnsure) ?? all[0];
  lastUnsure = next.time;
  leaveLoop(next.r);
  selectSlot(next.r, next.w, next.i);
  document.querySelector("#sheet .chord.sel")?.scrollIntoView({block: "center"});
  audio.currentTime = Math.max(0, next.time - 3);
  hearing = next.time + 3;
  play();
};

$("eb-edit").addEventListener("submit", (e) => {
  e.preventDefault();
  if ("part" in editing.sel) return setPart($("eb-name").value.trim());
  const typed = $("eb-name").value.trim().replace(/^([a-g])/, (m) => m.toUpperCase());
  const {r, w, i} = editing.sel;
  const names = slotChords(editing.rows, r, w).map((c) => c.name);
  if (!typed) { names.splice(i, 1); return setSlot(names); }
  if (!CHORD.test(typed)) { $("eb-name").setAttribute("aria-invalid", "true"); return; }
  names[i] = transpose(typed, -current.shift); // typed as shown (capo, transpose); kept in the song's own key
  setSlot(names);
});
$("eb-remove").onclick = () => {
  if ("part" in editing.sel) return setPart("");
  const {r, w, i} = editing.sel;
  const names = slotChords(editing.rows, r, w).map((c) => c.name);
  names.splice(i, 1);
  setSlot(names);
};
$("edit-chords").onclick = () => { if (!editing && !needsSignal("Chords can be changed")) startEditing(); };
for (const id of ["save-txt", "save-html"]) $(id).addEventListener("click", (e) => { if (needsSignal("The sheet can be saved")) e.preventDefault(); });
// The edit bar's own play button: with a chord or word picked, it plays from the start of that line, so you hear what you are fixing.
$("eb-play").onclick = () => {
  if (!audio.paused) return audio.pause();
  hearing = 0;
  if (editing?.sel) audio.currentTime = rowStart(editing.sel.r ?? editing.sel.part);
  play();
};
// Cancel, Escape, leaving the page and reloading all ask first when there are changes to lose.
const unsaved = () => (editing && !sending ? changedSlots().size + changedParts().length : 0); // on their way to the server: nothing to lose by leaving the song
const discard = (lead) => { const n = unsaved(); return ask(`${lead} ${n} ${changedParts().length ? "" : "chord "}${n === 1 ? "change" : "changes"}?`, "", "Discard"); };
const cancelEditing = async () => { if (!sending && (!unsaved() || await discard("Discard")) && editing) stopEditing(); };
window.addEventListener("beforeunload", (e) => { if (sending || unsaved()) e.preventDefault(); });
$("eb-cancel").onclick = cancelEditing;
$("eb-save").onclick = async () => {
  const ops = [...changedSlots().values()].map(({r, w, names, unsure}) => ({row: r, word: w, names, ...(unsure.length && {unsure})}));
  if (sending) return;
  const id = current.sheet.video_id, title = $("title").textContent, edit = editing;
  const keepNames = changedParts().length > 0; // by time: a saved chord edit can take a row away
  const saveNames = () => { if (keepNames) settings.set(id, {parts: [...edit.names].sort(([a], [b]) => a - b).map(([r, name]) => ({name, time: edit.rows[r].start}))}); };
  if (!ops.length) { saveNames(); stopEditing(); if (keepNames) sayDone(); return; }
  setError("");
  const busy = (on) => {
    sending = on ? edit : null;
    $("eb-save").disabled = $("eb-cancel").disabled = on;
    $("eb-save").textContent = on ? "Saving…" : "Save";
  };
  busy(true);
  let res = null, saved = null;
  try {
    res = await fetch(`/api/songs/${id}/chords`, {method: "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify({ops})});
    if (res.ok) saved = await res.json();
  } catch { /* reported below */ }
  const body = saved ? null : await res?.json().catch(() => null);
  busy(false);
  if (!saved) {
    const why = body?.error || body?.detail || "Could not save your chords.";
    return setError(editing === edit ? why : `The chord changes to “${title}” were not saved. ${why}`);
  }
  sheets.set(id, saved);
  keep.put(`/data/${id}/sheet.json`, saved);
  saveNames();
  if (current.sheet?.video_id !== id) return; // you opened another song meanwhile
  if (loop && saved.rows.length !== current.sheet.rows.length) loop = null; // a row went away: its lines are numbered anew
  current.sheet = saved;
  if (editing !== edit) return redrawSheet(); // you left the song page and the edit with it
  stopEditing();
  sayDone();
};
function sayDone() {
  $("more-msg").textContent = "Saved";
  setTimeout(() => { $("more-msg").textContent = ""; }, 2000);
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !editing || e.defaultPrevented) return;
  if (editing.sel) { editing.sel = null; redrawEditing(); } else cancelEditing();
});

/* ---------- views ---------- */

const VIEWS = ["login", "job", "song", "songs", "add", "playlists", "playlist", "tuner"];
const ORDER = ["songs", "playlists", "playlist", "tuner", "add", "job", "song"]; // a page further on comes in from the right
let view = "songs", drawn = false; // drawn: a page has been shown
const places = {}; // where each page was scrolled to when you left it

// The page slides in the way you went, and what is on it follows.
function enter(v, was) {
  const deep = [v, was].some((x) => x === "song" || x === "playlist"), way = ORDER.indexOf(v) > ORDER.indexOf(was) ? 1 : -1;
  move($(`view-${v}`), {opacity: 0, translate: `${(deep ? 36 : 14) * way}px 0`}, deep ? 420 : 300);
  if (v === "song") {
    cascade($("sheet").children, undefined, 34, 520);
    move($("player"), {translate: "0 100%"}, 480);
    if (lifted) liftCover(lifted.src, lifted.box, $("song-art").querySelector(".fld")?.getBoundingClientRect(), $("main"));
    lifted = null;
  }
  else if (was === "song") move(document.querySelector(".top"), {translate: "0 100%"}, 480);
  else cascade($(`view-${v}`).querySelectorAll(".list > li, .tuner > *, .field, .pills > *"));
}

function show(v) {
  // every page shares one scroller: a new page starts at its top, the page you opened a song from where you left it, and the
  // open song returns to its current line
  const was = view, changed = v !== view || !drawn, back = v === "song" && v !== view;
  if (changed) { if (drawn) places[was] = $("main").scrollTop; closeMenu(); }
  drawn = true;
  view = v;
  for (const name of VIEWS) $(`view-${name}`).hidden = name !== v;
  $("player").hidden = v !== "song" || !current.sheet;
  document.body.classList.toggle("on-song", v === "song");
  if (changed) $("main").scrollTo({top: was === "song" ? places[v] ?? 0 : 0, behavior: "instant"});
  if (v !== "song") { pause(); hideChord(); } // the player lives on the song page
  if (v !== "tuner") stopTuner(); // the microphone is only on while the tuner page is open
  if (v === "song") { settle(); mark(tabs, tabs.querySelector("[aria-selected=true]")); } // drawn while hidden they have no layout yet
  if (back && activeRow > 0) rowEls[activeRow]?.scrollIntoView({block: "center", behavior: "instant"});
  document.title = v === "song" && current.sheet ? `${$("title").textContent} · Strum` : "Strum";
  const tab = {playlist: "playlists", job: "add", song: "songs"}[v] ?? v;
  $("nav").style.setProperty("--i", Math.max(["songs", "playlists", "tuner", "add"].indexOf(tab), 0));
  for (const a of $("nav").children) if (a.id === `nav-${tab}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  if (changed) enter(v, was); // last: everything is in its place by now
}

let keepError = false; // an error that sent us home must survive the hash change it caused

async function route() {
  if (keepError) keepError = false; else setError("");
  if (locked) return show("login");
  const [, name, id, , listId] = location.hash.split("/");
  if (name === "add" || name === "spotify") { needsSignal("Songs can be added"); return show("add"); } // #/spotify: its address before the two ways to add a song shared a page
  if (name === "tuner") return show("tuner");
  if (name === "playlists") return show("playlists");
  if (name === "playlist" && plById(id)) { shownPl = id; endRename(); show("playlist"); return drawPlaylistPage(); }
  if (name === "job") return job ? show("job") : (location.hash = "#/");
  if (name === "song" && VID.test(id || "")) return openSong(id, listId);
  show("songs");
}

async function openSong(id, listId = null) {
  inList = plById(listId) ? listId : null;
  const here = location.hash, playNow = autoplay;
  autoplay = false;
  if (current.sheet?.video_id !== id) {
    let sheet = sheets.get(id);
    if (!sheet) {
      try {
        const r = await fetch(`/data/${id}/sheet.json`);
        if (location.hash !== here) return;
        if (r.status === 401) { locked = true; document.body.classList.add("locked"); return show("login"); }
        if (!r.ok) throw new Error(r.status);
        sheet = await r.json();
        sheets.set(id, sheet);
        keep.put(`/data/${id}/sheet.json`, sheet);
        if (location.hash !== here) return;
      } catch {
        if (location.hash !== here) return;
        keepError = true;
        location.hash = "#/";
        return setError(isOffline() ? `${NO_SIGNAL} That song isn't saved on this device yet.` : "Could not open that song. It may have been deleted.");
      }
    }
    if (current.sheet?.video_id !== id) renderSheet(sheet); // Back, pressed while it loads, asks for the same song twice
  }
  if (fresh.delete(id)) { saveFresh(); drawLibrary(); }
  document.querySelectorAll(".opening").forEach((x) => x.classList.remove("opening"));
  if (recent()[0] !== id) { store.set("strum_recent", JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 20))); drawSongs(); }
  show("song");
  drawContext();
  if (playNow) audio.play().catch(() => {});
  syncStars();
}

/* ---------- chords, capo, transpose ---------- */

// A chord as you see it: moved by the capo and transpose, and made easy when you asked for that. Edit chords shows the real ones.
const easyOn = () => ctl.easy && !editing;
function shownName(name) {
  const moved = transpose(name, current.shift, scale); // re-spells at shift 0 too
  return easyOn() ? easyName(moved) : moved;
}
// The only place chord text is drawn.
function drawChord(span) { span.textContent = shownName(span.dataset.name); }

const names = () => chordEls.map((c) => c.dataset.name);
const ctl = {capo: 0, transpose: 0, easy: false};
function readSettings() { const {capo, transpose, easy} = settings.of(current.sheet.video_id); Object.assign(ctl, {capo, transpose, easy}); }
const keepSettings = () => { if (current.sheet) settings.set(current.sheet.video_id, {...ctl}); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function drawInfo() {
  const panel = $("panel-chords");
  panel.replaceChildren();
  if (!current.sheet) return;
  for (const n of new Set(chordEls.map((c) => c.textContent))) panel.append(shapeFigure(n));
  markShape();
  if (popFor) showChord(popFor); // capo or transpose renamed it
}

function shapeFigure(n) {
  const fig = el("figure", "shape");
  fig.dataset.name = n;
  fig.append(el("figcaption", "", n));
  const pos = db && findFingering(db, n);
  if (pos) {
    const box = el("div");
    box.innerHTML = diagramSvg(pos, n); // numbers and the XML-escaped name only
    fig.append(box);
    if (pos.noBass) fig.append(el("small", "", `${n.split("/")[0]} shape`)); // honest: the bass note is not in this picture
  } else fig.append(el("div", "none", db ? "no diagram" : ""));
  return fig;
}

// Tap a chord on the sheet: its diagram pops up beside it. Tapping the rest of the line still jumps there.
const pop = $("chord-pop");
let popFor = null;
const hideChord = () => { popFor = null; if (pop.matches(":popover-open")) pop.hidePopover(); };
function placeChord() {
  if (!popFor?.isConnected) return hideChord();
  const b = popFor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = `${clamp(b.left + b.width / 2 - w / 2, 8, innerWidth - w - 8)}px`;
  pop.style.top = `${b.top - h - 8 >= 8 ? b.top - h - 8 : b.bottom + 8}px`; // above the pill, or below near the top
}
function showChord(span) {
  popFor = span;
  pop.replaceChildren(shapeFigure(span.textContent));
  pop.setAttribute("aria-label", `${span.textContent} chord`);
  if (!pop.matches(":popover-open")) pop.showPopover();
  placeChord();
}
const toggleChord = (span) => (popFor === span ? hideChord() : showChord(span));
$("main").addEventListener("scroll", () => popFor && placeChord(), {passive: true});
window.addEventListener("resize", () => popFor && placeChord());
document.addEventListener("click", (e) => { if (popFor && !e.target.closest("#chord-pop, #sheet .chord")) hideChord(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && popFor) { popFor.focus(); hideChord(); } });

// The diagram of the chord sounding now is lit and scrolled to the middle of its strip.
function markShape() {
  const panel = $("panel-chords"), name = activeChord?.textContent;
  for (const f of panel.children) f.classList.toggle("now", f.dataset.name === name);
  const f = panel.querySelector(".now");
  if (f) panel.scrollTo({left: f.offsetLeft - (panel.clientWidth - f.offsetWidth) / 2});
  drawNow();
}

// The panel: the chord sounding now (before the song starts, its first one) and the next different one. In a loop, the next
// chord after the last line is the loop's first.
function drawNow() {
  const at = Math.max(chordEls.indexOf(activeChord), 0), name = chordEls[at]?.textContent ?? "";
  const looped = loop ? chordEls.filter((c) => { const r = rowEls.indexOf(c.closest(".row")); return r >= loop.from && r <= loop.to; }) : [];
  const k = looped.indexOf(chordEls[at]);
  const ahead = k < 0 ? chordEls.slice(at + 1) : [...looped.slice(k + 1), ...looped];
  const next = ahead.find((c) => c.textContent !== name)?.textContent ?? "";
  const box = $("chords-now"), key = `${name} ${next} ${!!db}`;
  if (box.dataset.key === key) return;
  // the next chord is due: it travels from its corner to the place of the chord now
  const due = !box.hidden && name && box.dataset.next === name;
  const from = due && [$("next-name"), $("next-shape").querySelector("svg")].map((x) => x?.getBoundingClientRect());
  Object.assign(box.dataset, {key, next});
  stars.chord(name, next);
  box.hidden = !name;
  $("next-chord").hidden = !next;
  for (const [id, n] of [["now", name], ["next", next]]) {
    const root = n.match(/^[A-G][#b]?/)?.[0] ?? n, rest = n.slice(root.length); // the root is what you read first: Cmaj7 is a big C
    $(`${id}-name`).replaceChildren(root, ...(rest ? [el("small", "", rest)] : []));
    $(`${id}-name`).style.setProperty("--n", root.length + rest.length * (id === "now" ? 0.45 : 0.65)); // its width in letters: long names are set smaller
    $(`${id}-shape`).replaceChildren(...(n ? [shapeFigure(n)] : []));
    const both = [$(`${id}-name`), $(`${id}-shape`)];
    if (id === "now" && due) { fly(both[0], from[0]); fly(both[1].querySelector("svg"), from[1]); }
    else for (const x of both) move(x, {opacity: 0, translate: id === "next" ? "22px 0" : "0 8px"}, 360);
  }
}

function refresh() {
  current.shift = ctl.transpose - ctl.capo;
  scale = spelling(names().map((n) => transpose(n, current.shift)));
  chordEls.forEach(drawChord);
  $("capo").textContent = ctl.capo;
  $("transpose").textContent = ctl.transpose > 0 ? `+${ctl.transpose}` : ctl.transpose;
  $("reset").hidden = !ctl.capo && !ctl.transpose;
  const best = easiest(), off = (b, on) => $(b).setAttribute("aria-disabled", String(on)); // not disabled: the keyboard stays on the button
  off("capo-down", ctl.capo === 0);
  off("capo-up", ctl.capo === 7);
  off("tr-down", ctl.transpose === -6);
  off("tr-up", ctl.transpose === 6);
  off("suggest", best === ctl.capo);
  $("suggest").textContent = `Easiest capo ${best === ctl.capo ? "✓" : best}`;
  $("easy").setAttribute("aria-checked", String(ctl.easy));
  const id = current.sheet?.video_id;
  if (id) {
    for (const w of document.querySelectorAll(`a[data-id="${id}"] .who`)) w.textContent = who(current.sheet);
  }
  if (held) drawContext(); // its note names the capo
  drawInfo();
  settle();
  if (stars.isOpen()) songToStars();
}

// Chord pills hang over the words after them (width-0 slot), so a long chord never splits a word.
// Only where two pills would touch is the later word pushed right, and pills that would hang over the edge of the page
// move left as far as there is room. Needs layout, so it runs while visible.
function settle() {
  if (view !== "song") return;
  for (const row of rowEls) {
    if (row.classList.contains("inst") || row.classList.contains("bare")) continue;
    const words = [...row.children], edge = row.getBoundingClientRect().right - 6;
    for (const w of words) w.style.marginLeft = w.firstElementChild.style.marginLeft = "";
    let lastRight = -Infinity, lastTop = null;
    for (const w of words) {
      const pills = w.firstElementChild;
      if (!pills?.childElementCount) continue;
      const first = pills.firstElementChild, last = pills.lastElementChild;
      let box = first.getBoundingClientRect();
      if (lastTop !== null && Math.abs(box.top - lastTop) > 4) lastRight = -Infinity; // wrapped to a new line
      if (box.left < lastRight + 4) {
        w.style.marginLeft = `${lastRight + 4 - box.left}px`;
        box = first.getBoundingClientRect();
      }
      const over = last.getBoundingClientRect().right - edge;
      if (over > 0) pills.style.marginLeft = `${-Math.min(over, Math.max(box.left - Math.max(lastRight + 4, 0), 0))}px`;
      lastTop = box.top;
      lastRight = last.getBoundingClientRect().right;
    }
  }
}
let settleTimer = 0;
window.addEventListener("resize", () => { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 120); });
document.fonts?.ready.then(() => settle());

// The large sheet is sized for arm's length. Its button or S switches it, and the choice is remembered.
function setLarge(on) {
  document.body.classList.toggle("large-sheet", on);
  $("large").setAttribute("aria-pressed", String(on));
  move($("sheet"), {opacity: 0, scale: on ? .94 : 1.05}, 420);
  store.set("strum_big", on ? "1" : "0"); // not "strum_large": the first play used to set that one by itself
  settle();
  if (activeRow > 0) rowEls[activeRow]?.scrollIntoView({block: "center"}); // keep your place
}
$("large").onclick = () => setLarge(!document.body.classList.contains("large-sheet"));
if (store.get("strum_big") === "1") { document.body.classList.add("large-sheet"); $("large").setAttribute("aria-pressed", "true"); }

const easiest = () => (names().length ? suggestCapo(names().map((n) => transpose(ctl.easy ? basic(n) : n, ctl.transpose))) : 0);
// The number rolls, and the new chords run down the page.
function rolled(key, d) {
  move($(key), {opacity: 0, translate: `0 ${12 * d}px`}, 260);
  for (const c of chordEls) {
    const {top, bottom} = c.getBoundingClientRect();
    if (bottom > 0 && top < innerHeight) move(c, {opacity: .1, translate: "0 5px"}, 380, Math.max(top, 0) * .28);
  }
  cascade($("panel-chords").children, {opacity: 0, translate: "0 8px"}, 24, 320);
}
function setCtl(key, to) {
  const d = Math.sign(to - ctl[key]);
  if (!d) return;
  ctl[key] = to;
  keepSettings();
  refresh();
  rolled(key, d);
}
const bump = (key, d, lo, hi) => () => setCtl(key, clamp(ctl[key] + d, lo, hi));
$("capo-down").onclick = bump("capo", -1, 0, 7);
$("capo-up").onclick = bump("capo", 1, 0, 7);
$("tr-down").onclick = bump("transpose", -1, -6, 6);
$("tr-up").onclick = bump("transpose", 1, -6, 6);
$("reset").onclick = () => { ctl.capo = ctl.transpose = 0; keepSettings(); refresh(); };
$("suggest").onclick = () => setCtl("capo", easiest());
$("easy").onclick = () => {
  ctl.easy = !ctl.easy;
  keepSettings();
  hideChord();
  redrawSheet();
  cascade($("panel-chords").children, {opacity: 0, translate: "0 8px"}, 24, 320);
};

const tabs = $("tab-chords").parentElement;
for (const [tab, panel] of [["tab-chords", "panel-chords"], ["tab-strum", "panel-strum"]]) {
  $(tab).onclick = () => {
    for (const t of ["tab-chords", "tab-strum"]) $(t).setAttribute("aria-selected", String(t === tab));
    $("panel-chords").hidden = panel !== "panel-chords";
    $("panel-strum").hidden = panel !== "panel-strum";
    mark(tabs, $(tab));
    move($(panel), {opacity: 0, translate: `${panel === "panel-strum" ? 16 : -16}px 0`});
  };
}

/* ---------- sheet ---------- */

function chordEl(c) {
  const s = el("span", "chord");
  s.dataset.name = c.name;
  s.dataset.time = c.time;
  drawChord(s);
  chordEls.push(s);
  return s;
}

function renderSheet(sheet) {
  current.sheet = sheet;
  current.shift = 0;
  rowEls = []; chordEls = []; activeRow = -2; activeChord = null; loop = null; // -2: first highlight always marks rows
  $("view-song").lang = sheet.language || "en";
  const shown = tidy(sheet.title, sheet.artist);
  $("title").textContent = shown.title || "Untitled";
  document.title = `${shown.title} · Strum`;

  const by = $("by");
  by.replaceChildren();
  $("artist").textContent = shown.artist || "";
  $("song-art").replaceChildren(thumb(sheet.video_id, true));
  if (shown.artist) by.append(el("span", "slim", `${shown.artist} · `)); // the Mac shows it under the title
  if (sheet.bpm) by.append(`${Math.round(sheet.bpm)} BPM · `);
  const src = link(sheet.url, "YouTube");
  src.title = sheet.url; // the matched video: a wrong match is one click away
  by.append("from ", src);
  $("save-txt").href = `/data/${sheet.video_id}/sheet.txt`;
  $("save-html").href = `/data/${sheet.video_id}/sheet.html`;

  const strum = $("panel-strum");
  const bar = {3: "3/4", 4: "4/4", 6: "6/8"}[sheet.beats_per_bar];
  strum.replaceChildren(...(bar ? [el("b", "", sheet.strum), el("span", "", `Suggested pattern for ${Math.round(sheet.bpm)} BPM in ${bar}. A starting point, not detected from the recording.`)]
    : [el("span", "", "The beat in this song is too loose to tell its bars, so there is no pattern to suggest.")]));

  readSettings();
  drawRows(sheet.rows);
  refresh();
  setSpeed(1);
  audio.src = `/data/${sheet.video_id}/audio.mp3${keep.has(sheet.video_id) ? "?saved" : ""}`;
  showPlaying(false); // a new source fires no pause
  buildTrack();
  drawLoop();
  highlight(0);
  $("main").scrollTop = 0;
}

// The lyric and chord rows. While editing, every chord and word is a target.
function drawRows(data) {
  rowEls = []; chordEls = []; activeChord = null;
  const box = $("sheet");
  box.replaceChildren();
  const changed = changedSlots();
  const chordFor = (c, r, w, i) => {
    const s = chordEl(c);
    if (editing) {
      s.tabIndex = 0;
      s.setAttribute("role", "button");
      s.classList.toggle("changed", changed.has(slotKey(r, w)));
      if (c.unsure) { s.classList.add("unsure"); s.setAttribute("aria-label", `${s.textContent}, unsure`); }
      s.classList.toggle("sel", editing.sel?.r === r && editing.sel?.w === w && editing.sel?.i === i);
      s.onclick = (e) => { e.stopPropagation(); selectSlot(r, w, i); };
      s.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); selectSlot(r, w, i); } };
    } else {
      s.tabIndex = 0;
      s.setAttribute("role", "button");
      s.setAttribute("aria-haspopup", "dialog");
      s.onclick = (e) => { e.stopPropagation(); toggleChord(s); };
      s.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); toggleChord(s); } };
    }
    return s;
  };
  parts = editing ? spans(editing.names, data.length) : sections(data, settings.of(current.sheet.video_id).parts);
  if (easyOn()) data = easyRows(data);
  const partsChanged = changedParts();
  data.forEach((row, i) => {
    const part = parts.find((p) => p.from === i);
    if (part) box.append(partLabel(part, partsChanged.includes(i)));
    const div = el("div", "row");
    if (row.type === "instrumental") {
      div.classList.add("inst");
      row.chords.forEach((c, k) => div.append(chordFor(c, i, null, k)));
      if (editing) {
        const add = el("button", "chord add");
        add.append(svg("plus"));
        add.type = "button";
        add.setAttribute("aria-label", "Add a chord to this row");
        add.onclick = (e) => { e.stopPropagation(); selectSlot(i, null, row.chords.length); };
        div.append(add);
      }
    } else {
      if (!row.words.some((w) => w.chords.length)) div.classList.add("bare");
      row.words.forEach((w, k) => {
        const next = row.words[k + 1];
        const span = el("span", "w");
        const top = el("span", "c"), text = editing ? el("span", "", w.text) : w.text;
        w.chords.forEach((c, n) => top.append(chordFor(c, i, k, n)));
        if (editing) { // tap a word, or press Enter on it: add a chord there
          span.onclick = () => selectSlot(i, k, w.chords.length);
          text.tabIndex = 0;
          text.setAttribute("role", "button");
          text.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); selectSlot(i, k, w.chords.length); } };
        }
        span.append(top, text);
        if (next && CJK.test(w.text.slice(-1)) && CJK.test(next.text[0])) span.classList.add("join");
        div.append(span);
      });
    }
    div.tabIndex = editing ? -1 : 0; // while editing, the chords and words are the stops
    div.setAttribute("role", "group"); // not a button: its chords are buttons, and a button cannot hold others
    div.addEventListener("click", (e) => rowAction(i, e.shiftKey));
    div.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); rowAction(i, e.shiftKey); } // Space stays play/pause
    });
    rowEls.push(div);
    box.append(div);
  });
}

// A section's name goes to its start; the button beside it loops it. While editing, a tap changes the name.
function partLabel(part, changed) {
  const box = el("div", "label"), name = el("button", "jump", part.name), repeat = el("button", "repeat");
  name.type = repeat.type = "button";
  if (editing) {
    name.classList.toggle("changed", changed);
    name.classList.toggle("sel", editing.sel?.part === part.from);
    name.onclick = () => selectPart(part.from);
    box.append(name);
    return box;
  }
  name.onclick = () => rowAction(part.from);
  repeat.append($("loop").firstElementChild.cloneNode(true));
  repeat.setAttribute("aria-label", `Loop the ${part.name.toLowerCase()}`);
  repeat.onclick = () => { if (loops(part)) { loop = null; drawLoop(); } else setLoop(part.from, part.to); };
  box.append(name, repeat);
  return box;
}
const loops = (part) => loop?.from === part.from && loop.to === part.to;

/* ---------- player, song map, loop ---------- */

const rows = () => current.sheet?.rows ?? [];
const duration = () => (Number.isFinite(audio.duration) && audio.duration) || current.sheet?.duration || 1;
const rowStart = (i) => rows()[i]?.start ?? 0;
const rowEnd = (i) => (i + 1 < rows().length ? rowStart(i + 1) : duration());
const rowAt = (t) => { let r = -1; rows().forEach((row, i) => { if (row.start <= t) r = i; }); return r; };

function buildTrack() {
  const track = $("track");
  const bounds = [0, ...rows().map((r) => r.start), duration()];
  segEls = [];
  track.replaceChildren(...bounds.slice(0, -1).map((b, k) => {
    const seg = el("i");
    seg.style.flex = Math.max(bounds[k + 1] - b, 0.01);
    seg.dataset.row = k - 1; // the first segment is the lead-in before row 0
    seg.classList.toggle("cut", parts.some((p) => p.from === k - 1 && b > 0)); // a section starts here
    segEls.push(seg);
    return seg;
  }), $("tip"));
  $("t-end").textContent = fmt(duration());
  track.setAttribute("aria-valuemax", Math.round(duration()));
}

function drawLoop() {
  const inLoop = (i) => loop && i >= loop.from && i <= loop.to;
  rowEls.forEach((r, i) => r.classList.toggle("loop", inLoop(i)));
  segEls.forEach((s) => s.classList.toggle("loop", inLoop(Number(s.dataset.row))));
  document.querySelectorAll("#sheet .repeat").forEach((b, k) => b.setAttribute("aria-pressed", String(!!loops(parts[k]))));
  const b = $("loop");
  if (loop && b.getAttribute("aria-pressed") === "false") move(b.firstElementChild, {rotate: "-360deg"}, 700);
  b.setAttribute("aria-pressed", String(!!loop));
  const n = loop ? loop.to - loop.from + 1 : 0;
  drawNow();
  noteStars();
  b.setAttribute("aria-label", loop ? `Looping ${n} ${n === 1 ? "line" : "lines"}. Click to stop.` : "Loop the current line");
}

function setLoop(from, to) {
  loop = {from: Math.min(from, to), to: Math.max(from, to)};
  outside = false;
  drawLoop();
  if (audio.currentTime < rowStart(loop.from) || audio.currentTime >= rowEnd(loop.to)) audio.currentTime = rowStart(loop.from);
}

// A jump outside the loop does not end it: play carries on from there and loops again once it is back inside.
// Only L (or the loop button) clears a loop.
let outside = false;
function leaveLoop(i) { outside = !!loop && (i < loop.from || i > loop.to); }

function rowAction(i, extend) {
  if (editing) return; // taps edit chords instead
  if (extend) return setLoop(loop ? loop.from : Math.max(activeRow, 0), i);
  leaveLoop(i);
  audio.currentTime = rowStart(i);
  highlight(audio.currentTime);
}

$("loop").onclick = () => {
  if (loop) { loop = null; drawLoop(); } else setLoop(Math.max(activeRow, 0), Math.max(activeRow, 0));
};

// How fast the song plays, 1 is as recorded. The browser keeps the pitch. Every song starts at 1: it is for the part you practise now.
const SPEEDS = [.5, .6, .7, .8, .9, 1];
const percent = (v) => `${Math.round(v * 100)}%`;
let speed = 1;
function setSpeed(v) {
  speed = v;
  audio.defaultPlaybackRate = audio.playbackRate = v; // the default too: loading the audio goes back to it
  const label = v === 1 ? "1×" : percent(v), changed = $("rate").textContent !== label;
  $("rate").replaceChildren(el("span", "", label));
  $("rate").setAttribute("aria-label", `Speed, ${percent(v)}`);
  $("rate").classList.toggle("on", v !== 1);
  $("rate").style.setProperty("--fill", v);
  if (changed) move($("rate").firstElementChild, {opacity: 0, translate: "0 10px"}, 260);
  drawTempo($("ratetip"));
  if ($("tempo")) drawTempo($("tempo"));
  noteStars();
}
// The speed in words, for the bubble over the button and the head of its sheet.
function drawTempo(box) {
  const {bpm} = current.sheet ?? {}, [big, small] = box.children;
  if (big.textContent && big.textContent !== percent(speed)) move(big, {opacity: .3, translate: "0 6px"}, 240);
  big.textContent = percent(speed);
  small.textContent = bpm ? `${Math.round(bpm * speed)} of ${Math.round(bpm)} BPM` : speed === 1 ? "As recorded" : "Slower";
  box.style.setProperty("--beat", `${60 / ((bpm || 100) * speed)}s`);
}
$("rate").onclick = () => {
  if (!$("speed-menu").hidden) return closeMenu();
  const count = onOff("count-in", "Count in before a loop", counts, (on) => {
    counts = on;
    store.set("strum_count", on ? "on" : "off");
    if (on) wakeClicks(); else if (counting) { stopCount(); play(); }
  });
  const speeds = choices("speeds", "Speed", SPEEDS.map((v) => [v, percent(v)]), speed, setSpeed), tempo = el("p");
  tempo.id = "tempo";
  tempo.append(el("b"), el("span"), el("i")); // the dot beats at the speed you pick
  drawTempo(tempo);
  speeds.firstElementChild.after(tempo);
  $("speed-menu").replaceChildren(speeds, count);
  openMenu("speed-menu");
};
// A tap picks and is done; the arrow keys go on choosing. (They click the radio button too, but as click number 0.)
$("speed-menu").addEventListener("click", (e) => { if (e.detail && e.target.closest("label")) closeMenu(); });
// Held and slid, the button is the control itself: left is slower, right is faster.
let slidFrom = null;
slidable($("rate"), 24, (steps) => {
  const on = steps !== undefined;
  $("rate").classList.toggle("sliding", on);
  if (!on) { slidFrom = null; return; }
  if (slidFrom === null) drawTempo($("ratetip")); // the song may have come after the last change
  slidFrom ??= SPEEDS.indexOf(speed);
  const v = SPEEDS[clamp(slidFrom + steps, 0, SPEEDS.length - 1)];
  if (v !== speed) setSpeed(v);
});

const noAudio = () => setError(isOffline() ? `${NO_SIGNAL} This song's audio isn't saved on this device yet.` : "Could not load this song's audio. Reload the page to try again.");
// Before a loop, one bar of clicks (count.js). Kept on this device: it is about where you practise, not about the song.
let counts = store.get("strum_count") === "on", counting = null; // counting: stops the clicks that are running
function stopCount() {
  if (!counting) return;
  counting();
  counting = null;
  if (audio.paused) { letSleep(); showPlaying(false); }
}
function playCounted() {
  if (!counts || !loop || outside || editing) return play();
  stopCount();
  countFor = audio.currentTime;
  counting = countIn(clicks(current.sheet, audio.currentTime), speed, () => { counting = null; play(); }, showBeat);
  audio.pause(); // after counting is set: this pause is part of playing
  showPlaying(true);
  stayAwake();
}
function pause() { stopCount(); audio.pause(); }
function play() {
  if (audio.error) freshAudio(); // it failed earlier: another go before giving up
  audio.play().catch((e) => {
    if (e.name === "NotSupportedError") noAudio();
    if (audio.paused && !counting) { letSleep(); showPlaying(false); }
  });
}
const playButtons = [$("play"), $("eb-play"), $("st-play")];
// The count shows in the play button, one number a click.
function showBeat(n) {
  for (const b of playButtons) {
    b.querySelector(".beat")?.remove();
    if (!n) continue;
    const beat = el("span", "beat", String(n));
    b.append(beat);
    move(beat, {opacity: 0, scale: 1.5}, 220);
  }
}
// A ring turns around it while the sound is on its way.
const waiting = () => playButtons.forEach((b) => b.classList.toggle("wait", !audio.paused && audio.readyState < 3));
for (const e of ["play", "waiting", "playing", "canplay", "pause", "error", "emptied", "seeked"]) audio.addEventListener(e, waiting);
for (const b of playButtons) b.addEventListener("click", () => ring(b));
$("play").onclick = () => {
  if (counts) wakeClicks();
  if (audio.paused && !counting) playCounted(); else pause();
};
let ticking = false;
const showPlaying = (on) => {
  for (const b of [$("play"), $("eb-play"), $("st-play")]) { b.classList.toggle("on", on); b.setAttribute("aria-label", on ? "Pause" : "Play"); }
};
// The screen stays on while a song plays: the phone is on a stand and nobody touches it. A refusal is ignored.
let awake = null; // the promise of the lock, so a pause that comes before the lock is granted still releases it
const letSleep = () => { awake?.then((lock) => lock?.release()); awake = null; };
const stayAwake = () => { letSleep(); awake = navigator.wakeLock?.request("screen").catch(() => null); };
for (const ev of ["pause", "emptied", "error"]) audio.addEventListener(ev, () => { if (ev !== "pause") stopCount(); if (!counting) letSleep(); }); // the end of a song fires pause; changing song mid-play fires only emptied
document.addEventListener("visibilitychange", () => { if (!document.hidden && (!audio.paused || counting) && !audio.error) stayAwake(); }); // a hidden page loses the lock
audio.addEventListener("play", () => {
  showPlaying(true);
  stayAwake();
  if (!ticking) { ticking = true; tick(); }
  if (held) { held = null; drawContext(); }
});
// 2. a loop that runs to the end of the song starts over instead of stopping
audio.addEventListener("ended", () => {
  if (loop) { audio.currentTime = rowStart(loop.from); playCounted(); return; }
  if (editing) return; // a playlist does not move on in the middle of an edit
  const next = neighbor(1); // a playlist moves on to its next song
  if (!next) return;
  autoplay = stars.watching() || settings.of(next).capo === ctl.capo; // nobody is playing along while watching
  held = autoplay ? null : next;
  const to = `#/song/${next}/in/${inList}`;
  if (!stars.isOpen()) { location.hash = to; return; }
  history.replaceState({stars: true}, "", to); // the star view stays, and Back still closes it
  lastHash = to;
  route();
});
// 6. hosted audio is a signed link that expires: on an error, fetch a fresh one once and resume
let audioRetry = {id: null, at: 0};
function freshAudio() {
  const t = audio.currentTime;
  audioRetry = {id: current.sheet.video_id, at: Date.now()};
  // the signal went while it played from the website: go on from the saved one, if there is one
  audio.src = `/data/${audioRetry.id}/audio.mp3?${isOffline() && keep.has(audioRetry.id) ? "saved" : "fresh"}=${audioRetry.at}`;
  audio.currentTime = t;
}
audio.addEventListener("error", () => {
  if (!current.sheet) return;
  const playing = !audio.paused || $("play").classList.contains("on");
  if (audioRetry.id === current.sheet.video_id && Date.now() - audioRetry.at < 30000) {
    audio.pause(); // a failed load leaves it "playing", and the next press would only pause it
    showPlaying(false);
    if (view === "song") noAudio();
    return;
  }
  freshAudio();
  if (playing) audio.play().catch(() => {});
});
audio.addEventListener("pause", () => { if (!counting) showPlaying(false); });
audio.addEventListener("loadedmetadata", buildTrack);
let countFor = 0; // where the song is when the clicks end
audio.addEventListener("seeking", () => { if (counting && Math.abs(audio.currentTime - countFor) > .05) { stopCount(); playCounted(); } }); // you jumped: count for the new place
audio.addEventListener("seeked", () => {
  highlight(audio.currentTime);
  // paused, nothing else follows the playhead: bring its line into view (the timeline, a loop, the arrows)
  if (audio.paused && view === "song" && !editing && !stars.isOpen()) rowEls[Math.max(activeRow, 0)]?.scrollIntoView({block: "center"});
});

function step() {
  if (loop) {
    const t = audio.currentTime, end = rowEnd(loop.to) - 0.04;
    if (outside) outside = t < rowStart(loop.from) || t >= end;
    else if (t >= end) { audio.currentTime = rowStart(loop.from); if (counts && !audio.paused) playCounted(); }
  }
  if (hearing && audio.currentTime >= hearing) { hearing = 0; if (editing) audio.pause(); }
  highlight(audio.currentTime);
}
function tick() {
  step();
  if (audio.paused) ticking = false; else requestAnimationFrame(tick);
}
audio.addEventListener("timeupdate", () => { if (document.hidden && !audio.paused) step(); }); // no frames in a background tab: keep the loop going

// After you scroll by hand, the sheet waits a few seconds before it follows the song again.
let handScroll = 0;
for (const ev of ["wheel", "touchmove"]) $("main").addEventListener(ev, () => { handScroll = Date.now(); }, {passive: true});

function highlight(t) {
  $("t-now").textContent = fmt(t);
  const track = $("track");
  track.setAttribute("aria-valuenow", Math.round(t));
  track.setAttribute("aria-valuetext", `${fmt(t)} of ${fmt(duration())}`);
  const r = rowAt(t);
  segEls.forEach((s) => {
    const k = Number(s.dataset.row);
    s.classList.toggle("done", k <= r && !(r === -1 && t === 0));
    s.classList.toggle("at", k === r); // the line that is sounding fills up
  });
  const from = r < 0 ? 0 : rowStart(r);
  segEls[r + 1]?.style.setProperty("--p", `${clamp((t - from) / Math.max(rowEnd(r) - from, .01), 0, 1) * 100}%`);
  if (r !== activeRow) {
    rowEls[activeRow]?.classList.remove("now");
    rowEls.find((e) => e.classList.contains("next"))?.classList.remove("next");
    activeRow = r;
    rowEls[r]?.classList.add("now");
    // the next sung line is what you read ahead to, even across intro and solo rows
    rowEls[rows().findIndex((x, i) => i > r && x.type !== "instrumental")]?.classList.add("next");
    if (!audio.paused && view === "song" && !editing && !stars.isOpen() && Date.now() - handScroll > 4000) rowEls[r]?.scrollIntoView({block: "center", behavior: "smooth"});
  }
  let chord = null;
  for (const c of chordEls) if (Number(c.dataset.time) <= t) chord = c; // chordEls is in time order
  if (chord !== activeChord) {
    activeChord?.classList.remove("now");
    chord?.classList.add("now");
    activeChord = chord;
    markShape();
  }
  stars.draw(t);
}

/* ---------- star view ---------- */

const stars = starView({
  audio, store, shape: shapeFigure, close: closeStars,
  toggle: () => $("play").click(),
  seek: (t) => { leaveLoop(rowAt(t)); audio.currentTime = t; highlight(t); },
});
function songToStars() {
  const {sheet} = current;
  stars.song(easyOn() ? {...sheet, rows: easyRows(sheet.rows)} : sheet, $("title").textContent, (c) => shownName(c.name));
  noteStars();
}
function noteStars() {
  if (stars.isOpen()) stars.note(ctl.capo, loop && {end: rowEnd(loop.to)}, held === current.sheet?.video_id ? capoFirst() : "", speed === 1 ? "" : percent(speed));
}
// The star view is an entry of its own in the browser's history, so the phone's Back closes it. The entry says whether it is
// open: opening adds one, every way of closing goes back, and syncStars() makes the page match.
function openStars() {
  if (view !== "song" || !current.sheet || editing || stars.isOpen()) return;
  history.replaceState({under: true}, "");
  history.pushState({stars: true}, "");
  syncStars();
}
let leaving = false; // going back takes a moment: a second Escape must not go back twice
function closeStars() {
  if (!history.state?.stars || leaving) return;
  leaving = true;
  history.back();
}
function syncStars() {
  const on = !!history.state?.stars && view === "song" && !!current.sheet && !editing;
  if (on === stars.isOpen()) return;
  if (!on) {
    const from = $("st-now").getBoundingClientRect();
    stars.close();
    if (activeRow > 0) rowEls[activeRow]?.scrollIntoView({block: "center", behavior: "instant"}); // the sheet did not follow meanwhile
    fly($("now-name"), from, 600);
    return;
  }
  closeMenu();
  hideChord();
  const from = $("now-name").getBoundingClientRect();
  stars.open();
  songToStars();
  fly($("st-now"), from, 700);
}
window.addEventListener("popstate", (e) => {
  leaving = false;
  // the playlist moved on while the star view was open: Back closes it on the song that is playing, not the one it was opened on
  if (e.state?.under && stars.isOpen() && location.hash !== lastHash) {
    history.replaceState(null, "", lastHash);
    document.title = "Strum"; // the browser put the first song's name back on the tab; show() sets the right one next
  }
  syncStars();
});
$("star").onclick = openStars;

// The progress bar doubles as the song map: click to seek, drag across lines to loop them.
{
  const track = $("track");
  const timeAt = (x) => { const b = track.getBoundingClientRect(); return clamp((x - b.left) / b.width, 0, 1) * duration(); };
  let down = null;
  // While it is held a bubble says what letting go will do: the time and its part, or how many lines loop.
  const say = (x) => {
    const t = timeAt(x), r = Math.max(rowAt(t), 0), n = down.drag ? loop.to - loop.from + 1 : 0, b = track.getBoundingClientRect();
    const part = parts.find((p) => r >= p.from && r <= p.to)?.name;
    $("tip").textContent = n ? `Loop ${n} ${n === 1 ? "line" : "lines"}` : [fmt(t), part].filter(Boolean).join("  ");
    $("tip").style.setProperty("--x", `${clamp(x - b.left, 30, b.width - 30)}px`);
    track.classList.add("held");
  };
  const letGo = () => { down = null; track.classList.remove("held"); };
  track.addEventListener("pointerdown", (e) => {
    down = {x: e.clientX, row: Math.max(rowAt(timeAt(e.clientX)), 0), drag: false};
    track.setPointerCapture(e.pointerId);
    say(e.clientX);
  });
  track.addEventListener("pointermove", (e) => {
    if (!down) return;
    if (Math.abs(e.clientX - down.x) > (e.pointerType === "touch" ? 12 : 4)) down.drag = true; // a thumb rolls a little when it taps
    if (down.drag) { loop = {from: Math.min(down.row, Math.max(rowAt(timeAt(e.clientX)), 0)), to: Math.max(down.row, Math.max(rowAt(timeAt(e.clientX)), 0))}; drawLoop(); }
    say(e.clientX);
  });
  track.addEventListener("pointerup", (e) => {
    if (!down) return;
    if (down.drag && loop) setLoop(loop.from, loop.to);
    else { const t = timeAt(e.clientX); leaveLoop(rowAt(t)); audio.currentTime = t; highlight(t); }
    letGo();
  });
  track.addEventListener("pointercancel", letGo); // the system took the gesture over
  track.addEventListener("keydown", (e) => {
    const d = {ArrowLeft: -5, ArrowRight: 5}[e.key];
    if (d) { e.preventDefault(); const t = clamp(audio.currentTime + d, 0, duration()); leaveLoop(rowAt(t)); audio.currentTime = t; }
  });
}

// Hands are on the guitar: Space plays or pauses, the arrows step a line, L loops, Shift with an arrow grows the loop, - and + move the capo.
// Space works on a focused pill or link too (Enter still presses those); only typing and the menu keep it.
// While editing chords the player is hidden: only Space acts, through the edit bar's play button.
const songKey = (e) => view === "song" && current.sheet && !editing && !e.metaKey && !e.ctrlKey && !e.altKey
  && !e.target.closest("input:not([type=range]), .menu");
document.addEventListener("keydown", (e) => {
  // while editing, only Space acts (the edit bar's play button), and not on the bar's own controls
  if (editing && view === "song" && e.key === " " && !e.target.closest("input, button, a")) { e.preventDefault(); $("eb-play").click(); }
  if (!songKey(e)) return;
  if (e.key === " ") { e.preventDefault(); if (!e.repeat) $("play").click(); }
  if (e.repeat && /^[lsv]$/i.test(e.key)) return; // a held key must not flicker the loop, the size or the star view
  if (e.key === "l" || e.key === "L") $("loop").click();
  if ((e.key === "s" || e.key === "S") && !stars.isOpen()) $("large").click();
  if (e.key === "v" || e.key === "V") stars.isOpen() ? closeStars() : openStars();
  if ("-=+".includes(e.key)) $(e.key === "-" ? "capo-down" : "capo-up").click();
  const d = {ArrowLeft: -1, ArrowRight: 1}[e.key];
  if (!d || e.target.closest("[role=slider], [type=range]")) return; // on the bar the arrows seek by seconds
  if (e.target.id === "panel-chords" && e.target.scrollWidth > e.target.clientWidth) return; // and on the strip of diagrams they scroll it
  e.preventDefault();
  const n = rows().length - 1, cur = Math.max(activeRow, 0);
  if (e.shiftKey) {
    const a = loop || {from: cur, to: cur};
    return setLoop(clamp(a.from + Math.min(d, 0), 0, n), clamp(a.to + Math.max(d, 0), 0, n));
  }
  const restart = d < 0 && audio.currentTime - rowStart(activeRow) > 2; // the left arrow first returns to the start of this line
  const i = activeRow + (restart ? 0 : d);
  if (i > n) return;
  leaveLoop(i);
  audio.currentTime = i < 0 ? 0 : rowStart(i);
  highlight(audio.currentTime);
});
// Firefox presses a focused button when Space comes up
document.addEventListener("keyup", (e) => { if (e.key === " " && songKey(e)) e.preventDefault(); });

/* ---------- making a sheet ---------- */

let job = null; // {title, by, step, steps, name, id (once the server has it), cancelling}
export const isBusy = () => !!job;

function setBusy(on) {
  $("go").querySelector("button").disabled = on;
  $("go").querySelector("button").title = on ? "One song at a time" : "";
  window.dispatchEvent(new Event("busy"));
}

function drawJob() {
  if (!job) return;
  $("job-title").textContent = job.title;
  $("job-art").hidden = !job.art;
  if (job.art) $("job-art").style.backgroundImage = `url("${job.art}")`;
  $("job-by").textContent = job.by;
  $("job-steps").replaceChildren(...Array.from({length: job.steps}, (_, i) =>
    el("li", i < job.step ? "done" : i === job.step ? "now" : "")));
  $("job-step").textContent = job.cancelling ? "Stopping… the step that is running has to finish first, which can take a few seconds."
    : `${job.name}… step ${job.step + 1} of ${job.steps}. A new song takes about a minute; you can browse while it works.`;
  $("job-cancel").disabled = !job.id || !!job.cancelling;
  drawLibrary();
}

// Cancel asks the server to stop; the poll in run() sees "cancelled" and goes back to the library.
$("job-cancel").onclick = async () => {
  const j = job;
  if (!j?.id || j.cancelling) return;
  j.cancelling = true;
  drawJob();
  let r = null;
  try { r = await fetch(`/api/songs/${j.id}/cancel`, {method: "POST"}); } catch { /* reported below */ }
  if (r?.ok || job !== j) return;
  j.cancelling = false;
  drawJob();
  setError("Could not cancel. Is the server still running?");
};

// path: where the job starts. Make again posts to the song's own /remake, with no body.
export async function startSong(body, label = {}, path = "/api/songs") {
  if (!canMake) return setError("New songs are made by the app on your Mac; they show up here after it syncs.");
  if (job) return setError("One song at a time: wait for the current one to finish.");
  const done = work({title: label.title || "Making your sheet", by: label.by || "", art: /^https:\/\/[\w.-]+\.scdn\.co\/[^"'()\\\s]*$/.test(label.art || "") ? label.art : ""},
    () => post(body, path), location.hash);
  location.hash = "#/job";
  return done;
}

// getId resolves to the running job's id, or to nothing when it could not start: then the page goes back to `from`.
async function work(label, getId, from = "#/add") {
  job = {...label, step: 0, steps: 5, name: "Starting"};
  setBusy(true);
  drawJob();
  try {
    const id = await getId();
    if (!id) return;
    job.id = id;
    store.set("strum_job", JSON.stringify({...label, id})); // a reload picks the job up again
    drawJob(); // Cancel works from here on
    await follow(id);
  } finally {
    store.set("strum_job", "null");
    const back = job && !job.id ? from : "#/"; // never started, such as a bad link: back to where you asked for it
    job = null;
    setBusy(false);
    drawLibrary();
    if (location.hash === "#/job") { keepError = true; location.hash = back; }
  }
}

async function post(body, path) {
  let res;
  try {
    res = await fetch(path, {method: "POST", headers: {"Content-Type": "application/json"}, body: body ? JSON.stringify(body) : undefined});
  } catch {
    return setError("Could not reach the server. Is it still running?");
  }
  if (res.ok) return (await res.json()).id;
  setError(res.status === 409 ? "Another song is still processing. Try again when it finishes."
    : res.status === 422 ? "That is not a link to a single YouTube video."
    : "Something went wrong starting that song.");
}

async function follow(id) {
  let missed = 0;
  while (true) {
    let st;
    try {
      const r = await fetch(`/api/songs/${id}`);
      if (r.status === 404) return setError("The server was restarted, so that song was not finished. Make it again.");
      if (!r.ok) throw new Error(r.status);
      st = await r.json();
      missed = 0;
    } catch {
      if (++missed === 5) return setError("Lost contact with the server while making the sheet.");
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    if (st.status === "done") {
      const sheet = st.sheet;
      sheets.set(sheet.video_id, sheet);
      if (current.sheet?.video_id === sheet.video_id) { // made again: the old sheet must not stay on the page
        if (editing) stopEditing();
        if (view === "song") renderSheet(sheet); else current.sheet = null; // null: drawn fresh when next opened
      }
      const watching = location.hash === "#/job";
      if (!watching) { fresh.add(sheet.video_id); saveFresh(); }
      job = null; // so the library redraw drops the in-progress row
      await loadLibrary();
      if (watching) location.hash = `#/song/${sheet.video_id}`;
      return;
    }
    if (st.status === "error") return setError(st.error || "Processing failed.");
    if (st.status === "cancelled") return setError(""); // your own choice: back to the library with no error band
    if (st.step !== job.step || st.step_name !== job.name) { // once a second would restart the animations and lose clicks
      Object.assign(job, {step: st.step, steps: st.steps, name: st.step_name});
      drawJob();
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

$("go").addEventListener("submit", (e) => {
  e.preventDefault();
  const url = $("url").value.trim();
  $("url").value = "";
  startSong({url}, {title: "Making your sheet", by: url});
});

$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  setError("");
  const open = $("login").querySelector("button");
  if (open.disabled) return; // on its way
  open.disabled = true;
  open.textContent = "Opening…";
  let r;
  try {
    r = await fetch("/api/login", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({passcode: $("passcode").value})});
  } catch {
    return setError("Could not reach the server.");
  } finally {
    open.disabled = false;
    open.textContent = "Open";
  }
  if (!r.ok) return setError((await r.json().catch(() => ({}))).error || "Could not log in.");
  $("passcode").value = "";
  await Promise.all([loadLibrary(), reloadPlaylists()]);
  settings.sync();
  keep.refresh();
  route();
  queueSince = Date.now();
  loadQueue();
});

setSongsView(store.get("strum_songs_layout") ?? "grid");

let lastHash = location.hash;
let asking = false;
window.addEventListener("hashchange", async () => {
  if (unsaved()) { // the address stays with the edit until you say yes
    const to = location.hash;
    history.replaceState(null, "", lastHash);
    if (asking) return;
    asking = true;
    const yes = await discard("Leave and discard");
    asking = false;
    if (!yes) return;
    history.replaceState(null, "", to);
  }
  lastHash = location.hash;
  settings.flush();
  if (editing) stopEditing(); // before the next page or song is drawn
  route();
});
{
  const left = JSON.parse(store.get("strum_job") || "null"); // a song that was being made when the page was closed or reloaded
  if (left) work(left, async () => left.id);
  const lists = reloadPlaylists(); // these can take a second: only an address inside a playlist waits for them
  loadLibrary().then(async () => {
    if (!canMake) await keep.start(); // before a song opens: it may be here
    if (/^#\/playlist\/|\/in\//.test(location.hash)) await lists;
    keepError = true; // a song picked up from before the reload may already have reported a problem
    if (!locked) settings.sync();
    route();
    queueSince = Date.now();
    loadQueue();
    await lists; // they are kept too
    if (!locked) keep.refresh();
  });
}
// Leaving sends what is waiting. Coming back, also to an app that was never closed, brings what changed on another device.
document.addEventListener("visibilitychange", () => { if (document.hidden) settings.flush(); else if (!locked) { settings.sync(); keep.refresh(); } });
// Back online: send the settings changed meanwhile, and go on saving songs.
window.addEventListener("online", () => { if (!canMake && !locked) { settings.sync(); reloadPlaylists(); keep.refresh(); } });
