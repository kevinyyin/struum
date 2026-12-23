import html
import unicodedata
from collections import Counter
from statistics import median

QUALITY = {
    "maj": "", "min": "m", "7": "7", "maj7": "maj7", "min7": "m7", "dim": "dim",
    "dim7": "dim7", "hdim7": "m7b5", "aug": "aug", "sus2": "sus2", "sus4": "sus4",
    "maj6": "6", "min6": "m6", "9": "9", "maj9": "maj9", "min9": "m9",
    "minmaj7": "mMaj7", "sus4(b7)": "7sus4",
}
DEGREE = {"2": 2, "b3": 3, "3": 4, "4": 5, "b5": 6, "5": 7, "6": 9, "b7": 10, "7": 11}
SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]


def guitar_name(label: str) -> str | None:
    if ":" not in label:
        return None
    root, rest = label.split(":", 1)
    quality, _, bass = rest.partition("/")
    name = root + QUALITY.get(quality, quality)
    if bass in DEGREE and (root in SHARPS or root in FLATS):
        scale = FLATS if "b" in root or root == "F" else SHARPS
        semis = (SHARPS if root in SHARPS else FLATS).index(root)
        name += "/" + scale[(semis + DEGREE[bass]) % 12]
    return name


def _gap(beats: list[float]) -> float:
    return median(b - a for a, b in zip(beats, beats[1:]))


def clean_chords(segments: list[dict], beats: list[float]) -> list[dict]:
    changes = [(s["start_time"], guitar_name(s["chord"])) for s in segments]
    changes = [(t, n) for t, n in changes if n]
    if len(beats) > 1:
        # Compare beat indices, not seconds: float jitter would drop exact two-beat chords.
        # Seconds still save a chord that spans a beat the tracker missed.
        idx = [min(range(len(beats)), key=lambda i: abs(beats[i] - t)) for t, _ in changes]
        nxt = list(zip(idx[1:], [t for t, _ in changes[1:]])) + [(float("inf"), float("inf"))]
        long = 1.5 * _gap(beats)
        changes = [(beats[i], n) for i, (t, n), (j, u) in zip(idx, changes, nxt)
                   if j - i >= 2 or u - t >= long]
    out = []
    for t, n in changes:
        if not out or out[-1]["name"] != n:
            out.append({"time": t, "name": n})
    return out


def tempo(beats: list[float], downbeats: list[float]) -> tuple[float, int]:
    if len(beats) < 2:
        return 0.0, 4
    counts = Counter(
        sum(a <= b < c for b in beats) for a, c in zip(downbeats, downbeats[1:]))
    per_bar = counts.most_common(1)[0][0] if counts else 4
    return round(60 / _gap(beats), 1), 4 if per_bar == 2 else per_bar  # beat-this marks half-bars in slow 4/4


def suggest_strum(bpm: float, beats_per_bar: int) -> str:
    if beats_per_bar == 3:
        return "D  D U  D U"
    if beats_per_bar != 4:
        return "D on every beat"
    if bpm < 90:
        return "D  D U  U D U"
    if bpm <= 140:
        return "D  D U  U D U (eighths)"
    return "D  D  D U"


LEAD_IN = 0.5  # seconds before a line's first word that still count as that line


def build_rows(lines: list[dict], changes: list[dict], duration: float) -> list[dict]:
    lines = sorted((l for l in lines if l["words"]), key=lambda l: l["start"])
    rows, free = [], []

    def flush(end):
        for i in range(0, len(free), 8):
            chunk = free[i:i + 8]
            nxt = free[i + 8]["time"] if i + 8 < len(free) else end
            rows.append({"type": "instrumental", "start": chunk[0]["time"], "end": nxt,
                         "chords": chunk})
        free.clear()

    def owner(c):
        return next((l for l in lines if l["start"] - LEAD_IN <= c["time"] <= l["end"]), None)

    loose = [c for c in changes if owner(c) is None]  # each is consumed by exactly one gap
    for line in lines:
        free.extend(c for c in loose if c["time"] < line["start"])
        loose = [c for c in loose if c["time"] >= line["start"]]
        flush(line["start"])
        words = [{"text": w["text"], "start": w["start"], "chords": []} for w in line["words"]]
        for c in (c for c in changes if owner(c) is line):
            nearest = min(words, key=lambda w: abs(w["start"] - c["time"]))
            nearest["chords"].append({"name": c["name"], "time": c["time"]})
        sounding = [c for c in changes if c["time"] <= line["start"]]
        if sounding and not words[0]["chords"]:
            words[0]["chords"].append({"name": sounding[-1]["name"], "time": line["start"]})
        rows.append({"type": "lyrics", "start": line["start"], "end": line["end"],
                     "words": words})
    free.extend(loose)
    flush(duration)
    return drop_echoes(rows)


def drop_echoes(rows: list[dict]) -> list[dict]:
    """Drop a chord-only row holding one chord that the next line starts on anyway: it would show the chord twice."""
    def echo(row, nxt):
        if row["type"] != "instrumental" or len(row["chords"]) != 1 or not nxt or nxt["type"] != "lyrics":
            return False
        first = nxt["words"][0]["chords"]
        return bool(first) and first[0]["name"] == row["chords"][0]["name"]
    return [r for r, nxt in zip(rows, rows[1:] + [None]) if not echo(r, nxt)]


def _width(text: str) -> int:
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text)


def _wide(ch: str) -> bool:
    return _width(ch) == 2


def _header(sheet: dict) -> list[str]:
    return [sheet["title"], sheet["artist"], sheet["url"],
            f"{sheet['bpm']} BPM, {sheet['beats_per_bar']} beats per bar, strum: {sheet['strum']}"]


def render_txt(sheet: dict) -> str:
    out = _header(sheet) + [""]
    for row in sheet["rows"]:
        if row["type"] == "instrumental":
            out.append("| " + " | ".join(c["name"] for c in row["chords"]) + " |")
            continue
        chord_line = lyric = ""
        chord_end = 0
        for w in row["words"]:
            if lyric and not (_wide(lyric[-1]) and _wide(w["text"][:1])):
                lyric += " "
            pos = _width(lyric)
            for i, c in enumerate(w["chords"]):
                pos = max(pos, chord_end)
                if i == 0:
                    lyric += " " * (pos - _width(lyric))  # push the word right of the previous chord
                chord_line = chord_line.ljust(pos) + c["name"]
                chord_end = pos = len(chord_line) + 1
            lyric += w["text"]
        out += [chord_line, lyric]
    return "\n".join(out)


STYLE = """body{font:500 18px/1.35 Figtree,system-ui,sans-serif;color:#17202b;max-width:50em;margin:2em auto;padding:0 1em}
h1{font-size:2.2em;font-weight:850;letter-spacing:-.03em;line-height:1.05;margin:0}h2{font-size:1.1em;font-weight:600;margin:.3em 0 1em}
a{color:inherit}p{color:#5b6470;font-size:.85em}
.row{margin:.9em 0;break-inside:avoid}.w{display:inline-block;vertical-align:bottom;margin-right:.28em}
.chord{display:inline-block;margin-right:.9em;font-weight:800;font-size:.85em}
.cs{display:block;white-space:nowrap}.cs .chord{margin-right:.4em}
.w.join{margin-right:0}.strum{white-space:pre-wrap}"""


def render_html(sheet: dict) -> str:
    e = html.escape
    chord = lambda c: f'<span class="chord">{e(c["name"])}</span>'
    body = []
    for row in sheet["rows"]:
        if row["type"] == "instrumental":
            inner = "".join(chord(c) for c in row["chords"])
        else:
            ws = row["words"]
            inner = "".join(
                # no word gap between two wide characters, as on the page and in the .txt
                f'<span class="w{" join" if n and _wide(w["text"][-1:]) and _wide(n["text"][:1]) else ""}">'
                + (f'<span class="cs">{"".join(chord(c) for c in w["chords"])}</span>' if w["chords"] else "") + e(w["text"]) + "</span>"
                for w, n in zip(ws, ws[1:] + [None]))
        body.append(f'<div class="row">{inner}</div>')
    return (f'<!DOCTYPE html><html lang="{e(sheet["language"])}"><head><meta charset="utf-8">'
            f'<title>{e(sheet["title"])}</title><style>{STYLE}</style></head><body><h1>{e(sheet["title"])}</h1>'
            f'<h2>{e(sheet["artist"])}</h2><p><a href="{e(sheet["url"])}">{e(sheet["url"])}</a></p>'
            f'<p class="strum">{e(_header(sheet)[3])}</p>{"".join(body)}</body></html>')
