---
name: Strum
description: A guitar chord sheet timed to the recording. Every song has its own paint colour.
colors:
  ink: "#17202b"
  grey: "#5b6470"
  white: "#ffffff"
  white-60: "rgb(255 255 255 / .6)"
  bare: "#eef1f4"
  line: "#e3e7ec"
  red: "#a3261c"
  red-tint: "#fbdcd8"
  paint-0: "#a8d4ea"
  paint-1: "#f7b9b4"
  paint-2: "#f8dc7a"
  paint-3: "#a5dcc0"
  paint-4: "#c9c2ee"
  paint-5: "#f9b288"
  paint-6: "#9fcdf5"
  paint-7: "#d5e08a"
typography:
  tuner-note:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "168px"
    fontWeight: 850
    lineHeight: 1
    letterSpacing: "-.04em"
  chord-now:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "84px"
    fontWeight: 850
    lineHeight: 1
    letterSpacing: "-.04em"
  chord-now-wide:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "148px"
    fontWeight: 850
    lineHeight: 1
    letterSpacing: "-.04em"
  chord-next:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-.02em"
  page-title:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "38px"
    fontWeight: 850
    lineHeight: 1.05
    letterSpacing: "-.03em"
  page-title-wide:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 850
    lineHeight: 1.05
    letterSpacing: "-.03em"
  section-title:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 850
    lineHeight: 1.15
    letterSpacing: "-.02em"
  lyric:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.25
  lyric-large:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.25
  chord:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    lineHeight: 1
  song-name:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 750
    lineHeight: 1.25
  body:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.4
  control:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
  small:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.4
  tab-label:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.2
rounded:
  cover-sm: "6px"
  cover: "10px"
  chip: "12px"
  tile: "14px"
  swatch: "16px"
  card: "20px"
  control: "22px"
  menu: "26px"
  panel: "28px"
  full: "50%"
spacing:
  control-gap: "8px"
  row-gap: "14px"
  edge: "20px"
  sheet-edge: "22px"
  panel: "24px"
  edge-wide: "48px"
  sheet-edge-wide: "56px"
components:
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  button-on-paint:
    backgroundColor: "{colors.white-60}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  button-on-paint-hover:
    backgroundColor: "{colors.white}"
  button-on-white:
    backgroundColor: "{colors.bare}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  icon-button:
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "44px"
  icon-button-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
  play-button:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.full}"
    size: "64px"
  capo-stepper:
    backgroundColor: "{colors.white-60}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "44px"
  field:
    backgroundColor: "{colors.bare}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "25px"
    padding: "0 3px 0 18px"
    height: "50px"
  tab-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  chord-sounding:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.chord}"
    rounded: ".45em"
    padding: ".3em .45em"
  swatch:
    backgroundColor: "{colors.paint-0}"
    rounded: "{rounded.swatch}"
  swatch-unpainted:
    backgroundColor: "{colors.bare}"
    rounded: "{rounded.tile}"
    size: "64px"
  menu:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.menu}"
    padding: "10px"
  error-message:
    backgroundColor: "{colors.red-tint}"
    textColor: "{colors.red}"
    rounded: "{rounded.control}"
    padding: "8px 6px 8px 20px"
---

# Design System: Strum

## Overview

**Creative North Star: "Paint Chips"**

Every song is painted its own colour. The colours are eight flat pastels in the style of 1960s guitar finishes, on white, with one blue-black ink and one typeface, Figtree. A cover sits on a swatch of its song's paint. A playlist is a strip of its songs' paints. Open a song and the whole page takes its paint, with the chord you play now set very large in a painted panel.

The page is read from a phone on a stand, or a MacBook at arm's length, with both hands on the guitar. So the current chord, the next chord and the current line are the strongest things on the song page. Hierarchy comes from size, weight and ink.

The owner's limits: no techy look, no busy look, no dark screen. Plain is fine.

**Key Characteristics:**
- White pages, flat pastel paint, one ink.
- One paint per song, the same on every page.
- Ink is the only strong colour. It marks the main action, the thing that is on, and the chord sounding now.
- One typeface in heavy weights.
- Round controls, at least 44px tall, with a few exceptions listed under Layout.
- No gradients. Shadows only on things that open over the page.

## Colors

Eight pastels of similar lightness, so the same ink reads on all of them.

### Primary
- **Ink** (`ink`): all main text, primary buttons, the play button, selected tabs, pressed icon buttons, the sounding chord, the played part of the timeline, the focus ring and text selection. Hover on an ink button mixes in 16% white.

### Secondary
The song paints. In CSS they are `--paint-0` to `--paint-7`.
- **Ice blue** (`paint-0`): also `--blue`. The passcode page, the tuner at rest and the app icon.
- **Shell pink** (`paint-1`).
- **Butter yellow** (`paint-2`): also `--yellow`. The tuner while it hears a string, and a queued song's label.
- **Mint** (`paint-3`): also `--mint`. The tuner when the string is in tune, and "Open sheet" for a song already made.
- **Lilac** (`paint-4`).
- **Peach** (`paint-5`): also `--peach`. A song in progress: its panel, and the link in the wide top bar.
- **Sky blue** (`paint-6`).
- **Pear green** (`paint-7`).

### Neutral
- **White** (`white`): the page everywhere except an open song and the passcode page. Also menus, the chord popover, and fields on paint.
- **Bare grey** (`bare`): a swatch with no paint, controls and fields on white, row hover, and the playlist panel.
- **Grey** (`grey`): second lines, placeholders and tabs that are not selected, on white or bare grey only.
- **Line grey** (`line`): the hairline above the phone tab bar.
- **White 60%** (`white-60`): secondary controls on paint. Hover is full white. Weaker washes of white mark a hovered line (35%), the empty song steps and the tuner meter (45%), and a hovered chord (80%).
- **Error red** (`red`) on **red tint** (`red-tint`): the error message and an invalid chord name.

### Derived from the paint
`--p` is the paint of what you are looking at. `show()` in app.js sets it on the body for an open song. Each swatch, card and strip sets its own. Everything else is mixed from it in CSS with `color-mix`:
- **Page tint** (`--tint`): 42% paint in white on phones, 24% on wide screens.
- **Soft ink** (`--soft`): 76% ink in the paint, for second lines on paint. 80% on the song-in-progress panel.
- **Resting sheet text**: 72% ink in the paint. The next sung line, the one you read ahead to, is 90%.
- **Unplayed timeline**: 53% ink in the paint, which is 3:1 against both the paint and the played part.
- **Idle tuner text**: 65% ink in the paint.

`--soft` and `--tint` are worked out on the body. A new painted area that sets its own `--p` keeps the body's `--soft` unless it sets that too, as `.keep` and `.job` do.

### Named Rules
**The Song Paint Rule.** The paint comes from the song's id. `mixPaints()` goes through the library from oldest to newest and moves a song on to the next paint when one of the two songs before it has the same one. So a new song never repaints an older one. Deleting a song or making it again can, because the order changes. Take a song's paint from `paintOf(id)`, never from its place in a list.

**The Bare Rule.** A swatch with no paint means the song is not made yet.

**The One Ink Rule.** Ink is the only strong colour. Paint carries identity and state, and ink carries action.

**The Contrast Rule.** Text is at least 4.5:1. The lowest values across the eight paints: ink on paint 9.2, soft ink on paint 5.3, resting text on the tint 6.7, resting text on a looped line 4.8. Grey is 6.0 on white and 5.3 on bare grey. The one exception is the idle tuner text, 4.2 at 84px. Check a new paint against all of these before adding it.

## Typography

**Font:** Figtree, variable, weights 300 to 900, self-hosted in two files (Latin and Latin Extended). Chinese falls back to PingFang SC, PingFang TC and Hiragino Sans GB.

**Character:** Round and plain. Titles and chords are very heavy (800 to 850), controls 700, body text 500.

### Hierarchy
- **Tuner note** (850, 168px): the note you are playing. The dash before you start is 600 at 84px.
- **Chord now** (850, up to 84px on phones, up to 148px in the wide column, up to 72px in short wide windows): the chord sounding now.
- **Chord next** (800, up to 30px on phones, 40px wide): the next different chord.
- **Page title** (850, 38px, 44px wide, balanced wrap): one per page. The passcode page uses 76px and the song in progress 32px.
- **Section title** (850, 24px): "Add songs", "From Spotify", and the song name on the Keep playing card.
- **Song title in the panel**: 750 at 17px on one centred line on phones. 850 at 27px on up to two lines in the wide column.
- **Lyrics** (600): 19px on phones, 21px wide. The large sheet is 24px and 30px.
- **Chords over words** (800): 15px on phones, 16px wide. The large sheet is 17px and 20px. Lines with only chords use 1.15 times that.
- **Song name in lists** (750, 17px). **Artist and other second lines** (500, 15px).
- **Body** (500, 16px). Text fields are 16px or more, so iOS does not zoom in.
- **Small text**: phone tab labels 13px, times 14px with tabular numbers, the word "Capo" 12px, the shortcut line 13px.

### Named Rules
**The Root First Rule.** In the panel the root of the chord is large and the rest is .45em, so Cmaj7 reads as a big C. In the next chord, which is small already, the rest is .65em, so F#m never reads as F#. The name is sized to fit the room from its number of letters (`--n`) and never wraps.

**The Still Words Rule.** Every sheet line has the same weight. The current line goes to full ink and gets a .035em text stroke. That makes it look bolder without moving a word.

**The Large Sheet Rule.** The size button or S switches the sheet size. The choice is remembered. If it was never chosen, the first press of play turns the large sheet on.

## Layout

### Phones
The base layout is for a phone held upright.

A bar with four tabs (66px) sits at the bottom: Songs, Playlists, Tuner, Add. It is hidden while a song is open and on the passcode page. Pages have 20px sides, 16px at 380px and below.

An open song has three parts. The painted panel sticks to the top. The sheet scrolls under it. The dock is fixed at the bottom. The panel holds back, title and More, then the chord now, its diagram, and the next chord with its diagram. The dock holds the timeline, then the capo stepper, play, sheet size and loop.

Between the panel and the sheet, and scrolling away with it: artist, tempo and source link, transpose, Easiest capo, and tabs for the chord diagrams and the strumming.

### Wide
From 761px, or from 600px when the window is at most 500px high (a phone held sideways), the tabs become a 76px bar at the top with the Strum name on the left and an ink "Add a song" button on the right.

The panel becomes a full-height left column, 36vw between 376px and 460px. The player sits at its foot, on the same paint. The sheet takes the rest, up to 1000px, with 56px sides. Page sides are at least 48px. Pages are at most 1320px wide. Playlist, tuner and add pages are at most 860px.

Short wide windows drop the cover, the artist and the shortcut line, and put the chord now, its diagram and the next chord in one row.

### Lists
The song grid fills with columns of at least 150px, or 176px wide. Gaps are 20px by 14px, or 28px by 18px wide. The list view is one column of 64px swatches, at most 860px wide.

### Touch and safe areas
Buttons, fields and tabs are at least 44px tall. The 28px timeline has a 44px touch area. Smaller, on purpose: icon buttons in playlist rows are 40px wide, the capo buttons are 36px wide below 340px, and chords in edit mode are 40px tall. "Keep playing" is 40px, inside a card that is one link. Chords on the sheet are about 24px tall, inside a line that is itself a button.

`--top`, `--foot`, `--left` and `--right` hold the safe-area insets. The panel, dock, tab bar, menus and error message add them to their padding or position.

### Named Rules
**The Glance Rule.** The chord now, the next chord and the current line are readable without looking for them. The sounding chord is ink on the sheet as well as large in the panel. While the song plays, the sheet scrolls the current line to the middle of the clear space. After you scroll by hand it waits 4 seconds before it follows again.

**The Capo In Reach Rule.** The capo stepper is in the dock, so it stays in place while the sheet scrolls. Transpose is above the sheet and scrolls away.

**The Hanging Line Rule.** A lyric line that wraps continues 1em in from the left, so it does not read as a new line.

## Elevation & Depth

The page is flat. Panel, dock, cards and buttons have no shadow. Paint, tint and white separate them. The phone tab bar has a hairline above it.

### Shadow Vocabulary
- **Menu** (`0 12px 40px -8px rgb(23 32 43 / .45)`): the More and playlist menus.
- **Popover** (`0 12px 32px -10px rgb(23 32 43 / .4)`): the diagram that opens when you tap a chord.
- **Error** (`0 10px 28px -8px rgb(23 32 43 / .35)`): the error message.

Two inset `box-shadow` rings are outlines, not shadows: the empty menu checkbox (2px grey) and the sounding chord in edit mode (3px ink).

### Named Rules
**The Over The Page Rule.** Only a menu, the chord popover and the error message have a shadow.

## Shapes

Controls are full pills or circles: the radius is half the height (22px at 44px). Painted areas have large soft corners. Covers have small ones.

- **Panels** (28px): painted panels, and on phones the lower corners of the song panel and the upper corners of the edit bar. In the wide column both have square corners.
- **Menus** (26px on phones, 22px wide).
- **Keep playing card** (20px).
- **Swatches**: 16px in the grid, 14px in rows. The cover on it: 8px in the grid, 6px in rows, 10px when shown large.
- **Diagram tiles** (16px), **song steps** (12px), **chords in edit mode** (12px), **chord choices in the edit bar** (14px).
- **Sounding chord** (.45em).

Icons are inline SVG in the current colour, on a 24px grid with round caps and strokes of 2 to 2.4px. The three dots of More use 3.6px. Play and pause are filled.

The app icon is a guitar pick in ink, tilted 14 degrees to the left, on ice blue. Its source is `scripts/icon.html`.

## Components

### Buttons
Plain pills.
- **Primary:** ink with white text. "Keep playing", "Play from the start", "Start tuner", "Save", "Done". The big size is 52px tall.
- **Secondary on paint:** white 60%, full white on hover.
- **Secondary on white:** bare grey, with 14% ink mixed in on hover.
- **Icon button:** a 44px circle with no fill. Hover is 10% ink. Pressed is ink with a white icon.
- **Focus:** a 3px ink outline, 2px away. It moves inside the edge where it would be cut off.
- **Disabled:** 45% opacity, 30% for icon buttons.
- **Unavailable link** (Previous or Next at the end of a playlist): soft ink with no fill.

### Swatches and Song Lists
The signature of the library. In the grid a square cover sits at 62% of the width of its swatch (aspect 1.16), with the name and artist under it. In rows the swatch is 64px with a 9px border of paint around the cover. The cover grows 6% on hover in the grid.

The song you played last leads the Songs page as a painted card with a 108px cover (116px wide) and a "Keep playing" button. A 12px ink dot marks a new song. The dot breathes while a song is being made.

A playlist swatch is a strip of up to six paints. The playlist page has the same strip, 92px tall, on top of a bare grey panel.

### Chord Panel (signature)
The chord now is on the left with its diagram, and the next chord is at the right in soft ink. In the wide column the chord now has its own row above the diagrams. Before the song starts the panel shows the first chord. In a loop, the next chord after the last line is the loop's first chord.

### Chord Diagrams
Drawn by chords.js as black lines and coloured with the current text colour. Above the sheet each one sits on a white 60% tile, and the tile of the sounding chord turns to the song's paint. A slash chord with no diagram of its own shows the plain chord, with a note under it such as "Am7 shape".

### Sheet
Chords sit over the word where they change. They have no box at rest. The sounding chord is an ink pill with white text. Tapping a chord opens its diagram. Tapping the rest of the line jumps there. A looped line has a band of full paint across the sheet. Chinese characters join without a word gap.

### Dock
- **Timeline:** one segment per line, 6px tall, 10px on hover, 20px for looped lines. Played is ink. Drag across it to loop lines.
- **Capo stepper:** white 60% pill with minus, the number (850, 18px) and plus.
- **Play:** a 64px ink circle in the middle. It shrinks to 94% while pressed.
- **Size and loop:** icon buttons, ink when on.

Keyboard: Space plays, left and right move a line, L loops, Shift with an arrow makes the loop longer, minus and plus move the capo, S changes the size. The wide player shows this line, except on touch screens and in short windows.

### Edit Bar
Takes the dock's place while you edit chords. It is full paint, with a 52px play button, a white field, and the song's chords as white 60% buttons. On the sheet, chords become white 40px buttons. A changed chord turns to the paint, the one you are changing is ink, and the sounding one has a 3px ink ring. The add button has a dashed outline, the only dashed line in the app.

### Fields
A 50px bare grey pill with grey placeholder text. The ink submit button sits inside it. On paint and on the playlist panel the field is white. Focus is a 3px ink outline around the whole pill.

### Tabs and Navigation
Tabs are 44px pills. The selected one is ink with white text. In the phone tab bar the current page has ink text at weight 800 and the others are grey. There is no fill behind it.

### Menus
On phones a white sheet 10px from the sides and bottom. On wide screens it opens under the button, 270px wide. Options are 48px tall, 44px on wide screens.

### Error Message
A red tint pill fixed near the bottom, above the tab bar or the dock, up to 560px wide, with a close button.

### Song in Progress
A peach panel with the cover, title, five 60px chips and a Cancel button. Finished steps are filled with a paint each. The current one breathes. Steps to come are white 45%.

### Tuner
The panel is ice blue at rest, yellow while it hears a string, and mint when the string is in tune. The note is 168px. Under it an 8px ink needle moves over a white 45% meter with a white centre. Six round chips name the strings, and the one you are playing is ink.

### Exported Page
`STYLE` in sheet.py. Ink on white at 18px in one column of 50em, with chords at weight 800. It has no paint. It names Figtree but does not include it, so another device shows its system font.

### Motion
One curve, `cubic-bezier(.16, 1, .3, 1)`. Hover and chords change in .15 to .2s, sheet lines in .3s, paint in .35s, song steps in .4s. The only repeating motion is the 1.6s breathing of work in progress. Reduced motion turns off all animation, transitions and smooth scrolling.

## Do's and Don'ts

### Do:
- **Do** set `--p` and mix tints from it with `color-mix`, so any page works in all eight paints.
- **Do** use the same paint for a song on every page, from `paintOf(id)`.
- **Do** use ink for the main action and white 60% for the other controls on paint.
- **Do** keep text at 4.5:1 or more on all eight paints and their tints.
- **Do** keep buttons and fields at least 44px tall, and add the safe-area insets to anything at a screen edge.
- **Do** keep the capo in the dock and keep every keyboard shortcut working.
- **Do** light up the current line with ink and text stroke, so no word moves.
- **Do** respect reduced motion.

### Don't:
- **Don't** make a dark screen or a techy look.
- **Don't** add panels or controls around the sheet. Extra actions go in the More menu.
- **Don't** add a second strong colour or colour text with a paint.
- **Don't** put grey text on paint. Use soft ink.
- **Don't** put a shadow on anything that is part of the page.
- **Don't** paint the swatch of a song that is not made yet.
- **Don't** use gradients.
