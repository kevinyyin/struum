import test from "node:test";
import assert from "node:assert/strict";
import { cleanSettings, readSettings, saveSettings } from "../api/_settings.js";
import { GET, PUT } from "../api/settings.js";

const A = "CGj85pVzRJs", B = "3-DteAHyRnI";
const song = (at, more = {}) => ({ capo: 0, transpose: 0, easy: false, parts: null, at, ...more });

// One document with ETags. between: runs once, just before the next write, as another device would.
function memory(first = null) {
  let body = first && JSON.stringify(first), etag = 1;
  const io = {
    writes: 0, between: null,
    value: () => JSON.parse(body),
    get: async () => (body === null ? null : { statusCode: 200, stream: new Blob([body]).stream(), blob: { etag: String(etag) } }),
    put: async (_path, data, opts) => {
      const hook = io.between;
      io.between = null;
      await hook?.();
      if (opts.allowOverwrite === false && body !== null) throw new Error("This blob already exists");
      if (opts.ifMatch && opts.ifMatch !== String(etag)) throw new Error("Precondition failed");
      body = data; etag++; io.writes++;
      return { etag: String(etag) };
    },
  };
  return io;
}

test("one bad entry is left out, the others stay", () => {
  const good = song(5, { capo: 7, transpose: -6, easy: true, parts: [{ name: "Chorus", time: 1.5 }] });
  assert.deepEqual(cleanSettings({ [A]: { ...good, extra: 1 }, [B]: song(5, { capo: 8 }), "../etc/x": song(5) }), { [A]: good });
  for (const bad of [song(0), song(5, { transpose: 1.5 }), song("5"), null, 3]) assert.deepEqual(cleanSettings({ [A]: bad }), {});
  for (const parts of ["x", [{ name: " ", time: 1 }], [{ name: "Verse", time: -1 }], [{ name: "Verse" }], [null]]) {
    assert.deepEqual(cleanSettings({ [A]: song(5, { parts }) }), { [A]: song(5) }); // the capo is still good
  }
  assert.deepEqual(cleanSettings({ [A]: song(5, { parts: [] }) })[A].parts, []); // every name removed is a choice too
  for (const x of [null, [], 5, "x"]) assert.equal(cleanSettings(x), null);
});

test("for each song the newest change wins, and a tie keeps what is there", async () => {
  const io = memory({ [A]: song(100, { capo: 1 }), [B]: song(100, { capo: 1 }) });
  const { songs } = await saveSettings({ [A]: song(101, { capo: 2 }), [B]: song(100, { capo: 2 }) }, io);
  assert.deepEqual([songs[A].capo, songs[B].capo], [2, 1]);
  assert.deepEqual(io.value(), songs);
});

test("nothing newer costs no write", async () => {
  const io = memory({ [A]: song(100) });
  assert.deepEqual(await saveSettings({ [A]: song(99, { capo: 3 }) }, io), { songs: { [A]: song(100) } });
  assert.equal(io.writes, 0);
});

test("two devices saving at once both keep their song", async () => {
  for (const first of [null, { [A]: song(1) }]) {
    const io = memory(first);
    io.between = () => saveSettings({ [B]: song(50, { capo: 5 }) }, io);
    const { songs } = await saveSettings({ [A]: song(60, { capo: 2 }) }, io);
    assert.deepEqual([songs[A].capo, songs[B].capo], [2, 5]);
    assert.deepEqual(io.value(), songs);
  }
});

test("a clock that runs ahead does not win for ever", async () => {
  const io = memory();
  await saveSettings({ [A]: song(9000, { capo: 1 }) }, io, 1000);
  assert.equal(io.value()[A].at, 1000);
  await saveSettings({ [A]: song(1500, { capo: 2 }) }, io, 1600);
  assert.equal(io.value()[A].capo, 2);
});

test("a failed read is an error, and never lets a save replace what is stored", async () => {
  const io = memory({ [A]: song(100) });
  io.get = async () => { throw new Error("store unavailable"); };
  await assert.rejects(readSettings(io), /store unavailable/);
  await assert.rejects(saveSettings({ [B]: song(200) }, io), /store unavailable/);
  assert.deepEqual(io.value(), { [A]: song(100) });
});

test("without the passcode nothing is read or saved", async () => {
  assert.equal((await GET(new Request("https://x/api/settings"))).status, 401);
  assert.equal((await PUT(new Request("https://x/api/settings", { method: "PUT", body: "{}" }))).status, 401);
});
