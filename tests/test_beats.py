import beats


def every(gap, n, start=0.0):
    return [round(start + i * gap, 3) for i in range(n)]


def test_a_steady_song():
    b = every(0.5, 40)
    got = beats.count(b, b[::4])
    assert (got["bpm"], got["beats_per_bar"]) == (120.0, 4)
    assert got["beats"] == b and got["bars"] == list(range(0, 40, 4))
    assert beats.count(b, b[::3])["beats_per_bar"] == 3


def test_bar_lines_heard_twice_a_bar_are_still_four():
    b = every(0.5, 40)
    assert beats.count(b, b[::2])["beats_per_bar"] == 4


def test_six_eight_is_counted_two_to_a_bar():
    b = every(0.32, 120)
    got = beats.count(b, b[::6])
    assert (got["bpm"], got["beats_per_bar"]) == (62.5, 6)


def test_a_part_at_double_or_half_speed_comes_back_to_the_song_s_own():
    b = every(0.8, 40) + every(0.4, 40, 32.0) + every(1.6, 5, 48.0) + every(0.8, 10, 56.0)
    downs = every(3.2, 20)
    got = beats.count(b, downs)
    assert (got["bpm"], got["beats_per_bar"]) == (75.0, 4)
    assert all(abs(y - x - 0.8) < 0.02 for x, y in zip(got["beats"], got["beats"][1:]))
    assert [got["beats"][i] for i in got["bars"]][:15] == downs[:15]


def test_missed_beats_are_filled_in_and_a_changing_tempo_is_followed():
    t, b = 0.0, []
    for i in range(120):
        b.append(round(t, 2))
        t += 0.5 + 0.1 * i / 120  # a song that slows down by a fifth
    got = beats.count([x for i, x in enumerate(b) if i % 9 != 5], b[::4])
    assert got["beats_per_bar"] == 4 and len(got["beats"]) == 120
    assert max(abs(x - y) for x, y in zip(got["beats"], b)) < 0.08


def test_loose_timing_says_so():
    import random
    r, t, b = random.Random(3), 0.0, []
    for _ in range(200):
        b.append(round(t, 2))
        t += r.uniform(0.3, 1.4)
    got = beats.count(b, sorted(r.sample(b, 80)))
    assert got["beats_per_bar"] == 0 and got["bars"] == []


def test_a_steady_beat_with_random_bar_lines_has_a_tempo_but_no_bars():
    import random
    b = every(0.5, 200)
    got = beats.count(b, sorted(random.Random(1).sample(b, 60)))
    assert (got["bpm"], got["beats_per_bar"], got["bars"]) == (120.0, 0, [])


def test_almost_no_beats():
    assert beats.count([], []) == {"bpm": 0.0, "beats_per_bar": 0, "beats": [], "bars": []}
    assert beats.count([1.0, 2.0], [1.0])["beats"] == [1.0, 2.0]
    assert beats.count([1.0] * 10, [])["bpm"] == 0.0  # the same moment ten times over: no tempo, no crash
