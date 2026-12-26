import numpy as np

import surer

FPS = 20
NAMES = {"C": 0, "G": 7, "Am": 21, "F": 5, "D": 2}


def song(times_round, odd=None):
    """The same four chords, 3 s each, so many times over. odd: {which chord: {name: how much the model believes it}}."""
    changes, heard = [], []
    for i in range(4 * times_round):
        name = ["C", "G", "Am", "F"][i % 4]
        believed = (odd or {}).get(i, {name: 0.97})
        changes.append({"time": i * 3.0, "name": max(believed, key=believed.get)})
        frame = np.full(25, 0.001)
        for n, p in believed.items():
            frame[NAMES[n]] = p
        heard += [frame] * (3 * FPS)
    return changes, np.array(heard), FPS, 12.0 * times_round


def test_basic():
    assert [surer.basic(n) for n in ("C", "Cmaj7", "C/E", "Am7", "F#m", "Gbm", "Bb", None, "N")] == [0, 0, 0, 21, 18, 18, 10, 24, 24]


def test_a_sure_song_stays_as_it_is():
    args = song(6)
    out, fixed = surer.check(*args)
    assert out == args[0] and fixed == []


def test_an_unsure_chord_follows_the_other_times():
    out, fixed = surer.check(*song(6, {9: {"D": 0.5, "G": 0.4}}))
    assert out[9] == {"time": 27.0, "name": "G"}
    assert fixed == [{"time": 27.0, "end": 30.0, "was": "D", "now": "G"}]


def test_a_real_difference_is_never_made_equal():
    out, fixed = surer.check(*song(6, {9: {"D": 0.95}}))
    assert out[9] == {"time": 27.0, "name": "D"} and fixed == []  # sure of it
    out, fixed = surer.check(*song(6, {9: {"D": 0.55, "C": 0.3, "G": 0.02}}))
    assert out[9] == {"time": 27.0, "name": "D", "unsure": True} and fixed == []  # hesitates, but not about G


def test_too_few_repeats_only_mark_it():
    out, fixed = surer.check(*song(3, {5: {"D": 0.5, "G": 0.4}}))
    assert out[5]["unsure"] and fixed == []


def test_unsure_but_the_same_every_time_is_fine():
    out, fixed = surer.check(*song(6, {9: {"G": 0.5, "D": 0.4}}))
    assert out[9] == {"time": 27.0, "name": "G"} and fixed == []


def test_the_chord_written_again_on_the_next_line_changes_with_it():
    changes, *rest = song(6, {9: {"D": 0.5, "G": 0.4}})
    changes.insert(10, {"time": 28.5, "name": "D"})
    out, _ = surer.check(changes, *rest)
    assert [c["name"] for c in out[8:12]] == ["C", "G", "G", "Am"]


def test_nothing_to_check():
    assert surer.check([], np.zeros((0, 25)), FPS, 10.0) == ([], [])
    assert surer.check([{"time": 0.0, "name": "C"}], np.zeros((0, 25)), FPS, 10.0) == ([{"time": 0.0, "name": "C"}], [])
