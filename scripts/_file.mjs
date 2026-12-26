// The Mac without a Blob store: the same get/put contract as the Blob SDK, on one local file.
import {createHash} from "node:crypto";
import {readFile, writeFile, rename} from "node:fs/promises";
import {blob} from "../api/_blobjson.js";

const tag = (text) => createHash("sha1").update(text).digest("hex");

const file = (path) => ({
  async get() {
    const text = await readFile(path, "utf8").catch(() => null);
    return text === null ? null : {statusCode: 200, stream: new Blob([text]).stream(), blob: {etag: tag(text)}};
  },
  async put(_path, text, opts) {
    const now = await readFile(path, "utf8").catch(() => null);
    if (opts.ifMatch && (now === null || tag(now) !== opts.ifMatch)) {
      throw Object.assign(new Error("Precondition failed"), {name: "BlobPreconditionFailedError"});
    }
    if (opts.allowOverwrite === false && now !== null) throw new Error("This blob already exists");
    const temp = `${path}.${process.pid}.tmp`; // two saves at once are two processes
    await writeFile(temp, text);
    await rename(temp, path);
    return {etag: tag(text)};
  },
});

// With BLOB_READ_WRITE_TOKEN: the store shared with the website. Without: data/<name>, or the file named by `env` (tests).
export const storeFor = (name, env) => (process.env.BLOB_READ_WRITE_TOKEN ? blob
  : file(process.env[env] || new URL(`../data/${name}`, import.meta.url).pathname));

// What was piped in, as JSON; null when it is not JSON.
export async function stdinJson() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  try { return JSON.parse(input); } catch { return null; }
}
