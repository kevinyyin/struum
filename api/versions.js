import {list} from "@vercel/blob";
import {authed} from "./_auth.js";

// {id: {"sheet.json": etag, "audio.mp3": etag, …}}: what the store has now, so a device that keeps the songs fetches only
// what changed. One listing (free plan: 2,000 a month) instead of a read for every sheet.
export async function GET(request) {
  if (!authed(request)) return Response.json({error: "Passcode needed."}, {status: 401});
  const songs = {};
  try {
    let cursor;
    do {
      const r = await list({prefix: "songs/", cursor});
      for (const b of r.blobs) {
        const [, id, file] = b.pathname.split("/");
        (songs[id] ??= {})[file] = b.etag;
      }
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
  } catch {
    return Response.json({error: "Could not list your songs."}, {status: 503});
  }
  return Response.json(songs, {headers: {"cache-control": "no-store"}});
}
