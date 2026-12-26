import test from "node:test";
import assert from "node:assert/strict";
import { songSettings } from "../static/settings.js";
import { saveSettings } from "../api/_settings.js";

const A = "CGj85pVzRJs", B = "3-DteAHyRnI", OLD = "strum_capo";
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

// A server every device shares, in place of fetch.
function server() {
  let doc = null;
  const io = {
    get: async () => (doc === null ? null : { statusCode: 200, stream: new Blob([doc]).stream(), blob: { etag: "1" } }),
    put: async (_p, data) => { doc = data; return { etag: "1" }; },
  };
  const s = { down: false, puts: 0, gets: 0, songs: () => JSON.parse(doc ?? "{}") };
  globalThis.fetch = async (_url, o) => {
    if (s.down) throw new TypeError("offline");
    if (o?.method !== "PUT") { s.gets++; return Response.json({ songs: s.songs() }); }
    s.puts++;
    return Response.json(await saveSettings(JSON.parse(o.body).songs, io));
  };
  return s;
}
function device(old, wait = 1) {
  const kept = new Map(old ? [[OLD, JSON.stringify(old)]] : []), store = { get: (k) => kept.get(k) ?? null, set: (k, v) => kept.set(k, v) };
  const news = [];
  return Object.assign(songSettings(store, (ids) => news.push(...ids), wait), { news, again: () => songSettings(store, () => {}, wait) });
}

test("a change is there at once, and reaches the other device", async () => {
  server();
  const mac = device(), phone = device();
  await mac.sync(); await phone.sync();
  mac.set(A, { capo: 3 });
  assert.equal(mac.of(A).capo, 3);
  assert.equal(mac.again().of(A).capo, 3); // a reload before it was sent
  await tick(20);
  await phone.sync();
  assert.equal(phone.of(A).capo, 3);
  assert.deepEqual(phone.news, [A]);
  assert.deepEqual(mac.news, []); // its own change is no news
});

test("many taps are one upload, and no change is none", async () => {
  const s = server(), mac = device(null, 15);
  await mac.sync();
  for (let i = 1; i <= 5; i++) mac.set(A, { capo: i });
  mac.set(A, { capo: 5 });
  await tick(50);
  assert.equal(s.puts, 1);
  assert.equal(s.songs()[A].capo, 5);
  mac.set(A, { capo: 5 });
  await tick(50);
  assert.equal(s.puts, 1);
});

test("leaving sends at once", async () => {
  const s = server(), mac = device(null, 60000);
  await mac.sync();
  mac.set(A, { easy: true });
  mac.flush();
  await tick();
  assert.equal(s.songs()[A].easy, true);
  mac.flush();
  await tick();
  assert.equal(s.puts, 1);
});

test("capos from before are kept and sent; where two devices differ the first one opened wins", async () => {
  const s = server(), mac = device({ [A]: [3, -1] }), phone = device({ [A]: [5, 0], [B]: [2, 0] });
  assert.deepEqual([mac.of(A).capo, mac.of(A).transpose], [3, -1]);
  await mac.sync();
  assert.equal(phone.of(A).capo, 5);
  await phone.sync();
  assert.equal(phone.of(A).capo, 3);
  assert.deepEqual([s.songs()[A].capo, s.songs()[B].capo], [3, 2]);
});

test("with no connection it stays on the device and goes up later", async () => {
  const s = server(), phone = device();
  s.down = true;
  await phone.sync();
  phone.set(A, { capo: 4 });
  await tick(20);
  assert.equal(phone.of(A).capo, 4);
  s.down = false;
  await phone.sync();
  assert.equal(s.songs()[A].capo, 4);
});

test("a change made while the answer is on its way is not undone", async () => {
  server();
  const mac = device(), phone = device();
  await mac.sync(); await phone.sync();
  mac.set(A, { capo: 1 });
  await tick(20);
  const coming = phone.sync();
  phone.set(A, { capo: 6 });
  await coming;
  assert.equal(phone.of(A).capo, 6);
  await tick(20); await mac.sync();
  assert.equal(mac.of(A).capo, 6);
});

test("a device whose clock runs ahead does not send the same thing again and again", async () => {
  const s = server(), real = Date.now, mac = device();
  await mac.sync();
  Date.now = () => real() + 9e6;
  try { mac.set(A, { capo: 2 }); } finally { Date.now = real; }
  await tick(20);
  await mac.sync(); await mac.sync();
  assert.equal(s.puts, 1);
});

test("damaged storage is nothing remembered, not a crash", () => {
  server();
  const kept = new Map([["strum_settings", "{nope"], [OLD, "[1"]]);
  assert.equal(songSettings({ get: (k) => kept.get(k) ?? null, set: () => {} }, () => {}).of(A).capo, 0);
});
