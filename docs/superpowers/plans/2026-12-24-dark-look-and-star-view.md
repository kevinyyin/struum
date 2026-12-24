# Dark look with themes, and star view: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the eight-paint look with one dark look and five selectable backgrounds, then add a full-screen view where each sung word lights a star.

**Architecture:** `static/themes.js` draws the backgrounds as SVG, turns the chosen one into a bitmap once, and hands it to CSS as `--sky`. `static/stars.js` is pure logic plus canvas drawing (song time in, picture out). `static/starview.js` owns the star view's own page elements. `static/app.js` stays the only place that knows about songs, playlists, audio and history, and calls the other two.

**Tech Stack:** Plain ES modules, CSS, canvas 2D, `node --test`, FastAPI (unchanged).

**Spec:** `docs/superpowers/specs/2026-12-24-black-look-and-star-view-design.md`

The owner said to go ahead and build, so this runs natively in one session. **No commits until the owner asks**; each task ends with its checks instead.

## Global Constraints

- No build step, no new packages. Static files must also work on the hosted copy.
- Text contrast 4.5 or more and timeline 3 or more, on the brightest part of every theme.
- Text colours: white `#ffffff`, soft `#bcc0d8`, rest `#a2a6c0`, track `#8488aa`, menu `#1a1c2b`, in tune `#a5dcc0`, error `#ffb4a8` on `#3a1512`, dark text on white `#0a0b14`.
- Weights: 400, 500, 600 only.
- Themes in this order: `dusk`, `night`, `aurora`, `nebula`, `spotlight`. Default and fallback `dusk`. Saved as `strum_theme`.
- Star view scene limits: 15 words wide, 14 upright phone (width under 600), 12 phone on its side (height under 500).
- Touch targets 44px. Focus ring white, 3px. Reduced motion respected.
- `sheet.py`'s exported page does not change.

## Review Focus

- A saved theme that no longer exists (someone picked Campfire in a mock-up): Dusk glow, no blank page. Task 1.
- Blocked `localStorage`: themes and star view still work, nothing is remembered. Uses `store` in app.js. Task 2.
- A playlist moves on while the star view is open, then Back: the sheet of the song now playing, not the first one, and the music does not stop. Task 5.
- A song with chords only, or words with no gap between lines: no crash, last word still shown. Task 3.
- Window resized or phone turned while the star view plays: stars are laid out again for the new size. Task 4.

---

### Task 1: Themes

**Files:** Create `static/themes.js`, `tests/themes.test.mjs`

**Interfaces (produces):**
- `THEMES: {id: {name, top}}` (`top` = colour of the top edge, for the browser bar)
- `themeId(saved) -> id` (`dusk` for anything unknown)
- `scene(id, w, h, big = 1) -> string` (an SVG document)
- `swatch(id) -> string` (CSS `url(...)` for the picker)
- `constellation(songId, w, h) -> string` (CSS `url(...)`, same song same picture)
- `paintTheme(id) -> Promise<void>` (browser only: sets `--sky`, `--sky-size` and the theme-color meta; redraws after a resize; the newest call wins)

- [x] Tests: the five ids in order; `themeId("campfire")`, `themeId(null)`, `themeId("toString")` give `dusk`; `scene` is the same twice and parses as one `<svg>` for all five at 375x780, 1280x800 and 812x375 with no `NaN` or `undefined`; `constellation` is the same twice for one song and differs between two.
- [x] Contrast test: every stop colour a scene can reach is checked in the browser in Task 2, since Node has no SVG renderer.
- [x] Move the five drawings from `static/skies-demo.js`. `paintTheme` renders the SVG to a canvas, then a PNG blob, so chord changes never redraw filters; if that fails it uses the SVG itself.

### Task 2: The dark look on every screen

**Files:** Rewrite `static/style.css`. Modify `static/index.html`, `static/app.js`, `static/manifest.webmanifest`, `scripts/icon.html`, `static/icons/*.png`

**Interfaces (consumes):** Task 1. **(produces):** `drawThemes()`, menus closed by `closeMenu()`, CSS variables `--ink --soft --rest --track --raised --control --menu --night --sky --sky-size`.

- [x] Remove `PAINTS`, `mixPaints`, `paintOf` and every `--p`/`--paint-*`. Playlist strips use the first six songs' covers (300px version). The new-song dot goes before the name. The Keep playing card gets `constellation(id)`.
- [x] `#songs-view` becomes the Look button with a sheet: "Show songs as" (Covers, List) and "Theme". `#more-menu` gets "Theme". Both pickers are native radio inputs, so arrows and screen readers work without extra code. Escape and a tap outside close them; picking does not.
- [x] Panel, dock and phone nav are opaque pieces of the same background, lined up with `--sky-size`, not `background-attachment: fixed` (iPhones ignore it).
- [x] Browser check: all screens at 375x812, 812x375 and 1280x800; contrast measured on rendered pixels in all five themes; console clean; `node --test tests/*.mjs` and pytest pass.

### Task 3: Star logic

**Files:** Create `static/stars.js`, `tests/stars.test.mjs`

**Interfaces (produces):**
- `wordLimit(w, h) -> 15 | 14 | 12`
- `songLines(sheet, name) -> [{solo, words: [{text, start, chord, held, space, big}], start, end}]` where `name(chord) -> string`
- `cutScenes(lines, cap, songEnd) -> {scenes: [{solo, stars: [{w}], start, last, end, hide}], texts: [{solo, words, show}]}`
- `placeScene(scene, n, {W, H, play}, measure)` where `measure(text, size) -> width`; sets `x, y, up, size, rest, r, box, swell` on each star
- `drawScenes(g, scenes, t, {still})`

- [x] Tests, with a made-up English song, a made-up Chinese song, a chords-only song and a 32-word line, at 1280x800, 375x812 and 812x375: no scene over its limit; every word appears once and in order; no two resting boxes overlap; `hide >= last + .35`; the last scene hides before the song ends; the same input gives the same positions; a word held 1s gets a bigger size than one held .1s; the 32-word line splits evenly.
- [x] Port from `static/stars-demo.html`. Drift follows song time, not the clock. With `still`: no streaks, ripple, swelling or drift.

### Task 4: Star view page

**Files:** Create `static/starview.js`. Modify `static/index.html` (`<dialog id="stars">`), `static/style.css`

**Interfaces (produces):** `starView({audio, store, shape, seek, toggle, close}) -> {open(), close(), isOpen(), watching(), song({sheet, title, artist, name, duration}), chord(now, next), note({capo, loop, message}), draw(t)}`

- [x] Play and Watch (saved as `strum_stars`), tap the chord for its diagram (saved as `strum_star_shape`), controls that fade after 2.5s of playing and never while focused by keyboard, timeline, close button.
- [x] Draws only when `draw(t)` is called and the view is open. Lays out a scene the first time it is needed.

### Task 5: Star view in the app

**Files:** Modify `static/app.js`, `static/index.html`

- [x] Star button left of More, V key, Escape, close button and Back. Not while editing. Opening adds one history entry, marked, so Back closes the view.
- [x] `highlight(t)` calls `stars.draw(t)`; the sheet behind stops scrolling while the view is open and jumps to the current line on close.
- [x] A playlist moving on replaces the marked entry. In Watch it does not stop for the capo; in Play the message takes the lyric line's place.
- [x] Browser check with real songs: English, Chinese, long solos, a loop, a playlist change then Back, resize, reload with the view open.

### Task 6: Records and clean-up

**Files:** Modify `DESIGN.md`, `PRODUCT.md`, `README.md`, `.impeccable/design.json`. Delete `static/stars-demo.html`, `static/screens-demo.html`, `static/skies-demo.js`

- [x] Docs describe the new look, star view, themes and V key, and record that the owner replaced Paint chips.
- [x] One fresh reviewer reads the whole change. Fix what is real, then run every test again.
