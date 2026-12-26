// The Mac's access to the shared playlists, for app.py's /api/playlists.
//   node scripts/playlists.mjs get          prints {"playlists": [...], "etag": ...}
//   node scripts/playlists.mjs put <etag|-> reads the playlists JSON on stdin; prints {"etag": ...}
//                                           exit 3: changed elsewhere, exit 2: not a valid list
// With BLOB_READ_WRITE_TOKEN they live in the Blob store (shared with the website); without, in data/playlists.json.
import {readPlaylists, writePlaylists} from "../api/_playlists.js";
import {stdinJson, storeFor} from "./_file.mjs";

const io = storeFor("playlists.json", "STRUM_PLAYLISTS_FILE");

const [cmd, etag] = process.argv.slice(2);
if (cmd === "get") {
  console.log(JSON.stringify(await readPlaylists(io)));
} else if (cmd === "put") {
  const r = await writePlaylists(await stdinJson(), etag === "-" ? null : etag, io);
  if (r.invalid) process.exit(2);
  if (r.conflict) process.exit(3);
  console.log(JSON.stringify({etag: r.etag}));
} else {
  console.error("usage: playlists.mjs get | put <etag|->");
  process.exit(2);
}
