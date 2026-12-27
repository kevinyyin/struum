// Shared by the *.e2e.mjs files: finds Playwright, runs a server, and gives each test a fresh browser context whose page
// fails the test on any uncaught error, console error or request to the outside that the test did not ask for.
import assert from "node:assert/strict";
import {execFileSync, spawn} from "node:child_process";
import {cp, mkdtemp, readdir, rm} from "node:fs/promises";
import {createRequire} from "node:module";
import {createServer} from "node:net";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {after, before, describe, test} from "node:test";
import {fileURLToPath} from "node:url";

const here = fileURLToPath(new URL("./", import.meta.url)), root = join(here, "../..");
const load = createRequire(import.meta.url);

function playwright() {
  try { return load("playwright"); } catch { /* not in the project: the global one */ }
  try { return load(join(execFileSync("npm", ["root", "-g"], {encoding: "utf8"}).trim(), "playwright")); } catch { return null; }
}
const chromium = playwright()?.chromium;
const skip = chromium ? false : "Playwright is not installed: npm install -g playwright && playwright install chromium";

// The songs serve_local.py makes. LANTERNS, 44 s:
//   0 (0-8) C G Am F | 1 (8) "seven paper lanterns over the quiet harbour" C at 8, G at 10 | 2 (12) "and nobody remembers who lit them" Am at 12, F at 14
//   3 (16) "we counted every window…" C at 16, G at 18 | 4 (20) Am F C G Am | 5 (30) "hold on" F | 6 (33) "morning is a slow train…" C G Am | 7 (38) F C G
export const LANTERNS = "lanterns001", CHINESE = "chinese0001", FLAT = "flatkey0001", ETUDE = "nolyrics001", HOSTILE = "hostile0001";

/* ---------- waiting ---------- */

// Tries `check` until it stops throwing.
export async function soon(check, ms = 10000) {
  for (const end = Date.now() + ms; ;) {
    try { return await check(); } catch (e) { if (Date.now() > end) throw e; }
    await new Promise((r) => setTimeout(r, 40));
  }
}
export const text = async (page, selector) => (await page.locator(selector).textContent()).trim();
export const says = (page, selector, want) => soon(async () => {
  const got = await text(page, selector);
  if (want instanceof RegExp) assert.match(got, want); else assert.equal(got, want);
});
export const visible = (page, selector) => page.locator(selector).waitFor({state: "visible"});
export const hidden = (page, selector) => page.locator(selector).waitFor({state: "hidden"});

// Every movement has ended, so things can be measured. What goes on for as long as it lasts, like the ring of a loading song, does not count.
export const still = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().endTime === Infinity));

/* ---------- the servers ---------- */

const freePort = () => new Promise((done, fail) => {
  const s = createServer().once("error", fail).listen(0, "127.0.0.1", () => { const {port} = s.address(); s.close(() => done(port)); });
});

// Starts a server and waits until it answers. Resolves to stop().
async function run(command, args, url) {
  const child = spawn(command, args, {cwd: root, stdio: ["ignore", "ignore", "pipe"]});
  const kill = () => child.kill("SIGKILL");
  process.on("exit", kill);
  let said = "", over = "";
  child.stderr.on("data", (d) => { said += d; });
  const gone = new Promise((done) => {
    child.on("error", (e) => { over = e.message; done(); });
    child.on("exit", (code) => { over = `it stopped with exit code ${code}`; done(); });
  });
  for (const end = Date.now() + 90000; !(await fetch(`${url}/api/config`).then((r) => r.ok, () => false));) {
    if (over || Date.now() > end) { kill(); throw new Error(`${command} ${args[0]} did not start: ${over || "no answer"}\n${said}`); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return async () => { kill(); await gone; process.off("exit", kill); };
}

async function startLocal() {
  const folder = await mkdtemp(join(tmpdir(), "strum-e2e-")), data = join(folder, "data"), url = `http://127.0.0.1:${await freePort()}`;
  const stop = await run(process.env.PYTHON ?? ".venv/bin/python", [join(here, "serve_local.py"), new URL(url).port, folder], url);
  await cp(data, join(folder, "as-made"), {recursive: true});
  const send = async (method, path, body) => {
    const r = await fetch(url + path, {method, headers: {"content-type": "application/json"}, body: body && JSON.stringify(body)});
    assert.ok(r.ok, `${method} ${path}: ${r.status}`);
    return r.json();
  };
  return {
    url, data,
    stop: async () => { await stop(); await rm(folder, {recursive: true, force: true, maxRetries: 3}); },
    // every test starts from the songs as they were made, and no playlists
    reset: async () => {
      for (const f of await readdir(data)) await rm(join(data, f), {recursive: true, force: true});
      await cp(join(folder, "as-made"), data, {recursive: true});
    },
    sheet: (id) => send("GET", `/data/${id}/sheet.json`),
    playlists: async () => (await send("GET", "/api/playlists")).playlists,
    setPlaylists: async (playlists) => send("PUT", "/api/playlists", {playlists, etag: (await send("GET", "/api/playlists")).etag}),
    settings: async () => (await send("GET", "/api/settings")).songs,
    setSettings: async (songs) => send("PUT", "/api/settings", {songs}),
    // a job left running would refuse the next test's
    finish: async (jobs) => {
      for (const id of jobs) {
        await fetch(`${url}/api/songs/${id}/cancel`, {method: "POST"});
        await soon(async () => assert.notEqual((await send("GET", `/api/songs/${id}`)).status, "running"), 30000);
      }
    },
  };
}

// The passcode is "test-passcode". read(path) and put(path, value) reach the store behind the page's back; down({reads: true}) breaks it.
async function startHosted() {
  const local = await startLocal(), url = `http://127.0.0.1:${await freePort()}`;
  const stop = await run(process.execPath, [join(here, "serve_hosted.mjs"), new URL(url).port, local.data], url).finally(local.stop);
  const tell = (body) => fetch(`${url}/__test`, {method: "POST", body: JSON.stringify(body)});
  const read = async (path) => (await fetch(`${url}/__test/${path}`)).json();
  const put = (path, value) => tell({put: {path, value}});
  const asMade = {"library.json": await read("library.json"), "queue.json": [], "playlists.json": [], "settings.json": {}, "auth/failures.json": []};
  for (const {video_id: id} of asMade["library.json"]) asMade[`songs/${id}/sheet.json`] = await read(`songs/${id}/sheet.json`);
  return {
    url, stop, read, put,
    down: (what) => tell({down: what}),
    reset: async () => { await tell({down: {reads: false, writes: false, network: ""}}); for (const [path, value] of Object.entries(asMade)) await put(path, value); },
    finish: async () => {},
  };
}

/* ---------- the tests ---------- */

const PICTURE = {contentType: "image/svg+xml", headers: {"access-control-allow-origin": "*"}, body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="teal"/></svg>'};

// A page in a context of its own. problems: what went wrong on it that the test did not expect.
async function openPage(browser, server, options, {problems, expected, say, dialogs, jobs}) {
  const context = await browser.newContext({baseURL: server.url, viewport: {width: 1280, height: 800}, ...options});
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.saving = new Set();
  page.on("request", (r) => { if (r.method() === "PUT") page.saving.add(r); });
  for (const end of ["requestfinished", "requestfailed"]) page.on(end, (r) => page.saving.delete(r));
  page.on("pageerror", (e) => problems.push(`uncaught: ${e.stack || e}`));
  page.on("console", (m) => {
    const line = `${m.text()} ${m.location().url}`;
    if (m.type() === "error" && !expected.some((x) => x.test(line))) problems.push(`console: ${line}`);
  });
  page.on("dialog", (d) => {
    dialogs.push(d.type() === "beforeunload" ? "beforeunload" : d.message());
    return (say.yes ? d.accept() : d.dismiss()).catch(() => {});
  });
  // The page asks in a box of its own (ask() in app.js). say.yes = null leaves it open.
  await page.exposeBinding("askTest", (_, question) => { dialogs.push(question); return say.yes; });
  await page.addInitScript(() => new MutationObserver((changes) => changes.flatMap((c) => [...c.addedNodes]).forEach(async (box) => {
    if (!box.matches?.("dialog.ask")) return;
    const yes = await window.askTest(box.querySelector("h2").textContent);
    if (yes !== null) box.querySelector(yes ? ".ink" : ".pill").click();
  })).observe(document, {childList: true, subtree: true}));
  page.on("response", async (r) => {
    if (r.request().method() !== "POST" || !r.ok() || !/\/api\/songs(\/[\w-]+\/remake)?$/.test(r.url())) return;
    const {id} = await r.json().catch(() => ({}));
    if (id) jobs.push(id);
  });
  await context.route((url) => url.protocol.startsWith("http") && url.origin !== server.url, (route) => {
    const {hostname} = new URL(route.request().url());
    if (hostname === "i.ytimg.com" || hostname.endsWith(".scdn.co")) return route.fulfill(PICTURE);
    problems.push(`a request to ${route.request().url()}`);
    return route.abort();
  });
  return page;
}

// e2e(name, {hosted, args}, (scenario) => …) runs one server and one browser for the scenarios in it.
//   args(folder): more arguments for Chromium. scenario(title, contextOptions?, async (t) => …) with t:
//   page, server, dialogs (what the page asked), say.yes (the answer to it), expect(/part of a console error/), open() (a second browser).
export function e2e(name, {hosted = false, args = async () => []}, define) {
  describe(name, {skip}, () => {
    let server, browser, folder;
    before(async () => {
      folder = await mkdtemp(join(tmpdir(), "strum-browser-"));
      server = await (hosted ? startHosted() : startLocal());
      browser = await chromium.launch({args: ["--autoplay-policy=no-user-gesture-required", ...await args(folder)]});
    }, {timeout: 120000});
    after(async () => {
      await browser?.close();
      await server?.stop();
      await rm(folder, {recursive: true, force: true});
    });
    define((title, options, body) => test(title, {timeout: 60000}, async () => {
      if (!body) [options, body] = [{}, options];
      const watch = {problems: [], expected: [], say: {yes: true}, dialogs: [], jobs: []};
      await server.reset();
      const pages = [];
      const open = async () => { const page = await openPage(browser, server, options, watch); pages.push(page); return page; };
      try {
        await body({page: await open(), server, open, say: watch.say, dialogs: watch.dialogs, expect: (...x) => watch.expected.push(...x)});
        assert.deepEqual(watch.problems, []);
      } catch (e) {
        if (watch.problems.length && e instanceof Error) e.message += `\nOn the page: ${watch.problems.join("\n")}`;
        throw e;
      } finally {
        for (const page of pages) {
          // what a page saves as it closes would land in the next test: it sends nothing more, and what is on its way arrives first
          await page.evaluate(() => { window.fetch = () => Promise.reject(new Error("the test is over")); }).catch(() => {});
          await soon(async () => assert.equal(page.saving.size, 0));
          await page.context().close();
        }
        await server.finish(watch.jobs);
      }
    }));
  });
}

/* ---------- the song page ---------- */

export const row = (page, i) => page.locator("#sheet .row").nth(i);
export const chordOf = (page, r, k) => row(page, r).locator(".chord:not(.add)").nth(k);
export const chordsOf = (page, r) => row(page, r).locator(".chord:not(.add)").allTextContents();
export const time = (page) => page.evaluate(() => document.getElementById("audio").currentTime);
export const paused = (page) => page.evaluate(() => document.getElementById("audio").paused);
// Puts the playhead somewhere, without touching the page's controls.
export const jump = (page, t) => page.evaluate((to) => new Promise((done) => {
  const audio = document.getElementById("audio");
  audio.addEventListener("seeked", done, {once: true});
  audio.currentTime = to;
}), t);
export const near = async (page, want, off = .1) => soon(async () => { const t = await time(page); assert.ok(Math.abs(t - want) <= off, `at ${t}, not ${want}`); });
export const go = (page, hash) => page.evaluate((h) => { location.hash = h; }, hash);

// The open song can be played: its sheet is drawn and its audio has arrived.
export async function ready(page, title) {
  await visible(page, "#view-song");
  if (title) await says(page, "#title", title);
  await page.waitForFunction(() => document.getElementById("audio").readyState >= 2 && document.querySelector("#sheet .row"));
  await still(page);
}
export async function openSong(page, id = LANTERNS, list = "") {
  await page.goto(`/#/song/${id}${list && `/in/${list}`}`);
  // on a page that is already open only the address changes, and the song before shows until this one has arrived
  await soon(async () => assert.equal(await page.locator("#save-txt").getAttribute("href"), `/data/${id}/sheet.txt`));
  await ready(page);
}
export async function play(page) {
  const from = await time(page);
  await page.locator("#play").click();
  await page.waitForFunction((t) => { const a = document.getElementById("audio"); return !a.paused && a.currentTime > t; }, from);
}
// A tap on a word itself, clear of any chord above it.
export async function tapWord(page, r, w, options = {}) {
  const word = row(page, r).locator(".w").nth(w);
  await word.waitFor();
  const {height} = await word.boundingBox();
  await word.click({position: {x: 5, y: height - 8}, ...options});
}
export async function menu(page, item) {
  await page.locator("#more").click();
  await page.locator(`#more-menu ${item}`).click();
}
export async function startEditing(page) {
  await menu(page, "#edit-chords");
  await visible(page, "#editbar");
}
// With a chord or word picked: type a name and press Enter.
export async function typeChord(page, name) {
  await page.locator("#eb-name").fill(name);
  await page.locator("#eb-name").press("Enter");
}
// The names in a list of songs or playlists, in order.
export const listed = (page, list) => page.locator(`${list} li b`).allTextContents();
// A cover that cannot load leaves its plain tile: the tile is there and has a colour, the picture is not. Every tile must hold a picture.
export async function plainTiles(page, list) {
  const tiles = page.locator(`${list} .fld`);
  await tiles.first().waitFor(); // a list without tiles fails here
  const n = await tiles.count();
  for (let i = 0; i < n; i++) {
    const tile = tiles.nth(i);
    await tile.scrollIntoViewIfNeeded(); // a cover loads when it comes near the screen
    assert.ok(await tile.isVisible());
    const pictures = await tile.locator("img").all();
    assert.ok(pictures.length > 0, `tile ${i} in ${list} has no picture to check`);
    await soon(async () => { for (const img of pictures) assert.equal(await img.isVisible(), false, `tile ${i} in ${list}`); });
    assert.notEqual(await tile.evaluate((e) => getComputedStyle(e).backgroundColor), "rgba(0, 0, 0, 0)", `tile ${i} in ${list} is not there to see`);
  }
}
// The pairs of these elements that lie over each other on the page.
export const overlaps = async (page, selectors) => (await still(page), page.evaluate((all) => {
  const boxes = all.map((s) => [s, document.querySelector(s).getBoundingClientRect()]).filter(([, b]) => b.width && b.height);
  return boxes.flatMap(([a, x], i) => boxes.slice(i + 1).filter(([, y]) =>
    x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([b]) => `${a} and ${b}`));
}, selectors));

/* ---------- Spotify ---------- */

export const track = (name, artist, id = name) => ({id, name, artists: [{name: artist}], duration_ms: 20000,
  album: {images: [{url: `https://i.scdn.co/image/${encodeURIComponent(id)}`, width: 640}, {url: `https://i.scdn.co/image/small-${encodeURIComponent(id)}`, width: 64}]}});

// Spotify with a few songs in every list. A search finds 25 songs, ten at a time. good: the access token it takes; the token
// endpoint hands it out. Returns what was asked: tokens (the forms sent), paths, logins (the pages opened).
export async function stubSpotify(page, {good = "good-token", loggedIn = true} = {}) {
  const asked = {tokens: [], paths: [], logins: []};
  const headers = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type"};
  const songs = {
    "/v1/me/player/recently-played": {items: [{track: track("Fresh Tune", "The Fakes")}, {track: track("Paper Lanterns", "The Harbour Lights")}]},
    "/v1/me/top/tracks": {items: [track("Top One", "Someone")]},
    "/v1/me/tracks": {items: [{track: track("Liked One", "Someone")}]},
    "/v1/me/playlists": {items: [{id: "road", name: "Road songs", images: [{url: "https://i.scdn.co/image/road", width: 300}], items: {total: 2}, owner: {display_name: "Me"}}]},
    "/v1/playlists/road/items": {items: [{item: track("On The Road", "Driver")}, {item: track("Quiet Etude", "Nobody")}]},
  };
  if (loggedIn) await page.addInitScript((token) => { localStorage.setItem("sp_token", token); localStorage.setItem("sp_refresh", "refresh-1"); }, good);
  await page.route("https://accounts.spotify.com/authorize**", (route) => {
    asked.logins.push(new URL(route.request().url()).searchParams);
    return route.fulfill({contentType: "text/html", body: "<title>Spotify login</title>"});
  });
  await page.route("https://accounts.spotify.com/api/token", (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({status: 204, headers});
    asked.tokens.push(new URLSearchParams(route.request().postData()));
    return route.fulfill({headers, json: {access_token: good, refresh_token: "refresh-2", expires_in: 3600}});
  });
  await page.route("https://api.spotify.com/**", (route) => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() === "OPTIONS") return route.fulfill({status: 204, headers});
    asked.paths.push(url.pathname);
    if (request.headers().authorization !== `Bearer ${good}`) return route.fulfill({status: 401, headers, json: {error: {status: 401}}});
    if (url.pathname === "/v1/search") {
      const from = Number(url.searchParams.get("offset")), q = url.searchParams.get("q");
      const items = Array.from({length: Math.min(10, 25 - from)}, (_, i) => track(`${q} ${from + i + 1}`, "Finder"));
      return route.fulfill({headers, json: {tracks: {items, next: from + 10 < 25 ? "more" : null}}});
    }
    return songs[url.pathname] ? route.fulfill({headers, json: songs[url.pathname]}) : route.fulfill({status: 404, headers, json: {}});
  });
  return asked;
}
export const spotifySong = (page, title) => page.locator("#sp-list li", {has: page.getByText(title, {exact: true})});
