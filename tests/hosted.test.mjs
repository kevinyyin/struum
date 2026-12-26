import test from "node:test";
import assert from "node:assert/strict";
import { blobPath, passcodeOk, sessionCookie, authed } from "../api/_auth.js";
import { POST as login } from "../api/login.js";
import { blob } from "../api/_blobjson.js";
import { GET as data } from "../api/data.js";
import { GET as library } from "../api/library.js";
import { GET as queueGet, POST as queuePost } from "../api/queue.js";
import { GET as playlistsGet, PUT as playlistsPut } from "../api/playlists.js";
import { GET as settingsGet, PUT as settingsPut } from "../api/settings.js";
import { PUT as chordsPut } from "../api/chords.js";

const req = (url, cookie, init = {}) => new Request(url, { ...init, headers: { ...(cookie ? { cookie } : {}), ...(init.headers || {}) } });

// Login reads the store through the shared `blob` object: swap in one in-memory document with ETags.
function memoryBlob() {
  let body = null, etag = 0;
  const real = { ...blob };
  blob.get = async () => (body === null ? null : { statusCode: 200, stream: new Blob([body]).stream(), blob: { etag: String(etag) } });
  blob.put = async (_path, data, opts) => {
    await null; // let parallel requests interleave like real uploads
    if (opts.allowOverwrite === false && body !== null) throw new Error("This blob already exists");
    if (opts.ifMatch && opts.ifMatch !== String(etag)) { const e = new Error("Precondition failed"); e.name = "BlobPreconditionFailedError"; throw e; }
    body = data; etag++;
    return { etag: String(etag) };
  };
  return { fails: () => JSON.parse(body ?? "[]").length, restore: () => Object.assign(blob, real) };
}
const tryLogin = (passcode) => login(req("https://x/api/login", null, { method: "POST", body: JSON.stringify({ passcode }) }));

test("blob paths only for real song files", () => {
  assert.equal(blobPath("CGj85pVzRJs", "audio.mp3"), "songs/CGj85pVzRJs/audio.mp3");
  assert.equal(blobPath("../etc", "sheet.json"), null);
  assert.equal(blobPath("CGj85pVzRJs", "secret.json"), null);
  assert.equal(blobPath("CGj85pVzRJs", "constructor"), null);
  assert.equal(blobPath(null, "sheet.json"), null);
});

test("passcode and session cookie", () => {
  assert.ok(passcodeOk("hunter22", "hunter22"));
  assert.ok(!passcodeOk("hunter2", "hunter22"));
  assert.ok(!passcodeOk(undefined, "hunter22"));
  assert.ok(!passcodeOk("", "")); // no passcode set: nobody gets in
  const cookie = sessionCookie("hunter22").split(";")[0];
  assert.ok(authed(req("https://x/", `a=1; ${cookie}`), "hunter22"));
  assert.ok(!authed(req("https://x/", cookie), "other"));
  assert.ok(!authed(req("https://x/", "strum_auth=00"), "hunter22"));
  assert.ok(!authed(req("https://x/", sessionCookie("").split(";")[0]), ""));
  assert.match(sessionCookie("p"), /HttpOnly; Secure; SameSite=Lax/);
});

test("hosted functions refuse without the passcode", async () => {
  process.env.STRUM_PASSCODE = "right-one";
  const store = memoryBlob();
  const bad = await tryLogin("wrong");
  assert.equal(bad.status, 401);
  const ok = await tryLogin("right-one");
  assert.equal(ok.status, 204);
  assert.equal(store.fails(), 1); // the right passcode gave its slot back
  store.restore();
  assert.match(ok.headers.get("set-cookie"), /^strum_auth=[0-9a-f]{64};/);
  assert.equal((await data(req("https://x/api/data?id=CGj85pVzRJs&file=audio.mp3"))).status, 401);
  assert.equal((await data(req("https://x/api/data?id=..%2F&file=audio.mp3"))).status, 404);
  assert.equal((await library(req("https://x/api/library"))).status, 401);
  assert.equal((await queueGet(req("https://x/api/queue"))).status, 401);
  const post = (body, cookie) => queuePost(req("https://x/api/queue", cookie, { method: "POST", body: JSON.stringify(body) }));
  assert.equal((await post({ title: "Sofia", artist: "Clairo", duration: 188 })).status, 401);
  const cookie = ok.headers.get("set-cookie").split(";")[0];
  assert.equal((await post({ title: "", artist: "Clairo", duration: 188 }, cookie)).status, 400);
  assert.equal((await post({ title: "Sofia", artist: "Clairo", duration: 99999 }, cookie)).status, 400);
  assert.equal((await post({ title: "Sofia", artist: "x".repeat(301), duration: 188 }, cookie)).status, 400);
  delete process.env.STRUM_PASSCODE;
});

test("logins fail closed when the store can't record the attempt", async () => {
  process.env.STRUM_PASSCODE = "right-one";
  const store = memoryBlob();
  const put = blob.put;
  blob.put = async () => { throw new Error("store down"); };
  assert.equal((await tryLogin("right-one")).status, 503); // no count file, and none can be made
  await put("auth/failures.json", "[]", {});
  assert.equal((await tryLogin("right-one")).status, 503); // the file is there, but this guess can't be added
  store.restore();
  delete process.env.STRUM_PASSCODE;
});

// Runs `check` with the passcode set, a browser that is logged in, and `files` as the whole store ({path: text}).
async function loggedIn(files, check) {
  const real = { ...blob };
  process.env.STRUM_PASSCODE = "right-one";
  blob.get = async (path) => (path in files ? { statusCode: 200, stream: new Blob([files[path]]).stream(), blob: { etag: '"1"' } } : null);
  blob.put = async (path, data) => { files[path] = data; return { etag: '"2"' }; };
  const cookie = sessionCookie().split(";")[0];
  const send = (method, url, body) => new Request(`https://x${url}`, { method, headers: { cookie }, ...(body === undefined ? {} : { body }) });
  try { await check(send); } finally { Object.assign(blob, real); delete process.env.STRUM_PASSCODE; }
}
const NOT_OBJECTS = ["null", "[]", "5", '"text"', "{nope", ""];
const CHORDS = "/api/chords?id=CGj85pVzRJs", SHEET = "songs/CGj85pVzRJs/sheet.json";

test("a body that is not an object is a bad request, never a crash, and changes nothing", async () => {
  const files = { [SHEET]: JSON.stringify({ rows: [{ type: "instrumental", start: 0, end: 1, chords: [] }] }) };
  await loggedIn(files, async (send) => {
    const before = JSON.stringify(files);
    for (const body of NOT_OBJECTS) {
      assert.equal((await queuePost(send("POST", "/api/queue", body))).status, 400, `queue: ${body}`);
      assert.equal((await playlistsPut(send("PUT", "/api/playlists", body))).status, 400, `playlists: ${body}`);
      assert.equal((await settingsPut(send("PUT", "/api/settings", body))).status, 400, `settings: ${body}`);
      assert.equal((await chordsPut(send("PUT", CHORDS, body))).status, 400, `chords: ${body}`);
    }
    assert.equal(JSON.stringify(files), before);
  });
});

test("a login body that is not an object counts as a wrong guess", async () => {
  process.env.STRUM_PASSCODE = "right-one";
  const store = memoryBlob();
  try {
    for (const [i, body] of ["null", "[]", "5", "{nope"].entries()) { // four: a fifth would lock this module's logins
      assert.equal((await login(req("https://x/api/login", null, { method: "POST", body }))).status, 401, body);
      assert.equal(store.fails(), i + 1, body);
    }
  } finally { store.restore(); delete process.env.STRUM_PASSCODE; }
});

// GET /api/library reads the store directly, so tests/e2e/hosted.e2e.mjs checks that one.
test("while the store is down, every read and save says so with a 503", async () => {
  const files = {};
  await loggedIn(files, async (send) => {
    assert.deepEqual(await (await playlistsGet(send("GET", "/api/playlists"))).json(), { playlists: [], etag: null }); // up, and empty
    assert.equal((await chordsPut(send("PUT", CHORDS, "{}"))).status, 404); // up, and no such song
    files[SHEET] = JSON.stringify({ rows: [{ type: "instrumental", start: 0, end: 1, chords: [] }] });
    const refuse = async () => { throw new Error("store unavailable"); };
    const saves = {
      "a song request": () => queuePost(send("POST", "/api/queue", JSON.stringify({ title: "Sofia", artist: "Clairo", duration: 188 }))),
      "saving playlists": () => playlistsPut(send("PUT", "/api/playlists", JSON.stringify({ playlists: [], etag: null }))),
      "saving settings": () => settingsPut(send("PUT", "/api/settings", JSON.stringify({ songs: { CGj85pVzRJs: { capo: 1, transpose: 0, at: 5 } } }))),
      "saving chords": () => chordsPut(send("PUT", CHORDS, JSON.stringify({ ops: [{ row: 0, word: null, names: ["C"] }] }))),
    };
    const reads = { settings: () => settingsGet(send("GET", "/api/settings")), playlists: () => playlistsGet(send("GET", "/api/playlists")), queue: () => queueGet(send("GET", "/api/queue")) };
    const all503 = async (calls, when) => {
      for (const [what, call] of Object.entries(calls)) {
        const answer = await call();
        assert.equal(answer.status, 503, `${what}, ${when}`);
        assert.equal(typeof (await answer.json()).error, "string", `${what}, ${when}`);
      }
    };
    blob.put = refuse;
    await all503(saves, "writes down");
    blob.get = refuse;
    await all503({ ...reads, ...saves }, "all down");
  });
});

// The last login test: it leaves this module's warm-instance lockout set.
test("parallel wrong passcodes are each counted, and only one is checked at a time", async () => {
  process.env.STRUM_PASSCODE = "right-one";
  const store = memoryBlob();
  const burst = await Promise.all(Array.from({ length: 20 }, () => tryLogin("wrong")));
  const checked = burst.filter((r) => r.status === 401).length;
  assert.equal(checked, store.fails()); // every guess that got an answer was counted
  assert.ok(checked < 5, `${checked} guesses checked in one burst`);
  for (let i = 0; i < 10; i++) await tryLogin("wrong");
  assert.equal(store.fails(), 5);
  assert.equal((await tryLogin("right-one")).status, 429); // locked, even for the right one
  store.restore();
  delete process.env.STRUM_PASSCODE;
});

test("playlists are validated before they are saved", async () => {
  const { cleanPlaylists } = await import("../api/_playlists.js");
  assert.deepEqual(cleanPlaylists([{ id: "a", name: " Set ", songs: ["CGj85pVzRJs", "CGj85pVzRJs"] }]), [{ id: "a", name: "Set", songs: ["CGj85pVzRJs"] }]);
  assert.equal(cleanPlaylists([{ id: "a", name: "", songs: [] }]), null);
  assert.equal(cleanPlaylists([{ id: "a/b", name: "x", songs: [] }]), null);
  assert.equal(cleanPlaylists([{ id: "a", name: "x", songs: ["../x"] }]), null);
  assert.equal(cleanPlaylists("nope"), null);
  const { GET, PUT } = await import("../api/playlists.js");
  assert.equal((await GET(req("https://x/api/playlists"))).status, 401);
  assert.equal((await PUT(req("https://x/api/playlists", null, { method: "PUT", body: "[]" }))).status, 401);
});

test("a failed read never lets a playlist save replace what is stored", async () => {
  const { readPlaylists, writePlaylists } = await import("../api/_playlists.js");
  let stored = JSON.stringify([{ id: "a", name: "Old list", songs: ["CGj85pVzRJs"] }]);
  const io = {
    get: async () => { throw new Error("store unavailable"); }, // an outage, or the free plan's monthly cap
    put: async (_path, data, opts) => {
      if (opts.allowOverwrite === false && stored !== null) throw new Error("This blob already exists");
      stored = data;
      return { etag: "1" };
    },
  };
  await assert.rejects(readPlaylists(io), /store unavailable/);
  assert.deepEqual(await writePlaylists([{ id: "b", name: "New", songs: [] }], null, io), { conflict: true });
  assert.match(stored, /Old list/);
});

test("no playlists yet is an empty list, not an error", async () => {
  const { readPlaylists } = await import("../api/_playlists.js");
  assert.deepEqual(await readPlaylists({ get: async () => null }), { playlists: [], etag: null });
});
