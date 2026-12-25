import test from "node:test";
import assert from "node:assert/strict";
import { enqueue, enqueuePull, claimNext, finish, readQueue } from "../api/_queue.js";

// In-memory stand-in for Blob get/put with ETags; counts writes (the scarce operation).
function memory() {
  let body = null, etag = 0;
  const io = {
    puts: 0,
    async get() { return body === null ? null : { statusCode: 200, stream: new Blob([body]).stream(), blob: { etag: String(etag) } }; },
    async put(_path, data, opts) {
      if (opts.ifMatch && opts.ifMatch !== String(etag)) { const e = new Error("Precondition failed"); e.name = "BlobPreconditionFailedError"; throw e; }
      io.puts++; body = data; etag++;
    },
    raw: () => JSON.parse(body ?? "[]"),
    set: (items) => { body = JSON.stringify(items); etag++; },
  };
  return io;
}
const song = { title: "Sofia", artist: "Clairo", duration: 188, art: "" };

test("enqueue adds once; the same song twice is one request", async () => {
  const io = memory();
  const a = await enqueue(song, io);
  const b = await enqueue(song, io);
  assert.equal(a.id, b.id);
  assert.equal((await readQueue(io)).length, 1);
  assert.equal(a.status, "waiting");
});

test("a check with nothing waiting writes nothing", async () => {
  const io = memory();
  assert.equal(await claimNext(io), null);
  assert.equal(io.puts, 0);
  await enqueue(song, io);
  const item = await claimNext(io);
  assert.equal(item.status, "making");
  const puts = io.puts;
  assert.equal(await claimNext(io), null); // already being made
  assert.equal(io.puts, puts);
});

test("finish records the result; finished entries expire after a day", async () => {
  const io = memory();
  const item = await enqueue(song, io);
  await claimNext(io);
  await finish(item.id, "done", "abcdefghijk", io);
  assert.deepEqual((await readQueue(io)).map((x) => [x.status, x.video_id]), [["done", "abcdefghijk"]]);
  io.set(io.raw().map((x) => ({ ...x, at: Date.now() - 25 * 3600e3 })));
  await enqueue({ ...song, title: "Other" }, io);
  assert.deepEqual(io.raw().map((x) => x.title), ["Other"]);
});

test("a song left 'making' for 30 minutes is retried, then given up", async () => {
  const io = memory();
  await enqueue(song, io);
  await claimNext(io);
  const stale = () => io.set(io.raw().map((x) => ({ ...x, at: Date.now() - 31 * 60e3 })));
  stale();
  assert.equal((await claimNext(io)).tries, 2);
  stale();
  assert.equal(await claimNext(io), null);
  assert.equal(io.raw()[0].status, "failed");
});

test("a write that lost a race reads again instead of overwriting", async () => {
  const io = memory();
  await enqueue(song, io);
  const realPut = io.put;
  let first = true;
  io.put = async (p, d, o) => {
    if (first) { first = false; io.set([...io.raw(), { id: "x", title: "Racer", artist: "A", status: "waiting", at: Date.now(), tries: 0 }]); }
    return realPut(p, d, o);
  };
  await enqueue({ ...song, title: "Mine" }, io);
  assert.deepEqual(io.raw().map((x) => x.title).sort(), ["Mine", "Racer", "Sofia"]);
});

test("a weak ETag from a compressed read still allows the conditional write", async () => {
  const { loadJson } = await import("../api/_blobjson.js");
  const io = { get: async () => ({ statusCode: 200, stream: new Blob(["[1]"]).stream(), blob: { etag: 'W/"abc123"' } }) };
  assert.deepEqual(await loadJson("x.json", io), { value: [1], etag: '"abc123"' });
});

test("one waiting pull per song, but an edit made while the Mac is fetching asks for another", async () => {
  const io = memory(), pulls = () => io.raw().map((x) => `${x.video_id} ${x.status}`);
  await enqueuePull("abcdefghijk", io);
  await enqueuePull("abcdefghijk", io);
  assert.deepEqual(pulls(), ["abcdefghijk waiting"]);
  await enqueuePull("otherSong01", io);
  assert.deepEqual(pulls(), ["abcdefghijk waiting", "otherSong01 waiting"]);
  assert.equal((await claimNext(io)).video_id, "abcdefghijk"); // the Mac may have the older sheet from here on
  await enqueuePull("abcdefghijk", io);
  await enqueuePull("abcdefghijk", io);
  assert.deepEqual(pulls(), ["abcdefghijk making", "otherSong01 waiting", "abcdefghijk waiting"]);
});

// The store answers, then the connection drops in the middle of the document.
const brokenOff = () => {
  let sent = false;
  return new ReadableStream({ pull(c) { if (sent) c.error(new Error("connection lost")); else { sent = true; c.enqueue(new TextEncoder().encode('[{"id":')); } } });
};

test("a read that breaks off part-way gives no ETag, so nothing can be saved over the document", async () => {
  const blobjson = await import("../api/_blobjson.js");
  let stored = "[1, 2, 3]";
  const io = {
    get: async () => ({ statusCode: 200, stream: brokenOff(), blob: { etag: '"abc"' } }),
    put: async (_path, data, opts) => {
      if (opts.allowOverwrite === false) throw new Error("This blob already exists");
      if (opts.ifMatch !== '"abc"') throw new Error("Precondition failed");
      stored = data;
    },
  };
  const seen = await blobjson.loadJson("x.json", io);
  assert.deepEqual(seen, { value: null, etag: null });
  await assert.rejects(blobjson.saveJson("x.json", [], seen.etag, io), blobjson.isConflict);
  await assert.rejects(blobjson.readJson("x.json", io), /connection lost/);
  await assert.rejects(enqueue(song, io)); // the queue is not replaced by one holding only the new song
  assert.equal(stored, "[1, 2, 3]");
});

test("readJson tells a store that is down from a document that is not there", async () => {
  const { readJson, loadJson } = await import("../api/_blobjson.js");
  const down = { get: async () => { throw new Error("store unavailable"); } }, empty = { get: async () => null };
  await assert.rejects(readJson("x.json", down), /store unavailable/);
  assert.deepEqual(await loadJson("x.json", down), { value: null, etag: null });
  assert.deepEqual(await readJson("x.json", empty), { value: null, etag: null });
});
