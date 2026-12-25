// A small JSON document in the private Blob store, read with its ETag and written only if nobody wrote in between.
import {get, put} from "@vercel/blob";

export const blob = {get, put};
// A changed ETag, or a create-only write that found the document already there.
export const isConflict = (e) => /precondition|already exists/i.test(`${e?.name} ${e?.message}`);

// {value, etag}: both null when there is no such document; value alone is null when it is not JSON.
// Throws when the store cannot be read, also when a read breaks off part-way.
export async function readJson(path, io = blob) {
  const r = await io.get(path, {access: "private", useCache: false});
  if (r?.statusCode !== 200) return {value: null, etag: null};
  // A compressed read reports a weak ETag (W/"…"); the conditional write only accepts the plain one.
  const etag = r.blob.etag?.replace(/^W\//, "") ?? null;
  const text = await new Response(r.stream).text();
  try { return {value: JSON.parse(text), etag}; } catch { return {value: null, etag}; }
}

// The same, with a failed read looking like a missing document: no etag, so nothing can be saved over it.
export const loadJson = (path, io = blob) => readJson(path, io).catch(() => ({value: null, etag: null}));

// Returns the new ETag. Throws (isConflict) when the document changed since `etag` was read.
// No etag means create only: a failed read also gives no etag, and must not let a write replace what is there.
export async function saveJson(path, value, etag, io = blob) {
  const r = await io.put(path, JSON.stringify(value), {access: "private", addRandomSuffix: false, allowOverwrite: true,
    contentType: "application/json; charset=utf-8", ...(etag ? {ifMatch: etag} : {allowOverwrite: false})});
  return r?.etag ?? null;
}
