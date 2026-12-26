// How each song is played: one JSON document shared by the website and the Mac (api/settings.js, scripts/settings.mjs).
// Shape: {video_id: {capo, transpose, easy, parts, at}}. parts: [{name, time}] once the sections were named by hand, else null.
// at: when it was last changed, in ms. Devices send only what they changed, and for each song the newest change wins.
import {VID} from "./_auth.js";
import {blob, isConflict, readJson, saveJson} from "./_blobjson.js";

export const SETTINGS = "settings.json";
const within = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;

function cleanParts(x) {
  if (!Array.isArray(x) || x.length > 100) return null;
  const parts = x.map((p) => ({name: typeof p?.name === "string" ? p.name.trim().slice(0, 24) : "", time: p?.time}));
  return parts.every((p) => p.name && Number.isFinite(p.time) && p.time >= 0) ? parts : null;
}

// Only the entries that are valid, so one bad entry never holds up or loses the others. null when it is no document at all.
export function cleanSettings(x) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  return Object.fromEntries(Object.entries(x).flatMap(([id, s]) => {
    if (!VID.test(id) || !within(s?.capo, 0, 7) || !within(s.transpose, -6, 6) || !within(s.at, 1, Number.MAX_SAFE_INTEGER)) return [];
    return [[id, {capo: s.capo, transpose: s.transpose, easy: s.easy === true, parts: cleanParts(s.parts), at: s.at}]];
  }));
}

// Throws when the store cannot be read.
export async function readSettings(io = blob) {
  return {songs: cleanSettings((await readJson(SETTINGS, io)).value) ?? {}};
}

// {songs: all of them, after the change}, {invalid: true}, or {conflict: true} when others kept writing in between.
export async function saveSettings(changes, io = blob, now = Date.now()) {
  const sent = cleanSettings(changes);
  if (!sent) return {invalid: true};
  for (let attempt = 0; attempt < 4; attempt++) {
    const {value, etag} = await readJson(SETTINGS, io);
    const songs = cleanSettings(value) ?? {};
    let news = false;
    for (const [id, s] of Object.entries(sent)) {
      const at = Math.min(s.at, now); // a device whose clock is ahead must not win for ever
      if (at > (songs[id]?.at ?? 0)) { songs[id] = {...s, at}; news = true; }
    }
    if (!news) return {songs};
    try {
      await saveJson(SETTINGS, songs, etag, io);
      return {songs};
    } catch (e) {
      if (!isConflict(e)) throw e; // else: written by another device meanwhile, so on top of that
    }
  }
  return {conflict: true};
}
