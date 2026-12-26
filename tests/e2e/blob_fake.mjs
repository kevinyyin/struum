// Stands in for @vercel/blob: the same calls and errors, in memory. serve_hosted.mjs puts it in place of the package.
import {createHash} from "node:crypto";

export const files = new Map(); // pathname -> {body: Buffer, etag}
export const down = {reads: false, writes: false, network: ""}; // an outage, switched on by a test
const refuse = () => { throw new Error("store unavailable"); };

export async function get(path) {
  if (down.reads) refuse();
  const f = files.get(path);
  return f ? {statusCode: 200, stream: new Blob([f.body]).stream(), blob: {etag: f.etag, pathname: path}} : null;
}
export async function put(path, content, opts = {}) {
  if (down.writes) refuse();
  const now = files.get(path);
  if (opts.ifMatch && now?.etag !== opts.ifMatch) throw Object.assign(new Error("Precondition failed"), {name: "BlobPreconditionFailedError"});
  if (opts.allowOverwrite === false && now) throw new Error("This blob already exists");
  const body = Buffer.from(content), etag = `"${createHash("md5").update(body).digest("hex")}"`;
  files.set(path, {body, etag});
  return {etag, pathname: path};
}
export async function list({prefix = ""} = {}) {
  if (down.reads) refuse();
  return {blobs: [...files].filter(([pathname]) => pathname.startsWith(prefix)).map(([pathname, {etag}]) => ({pathname, etag})), hasMore: false};
}
export const issueSignedToken = async ({pathname}) => ({pathname});
export const presignUrl = async (token) => ({presignedUrl: `/__blob/${token.pathname}`});
