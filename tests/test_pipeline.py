import pytest, pipeline

@pytest.mark.parametrize("url", [
    "https://www.youtube.com/watch?v=QDYfEBY9NM4",
    "https://youtu.be/QDYfEBY9NM4?si=abc",
    "https://music.youtube.com/watch?v=QDYfEBY9NM4&list=PL123",
    "https://www.youtube.com/shorts/QDYfEBY9NM4"])
def test_video_id_from_url(url):
    assert pipeline.video_id_from_url(url) == "QDYfEBY9NM4"

@pytest.mark.parametrize("url", [
    "https://example.com/watch?v=QDYfEBY9NM4", "not a url", "",
    "https://www.youtube.com/playlist?list=PL123", "ftp://youtu.be/QDYfEBY9NM4"])
def test_video_id_from_url_rejects(url):
    with pytest.raises(pipeline.PipelineError):
        pipeline.video_id_from_url(url)

@pytest.mark.parametrize("refusals", [0, 1, 2])
def test_a_refused_download_is_tried_once_more(refusals, tmp_path, monkeypatch):
    import yt_dlp
    tries = []
    class Fake:
        def __init__(self, opts): pass
        def __enter__(self): return self
        def __exit__(self, *_): pass
        def download(self, urls):
            tries.append(urls)
            if len(tries) <= refusals:
                raise yt_dlp.utils.DownloadError("HTTP Error 403: Forbidden")
    monkeypatch.setattr(yt_dlp, "YoutubeDL", Fake)
    monkeypatch.setattr(pipeline.time, "sleep", lambda s: None)
    if refusals == 2:
        with pytest.raises(pipeline.PipelineError, match="could not be downloaded"):
            pipeline.download("QDYfEBY9NM4", tmp_path)
    else:
        assert pipeline.download("QDYfEBY9NM4", tmp_path) == tmp_path / "audio.mp3"
    assert len(tries) == min(refusals + 1, 2)

def test_pick_video_prefers_length_match():
    c = [{"id": "live", "duration": 421, "title": "x"}, {"id": "album", "duration": 243, "title": "y"}]
    assert pipeline.pick_video(c, 240.0)["id"] == "album"
    assert pipeline.pick_video(c, 100.0)["id"] == "live"      # nothing within 10 s: first
    assert pipeline.pick_video(c, None)["id"] == "live"
    with pytest.raises(pipeline.PipelineError):
        pipeline.pick_video([], 240.0)

def test_parse_lrc():
    text = "[ar:Someone]\n[00:12.50]Hello there\n[01:02.03]Second line\n[01:10.00]\n"
    assert pipeline.parse_lrc(text) == [
        {"start": 12.5, "text": "Hello there"}, {"start": 62.03, "text": "Second line"}]

def test_fill_word_times_interpolates_missing():
    words = [{"text": "a", "start": 1.0, "end": 1.2}, {"text": "24"}, {"text": "b", "start": 3.0, "end": 3.2}]
    out = pipeline.fill_word_times(words, 0.0, 4.0)
    assert out[1]["start"] == pytest.approx(2.0)
    none = pipeline.fill_word_times([{"text": "x"}, {"text": "y"}], 10.0, 12.0)
    assert [w["start"] for w in none] == pytest.approx([10.0, 11.0])

def test_lyric_offset_finds_global_shift():
    import numpy as np
    rate, starts = 100, [5.0, 9.0, 14.0, 20.0, 27.0, 31.0]
    env = np.zeros(40 * rate)
    for s in starts:                                   # vocals enter 1.8 s after each LRC line start
        a = int((s + 1.8) * rate)
        env[a:a + 2 * rate] = 1.0
    assert pipeline.lyric_offset(starts, env, rate) == pytest.approx(1.8, abs=0.05)
    assert pipeline.lyric_offset([s + 3.0 for s in starts], env, rate) == pytest.approx(-1.2, abs=0.05)
    assert pipeline.lyric_offset(starts, np.ones(40 * rate), rate) == 0.0      # no clear signal
    noise = np.random.default_rng(0).random(40 * rate)
    assert pipeline.lyric_offset(starts, noise, rate) == 0.0

def test_run_rejects_long_video(monkeypatch, tmp_path):
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    monkeypatch.setattr(pipeline, "video_info",
                        lambda vid: {"id": vid, "duration": 3600, "title": "mix", "artist": None, "track": None})
    with pytest.raises(pipeline.PipelineError, match="15 minutes"):
        pipeline.run({"url": "https://youtu.be/QDYfEBY9NM4"}, lambda i, s: None)
    assert list(tmp_path.iterdir()) == []

def test_parse_lrc_drops_leading_title_and_credit_lines():
    text = ("[00:00.18]周杰伦 - 晴天\n[00:01.52]词：周杰伦\n[00:02.64]曲：周杰伦\n"
            "[00:29.39]故事的小黄花\n[00:32.64]从出生那年就飘着\n[01:00.00]他说：再见\n[01:05.00]A - B\n")
    assert [l["text"] for l in pipeline.parse_lrc(text)] == [
        "故事的小黄花", "从出生那年就飘着", "他说：再见", "A - B"]   # later lines are untouched

def test_join_letters_regroups_latin_in_zh_alignment():
    text = "我爱 you，ReSo 宝贝"
    chars = [c for c in text if c != " "]
    words = [{"text": c, "start": float(i), "end": i + 0.5} for i, c in enumerate(chars)]
    words[2]["start"] = None                                        # "y" not aligned: take the next start
    out = pipeline.join_letters(words, text)
    assert [w["text"] for w in out] == ["我", "爱", "you，ReSo", "宝", "贝"]
    assert (out[2]["start"], out[2]["end"]) == (3.0, 9.5)
    assert pipeline.join_letters(words[:-1], text) == words[:-1]    # counts differ: unchanged
    merged = [{"text": "ab", "start": 0.0, "end": 1.0}, {"text": "c", "start": 1.0, "end": 2.0}]
    assert pipeline.join_letters(merged, "abc") == merged               # already multi-char: unchanged

def test_fetch_lyrics_searches_when_get_is_unsynced_or_wrong_length(monkeypatch):
    import httpx
    lrc = "[00:01.00]hello"
    seen = []

    def handler(req):
        seen.append((req.url.path, req.headers["user-agent"]))
        if req.url.path == "/api/get":
            return httpx.Response(200, json={"duration": 200, "syncedLyrics": None})
        return httpx.Response(200, json=[{"duration": 300, "syncedLyrics": lrc},
                                         {"duration": 205, "syncedLyrics": lrc}])
    real = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    assert pipeline.fetch_lyrics("A", "T", 200.0) == [{"start": 1.0, "text": "hello"}]
    assert seen == [("/api/get", "chord-sheet-app"), ("/api/search", "chord-sheet-app")]


VID = "QDYfEBY9NM4"


def fake_models(monkeypatch, tmp_path, title="T"):
    """Everything run() calls that needs the network or a model, replaced by instant fakes."""
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    monkeypatch.setattr(pipeline, "video_info", lambda vid: {"duration": 10, "title": title, "artist": None, "track": None})

    def download(vid, dest):
        (dest / "audio.mp3").write_bytes(b"new audio")
        return dest / "audio.mp3"

    def separate(audio, dest, alive=lambda: None):
        (dest / "htdemucs").mkdir()
        return dest / "vocals.wav", dest / "no_vocals.wav"

    beats = [i * 0.5 for i in range(20)]
    line = {"start": 0.5, "end": 3.0, "words": [{"text": "hi", "start": 0.5, "end": 1.0}]}
    monkeypatch.setattr(pipeline, "download", download)
    monkeypatch.setattr(pipeline, "separate", separate)
    monkeypatch.setattr(pipeline, "detect_chords", lambda f: ([], [], 10.0))
    monkeypatch.setattr(pipeline, "detect_beats", lambda f: (beats, beats[::4]))
    monkeypatch.setattr(pipeline, "fetch_lyrics", lambda artist, title, duration: None)
    monkeypatch.setattr(pipeline, "word_times", lambda vocals, lrc: ([line], "en"))


def old_song(tmp_path):
    import json
    (tmp_path / VID).mkdir()
    (tmp_path / VID / "sheet.json").write_text(json.dumps({"video_id": VID, "title": "Old", "artist": "A", "rows": []}))
    (tmp_path / VID / "audio.mp3").write_bytes(b"old audio")


def test_run_returns_a_saved_sheet_unless_forced(monkeypatch, tmp_path):
    import json
    fake_models(monkeypatch, tmp_path)
    old_song(tmp_path)
    url = {"url": "https://youtu.be/" + VID}
    assert pipeline.run(url, lambda i, s: None)["title"] == "Old"
    doc = pipeline.run(url | {"artist": "A", "title": "Kept", "force": True}, lambda i, s: None)
    assert (doc["title"], doc["artist"], doc["video_id"]) == ("Kept", "A", VID)  # the names it had, not the video's
    assert json.loads((tmp_path / VID / "sheet.json").read_text()) == doc
    assert (tmp_path / VID / "audio.mp3").read_bytes() == b"new audio"
    assert json.loads((tmp_path / "trash" / VID / "sheet.json").read_text())["title"] == "Old"  # the old one is kept
    assert sorted(p.name for p in tmp_path.iterdir()) == [VID, "trash"]  # no temp folder left


def test_a_failed_or_cancelled_remake_leaves_the_old_sheet(monkeypatch, tmp_path):
    import json
    fake_models(monkeypatch, tmp_path)
    old_song(tmp_path)
    forced = {"url": "https://youtu.be/" + VID, "artist": "A", "title": "Old", "force": True}

    def cancel_at_chords(i, step):
        if i == 2:
            raise pipeline.Cancelled

    with pytest.raises(pipeline.Cancelled):
        pipeline.run(forced, cancel_at_chords)
    monkeypatch.setattr(pipeline, "detect_chords", lambda f: 1 / 0)
    with pytest.raises(ZeroDivisionError):
        pipeline.run(forced, lambda i, s: None)
    assert json.loads((tmp_path / VID / "sheet.json").read_text())["title"] == "Old"
    assert (tmp_path / VID / "audio.mp3").read_bytes() == b"old audio"
    assert [p.name for p in tmp_path.iterdir()] == [VID]  # temp folders removed, nothing trashed


def test_separate_stops_demucs_when_cancelled(monkeypatch, tmp_path):
    import os, sys
    fake = tmp_path / "python"  # stands in for "python -m demucs": records its pid, then hangs
    fake.write_text(f"#!/bin/sh\necho $$ > {tmp_path}/pid\nexec sleep 60\n")
    fake.chmod(0o755)
    monkeypatch.setattr(sys, "executable", str(fake))

    def cancel():
        if (tmp_path / "pid").exists() and (tmp_path / "pid").read_text().strip():  # started, however busy the machine is
            raise pipeline.Cancelled

    with pytest.raises(pipeline.Cancelled):
        pipeline.separate(tmp_path / "audio.mp3", tmp_path, cancel)
    with pytest.raises(ProcessLookupError):
        os.kill(int((tmp_path / "pid").read_text()), 0)


def test_words_and_chords_run_side_by_side_and_a_cancel_waits_for_the_words(monkeypatch, tmp_path):
    import threading, time
    fake_models(monkeypatch, tmp_path)
    words_started, words_done = threading.Event(), []
    together = threading.Barrier(2, timeout=5)  # opens only when both steps are running

    def word_times(vocals, lrc):
        words_started.set()
        together.wait()
        time.sleep(0.1)
        words_done.append(any(p.name.startswith("tmp") for p in tmp_path.iterdir()))  # its files are still there
        return [], "en"

    monkeypatch.setattr(pipeline, "word_times", word_times)
    monkeypatch.setattr(pipeline, "detect_chords", lambda f: (together.wait(), ([], [], 10.0))[1])

    def cancel_after_chords(i, step):
        if i == 2 and words_started.is_set():
            raise pipeline.Cancelled

    with pytest.raises(pipeline.Cancelled):
        pipeline.run({"url": "https://youtu.be/" + VID}, cancel_after_chords)
    assert words_done == [True]
    assert list(tmp_path.iterdir()) == []


def test_fetch_lyrics_skips_records_without_a_duration(monkeypatch):
    import httpx
    hit = {"duration": None, "syncedLyrics": "[00:01.00]hello"}
    handler = lambda req: httpx.Response(200, json=hit if req.url.path == "/api/get" else [hit])
    real = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    assert pipeline.fetch_lyrics("A", "T", 200.0) is None


def sung(seconds, notes, breaths=(), faint=()):
    """16 kHz audio with a sung-like note (pitch and overtones) in each (start, end), the same note 15 dB quieter in
    each faint one, and hiss in each breath."""
    import numpy as np
    t = np.arange(int(seconds * 16000)) / 16000
    inside = lambda spans: sum(((t >= a) & (t < b)).astype(float) for a, b in spans) if spans else 0.0
    note = sum(np.sin(2 * np.pi * 220 * k * t) / k for k in range(1, 8)) * 0.2
    hiss = np.random.default_rng(0).normal(0, 0.06, len(t))
    return (note * (inside(notes) + 0.18 * inside(faint)) + hiss * inside(breaths)).astype(np.float32)

def two_lines(first_word):
    line = lambda *starts: {"start": starts[0], "end": starts[-1] + 0.4,
                            "words": [{"text": "la", "start": s, "end": s + 0.4} for s in starts]}
    return [line(0.5, 0.9), line(first_word, 2.8)]

def test_a_late_first_word_moves_back_to_where_the_voice_starts():
    lines = two_lines(2.3)
    lines[0]["end"] = 2.25                               # the line before was drawn out up to the late word
    pipeline.catch_first_words(lines, sung(4, [(0.5, 1.3), (2.0, 3.2)]))
    assert lines[1]["words"][0]["start"] == pytest.approx(2.0, abs=0.04)
    assert lines[1]["start"] == lines[1]["words"][0]["start"]
    assert lines[1]["words"][1]["start"] == 2.8          # only the first word moves
    assert lines[0]["end"] <= lines[1]["start"]
    assert [w["start"] for w in lines[0]["words"]] == [0.5, 0.9]

def test_a_breath_before_the_voice_is_not_its_start():
    lines = two_lines(2.3)
    pipeline.catch_first_words(lines, sung(4, [(0.5, 1.3), (2.0, 3.2)], breaths=[(1.7, 2.0)]))
    assert lines[1]["words"][0]["start"] == pytest.approx(2.0, abs=0.04)

def test_a_faint_sound_before_the_voice_is_not_its_start():
    lines = two_lines(2.3)                               # a trace of guitar left in the vocals, then the word
    pipeline.catch_first_words(lines, sung(4, [(0.5, 1.3), (2.0, 3.2)], faint=[(1.9, 2.0)]))
    assert lines[1]["words"][0]["start"] == pytest.approx(2.0, abs=0.04)

@pytest.mark.parametrize("first_word, notes", [
    (2.3, [(0.5, 3.2)]),                # the voice runs on from the line before: no pause to go by
    (2.3, [(0.5, 2.1), (2.18, 3.2)]),   # a gap too short to be a pause
    (1.9, [(0.5, 1.3), (2.0, 3.2)])])   # already early: a word never moves later
def test_a_first_word_stays_without_a_clear_earlier_start(first_word, notes):
    lines = two_lines(first_word)
    pipeline.catch_first_words(lines, sung(4, notes))
    assert lines == two_lines(first_word)

@pytest.mark.parametrize("seconds", [0, 0.01, 2.0, 4])
def test_first_words_survive_silent_or_short_audio(seconds):
    lines = two_lines(2.3)
    pipeline.catch_first_words(lines, sung(seconds, []))
    assert lines == two_lines(2.3)

@pytest.mark.parametrize("published, first_word", [(True, 2.0), (False, 2.3)])
def test_only_published_lyrics_get_their_first_words_caught(monkeypatch, published, first_word):
    """Whisper can miss a line's opening word; the voice then starts before the first word it did hear."""
    import sys, types
    heard = [{"text": "la la", "start": 0.5, "end": 1.3}, {"text": "la la", "start": 2.3, "end": 3.2}]
    whisper = types.SimpleNamespace(detect_language=lambda audio: "xx", transcribe=lambda audio, language: {"segments": heard})
    fake = types.ModuleType("whisperx")
    fake.load_audio, fake.load_model = lambda path: sung(4, [(0.5, 1.3), (2.0, 3.2)]), lambda *a, **k: whisper
    alignment, audio = types.ModuleType("whisperx.alignment"), types.ModuleType("whisperx.audio")
    alignment.DEFAULT_ALIGN_MODELS_HF = alignment.DEFAULT_ALIGN_MODELS_TORCH = {}  # no model for "xx": times are interpolated
    audio.SAMPLE_RATE = 16000
    for m in (fake, alignment, audio):
        monkeypatch.setitem(sys.modules, m.__name__, m)
    lines, _ = pipeline.word_times("vocals.wav", [{"start": l["start"], "text": l["text"]} for l in heard] if published else None)
    assert lines[1]["words"][0]["start"] == pytest.approx(first_word, abs=0.04)


def test_parse_lrc_repeats_a_line_with_several_stamps():
    text = "[00:10.00][01:20.00]chorus\n[00:30.00]verse one\n[00:50.5]verse two\n[01:40.00][02:00.00][02:20.00]la la\n"
    assert [(l["start"], l["text"]) for l in pipeline.parse_lrc(text)] == [
        (10.0, "chorus"), (30.0, "verse one"), (50.5, "verse two"), (80.0, "chorus"),
        (100.0, "la la"), (120.0, "la la"), (140.0, "la la")]


def test_parse_lrc_drops_leading_credits_that_have_several_stamps():
    text = "[00:00.10][00:01.00]周杰伦 - 晴天\n[00:02.00][00:03.00]词：周杰伦\n[00:29.00][01:29.00]故事的小黄花\n[01:00.00]他说：再见\n"
    assert [(l["start"], l["text"]) for l in pipeline.parse_lrc(text)] == [
        (29.0, "故事的小黄花"), (60.0, "他说：再见"), (89.0, "故事的小黄花")]


def fake_whisper(monkeypatch, seconds, align=None):
    """whisperx (not installed for the tests) on silent audio of this length. align(segments): its alignment, if any."""
    import sys, types
    import numpy as np
    whisperx, alignment, audio = (types.ModuleType(n) for n in ("whisperx", "whisperx.alignment", "whisperx.audio"))
    audio.SAMPLE_RATE = 16000
    alignment.DEFAULT_ALIGN_MODELS_TORCH, alignment.DEFAULT_ALIGN_MODELS_HF = ({"en": "x"} if align else {}), {}
    whisperx.load_audio = lambda path: np.zeros(int(seconds * 16000), dtype=np.float32)
    whisperx.load_model = lambda *a, **kw: types.SimpleNamespace(detect_language=lambda a: "en")
    whisperx.load_align_model = lambda *a, **kw: (None, None)
    whisperx.align = lambda segments, *a, **kw: {"segments": align(segments)}
    whisperx.alignment, whisperx.audio = alignment, audio
    for m in (whisperx, alignment, audio):
        monkeypatch.setitem(sys.modules, m.__name__, m)


LINES = [{"start": 2.0, "text": "one two"}, {"start": 6.0, "text": "three four"}, {"start": 12.0, "text": "never sung"},
         {"start": 15.0, "text": "nor this"}]
line_texts = lambda out: [" ".join(w["text"] for w in l["words"]) for l in out]


@pytest.mark.parametrize("align", [
    None,  # no model for the language: times are spread over each line
    lambda segments: [{**s, "words": [{"word": w} for w in s["text"].split()]} for s in segments]],  # no word was placed
    ids=["not aligned", "words without times"])
def test_lines_after_the_end_of_the_audio_are_left_out(monkeypatch, tmp_path, align):
    fake_whisper(monkeypatch, 10, align)
    monkeypatch.setattr(pipeline, "lyric_offset", lambda *a: 0.0)  # silence says nothing about the offset
    out, language = pipeline.word_times(tmp_path / "vocals.wav", LINES)
    assert language == "en" and line_texts(out) == ["one two", "three four"]
    assert all(l["start"] <= l["end"] and all(w["start"] <= w["end"] for w in l["words"]) for l in out)
    assert pipeline.word_times(tmp_path / "vocals.wav", LINES[2:])[0] == []


def test_lines_pushed_past_the_end_by_the_offset_are_left_out(monkeypatch, tmp_path):
    fake_whisper(monkeypatch, 10)
    monkeypatch.setattr(pipeline, "lyric_offset", lambda *a: 4.5)
    out, _ = pipeline.word_times(tmp_path / "vocals.wav", LINES)
    assert line_texts(out) == ["one two"]
    assert out[0]["start"] == pytest.approx(6.5) and out[0]["end"] >= out[0]["start"]


def test_sweep_removes_only_the_leftovers_of_old_jobs(monkeypatch, tmp_path):
    import json, os, tempfile, time
    from pathlib import Path
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    job = lambda: Path(tempfile.mkdtemp(dir=tmp_path))

    def folder(path, days, video_id=None):
        path.mkdir(parents=True, exist_ok=True)
        (path / "audio.mp3").write_bytes(b"x")
        if video_id:
            (path / "sheet.json").write_text(json.dumps({"video_id": video_id}))
        for f in (*path.iterdir(), path):
            os.utime(f, (time.time() - days * 86400,) * 2)
        return path

    stopped = folder(job(), 2)
    nearly_done = folder(job(), 2, VID)  # stopped before it was moved into place
    kept = [folder(job(), 0.9), folder(tmp_path / VID, 400, VID), folder(tmp_path / "tmpabcd1234", 400, "tmpabcd1234"),  # a real video id
            folder(tmp_path / "trash" / VID, 400, VID), folder(tmp_path / "trash" / "tmpabcd9999", 400)]
    os.utime(tmp_path / "trash", (time.time() - 400 * 86400,) * 2)
    (tmp_path / "playlists.json").write_text("[]")
    os.utime(tmp_path / "playlists.json", (0, 0))
    pipeline.sweep()
    assert not stopped.exists() and not nearly_done.exists()
    assert all((d / "audio.mp3").exists() for d in kept)
    assert (tmp_path / "playlists.json").exists()


def test_sweep_without_a_data_folder_does_nothing(monkeypatch, tmp_path):
    monkeypatch.setattr(pipeline, "DATA", tmp_path / "data")
    pipeline.sweep()
    assert not (tmp_path / "data").exists()
