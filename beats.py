"""A steady count from what the beat tracker heard. It hears beats well but switches between half, normal and double
speed inside a song, misses some, and puts bar lines in the middle of bars."""
from bisect import bisect_left
from collections import Counter
from statistics import median

NEAR = 0.18   # a beat this share of a gap away from where it should be still counts as that beat
LOST = 8      # beats in a row that were not where they should be: start again from the next one heard
TEMPO_OK = 0.7  # share of the counted beats that were really heard
BARS_OK = 0.7   # share of the heard bar lines that fall on a bar line (or, in 4, halfway)


def main_gap(beats: list[float]) -> float:
    """The gap that fills most of the song's time: a stretch at double speed has more beats, not more time."""
    gaps = sorted(b - a for a, b in zip(beats, beats[1:]) if b > a)
    half, total = sum(gaps) / 2, 0.0
    for g in gaps:
        total += g
        if total >= half:
            return median(x for x in gaps if abs(x / g - 1) < 0.15)
    return 0.0


def steady(beats: list[float], gap: float) -> tuple[list[float], float]:
    """Beats one gap apart all through the song, on the heard ones wherever there is one; and the share that was heard."""
    def nearest(t):
        i = bisect_left(beats, t)
        return min(beats[max(0, i - 1):i + 1], key=lambda b: abs(b - t))

    # Start where the tracker was steady first, so a loose intro doesn't set the count.
    start = next((i for i in range(len(beats) - 4) if all(abs((beats[i + k + 1] - beats[i + k]) / gap - 1) < NEAR for k in range(4))), 0)
    out, heard = [beats[start]], 1

    def walk(step, end):
        nonlocal heard
        t, g, missed = beats[start], gap, []
        found = []
        while (end - t) * step > gap * (1 - NEAR):
            want = t + step * g
            b = nearest(want)
            if abs(b - want) <= NEAR * gap:
                g += 0.2 * (min(max((b - t) * step, gap * 0.88), gap * 1.12) - g)  # follow a song that speeds up or slows down
                t, missed = b, []
                heard += 1
            else:
                t = want
                missed.append(t)
            found.append(t)
            if len(missed) == LOST:  # the count slipped: take it up from the first of them that nobody heard
                back = found[-LOST - 1] if len(found) > LOST else beats[start]
                later = [b for b in beats if (b - back) * step > gap * 0.5]
                if not later:
                    break
                b = min(later, key=lambda x: (x - back) * step)
                del found[-LOST:]
                n = max(1, round((b - back) * step / gap))
                found += [back + (b - back) * k / n for k in range(1, n + 1)]
                heard += 1
                t, g, missed = b, gap, []
        return found

    out = walk(-1, beats[0])[::-1] + out + walk(1, beats[-1])
    return out, heard / len(out)


def bar_lines(grid: list[float], downs: list[float], gap: float) -> tuple[int, list[int], float]:
    """Beats in a bar, which beats start one, and how well that fits the heard bar lines."""
    at = {}
    for d in downs:
        i = bisect_left(grid, d)
        i = min((k for k in (i - 1, i) if 0 <= k < len(grid)), key=lambda k: abs(grid[k] - d))
        if abs(grid[i] - d) <= NEAR * gap:
            at[i] = 1
    marks = sorted(at)
    counts = Counter(b - a for a, b in zip(marks, marks[1:]))
    # A bar line in the middle of a bar (2 in 4, 3 in 6) or a missed one (8, 12) speaks for the same count.
    fits = {4: counts[4] + counts[2] + counts[8], 3: counts[3], 6: counts[6] + counts[12] + 0.5 * counts[3]}
    n = max(fits, key=fits.get)
    if n == 6 and counts[3] > 2 * counts[6]:
        n = 3
    if not marks:
        return 4, [], 0.0
    # The bar can slip by a beat or two where the band does: follow it, but only for good reason (a slip costs 3 bar lines).
    half = {4: 0.4, 6: 0.4}.get(n, 0)
    worth = lambda phase, i: 0 if i not in at else 1 if phase == 0 else half if n % 2 == 0 and phase == n // 2 else -0.5
    score, back = [worth(p, 0) for p in range(n)], []
    for i in range(1, len(grid)):
        best = max(range(n), key=score.__getitem__)
        new, step = [], []
        for p in range(n):
            stay = (p - 1) % n
            q = stay if score[stay] >= score[best] - 3 else best
            new.append(score[q] + worth(p, i))
            step.append(q)
        score = new
        back.append(step)
    p = max(range(n), key=score.__getitem__)
    phases = [p]
    for step in reversed(back):
        p = step[p]
        phases.append(p)
    phases.reverse()
    good = sum(1 if phases[i] == 0 else half > 0 and phases[i] == n // 2 for i in marks)
    return n, [i for i, p in enumerate(phases) if p == 0], good / len(downs)


def count(beats: list[float], downs: list[float]) -> dict:
    """What a sheet keeps: bpm the way you count it (in 6/8 that is two to a bar), beats in a bar, the beats, and which of
    them start a bar. bpm 0: no steady tempo. beats_per_bar 0: the bars could not be told."""
    loose = {"bpm": 0.0, "beats_per_bar": 0, "beats": [round(b, 2) for b in beats], "bars": []}
    gap = main_gap(beats)
    if len(beats) < 8 or not gap:
        return loose
    grid, heard = steady(beats, gap)
    if heard < TEMPO_OK:
        return loose
    n, bars, fit = bar_lines(grid, downs, gap)
    ok = fit >= BARS_OK
    exact = [b - a for a, b in zip(grid, grid[1:]) if abs((b - a) / gap - 1) < 0.15]  # heard to 0.02 s: only the mean tells 63 from 62
    return {"bpm": round(60 * len(exact) / sum(exact) / (3 if ok and n == 6 else 1), 1), "beats_per_bar": n if ok else 0,
            "beats": [round(b, 2) for b in grid], "bars": bars if ok else []}
