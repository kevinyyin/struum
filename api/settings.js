import {authed} from "./_auth.js";
import {readSettings, saveSettings} from "./_settings.js";

export async function GET(request) {
  if (!authed(request)) return Response.json({error: "Passcode needed."}, {status: 401});
  try {
    return Response.json(await readSettings(), {headers: {"cache-control": "no-store"}});
  } catch {
    return Response.json({error: "Could not load your settings."}, {status: 503});
  }
}

export async function PUT(request) {
  if (!authed(request)) return Response.json({error: "Passcode needed."}, {status: 401});
  let b = {};
  try { b = (await request.json()) ?? {}; } catch { /* checked below */ }
  let r;
  try {
    r = await saveSettings(b.songs);
  } catch {
    return Response.json({error: "Could not save your settings. Try again."}, {status: 503});
  }
  if (r.invalid) return Response.json({error: "Those settings don't look right."}, {status: 400});
  if (r.conflict) return Response.json({error: "Your settings changed somewhere else."}, {status: 409});
  return Response.json(r);
}
