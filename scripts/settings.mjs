// The Mac's access to the shared song settings, for app.py's /api/settings.
//   node scripts/settings.mjs get   prints {"songs": {...}}
//   node scripts/settings.mjs put   reads the changed songs as JSON on stdin; prints {"songs": all of them}
//                                   exit 3: others kept changing them, exit 2: not valid
// With BLOB_READ_WRITE_TOKEN they live in the Blob store (shared with the website); without, in data/settings.json.
import {readSettings, saveSettings} from "../api/_settings.js";
import {stdinJson, storeFor} from "./_file.mjs";

const io = storeFor("settings.json", "STRUM_SETTINGS_FILE");

const [cmd] = process.argv.slice(2);
if (cmd === "get") {
  console.log(JSON.stringify(await readSettings(io)));
} else if (cmd === "put") {
  const r = await saveSettings(await stdinJson(), io);
  if (r.invalid) process.exit(2);
  if (r.conflict) process.exit(3);
  console.log(JSON.stringify(r));
} else {
  console.error("usage: settings.mjs get | put");
  process.exit(2);
}
