// The hosted copy as Vercel serves it: static/, the api/ functions and vercel.json's rewrites, on an in-memory Blob store.
//   node tests/e2e/serve_hosted.mjs <port> <the data folder serve_local.py made>
// The passcode is "test-passcode". For tests: POST /__test {"down": {"reads": true}} or {"put": {"path": ..., "value": ...}}
// changes the store behind the page's back, and GET /__test/<path> reads a document from it.
import {createServer} from "node:http";
import {readFile, readdir} from "node:fs/promises";
import {registerHooks} from "node:module";
import {extname, join, normalize} from "node:path";

const fake = new URL("./blob_fake.mjs", import.meta.url).href;
registerHooks({resolve: (name, ctx, next) => (name === "@vercel/blob" ? {url: fake, shortCircuit: true} : next(name, ctx))});
const blob = await import(fake);
const port = Number(process.argv[2]), data = process.argv[3];
const root = new URL("../../", import.meta.url).pathname;
process.env.STRUM_PASSCODE = "test-passcode";
process.env.SPOTIFY_CLIENT_ID ??= "test-client";

const songs = [];
for (const id of await readdir(data)) {
  const doc = await readFile(join(data, id, "sheet.json"), "utf8").then(JSON.parse).catch(() => null);
  if (!doc) continue;
  for (const f of ["sheet.json", "sheet.txt", "sheet.html", "audio.mp3"]) await blob.put(`songs/${id}/${f}`, await readFile(join(data, id, f)));
  songs.push({video_id: id, title: doc.title, artist: doc.artist, duration: doc.duration, art: doc.art, made: doc.made});
}
await blob.put("library.json", JSON.stringify(songs.sort((a, b) => b.made - a.made)));

const TYPES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".json": "application/json", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"};
const API = {};
for (const n of ["chords", "config", "data", "library", "login", "playlists", "queue", "settings", "versions"]) API[n] = await import(`../../api/${n}.js`);

async function answer(request, url) {
  const p = url.pathname;
  if (p === "/__test") {
    const b = await request.json();
    Object.assign(blob.down, b.down);
    if (b.put) await blob.put(b.put.path, JSON.stringify(b.put.value));
    return new Response("ok");
  }
  if (p === "/__test/heard") return Response.json(heard.splice(0));
  if (p.startsWith("/__test/")) return new Response(blob.files.get(p.slice(8))?.body ?? "null");
  if (p.startsWith("/__blob/")) { // a signed link: byte ranges, as the real store gives
    const body = blob.files.get(p.slice(8))?.body;
    if (!body) return new Response("", {status: 404});
    const m = /bytes=(\d+)-(\d*)/.exec(request.headers.get("range") ?? ""), from = m ? Number(m[1]) : 0, to = m?.[2] ? Number(m[2]) : body.length - 1;
    return new Response(body.subarray(from, to + 1), {status: m ? 206 : 200, headers: {"content-type": "audio/mpeg", "accept-ranges": "bytes",
      ...(m ? {"content-range": `bytes ${from}-${to}/${body.length}`} : {})}});
  }
  let m = /^\/data\/([^/]+)\/([^/]+)$/.exec(p);
  if (m) { url.pathname = "/api/data"; url.search = `?id=${m[1]}&file=${m[2]}`; }
  m = /^\/api\/songs\/([^/]+)\/chords$/.exec(p);
  if (m) { url.pathname = "/api/chords"; url.search = `?id=${m[1]}`; }
  m = /^\/api\/(\w+)$/.exec(url.pathname);
  if (m) {
    const run = API[m[1]]?.[request.method];
    return run ? run(new Request(url, request)) : new Response("", {status: API[m[1]] ? 405 : 404});
  }
  const file = normalize({"/": "/static/index.html", "/sw.js": "/static/sw.js"}[p] ?? p);
  if (!file.startsWith("/static/")) return new Response("Not found", {status: 404});
  const body = await readFile(join(root, file)).catch(() => null);
  return body ? new Response(body, {headers: {"content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache"}})
    : new Response("Not found", {status: 404});
}

const heard = []; // every address asked for: GET /__test/heard gives them and starts anew
createServer(async (req, res) => {
  const test = req.url.startsWith("/__test");
  if (!test && blob.down.network) return blob.down.network === "gone" ? req.socket.destroy() : undefined; // "weak": no answer ever comes
  if (!test) heard.push(req.url);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  let r;
  try {
    r = await answer(new Request(url, {method: req.method, headers: req.headers, ...(chunks.length ? {body: Buffer.concat(chunks)} : {})}), url);
  } catch (e) { // as Vercel answers when a function throws
    console.error(e);
    r = new Response("crashed", {status: 500});
  }
  const headers = Object.fromEntries(r.headers);
  if (headers["set-cookie"]) headers["set-cookie"] = headers["set-cookie"].replace("; Secure", ""); // plain http here
  res.writeHead(r.status, headers);
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, "127.0.0.1");
