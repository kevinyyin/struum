import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import vm from "node:vm";
import { CACHE, PAGE } from "../static/keep.js";
import { GET as versions } from "../api/versions.js";

const worker = async () => {
  const box = { self: { addEventListener() {} } };
  vm.runInNewContext(`${await readFile(new URL("../static/sw.js", import.meta.url), "utf8")}; self.out = { piece, CACHE, PAGE, COVERS };`, box);
  return box.self.out;
};

test("everything the page is made of is saved", async () => {
  const files = (await readdir(new URL("../static/", import.meta.url), { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && !f.name.startsWith(".")).map((f) => `${f.parentPath}/${f.name}`.replace(/^.*?\/static\//, "/static/").replace(/\/+/g, "/"));
  const not = ["/static/index.html", "/static/sw.js", "/static/guitar.json.LICENSE", "/static/fonts/OFL-figtree.txt"]; // "/" is index.html
  assert.deepEqual(PAGE.filter((p) => p.startsWith("/static/")).sort(), files.filter((f) => !not.includes(f)).sort());
});

test("the worker answers for everything that is saved, and for nothing else of the website", async () => {
  const sw = await worker();
  assert.equal(sw.CACHE, CACHE);
  for (const path of [...PAGE, "/api/library", "/api/playlists", "/data/CGj85pVzRJs/sheet.json"]) assert.ok(sw.PAGE.test(path), path);
  for (const path of ["/api/settings", "/api/queue", "/api/login", "/api/versions", "/api/songs/x/chords", "/data/CGj85pVzRJs/sheet.txt"]) assert.ok(!sw.PAGE.test(path), path);
  assert.ok(!sw.COVERS.test("i.scdn.co.example.com"));
});

test("audio in pieces", async () => {
  const { piece } = await worker(), of = (range) => { const p = piece(range, 1000); return p && [...p]; };
  assert.deepEqual(of("bytes=0-1"), [0, 1]); // an iPhone's first question
  assert.deepEqual(of("bytes=0-"), [0, 999]);
  assert.deepEqual(of("bytes=900-5000"), [900, 999]);
  assert.deepEqual(of("bytes=-100"), [900, 999]);
  assert.deepEqual(of("bytes=-5000"), [0, 999]);
  for (const whole of [null, "", "bytes=-", "bytes=0-1,5-6", "lines=1-2"]) assert.equal(of(whole), null, String(whole));
  for (const bad of ["bytes=1000-", "bytes=1000-1001", "bytes=5-4"]) assert.equal(of(bad), false, bad);
});

test("the version list needs the passcode", async () => {
  process.env.STRUM_PASSCODE = "right-one";
  assert.equal((await versions(new Request("https://x/api/versions"))).status, 401);
});
