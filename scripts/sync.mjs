// Upload finished songs from data/ to the Vercel Blob store, then the library index the hosted page reads.
// Usage: node scripts/sync.mjs            upload every song not yet in the store
//        node scripts/sync.mjs <id> ...   also re-upload these songs
//        node scripts/sync.mjs --sheet <id> ...   after a chord edit on the Mac: only the three sheet files
//        node scripts/sync.mjs --text <id> ...    after a chord edit on the website, whose sheet.json is the newest
//                                                 one: only the .txt and .html made from it
// Songs missing from the store are always uploaded, and so are sheets edited here after their last upload, so a sync
// that failed earlier heals on the next one.
// Needs BLOB_READ_WRITE_TOKEN (the private store's read-write token) in the environment. STRUM_DATA: a folder to
// read instead of data/ (tests).
import {readdir, readFile, stat} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {list, put} from "@vercel/blob";
import {FILES, blobPath} from "../api/_auth.js";

const DATA = process.env.STRUM_DATA ? pathToFileURL(`${process.env.STRUM_DATA}/`) : new URL("../data/", import.meta.url);
const upload = (path, body, contentType) => put(path, body, {access: "private", addRandomSuffix: false, allowOverwrite: true, contentType});

// Same rules as app.py's /api/library: finished songs only, newest first. Deleted songs (data/trash/<id>/) are
// one level down, so they drop out of library.json; their files stay in the store (see README "Hosted copy").
async function localSongs() {
  const songs = [];
  for (const dir of await readdir(DATA).catch(() => [])) {
    const f = new URL(`${dir}/sheet.json`, DATA);
    try {
      const s = JSON.parse(await readFile(f, "utf8"));
      if (s.video_id !== dir) continue; // a job's temp folder
      songs.push({video_id: s.video_id, title: s.title ?? null, artist: s.artist ?? null, duration: s.duration ?? null, art: s.art ?? null,
        made: s.made ?? (await stat(f)).mtimeMs / 1000, // when it was made (older sheets: file time)
        edited: s.edited ?? 0});
    } catch { /* not a song folder */ }
  }
  return songs.sort((a, b) => b.made - a.made);
}

async function remotePaths() { // path -> when it was uploaded
  const have = new Map();
  let cursor;
  do {
    const r = await list({prefix: "songs/", cursor});
    r.blobs.forEach((b) => have.set(b.pathname, new Date(b.uploadedAt).getTime()));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return have;
}

// After a chord edit: no audio, no library index.
async function uploadSheets(ids, files) {
  for (const id of ids) {
    for (const file of files) {
      const body = await readFile(new URL(`${id}/${file}`, DATA));
      await upload(blobPath(id, file), body, FILES[file]);
    }
    console.log(`sync: sheet files for ${id}`);
  }
}

async function main(ids) {
  const songs = await localSongs();
  const have = await remotePaths();
  for (const s of songs) {
    const sheetAt = have.get(blobPath(s.video_id, "sheet.json"));
    for (const file of Object.keys(FILES)) {
      const path = blobPath(s.video_id, file);
      if (have.has(path) && !ids.includes(s.video_id) && !(file.startsWith("sheet.") && s.edited * 1000 > sheetAt + 2000)) continue; // 2 s: the two clocks
      const body = await readFile(new URL(`${s.video_id}/${file}`, DATA)).catch(() => null);
      if (!body) { console.warn(`sync: ${path} missing locally, skipped`); continue; }
      await upload(path, body, FILES[file]);
      console.log(`sync: uploaded ${path}`);
    }
  }
  // Listed again: the uploads take a while, and a song deleted meanwhile must not come back.
  const now = (await localSongs()).map(({edited, ...s}) => s);
  await upload("library.json", JSON.stringify(now), "application/json; charset=utf-8");
  console.log(`sync: library.json (${now.length} songs)`);
}

const args = process.argv.slice(2);
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("sync: BLOB_READ_WRITE_TOKEN is not set; nothing uploaded.");
  process.exit(1);
}
if (args[0] === "--sheet") await uploadSheets(args.slice(1), ["sheet.json", "sheet.txt", "sheet.html"]);
else if (args[0] === "--text") await uploadSheets(args.slice(1), ["sheet.txt", "sheet.html"]);
else await main(args);
