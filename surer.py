"""How sure the chord model is of each chord, and what the other times the same music comes round say about the unsure ones."""
import importlib.resources
import re
from collections import Counter

import numpy as np

import sheet

NONE = 24         # the basic chords: 0-11 major, 12-23 minor, 24 no chord
RATE = 5          # steps a second when looking for the same music
SURE = 0.6        # the model gives a chord it is right about nearly all of its trust; under this it hesitates
AROUND = 5        # seconds before and after a chord that must sound the same
ALIKE = 0.85      # on 32 songs: with these two, repeats picked the chord the model was sure of 98.8% of the time
REPEATS, AGREE = 3, 2 / 3  # so many other times, and this share of them on the same other chord
HEARD = 0.25      # and the model must hear that chord here too: a real difference between verses has almost none of it


def basic(name: str | None) -> int:
    m = re.match(r"([A-G][#b]?)(m(?!aj))?", name or "")
    if not m:
        return NONE
    return (sheet.SHARPS if m[1] in sheet.SHARPS else sheet.FLATS).index(m[1]) + 12 * bool(m[2])


def trust(probs: list) -> np.ndarray:
    """The model's answers boiled down: for every frame, how much it believes each basic chord."""
    from lv_chordia.extractors.xhmm_ismir import XHMMDecoder
    with importlib.resources.path("lv_chordia.data", "submission_chord_list.txt") as f:
        names, logs = XHMMDecoder(template_file=str(f)).get_chord_tag_obs([np.maximum(p.astype("float64"), 1e-9) for p in probs])
    p = np.exp(logs - logs.max(axis=1, keepdims=True))
    p /= p.sum(axis=1, keepdims=True)
    out = np.zeros((len(p), 25))
    for i, n in enumerate(names):
        out[:, basic(sheet.guitar_name(n))] += p[:, i]
    return out


def check(changes: list[dict], believed: np.ndarray, fps: float, duration: float) -> tuple[list[dict], list[dict]]:
    """The chords (name, time; in time order), each marked unsure where the model hesitated and the repeats don't settle it;
    and the ones whose name was changed: {time, end, was, now}. A chord is changed only for all three reasons above."""
    n = int(len(believed) / fps * RATE)
    if n < 2 or not changes:
        return changes, []
    edges = [int(i * fps / RATE) for i in range(n + 1)]
    heard = np.stack([believed[a:max(b, a + 1)].mean(axis=0) for a, b in zip(edges, edges[1:])])
    unit = heard / (np.linalg.norm(heard, axis=1, keepdims=True) + 1e-9)
    spans = []  # the same basic chord written twice (once more at the start of a line) is one chord
    for i, c in enumerate(changes):
        k = basic(c["name"])
        if spans and spans[-1]["k"] == k:
            spans[-1]["at"].append(i)
        else:
            spans.append({"k": k, "at": [i], "time": c["time"]})
    for s, nxt in zip(spans, spans[1:] + [None]):
        s["end"] = nxt["time"] if nxt else duration
        s["i"] = min(int(round(s["time"] * RATE)), n - 1)
        s["j"] = min(max(int(round(s["end"] * RATE)), s["i"] + 1), n)
        s["sure"] = heard[s["i"]:s["j"], s["k"]].mean()
    played = np.full(n, NONE)
    for s in spans:
        played[s["i"]:s["j"]] = s["k"]

    def others(s):
        """What is played each other time the music around this chord comes round, where the model is sure of it."""
        i, j, w = s["i"], s["j"], AROUND * RATE
        around = np.array([x for x in range(max(0, i - w), min(n, j + w)) if not i <= x < j])
        if len(around) < w:
            return []
        first, last = min(around[0], i), max(around[-1], j - 1)
        alike = np.full(n, -1.0)
        for shift in range(-first, n - last):
            if abs(shift) >= j - i:
                alike[i + shift] = (unit[around] * unit[around + shift]).sum(axis=1).mean()
        out = []
        while alike.max() >= ALIKE:
            p = int(alike.argmax())
            k = Counter(played[p:p + j - i].tolist()).most_common(1)[0][0]
            if heard[p:p + j - i, k].mean() >= SURE:
                out.append(k)
            alike[max(0, p - (j - i)):p + (j - i)] = -1
        return out

    out, fixed = [dict(c) for c in changes], []
    for s in spans:
        if s["sure"] >= SURE:
            continue
        votes = others(s)
        k, count = Counter(votes).most_common(1)[0] if votes else (NONE, 0)
        settled = count >= REPEATS and count / len(votes) >= AGREE and k != NONE
        if settled and k == s["k"]:
            continue  # the same every time: fine as it is
        if settled and heard[s["i"]:s["j"], k].mean() >= HEARD:
            # written the way this song mostly writes it: C or Cmaj7, F# or Gb
            name = Counter(c["name"] for c in changes if basic(c["name"]) == k).most_common(1)[0][0]
            fixed.append({"time": s["time"], "end": s["end"], "was": out[s["at"][0]]["name"], "now": name})
            for i in s["at"]:
                out[i]["name"] = name
            continue
        for i in s["at"]:
            out[i]["unsure"] = True
    return out, fixed
