import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../scripts/sync.mjs", import.meta.url));
const FAKE = new URL("./helpers/fake_blob.mjs", import.meta.url).href;
const FILES = ["audio.mp3", "sheet.html", "sheet.json", "sheet.txt"];

// A data folder with two songs, an empty store, and sync(args, env) that runs the real script between them.
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "strum-sync-")), data = join(dir, "my songs"), store = join(dir, "store");
  t.after(() => rm(dir, { recursive: true }));
  await mkdir(store);
  const song = async (id, made, more = {}, note = "") => {
    await mkdir(join(data, id), { recursive: true });
    await writeFile(join(data, id, "sheet.json"), JSON.stringify({ video_id: id, title: `Title ${id}`, artist: "A", duration: 9, made, ...more }));
    for (const f of ["sheet.txt", "sheet.html", "audio.mp3"]) await writeFile(join(data, id, f), `${f} of ${id}${note}`);
  };
  await song("olderSong01", 1);
  await song("newerSong01", 2);
  const sync = (args = [], env = {}) => new Promise((done) => execFile(process.execPath, ["--import", FAKE, SCRIPT, ...args],
    { env: { ...process.env, BLOB_READ_WRITE_TOKEN: "fake", STRUM_DATA: data, FAKE_STORE: store, ...env } },
    (e, out, err) => done({ code: e ? e.code : 0, out: out + err })));
  const stored = async () => (await readdir(store, { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(store.length + 1)).sort();
  const read = (path) => readFile(join(store, path), "utf8");
  const library = async () => JSON.parse(await read("library.json"));
  return { data, store, song, sync, stored, read, library };
}
const ids = (songs) => songs.map((s) => s.video_id);

test("a sync uploads what the store lacks and lists the songs, newest first", async (t) => {
  const { song, sync, stored, read, library } = await setup(t);
  const first = await sync();
  assert.equal(first.code, 0, first.out);
  assert.deepEqual(await stored(), ["library.json", ...["newerSong01", "olderSong01"].flatMap((id) => FILES.map((f) => `songs/${id}/${f}`))]);
  assert.deepEqual(ids(await library()), ["newerSong01", "olderSong01"]);

  await song("newerSong01", 2, {}, ", again");
  await song("olderSong01", 1, {}, ", again");
  await sync(["olderSong01"]); // only the named song goes up again
  assert.equal(await read("songs/olderSong01/audio.mp3"), "audio.mp3 of olderSong01, again");
  assert.equal(await read("songs/newerSong01/sheet.txt"), "sheet.txt of newerSong01");
});

test("chords edited after the last upload go up with the next sync, without the audio", async (t) => {
  const { store, song, sync, read, library } = await setup(t);
  await sync();
  const uploaded = Date.now() / 1000 - 3600;
  for (const id of ["olderSong01", "newerSong01"]) await utimes(join(store, `songs/${id}/sheet.json`), uploaded, uploaded);
  await song("olderSong01", 1, { edited: uploaded + 60.5 }, ", edited"); // its own upload failed, say
  await song("newerSong01", 2, { edited: uploaded - 60.5 }, ", edited");
  const r = await sync();
  assert.equal(r.code, 0, r.out);
  assert.ok("edited" in JSON.parse(await read("songs/olderSong01/sheet.json")));
  assert.equal(await read("songs/olderSong01/sheet.txt"), "sheet.txt of olderSong01, edited");
  assert.equal(await read("songs/olderSong01/sheet.html"), "sheet.html of olderSong01, edited");
  assert.equal(await read("songs/olderSong01/audio.mp3"), "audio.mp3 of olderSong01");
  assert.ok(!("edited" in JSON.parse(await read("songs/newerSong01/sheet.json"))));
  assert.equal(await read("songs/newerSong01/sheet.txt"), "sheet.txt of newerSong01");
  for (const s of await library()) assert.ok(!("edited" in s), s.video_id);
});

test("--text uploads the .txt and .html only, --sheet the .json too", async (t) => {
  const { sync, stored } = await setup(t);
  assert.equal((await sync(["--text", "olderSong01"])).code, 0);
  assert.deepEqual(await stored(), ["songs/olderSong01/sheet.html", "songs/olderSong01/sheet.txt"]);
  assert.equal((await sync(["--sheet", "newerSong01"])).code, 0);
  assert.deepEqual((await stored()).filter((p) => p.includes("newer")), FILES.slice(1).map((f) => `songs/newerSong01/${f}`));
});

test("a song deleted while the others upload is not listed", async (t) => {
  const { data, sync, library } = await setup(t);
  const r = await sync([], { FAKE_DELETE_DURING: "songs/newerSong01/audio.mp3", FAKE_DELETE: join(data, "olderSong01") });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(ids(await library()), ["newerSong01"]);
});

test("a sync that could not upload says so with its exit code", async (t) => {
  const { sync } = await setup(t);
  assert.notEqual((await sync([], { FAKE_DOWN: "1" })).code, 0); // app.py reports the song as failed on this
  assert.notEqual((await sync([], { BLOB_READ_WRITE_TOKEN: "" })).code, 0);
});
