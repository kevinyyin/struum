import threading
import time
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app as app_module
import pipeline

client = TestClient(app_module.app, base_url="http://127.0.0.1:8000")
SONG = {"url": "https://youtu.be/abcdefghijk"}


def wait_done(job_id):
    for _ in range(200):
        body = client.get(f"/api/songs/{job_id}").json()
        if body["status"] != "running":
            return body
        time.sleep(0.01)
    raise AssertionError("job never finished")


def start(monkeypatch, fake):
    monkeypatch.setattr(pipeline, "run", fake)
    return client.post("/api/songs", json=SONG).json()["id"]


def test_done_with_sheet(monkeypatch):
    def fake(request, progress):
        progress(1, "Separating stems")
        return {"video_id": "abc", "rows": []}

    body = wait_done(start(monkeypatch, fake))
    assert body["status"] == "done"
    assert body["sheet"] == {"video_id": "abc", "rows": []}
    assert body["steps"] == len(pipeline.STEPS)
    assert body["error"] is None


def test_pipeline_error_shown(monkeypatch):
    def fake(request, progress):
        raise pipeline.PipelineError("No match found.")

    body = wait_done(start(monkeypatch, fake))
    assert body["status"] == "error"
    assert body["error"] == "No match found."


def test_unexpected_error_hidden(monkeypatch):
    def fake(request, progress):
        raise RuntimeError("boom")

    body = wait_done(start(monkeypatch, fake))
    assert body["error"] == "Something went wrong while processing this song."


def test_second_post_conflicts_while_running(monkeypatch):
    gate = threading.Event()
    try:
        job_id = start(monkeypatch, lambda request, progress: gate.wait(5) or {})
        r = client.post("/api/songs", json=SONG)
        assert r.status_code == 409
        assert r.json() == {"detail": "Another song is still processing."}
    finally:
        gate.set()
    wait_done(job_id)


@pytest.mark.parametrize("body", [
    {"nope": 1},
    {"artist": "a", "title": "t"},
    {"url": 5},
    SONG | {"foo": 1},
    SONG | {"artist": "a", "title": "t", "duration": 1},
])
def test_bad_body(body):
    assert client.post("/api/songs", json=body).status_code == 422


def test_a_link_that_is_not_one_video_is_refused_before_a_job_starts(monkeypatch):
    ran = []
    monkeypatch.setattr(pipeline, "run", lambda request, progress: ran.append(request) or {})
    before = len(app_module.jobs)
    for link in ("https://www.youtube.com/playlist?list=PLabcdefghijk", "https://www.youtube.com/@someone", "https://youtu.be/abc",
                 "https://example.com/watch?v=abcdefghijk", "x"):
        r = client.post("/api/songs", json={"url": link})
        assert r.status_code == 422, link
        assert r.json()["detail"] == "That is not a link to a single YouTube video.", link
    assert len(app_module.jobs) == before
    r = client.post("/api/songs", json=SONG)  # nothing is in its way
    assert r.status_code == 200
    wait_done(r.json()["id"])
    assert ran == [SONG]


def test_artist_title_duration_accepted(monkeypatch):
    seen = {}

    def fake(request, progress):
        seen.update(request)
        return {}

    monkeypatch.setattr(pipeline, "run", fake)
    job_id = client.post("/api/songs", json={"artist": "a", "title": "t", "duration": 200}).json()["id"]
    wait_done(job_id)
    assert seen == {"artist": "a", "title": "t", "duration": 200}


def test_spotify_cover_kept_only_from_spotify(monkeypatch):
    seen = []
    monkeypatch.setattr(pipeline, "run", lambda request, progress: seen.append(request) or {})
    cover = "https://i.scdn.co/image/ab67616d00001e02abc"
    for art in (cover, "https://evil.example/x.jpg", 'https://i.scdn.co/a") url(x'):
        wait_done(client.post("/api/songs", json={"artist": "a", "title": "t", "duration": 200, "art": art}).json()["id"])
    assert [r.get("art") for r in seen] == [cover, None, None]


def test_unknown_job():
    assert client.get("/api/songs/unknown").status_code == 404


def test_config(monkeypatch):
    monkeypatch.setenv("SPOTIFY_CLIENT_ID", "xyz")
    assert client.get("/api/config").json() == {"spotify_client_id": "xyz", "can_make": True}
    monkeypatch.delenv("SPOTIFY_CLIENT_ID")
    assert client.get("/api/config").json() == {"spotify_client_id": "", "can_make": True}


def test_index():
    assert "<title>Strum</title>" in client.get("/").text


def test_lock_is_released_before_the_job_looks_finished(monkeypatch):
    monkeypatch.setattr(pipeline, "run", lambda request, progress: {})
    job, seen = {"status": "running", "cancel": False}, []
    monkeypatch.setattr(app_module, "busy", SimpleNamespace(release=lambda: seen.append(job["status"])))
    app_module.work(job, SONG)
    assert seen == ["running"] and job["status"] == "done"  # so a client that sees "done" can POST again


def test_library_lists_finished_songs_newest_first(monkeypatch, tmp_path):
    import json, os
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    for vid, t in (("old", 1), ("new", 2)):
        (tmp_path / vid).mkdir()
        (tmp_path / vid / "sheet.json").write_text(json.dumps({"video_id": vid, "title": vid.upper(), "artist": "A", "duration": 9, "rows": [1]}))
        os.utime(tmp_path / vid / "sheet.json", (t, t))
    (tmp_path / "tmpx").mkdir()  # a job still writing: folder name is not its video id
    (tmp_path / "tmpx" / "sheet.json").write_text(json.dumps({"video_id": "zzz"}))
    (tmp_path / "bad").mkdir()
    (tmp_path / "bad" / "sheet.json").write_text("{")
    songs = client.get("/api/library").json()
    assert [s["video_id"] for s in songs] == ["new", "old"]
    # a recorded "made" wins over the file time, so rewriting a sheet does not reorder the library
    (tmp_path / "old" / "sheet.json").write_text(json.dumps({"video_id": "old", "title": "OLD", "made": 99}))
    os.utime(tmp_path / "old" / "sheet.json", (1, 1))
    assert [s["video_id"] for s in client.get("/api/library").json()] == ["old", "new"]
    assert songs[0] == {"video_id": "new", "title": "NEW", "artist": "A", "duration": 9, "art": None, "made": 2}


def test_page_files_are_revalidated():
    assert client.get("/").headers["cache-control"] == "no-cache"
    assert client.get("/static/app.js").headers["cache-control"] == "no-cache"


def test_finished_song_syncs_only_with_a_blob_token(monkeypatch):
    calls = []
    monkeypatch.setattr(app_module.subprocess, "Popen", lambda args, **kw: calls.append(args))
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    wait_done(start(monkeypatch, lambda request, progress: {"video_id": "abcdefghijk", "rows": []}))
    assert calls == []
    monkeypatch.setenv("BLOB_READ_WRITE_TOKEN", "x")
    wait_done(start(monkeypatch, lambda request, progress: {"video_id": "abcdefghijk", "rows": []}))
    for _ in range(100):
        if calls:
            break
        time.sleep(0.01)
    assert calls and calls[0][-2:] == [str(app_module.ROOT / "scripts" / "sync.mjs"), "abcdefghijk"]
    wait_done(start(monkeypatch, lambda request, progress: (_ for _ in ()).throw(pipeline.PipelineError("no"))))
    assert len(calls) == 1  # a failed job uploads nothing


def test_queue_step_makes_uploads_and_reports(monkeypatch):
    import subprocess as sp
    calls, nxt = [], ['{"id": "q1", "artist": "Clairo", "title": "Sofia", "duration": 188}']

    def fake_node(*args, timeout=120):
        calls.append(args)
        return sp.CompletedProcess(args, 0, nxt[0] if args[:2] == ("queue.mjs", "next") else "", "")

    monkeypatch.setattr(app_module, "node_script", fake_node)
    seen = []
    monkeypatch.setattr(pipeline, "run", lambda request, progress: seen.append(request) or {"video_id": "abcdefghijk", "rows": []})
    assert app_module.serve_queue_once() == "made"
    assert seen == [{"artist": "Clairo", "title": "Sofia", "duration": 188}]
    assert calls == [("queue.mjs", "next"), ("sync.mjs", "abcdefghijk"), ("queue.mjs", "finish", "q1", "done", "abcdefghijk")]

    calls.clear()
    monkeypatch.setattr(pipeline, "run", lambda r, p: (_ for _ in ()).throw(pipeline.PipelineError("No YouTube match.")))
    assert app_module.serve_queue_once() == "made"
    assert calls[-1] == ("queue.mjs", "finish", "q1", "failed", "No YouTube match.")

    monkeypatch.setattr(pipeline, "run", lambda r, p: {"video_id": "abcdefghijk", "rows": []})
    monkeypatch.setattr(app_module, "node_script", lambda *args, timeout=120: sp.CompletedProcess(args, 1, "", "store down")
                        if args[0] == "sync.mjs" else fake_node(*args))
    assert app_module.serve_queue_once() == "made"  # made, but the upload failed: the website must not hear "done"
    assert calls[-1][:4] == ("queue.mjs", "finish", "q1", "failed") and "upload failed" in calls[-1][4]
    monkeypatch.setattr(app_module, "node_script", fake_node)

    calls.clear()
    nxt[0] = "null"
    assert app_module.serve_queue_once() == "empty" and calls == [("queue.mjs", "next")]

    calls.clear()
    assert app_module.busy.acquire(blocking=False)
    try:
        assert app_module.serve_queue_once() == "busy" and calls == []  # a local song is being made: no check spent
    finally:
        app_module.busy.release()


def test_a_song_whose_upload_failed_is_not_reported_as_done(monkeypatch):
    import subprocess as sp
    calls = []

    def fake_node(*args, timeout=120, stdin=None):
        calls.append(args)
        if args[:2] == ("queue.mjs", "next"):
            return sp.CompletedProcess(args, 0, '{"id": "q1", "artist": "Clairo", "title": "Sofia", "duration": 188}', "")
        return sp.CompletedProcess(args, 1 if args[0] == "sync.mjs" else 0, "", "store down")

    monkeypatch.setattr(app_module, "node_script", fake_node)
    monkeypatch.setattr(pipeline, "run", lambda request, progress: {"video_id": "abcdefghijk", "rows": []})
    assert app_module.serve_queue_once() == "made"
    told = [c for c in calls if c[:2] == ("queue.mjs", "finish")]
    assert [c[2:4] for c in told] == [("q1", "failed")]
    assert "upload" in told[0][4]
    assert app_module.busy.acquire(blocking=False)  # and the next song can be made
    app_module.busy.release()


def test_a_script_that_takes_too_long_is_a_failure_not_a_crash():
    out = app_module.node_script("edit.mjs", "apply", timeout=0.001, stdin="{}")  # Node alone takes longer to start
    assert out.returncode != 0
    assert (out.stdout or "").strip() == "" and isinstance(out.stderr, str)  # callers log it


def test_playlists_that_cannot_be_read_are_an_error_not_an_empty_list(monkeypatch, tmp_path):
    fake = (app_module.ROOT / "tests" / "helpers" / "fake_blob.mjs").as_uri()
    monkeypatch.setenv("NODE_OPTIONS", f"--import={fake}")
    monkeypatch.setenv("FAKE_STORE", str(tmp_path))
    monkeypatch.setenv("BLOB_READ_WRITE_TOKEN", "fake")
    assert client.get("/api/playlists").json() == {"playlists": [], "etag": None}  # the store is up and holds none
    monkeypatch.setenv("FAKE_DOWN", "1")
    r = client.get("/api/playlists")
    assert r.status_code == 502 and r.json()["detail"]


def test_playlists_round_trip_through_the_local_file(monkeypatch, tmp_path):
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    monkeypatch.setenv("STRUM_PLAYLISTS_FILE", str(tmp_path / "playlists.json"))
    first = client.get("/api/playlists").json()
    assert first == {"playlists": [], "etag": None}
    lists = [{"id": "p1", "name": " Warm-up ", "songs": ["CGj85pVzRJs", "CGj85pVzRJs", "3-DteAHyRnI"]}]
    saved = client.put("/api/playlists", json={"playlists": lists, "etag": first["etag"]})
    assert saved.status_code == 200
    again = client.get("/api/playlists").json()
    assert again["playlists"] == [{"id": "p1", "name": "Warm-up", "songs": ["CGj85pVzRJs", "3-DteAHyRnI"]}]
    assert again["etag"] == saved.json()["etag"]
    # a stale version is refused instead of overwriting the newer one
    assert client.put("/api/playlists", json={"playlists": [], "etag": "stale"}).status_code == 409
    assert client.put("/api/playlists", json={"playlists": [{"id": "p1", "name": "x", "songs": ["../../etc"]}],
                                              "etag": again["etag"]}).status_code == 422
    assert client.get("/api/playlists").json()["playlists"][0]["name"] == "Warm-up"


def test_settings_round_trip_and_the_newest_change_wins(monkeypatch, tmp_path):
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    monkeypatch.setenv("STRUM_SETTINGS_FILE", str(tmp_path / "settings.json"))
    put = lambda songs: client.put("/api/settings", json={"songs": songs})  # noqa: E731
    one = {"capo": 2, "transpose": 0, "easy": True, "parts": [{"name": "Chorus", "time": 12.5}], "at": 2000}
    assert client.get("/api/settings").json() == {"songs": {}}
    assert put({"CGj85pVzRJs": one}).json() == {"songs": {"CGj85pVzRJs": one}}
    assert put({"CGj85pVzRJs": one | {"capo": 5, "at": 1000}}).json()["songs"]["CGj85pVzRJs"]["capo"] == 2  # older: ignored
    other = {"capo": 0, "transpose": -1, "easy": False, "parts": None, "at": 1500}
    put({"3-DteAHyRnI": other})
    assert client.get("/api/settings").json() == {"songs": {"CGj85pVzRJs": one, "3-DteAHyRnI": other}}


def test_settings_saved_at_the_same_moment_all_succeed(monkeypatch, tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    monkeypatch.setenv("STRUM_SETTINGS_FILE", str(tmp_path / "settings.json"))
    save = lambda i: client.put("/api/settings", json={"songs": {"CGj85pVzRJs": {"capo": i, "transpose": 0, "at": i + 1}}}).status_code  # noqa: E731
    with ThreadPoolExecutor(6) as pool:
        assert list(pool.map(save, range(6))) == [200] * 6
    assert [f.name for f in tmp_path.iterdir()] == ["settings.json"]  # no temp files left


def test_settings_that_cannot_be_read_are_an_error(monkeypatch, tmp_path):
    fake = (app_module.ROOT / "tests" / "helpers" / "fake_blob.mjs").as_uri()
    monkeypatch.setenv("NODE_OPTIONS", f"--import={fake}")
    monkeypatch.setenv("FAKE_STORE", str(tmp_path))
    monkeypatch.setenv("BLOB_READ_WRITE_TOKEN", "fake")
    assert client.get("/api/settings").json() == {"songs": {}}
    monkeypatch.setenv("FAKE_DOWN", "1")
    assert client.get("/api/settings").status_code == 502
    assert client.put("/api/settings", json={"songs": {}}).status_code == 502


def test_chord_edits_rewrite_the_sheet_files(monkeypatch, tmp_path):
    import json
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    vid = "abcdefghijk"
    (tmp_path / vid).mkdir()
    doc = {"video_id": vid, "url": "https://www.youtube.com/watch?v=" + vid, "title": "T", "artist": "A", "duration": 10,
           "bpm": 100, "beats_per_bar": 4, "strum": "D", "language": "en", "rows": [
               {"type": "lyrics", "start": 1.0, "end": 3.0, "words": [
                   {"text": "My", "start": 1.0, "chords": [{"name": "G", "time": 1.0}]},
                   {"text": "friends", "start": 1.5, "chords": []}]}]}
    (tmp_path / vid / "sheet.json").write_text(json.dumps(doc))
    r = client.put(f"/api/songs/{vid}/chords", json={"ops": [{"row": 0, "word": 1, "names": ["C"]}]})
    assert r.status_code == 200
    saved = json.loads((tmp_path / vid / "sheet.json").read_text())
    assert saved["rows"][0]["words"][1]["chords"] == [{"name": "C", "time": 1.5}]
    assert "C" in (tmp_path / vid / "sheet.txt").read_text() and (tmp_path / vid / "sheet.html").is_file()
    assert client.put(f"/api/songs/{vid}/chords", json={"ops": [{"row": 0, "word": 0, "names": ["<x>"]}]}).status_code == 422
    assert client.put("/api/songs/zzzzzzzzzzz/chords", json={"ops": []}).status_code == 404


def edit_with_a_website(monkeypatch, tmp_path, local_edited, website):
    """Adds a C over "friends" on the Mac while the website is connected. website: its answer to the pull,
    (returncode, sheet). Returns (the answer to the page, the scripts that ran, the song's folder)."""
    import json, subprocess as sp
    monkeypatch.setenv("BLOB_READ_WRITE_TOKEN", "fake")
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    vid, real, calls = "abcdefghijk", app_module.node_script, []
    folder = tmp_path / vid
    folder.mkdir()
    (folder / "sheet.json").write_text(json.dumps(website_sheet("G", local_edited)))

    def node(*args, timeout=120, stdin=None):
        calls.append((*args, timeout) if args[1] == "pull" else args)
        if args[1] == "pull":
            return sp.CompletedProcess(args, website[0], json.dumps(website[1]) if website[1] else "", "offline")
        if args[0] == "sync.mjs":
            return sp.CompletedProcess(args, 0, "", "")
        return real(*args, timeout=timeout, stdin=stdin)

    monkeypatch.setattr(app_module, "node_script", node)
    r = client.put(f"/api/songs/{vid}/chords", json={"ops": [{"row": 0, "word": 1, "names": ["C"]}]})
    assert calls[0] == ("edit.mjs", "pull", vid, 20)
    return r, [c[:2] for c in calls[1:]], folder


def website_sheet(chord, edited):
    vid = "abcdefghijk"
    return {"video_id": vid, "url": "https://www.youtube.com/watch?v=" + vid, "title": "T", "artist": "A", "duration": 10,
            "bpm": 100, "beats_per_bar": 4, "strum": "D", "language": "en", "rows": [{"type": "lyrics", "start": 1.0, "end": 3.0, "words": [
                {"text": "My", "start": 1.0, "chords": [{"name": chord, "time": 1.0}]},
                {"text": "friends", "start": 1.5, "chords": []}]}]} | ({"edited": edited} if edited else {})


@pytest.mark.parametrize("local_edited", [100, None])
def test_an_edit_on_top_of_a_newer_sheet_from_the_website_is_refused(monkeypatch, tmp_path, local_edited):
    import json
    newer = website_sheet("Em7", 200)
    r, ran, folder = edit_with_a_website(monkeypatch, tmp_path, local_edited, (0, newer))
    assert r.status_code == 409 and r.json()["detail"]
    assert json.loads((folder / "sheet.json").read_text()) == newer  # the Mac has caught up: a reload shows it
    assert "Em7" in (folder / "sheet.txt").read_text() and "Em7" in (folder / "sheet.html").read_text()
    assert all(script != "sync.mjs" for script, _ in ran)  # nothing was uploaded


@pytest.mark.parametrize("website", [(1, None), (0, "same"), (0, "older"), (0, "never edited")],
                         ids=["offline", "same", "older", "never edited"])
def test_an_edit_goes_on_when_the_website_has_nothing_newer(monkeypatch, tmp_path, website):
    import json
    edited = {"same": 100, "older": 50, "never edited": None}
    answer = (website[0], website_sheet("Em7", edited[website[1]]) if website[1] else None)
    r, ran, folder = edit_with_a_website(monkeypatch, tmp_path, 100, answer)
    assert r.status_code == 200
    words = json.loads((folder / "sheet.json").read_text())["rows"][0]["words"]
    assert [[c["name"] for c in w["chords"]] for w in words] == [["G"], ["C"]]
    assert ran[-1] == ("sync.mjs", "--sheet")


def test_queue_pulls_a_sheet_edited_on_the_website(monkeypatch, tmp_path):
    import json, subprocess as sp
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    vid = "abcdefghijk"
    (tmp_path / vid).mkdir()
    edited = {"video_id": vid, "url": "u", "title": "T", "artist": "A", "bpm": 90, "beats_per_bar": 4, "strum": "D",
              "language": "en", "rows": []}
    calls = []

    def fake_node(*args, timeout=120, stdin=None):
        calls.append(args)
        if args[:2] == ("queue.mjs", "next"):
            return sp.CompletedProcess(args, 0, json.dumps({"id": "q2", "type": "pull", "video_id": vid}), "")
        if args[:2] == ("edit.mjs", "pull"):
            return sp.CompletedProcess(args, 0, json.dumps(edited), "")
        return sp.CompletedProcess(args, 0, "", "")

    monkeypatch.setattr(app_module, "node_script", fake_node)
    assert app_module.serve_queue_once() == "made"
    assert json.loads((tmp_path / vid / "sheet.json").read_text()) == edited
    assert calls[-2:] == [("sync.mjs", "--text", vid), ("queue.mjs", "finish", "q2", "done", vid)]


def test_cancel_stops_a_running_job_and_frees_the_lock(monkeypatch):
    def fake(request, progress):
        while True:  # stands in for the pipeline: progress is its cancel check
            progress(1, "Separating stems")
            time.sleep(0.01)

    job_id = start(monkeypatch, fake)
    assert client.get(f"/api/songs/{job_id}").json()["status"] == "running"
    assert client.post(f"/api/songs/{job_id}/cancel").status_code == 200
    body = wait_done(job_id)
    assert (body["status"], body["error"], body["sheet"]) == ("cancelled", None, None)
    done = start(monkeypatch, lambda request, progress: {})  # not 409: the lock was released
    assert wait_done(done)["status"] == "done"
    assert client.post(f"/api/songs/{done}/cancel").json()["status"] == "done"  # too late: it stays as it ended
    assert client.post("/api/songs/unknown/cancel").status_code == 404


def song_on_disk(tmp_path, vid="abcdefghijk"):
    import json
    (tmp_path / vid).mkdir()
    (tmp_path / vid / "sheet.json").write_text(json.dumps({"video_id": vid, "title": "T", "artist": "A", "rows": []}))
    return vid


def test_delete_moves_the_song_to_the_trash_and_out_of_playlists(monkeypatch, tmp_path):
    import json
    synced = []
    monkeypatch.setattr(app_module, "sync", lambda *ids: synced.append(ids))
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    monkeypatch.setenv("STRUM_PLAYLISTS_FILE", str(tmp_path / "playlists.json"))
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    vid = song_on_disk(tmp_path)
    lists = [{"id": "p1", "name": "Warm-up", "songs": [vid, "3-DteAHyRnI"]}, {"id": "p2", "name": "Other", "songs": []}]
    assert client.put("/api/playlists", json={"playlists": lists, "etag": None}).status_code == 200

    r = client.delete(f"/api/songs/{vid}")
    assert r.status_code == 200 and r.json() == {"trashed": f"data/trash/{vid}"}
    assert not (tmp_path / vid).exists()
    assert json.loads((tmp_path / "trash" / vid / "sheet.json").read_text())["title"] == "T"  # recoverable
    assert client.get("/api/library").json() == []  # the trash is not a song
    assert [p["songs"] for p in client.get("/api/playlists").json()["playlists"]] == [["3-DteAHyRnI"], []]
    assert synced == [()]  # the website's library index is rewritten; no song is re-uploaded
    assert client.delete(f"/api/songs/{vid}").status_code == 404
    (tmp_path / "trash" / "sheet.json").write_text("{}")  # so only the id check can refuse it
    assert client.delete("/api/songs/trash").status_code == 404

    monkeypatch.setattr(app_module, "node_script", lambda *a, **kw: __import__("subprocess").CompletedProcess(a, 1, "", "down"))
    song_on_disk(tmp_path)  # made again and deleted again: the older trashed copy is replaced
    assert client.delete(f"/api/songs/{vid}").status_code == 200  # playlists unreachable: the song still goes
    assert not (tmp_path / vid).exists() and (tmp_path / "trash" / vid).is_dir()


def test_remake_forces_the_pipeline_and_blocks_delete_meanwhile(monkeypatch, tmp_path):
    monkeypatch.setattr(pipeline, "DATA", tmp_path)
    monkeypatch.delenv("BLOB_READ_WRITE_TOKEN", raising=False)
    vid = song_on_disk(tmp_path)
    seen, gate = [], threading.Event()

    def fake(request, progress):
        seen.append(request)
        gate.wait(5)
        return {"video_id": vid, "rows": [1]}

    monkeypatch.setattr(pipeline, "run", fake)
    try:
        job_id = client.post(f"/api/songs/{vid}/remake").json()["id"]
        assert client.get(f"/api/songs/{job_id}").json()["video_id"] == vid
        assert client.delete(f"/api/songs/{vid}").status_code == 409  # or the new sheet would bring it back
        assert client.post(f"/api/songs/{vid}/remake").status_code == 409  # one job at a time
    finally:
        gate.set()
    assert wait_done(job_id)["sheet"] == {"video_id": vid, "rows": [1]}
    assert seen == [{"url": "https://www.youtube.com/watch?v=" + vid, "artist": "A", "title": "T", "art": "", "force": True}]
    assert client.post("/api/songs/zzzzzzzzzzz/remake").status_code == 404
    assert client.delete(f"/api/songs/{vid}").status_code == 200  # finished: it can go


def test_other_sites_cannot_use_the_local_server(monkeypatch):
    monkeypatch.setattr(pipeline, "run", lambda request, progress: {})
    body = {"url": "https://youtu.be/CGj85pVzRJs"}
    # DNS rebinding: another site's name pointed at 127.0.0.1
    assert client.get("/api/library", headers={"Host": "evil.example:8000"}).status_code == 400
    # a form or fetch posted from another site
    assert client.post("/api/songs", json=body, headers={"Origin": "https://evil.example"}).status_code == 403
    assert client.post("/api/songs/CGj85pVzRJs/remake", headers={"Origin": "null"}).status_code == 403
    # Strum's own page still works, under either local name
    wait_done(client.post("/api/songs", json=body, headers={"Origin": "http://127.0.0.1:8000"}).json()["id"])
    assert client.get("/api/library", headers={"Host": "localhost:8000"}).status_code == 200
