# strum

Local web app: paste a YouTube link (or pick a song from Spotify) and get a chord-over-lyrics sheet made from the audio. Everything runs on your machine; the only network calls are YouTube, LRCLIB (synced lyrics) and Spotify.

## Prerequisites

- Python 3.11 and [uv](https://docs.astral.sh/uv/)
- ffmpeg from Homebrew (`brew install ffmpeg`), on `PATH` when you run the server
- Several GB of disk: the first run downloads the separation, chord, beat and Whisper models (and an alignment model per language)

## Setup

```
uv venv --python 3.11 .venv
uv pip install --python .venv/bin/python -r requirements.lock
cp .env.example .env
```

`requirements.txt` lists the top-level packages; `requirements.lock` pins everything.

yt-dlp needs a JavaScript runtime to solve YouTube's challenges. Without one it prints "No supported JavaScript runtime could be found", falls back to deprecated clients, and some videos or formats may be missing. It uses deno by default: `brew install deno`. A pip-installed yt-dlp also needs its challenge-solver scripts, from the `yt-dlp-ejs` package; see https://github.com/yt-dlp/yt-dlp/wiki/EJS.

## Run

```
npm start
```

(the same as `PATH=/opt/homebrew/bin:$PATH .venv/bin/uvicorn app:app --host 127.0.0.1 --port 8000 --env-file .env`). Leave that Terminal window open while you use it; Ctrl-C stops it.

Open http://127.0.0.1:8000/ (use `127.0.0.1`, not `localhost`: Spotify only accepts the address you registered).

- **Songs** is the first page: every saved sheet, newest first, as a grid of covers or a list, with the song you played last on top. The sliders button switches between covers and a list, and picks one of five backgrounds; so does **Theme** under More on a song. The choice is remembered on that device. A song being made is listed above them. One that finished while you were elsewhere gets a dot until you open it.
- **Add a song** has a box for a YouTube link and your Spotify: Recently played, your Spotify **Playlists** (open one to make sheets from its songs; Spotify only shares the songs of playlists you made or collaborate on), Top tracks, Liked, and a search box for any song on Spotify (10 results at a time, Spotify's limit for apps like this). Songs you already made say **Open sheet**; the rest say **Make sheet**.
- One song is processed at a time; you can browse while it runs. **Cancel** on the progress page stops it and takes you back to your songs. It stops straight away while the audio is being separated; during chord detection or transcription it waits for that model to finish (a few seconds, up to a minute when transcribing).
- On a song: a panel shows the chord to play now with its diagram, and the next one. It stays in sight while the sheet scrolls, and so do the player and the capo. On a phone the panel is at the top and the player at the bottom; on a wide screen both are in a column on the left. The current line turns white and its chord sits on white. Above the sheet are transpose, **Easiest capo**, the chord diagrams and a suggested strum (tabs).
- **Star view** (the star on a song, or `V`): each sung word lights a star, joined to the one before. **Play** also shows the chord now, the next one and the line to sing (tap the chord for its diagram); **Watch** shows only the stars and words. Close it with the X, `Esc`, `V` or Back.
- **Playlists:** make them on the Playlists page or with **Add to playlist** on any song; reorder and remove songs on the playlist's page. Open a song from a playlist to get Previous / Next song, and when a song ends the next one starts. With `BLOB_READ_WRITE_TOKEN` set, playlists are shared between the Mac and the hosted copy (`playlists.json` in the Blob store); without it they live in `data/playlists.json`.
- **Edit chords** (on a song): tap a chord to change or remove it, tap a word to add one, **+** adds to an intro/solo row; Save keeps them. Type chords as you see them (with your capo/transpose); they are stored in the song's own key, and the .txt/.html are rewritten. Edits made on the website reach the Mac through the queue; if you edit the same song on the Mac before that, it fetches the website's version and asks you to reload first. An edit made on the Mac while it is offline goes up with the next sync.
- **Make again** (More, on a song) runs the song through the models again from the same video and replaces the sheet, including chord edits you saved. The old sheet stays until the new one is complete (a failed or cancelled re-make changes nothing), then moves to `data/trash/`.
- **Delete song** (More, on a song) takes the song out of Songs and every playlist and moves its folder to `data/trash/<youtube id>/`. To get it back, move that folder up into `data/` and reload. The trash keeps one copy per song and is never emptied for you; delete `data/trash/` when you want the space.
- **Tuner** (nav, or **Tune the guitar** under More on a song): standard tuning E A D G B e, shows the nearest string, how many cents flat or sharp, and turns green when in tune. The microphone is analysed in the browser only.
- **Practise a part:** the loop button (or `L`) loops the current line; shift-click another line to extend the loop, or drag across the bar to loop several lines. `Space` plays and pauses. Verse, Chorus and Bridge are named in the sheet: tap a name to go there, tap the arrows beside it to loop that whole part. `1×` in the player slows the song down to 50% at the same pitch: tap it to choose, or hold it and slide. Each song starts at full speed again.
- **How the parts are found:** `static/sections.js` compares the lines of the lyrics. The block that comes back most is the chorus, so it can be wrong. In **Edit chords**, tap a name to change or remove it, or tap a word and choose "Start a section here".
- **Easy chords** (beside the Chords and Strumming tabs): shows only the basic chord, so Cmaj7 and C/E are C and Am7 is Am. A Bm becomes Bm7 and an F becomes Fmaj7, which need no barre. Easiest capo then picks for these. Edit chords and the saved .txt/.html keep the real ones.
- **Your settings follow you:** capo, transpose, easy chords and section names are kept for each song in this browser, and shared with your other devices in one file, `settings.json`, in the same place as the playlists (without `BLOB_READ_WRITE_TOKEN`: `data/settings.json`). They are sent 3 seconds after the last change or when you leave the song; for each song the newest change wins.
- **Unsure chords:** the chord model says how sure it is of every chord (`surer.py`). An unsure chord is changed only when at least three other places with the same music agree on another one and the model hears that one here too. Other unsure chords get a **?** in Edit chords: **Next ?** goes to each and plays it; **Done** without a change says it is right.
- **Bars and strumming:** `beats.py` turns the beats the tracker heard into one steady count, also where it heard half or double speed. 6/8 is counted two to a bar. If the beat is too loose to find the bars, Strum says so and suggests no pattern.
- **Count-in** (in the speed menu, `static/count.js`): one bar of clicks before a loop, when you press play and each time it starts over. Kept on each device.
- The models' own answers stay on the Mac as `data/<id>/heard.npz` (about 2 MB a song, never uploaded), so a better rule can be tried without listening again.
- **Offline** (website only): **Keep songs on this device**, in the Look menu of the Songs page, saves the page and every song (`static/keep.js`), and `static/sw.js`, served as `/sw.js`, answers from those copies when there is no signal, or none within 3 seconds. You can open, play, loop, slow down, tune and change the capo; adding songs, playlists and chord edits need a signal and say so. Each time the app opens it asks once what changed (`/api/versions`) and fetches only that. On an iPhone, switch it on in the app on the home screen: Safari keeps its own copies. The saved songs stay on the device after the passcode changes; switching it off deletes them. A new file in `static/` must be added to `PAGE` in `keep.js` (a test checks).
- The screen stays awake while a song plays, and can lock again when it pauses or ends (needs https or `127.0.0.1`/`localhost`; from the iPhone home screen, iOS 18.4 or later).

## Tests

```
.venv/bin/pytest -q
npm install
node --test tests/*.mjs
node --test tests/e2e/*.e2e.mjs
```

(Plain `node --test tests/` fails on Node 26, so name the files.)

The last line runs the real page in a browser against `tests/e2e/serve_local.py` (the real server on made-up songs, with stand-ins for the models) and `tests/e2e/serve_hosted.mjs` (the hosted copy on an in-memory store). It needs Playwright, which is not a dependency: `npm install -g playwright && playwright install chromium`. Without it these tests are skipped. `PYTHON` names the Python to use if it is not `.venv/bin/python`.

## Spotify

1. Create an app at https://developer.spotify.com/dashboard.
2. Add the redirect URI exactly `http://127.0.0.1:8000/`, and enable the Web API. The page sends its own address as the redirect, so a hosted copy needs its address added here too.
3. Put the app's client ID in `.env` as `SPOTIFY_CLIENT_ID`.
4. Log in from the page. The account owner needs Premium for the app to work. If you logged in before playlists were added, log in once more so Strum can read them.

The Liked tab hides itself if Spotify refuses it. A picked song is matched to a YouTube video by artist, title and duration. The login stays in this browser: when the hour-long access token runs out, the page renews it on its own, so you log in again only if Spotify revokes it (or you clear site data). Logged in before this change? Log in once more.

## Hosted copy (Vercel)

The Vercel project `struum` serves the page and your saved songs so you can open them anywhere, even with the Mac off. Making new songs still happens on the Mac: the models are too big for Vercel and YouTube blocks its servers.

- Vercel gets only `static/`, `api/`, `vercel.json` and `package.json` (see `.vercelignore`). The Python pipeline, `data/` and `.env` never leave the Mac.
- Songs live in a **private** Vercel Blob store (`struum-songs`): `songs/<youtube id>/…` plus `library.json`. Audio streams through short-lived signed links, so seeking works.
- Everything with your songs is behind a passcode (`STRUM_PASSCODE`, kept in `.env` and in the project's environment variables). The browser remembers it for 30 days. To pick your own, run `scripts/set-passcode.sh` (asks for it, hidden), or write it after `STRUM_PASSCODE=` in `.env` and run `scripts/set-passcode.sh --from-env`. Either way it updates Vercel, redeploys and checks the live site. That logs every browser out.
- With `BLOB_READ_WRITE_TOKEN` in `.env`, the local server uploads each new song when it finishes. To upload by hand: `node --env-file=.env scripts/sync.mjs` (missing songs) or `… sync.mjs <youtube id>` (re-upload one).
- **Deleting and re-making** happen on the Mac only; the hosted page's More menu has neither. After a delete the local server rewrites `library.json`, so the hosted page stops listing the song (as does any later sync), and the shared playlists drop it. The song's files (`songs/<youtube id>/…`, audio included) **stay in the Blob store** and still count toward its 1 GB; remove them in the Vercel dashboard if you need the room. A song you bring back from `data/trash/` is listed again after `node --env-file=.env scripts/sync.mjs <youtube id>`. A re-made song is uploaded again over the old files.
- **Make sheet on the hosted page** queues the song for your Mac. While the local server runs (with `BLOB_READ_WRITE_TOKEN` in `.env`), it checks the queue every 3 minutes (at most 200 checks a day), makes the song, uploads it, and the page shows it when done. Until then it is listed at the top of Songs, and a song that failed stays there for a day with the reason. If only the upload failed, the song is on your Mac and goes up with the next one. Queued songs wait while the Mac is off. The hosted page has no link box; paste links on the Mac.
- **Free-plan Blob limits** (Hobby, per month): 1 GB storage, 10,000 reads, 2,000 uploads/listings, 10 GB transfer; going over blocks the store for 30 days. The queue check rate, the page's 30-second status checks (only while a song is pending) and the passcode lockout (5 wrong in a day locks logins for up to a day) are set to stay well inside them. Locked yourself out? Delete `auth/failures.json` in the Blob store on vercel.com, then redeploy (`npx vercel deploy --prod`) so no running copy still remembers the lockout.
- For Spotify on the hosted page, add its address (`https://<your-domain>/`) as a second redirect URI in the Spotify app.
- Pushing to `main` deploys to production. To deploy without pushing: `npx vercel deploy --prod` (the project is linked in `.vercel/`).

## On your phone

Open https://struum.vercel.app in Safari, tap Share, then **Add to Home Screen**. It opens full screen with a bottom tab bar (Songs, Playlists, Tuner, Add). The home-screen app keeps its own login, so enter the passcode (and log in to Spotify) once inside it. The icon is rendered from `scripts/icon.html` into `static/icons/`.

## What you get

Each song is saved in `data/<youtube id>/` as `sheet.json`, `sheet.txt`, `sheet.html` (plus the audio). Processing the same video again returns the saved sheet, unless you ask with **Make again**. Deleted and replaced songs are in `data/trash/`. `data/` is git-ignored and safe to delete.

- Capo and transpose change the page only; saved files stay in the original key.
- "Easiest capo" picks the fret 0-7 with the most open shapes. For C G Am F it suggests 5 (G D Em C).
- Lyric timing from LRCLIB gets one global offset correction to line up with the video. If LRCLIB has nothing, lyrics are transcribed with Whisper (prefix the run command with `FORCE_TRANSCRIBE=1` to skip LRCLIB). With LRCLIB lyrics, a line's first word is then moved back to where the voice starts, when there is a clear pause before it; lines that run straight on from the one before keep their time. Title and credit lines before the first lyric ("词：…", "Artist - Title") are dropped. If the lyrics contain Chinese characters (and no kana), they are aligned as Chinese whatever language the audio detection says.
- Chord fingerings in `static/guitar.json` come from [chords-db](https://github.com/tombatossals/chords-db) (MIT licence; licence text in `static/guitar.json.LICENSE`).
- Font: Figtree, self-hosted in `static/fonts/` (SIL Open Font License, text alongside). Thumbnails for saved songs load from YouTube (`i.ytimg.com`); Spotify album art loads from Spotify.
- A pasted link's YouTube title is shown tidied ("The Beatles - Let It Be (Official Video)" shows as "Let It Be" by "The Beatles"); saved files keep the original title.

## Known limits

- Chord accuracy drops on unusual chords (7ths, slash chords, key changes); treat the sheet as a draft.
- Transcription runs on CPU: expect 1-2 minutes for a 4-minute song, more on the first run.
- Cantonese (and any language without an alignment model) has estimated word timing, not aligned.
- Chinese alignment in `.txt` depends on a font that draws each character two columns wide.
- Transcribed lyrics (no LRCLIB) can come out as very long lines, which make wide `.txt` rows.
- Videos over 15 minutes are refused.

## Results (end-to-end run, local CPU, Apple Silicon)

| Song | Path | Time | lyrics_source | Language | Tempo |
|---|---|---|---|---|---|
| Let It Be (youtu.be/CGj85pVzRJs) | pasted link | 52 s | lrclib | en | 69.8 BPM, 4/4 |
| Same, `FORCE_TRANSCRIBE=1` | pasted link | 106 s | transcribed | en | 69.8 BPM, 4/4 |
| 周杰倫 晴天 | artist/title request (what a Spotify pick sends) | 66 s | lrclib | zh | 68.2 BPM, 4/4 |

Observed:

- Let It Be (LRCLIB): verse is `C G Am F` with C on "When", G on "times", Am on "Mother", F on "comes". Good. The title comes out as "The Beatles - The Beatles - Let It Be (Official Music Video) [Remastered 2015]" with an empty artist, because the video has no music metadata. A rerun from an empty cache kept this verse; three chords elsewhere moved by one word (demucs applies a random time shift, so runs differ slightly).
- Let It Be (transcribed): lyrics are recognisable, and the same progression is found, but Whisper returned long segments, so each chord row sits over one very wide merged line (up to ~200 columns in the `.txt`) and chords land less precisely on words than with LRCLIB.
- 晴天: the server matched the video "晴天 周杰伦 (歌词版)" (GM Lyric, id 3-DteAHyRnI, 270 s). Chords are Em, C, G, Cmaj7, a plausible progression. LRCLIB's title and credit lines ("周杰伦 - 晴天", "词：周杰伦", "曲：周杰伦") are dropped, so the 13 intro chords sit on two chord-only rows before "故事的小黄花". The solfege lines keep whole syllables ("Re So So Si Do Si La"). In `sheet.html`, as on the page, consecutive Chinese characters get no word gap. Timing came from WhisperX alignment, not interpolation: all 50 lyric lines with three or more words have unevenly spaced word starts, and no "alignment failed" warning was logged.
- The torchcodec warning at startup is harmless.
- Checked in a browser: lines advance in time with the audio, the page scrolls with them, and the saved `.html` and `.txt` open.
- Spotify logged-in path verified by the owner's login: Recently played and Top tracks load; picking "Look After You" (The Fray) and "Sailor Song" (Gigi Perez) made full sheets.
