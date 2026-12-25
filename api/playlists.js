import {authed} from "./_auth.js";
import {readPlaylists, writePlaylists} from "./_playlists.js";

export async function GET(request) {
  if (!authed(request)) return Response.json({error: "Passcode needed."}, {status: 401});
  try {
    return Response.json(await readPlaylists(), {headers: {"cache-control": "no-store"}});
  } catch {
    return Response.json({error: "Could not load your playlists."}, {status: 503});
  }
}

export async function PUT(request) {
  if (!authed(request)) return Response.json({error: "Passcode needed."}, {status: 401});
  let b = {};
  try { b = (await request.json()) ?? {}; } catch { /* checked below */ }
  let r;
  try {
    r = await writePlaylists(b.playlists, b.etag);
  } catch {
    return Response.json({error: "Could not save your playlists. Try again."}, {status: 503});
  }
  if (r.invalid) return Response.json({error: "Those playlists don't look right."}, {status: 400});
  if (r.conflict) return Response.json({error: "Your playlists changed somewhere else."}, {status: 409});
  return Response.json({etag: r.etag});
}
