// Preloaded with `node --import`: a script's @vercel/blob becomes this file, and the store becomes the folder FAKE_STORE.
//   FAKE_DOWN=1                 every call fails, as in an outage
//   FAKE_DELETE_DURING=path     while this pathname uploads, the folder FAKE_DELETE disappears (you delete a song meanwhile)
import {createHash} from "node:crypto";
import {mkdir, readdir, readFile, rm, stat, writeFile} from "node:fs/promises";
import {registerHooks} from "node:module";
import {dirname, join, relative} from "node:path";

registerHooks({resolve: (name, ctx, next) => (name === "@vercel/blob" ? {url: import.meta.url, shortCircuit: true} : next(name, ctx))});
const {FAKE_STORE: store, FAKE_DOWN: down, FAKE_DELETE_DURING: during, FAKE_DELETE: doomed} = process.env;
const up = () => { if (down) throw new Error("store unavailable"); };
const tag = (body) => `"${createHash("md5").update(body).digest("hex")}"`;

export async function get(path) {
  up();
  const body = await readFile(join(store, path)).catch(() => null);
  return body && {statusCode: 200, stream: new Blob([body]).stream(), blob: {etag: tag(body), pathname: path}};
}
export async function put(path, body) {
  up();
  if (path === during) await rm(doomed, {recursive: true});
  await mkdir(dirname(join(store, path)), {recursive: true});
  await writeFile(join(store, path), body);
  return {etag: tag(Buffer.from(body)), pathname: path};
}
export async function list({prefix = ""} = {}) {
  up();
  const files = (await readdir(store, {recursive: true, withFileTypes: true})).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
  const blobs = await Promise.all(files.map(async (f) => ({pathname: relative(store, f), uploadedAt: (await stat(f)).mtime})));
  return {blobs: blobs.filter((b) => b.pathname.startsWith(prefix)), hasMore: false};
}
