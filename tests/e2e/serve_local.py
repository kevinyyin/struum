"""The real local server (app.py) on made-up songs, with the models and YouTube replaced by quick fakes.
    python tests/e2e/serve_local.py <port> <empty folder>
Songs are laid out by the real sheet.py; the audio is a synthesised tone. Nothing touches data/ or the network."""
import json, os, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
port, folder = int(sys.argv[1]), Path(sys.argv[2]).resolve()
DATA = folder / "data"
DATA.mkdir(parents=True, exist_ok=True)
for name in ("BLOB_READ_WRITE_TOKEN", "FORCE_TRANSCRIBE"):  # never the owner's own store
    os.environ.pop(name, None)
os.environ["STRUM_PLAYLISTS_FILE"] = str(DATA / "playlists.json")
os.environ["STRUM_SETTINGS_FILE"] = str(DATA / "settings.json")
os.environ.setdefault("SPOTIFY_CLIENT_ID", "test-client")

import pipeline, sheet  # noqa: E402
pipeline.DATA = DATA


def line(start, gap, text, split=" "):
    words = text.split(split) if split else list(text)
    ws = [{"text": w, "start": start + i * gap, "end": start + (i + 1) * gap} for i, w in enumerate(words)]
    return {"start": start, "end": ws[-1]["end"], "words": ws}


ENGLISH = [line(8, .4, "seven paper lanterns over the quiet harbour"), line(12, .4, "and nobody remembers who lit them"),
           line(16, .3, "we counted every window on the hill until the rain came down"), line(30, .5, "hold on"),
           line(33, .4, "morning is a slow train with the lights still on")]
CHINESE = [line(4, .4, "桥下的船慢慢走", None), line(8, .4, "我在窗边数灯火", None), line(12, .4, "风把信吹到海上去", None)]


def every(gap, names, end):
    return [{"time": float(i * gap), "name": names[i % len(names)]} for i in range(int(end / gap))]


def song(vid, title, artist, lines, chords, duration, made, **more):
    return {"video_id": vid, "url": pipeline.WATCH + vid, "title": title, "artist": artist, "duration": float(duration),
            "art": "", "made": made, "language": "en", "lyrics_source": "lrclib", "bpm": 96.0, "beats_per_bar": 4,
            "beats": [round(i * .625, 3) for i in range(int(duration / .625))], "bars": list(range(0, int(duration / .625), 4)),
            "strum": sheet.suggest_strum(96, 4), "rows": sheet.build_rows(lines, chords, duration)} | more


SONGS = [
    song("lanterns001", "Paper Lanterns", "The Harbour Lights", ENGLISH, every(2, ["C", "G", "Am", "F"], 44), 44, 500),
    song("chinese0001", "灯火", "海边乐队", CHINESE, every(2, ["Em", "C", "G", "Cmaj7"], 20), 20, 400, language="zh"),
    song("flatkey0001", "Flat Key Blues", "Bess Ebb", ENGLISH[:2], every(1.5, ["Bbmaj7", "Eb", "F7", "Gm", "C#m7b5/G#"], 18), 18, 300),
    song("nolyrics001", "Quiet Etude", "Nobody", [], every(1, ["Dm", "G/B", "C", "E7sus4"], 12), 12, 200, lyrics_source="none"),
    song("hostile0001", '<img src=x onerror="window.pwned=1"> & "quotes", a very long title that goes on and on and on',
         "<b>Bold</b> Artist With A Long Name", ENGLISH[:1], every(3, ["A", "D", "E"], 14), 14, 100),
]


def tone(path, seconds):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency=220:duration={seconds}",
                    "-ac", "1", "-b:a", "32k", str(path)], check=True)


for doc in SONGS:
    d = DATA / doc["video_id"]
    if not d.exists():
        d.mkdir()
        (d / "sheet.json").write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
        (d / "sheet.txt").write_text(sheet.render_txt(doc), encoding="utf-8")
        (d / "sheet.html").write_text(sheet.render_html(doc), encoding="utf-8")
        tone(d / "audio.mp3", doc["duration"])

# ---- the pipeline's slow or online parts. "failvideo01" cannot be downloaded; "slowvideo01" runs until it is cancelled.
STEP = float(os.environ.get("E2E_STEP", ".3"))


def download(vid, dest):
    time.sleep(STEP)
    if vid == "failvideo01":
        raise pipeline.PipelineError("That video could not be downloaded.")
    if vid == "slowvideo01":
        (dest / "slow").touch()
    tone(dest / "audio.mp3", 20)
    return dest / "audio.mp3"


def separate(audio, dest, alive=lambda: None):
    (dest / "htdemucs").mkdir()
    until = time.time() + (120 if (dest / "slow").exists() else STEP)
    while time.time() < until:
        alive()
        time.sleep(.05)
    return dest / "vocals.wav", dest / "no_vocals.wav"


def chords(f):
    time.sleep(STEP)
    return [{"start_time": t, "chord": c} for t, c in ((0, "G:maj"), (4, "D:maj"), (8, "E:min"), (12, "C:maj"))], [], 10.0


pipeline.video_info = lambda vid: {"duration": 20, "title": "The Fakes - New Song (Official Video)", "artist": None, "track": None}
pipeline.search_videos = lambda q: [{"id": "spotifypick", "duration": 20, "title": q}]
pipeline.download, pipeline.separate, pipeline.detect_chords = download, separate, chords
pipeline.detect_beats = lambda f: ([i * .5 for i in range(40)], [i * 2.0 for i in range(10)])
pipeline.fetch_lyrics = lambda artist, title, duration: None
pipeline.word_times = lambda vocals, lrc: ([line(2, .4, "a brand new song was made just now"), line(8, .4, "and here it is")], "en")

import surer  # noqa: E402
import numpy as np  # noqa: E402
surer.trust = lambda probs: np.eye(25)[np.repeat([7, 2, 16, 0, 0], 40)]  # sure of G, D, Em and C

import uvicorn  # noqa: E402
import app  # noqa: E402

uvicorn.run(app.app, host="127.0.0.1", port=port, log_level="warning")
