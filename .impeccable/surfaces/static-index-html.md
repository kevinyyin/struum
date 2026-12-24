---
version: 1
slug: "static-index-html"
primary_target: "static/index.html"
related_targets: ["static/style.css","static/app.js","static/spotify.js"]
---

> Superseded on 2026-12-24. The owner replaced "Paint chips" with one dark look and five themes, so the "no dark screen" limit and the direction contract below no longer hold. DESIGN.md and docs/superpowers/specs/2026-12-24-black-look-and-star-view-design.md are current.

## Scope and mode

Every page of Strum (songs, playlists, add a song, tuner, song in progress, passcode, song sheet). Mode: operate. Code-led, from the owner's pick "Paint chips" (sketch: .impeccable/mocks/decision/model-pick.html).

## Audience and job

One guitarist, hands on the guitar, phone on a stand or desk first, MacBook second, in ordinary room light. Read the chord sounding now, the next one and the current line at a glance. Capo stays within reach while the sheet scrolls. Keyboard shortcuts stay.

## Constraints from the owner

No techy look, no busy look, no dark screen. Plain is fine. Old look (cream, honey, teal, small type) is what to move away from.

## Direction contract

- **THESIS:** Every song is painted its own colour, and the chord you play now fills the top of the screen. Refuses the chord site's wall of small text and the grey music-app shell.
- **OWN-WORLD:** Eight flat 1960s guitar-finish pastels on white, one blue-black ink, Figtree in heavy weights. Covers sit on paint swatches; playlists are strips of their songs' paints. Unpainted means not made yet. No gradients, no shadows except menus.
- **STORY:** Pick a painted song, see its chords and capo, press play, read chord, next chord and line without hunting; loop a hard part.
- **FIRST VIEWPORT:** Song on a phone: painted panel with rounded lower corners holding back, title, more, the chord now at 84px with its diagram and the next chord at right; the sheet on a pale tint of the same paint, current line full ink with the sounding chord in an ink pill; fixed dock with timeline, capo stepper, 64px ink play button, size, loop. Mac: the same panel becomes a full-height left column that also holds the player.
- **FORM:** Electric-guitar custom colour (paint) chart, candidate 1 of my first grounded list, chosen by the owner after a re-roll; seed:4eee59a2fa0017ca
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Signature move

Paint as identity and state: the page takes the song's paint, the panel's big chord changes with the music, the tuner turns mint when the string is in tune, a song in progress fills five chips.
