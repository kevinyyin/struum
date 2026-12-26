# Slow down and sections: implementation plan (stage 1)

**Goal:** Play a song at 50 to 100% speed, and jump to or loop a verse or chorus by its name in the sheet.

**Architecture:** `static/sections.js` is pure logic: sheet rows in, named row ranges out. `static/app.js` draws the names, the timeline's gaps and the speed menu, and reuses the loop it has. No server change and nothing saved.

**Spec:** `docs/superpowers/specs/2026-12-26-learning-songs-design.md`, stage 1. The owner picked section names in the sheet (picture B) on 2026-12-26 and said to build, so this runs in one session. No commits until the owner asks.

## Constraints

- No build step, no new packages; the same files work on the website.
- A new song always starts at 100%. The song's audio never goes through Web Audio.
- Many Lines test (layout.e2e) still passes. No sideways scrolling at 320px. One white button in the dock besides a loop that is on.
- A song with no repeated block keeps today's labels: Intro, Instrumental, Outro.

## Review focus

- No lyrics, or one line: no error, no invented verse. Task 1.
- Chinese lyrics (one character a word): choruses found too. Task 1.
- Speed after the audio link expires and loads again: stays as set. Task 3.
- Timeline: a gap must not shift where a tap lands. Task 2.
- A line that is looped by hand inside a chorus: the chorus's own loop button is not lit. Task 2.

## Tasks

1. **`sections(rows) -> [{name, from, to}]`** (row numbers, inclusive, in order, never overlapping). Test: `tests/sections.test.mjs`. Then read the result for all saved songs.
2. **Names in the sheet.** `drawRows` puts a `.label` with a name button (`.jump`) and a loop button before each section; `drawLoop` lights the one that matches; `buildTrack` marks `.cut`. Test: `tests/e2e/practice.e2e.mjs`.
3. **Speed.** `#rate` in the dock, `#speed-menu` built with `choices()`, `setSpeed(v)` sets `playbackRate` and `defaultPlaybackRate`; `renderSheet` sets 1; the star view's note shows it. Test: same file.
4. **Docs and whole suite.** README, DESIGN.md, PRODUCT.md, spec; `pytest`, unit and browser tests; look at real songs.
