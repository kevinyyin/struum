---
name: Strum
description: A guitar chord sheet timed to the recording. White text over one quiet dark sky, in five themes.
colors:
  ink: "#ffffff"
  soft: "#bcc0d8"
  rest: "#a2a6c0"
  track: "#8488aa"
  night: "#0a0b14"
  base: "#080914"
  raised: "rgb(255 255 255 / .08)"
  control: "rgb(255 255 255 / .13)"
  menu: "#1a1c2b"
  mint: "#a5dcc0"
  red: "#ffb4a8"
  red-tint: "#3a1512"
typography:
  tuner-note:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "168px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-.04em"
  chord-now:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-.04em"
  chord-now-wide:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "96px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-.04em"
  chord-next:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-.02em"
  page-title:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-.025em"
  page-title-wide:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-.025em"
  section-title:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-.015em"
  lyric:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 500
    lineHeight: 1.25
  lyric-large:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.25
  chord:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1
  song-name:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 500
    lineHeight: 1.25
  body:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
  control:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.4
  control-main:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  small:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
  tab-label:
    fontFamily: "Figtree, PingFang SC, PingFang TC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.2
rounded:
  swatch: "12px"
  cover: "10px"
  chip: "12px"
  strip: "14px"
  row: "16px"
  card: "20px"
  control: "22px"
  menu: "26px"
  full: "50%"
spacing:
  control-gap: "8px"
  row-gap: "14px"
  edge: "20px"
  sheet-edge: "22px"
  edge-wide: "48px"
  sheet-edge-wide: "56px"
components:
  button-main:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.night}"
    typography: "{typography.control-main}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  button-main-hover:
    backgroundColor: "{colors.soft}"
  button-text:
    textColor: "{colors.soft}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
  button-text-hover:
    textColor: "{colors.ink}"
  icon-button:
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "44px"
  icon-button-on:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.night}"
  play-button:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.night}"
    rounded: "{rounded.full}"
    size: "52px"
  field:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "25px"
    padding: "0 3px 0 18px"
    height: "50px"
  tab:
    textColor: "{colors.rest}"
    typography: "{typography.control}"
    padding: "0 12px"
    height: "44px"
  tab-selected:
    textColor: "{colors.ink}"
  chord-sounding:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.night}"
    typography: "{typography.chord}"
    rounded: ".45em"
    padding: ".3em .45em"
  cover:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.cover}"
  menu:
    backgroundColor: "{colors.menu}"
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

**Creative North Star: "One Quiet Sky"**

White text over one dark sky. The sky is a still picture behind every page, and you pick it from five themes. Album covers are the only strong colour. There are no panels, no paint and no boxes around things that do not need one. When you press the star button, the same sky fills with stars: each sung word lights one, and a thin line joins it to the word before.

The page is read from a phone on a stand, or a MacBook at arm's length, with both hands on the guitar. So the current chord, the next chord and the current line are the strongest things on the song page. Hierarchy comes from size and from three steps of brightness.

The owner replaced "Paint Chips" (eight pastel paints on white) with this on 2026-12-24: the many colours were distracting. Flat black was tried and found bland, so the page always has a sky.

**Key Characteristics:**
- One dark look. A theme changes the sky and nothing else.
- White, soft and rest: three steps of brightness carry the hierarchy.
- One white button a page. Other actions are plain text.
- One typeface in three light weights.
- Controls at least 44px tall, with a few exceptions listed under Layout.
- No shadows. No glow or gradient outside the sky.
- Every control answers a press at once and shows its true state. Every movement can be turned round halfway.

## Colors

### Primary
- **White** (`ink`): titles, song names, the current line, the main button, the play button, icon buttons that are on, the sounding chord, the played part of the timeline, the focus ring and text selection.
- **Night** (`night`): text and icons on white.

### Neutral
- **Soft** (`soft`): second lines, plain text buttons, the next chord, placeholders, and the next sung line you read ahead to. Also the hover fill of a white button.
- **Rest** (`rest`): the other lines of the sheet, tabs that are not selected, chord diagrams above the sheet that are not sounding.
- **Track** (`track`): the part of the timeline still to come, the ring of the speed button at full speed, and empty checkbox outlines.
- **Raised** (`raised`): white at 8%. The Keep playing card, fields, hovered rows, a looped line, and a cover that has not loaded.
- **Control** (`control`): white at 13%. Hovered icon buttons, the button whose sheet is open, the pill behind the tab you are on, a switch that is off, chords in edit mode, song steps to come.
- **Pressed** (`pressed`): white at 20%, only while a finger is on it. **Dim** (`dim`): near-black at 55%, over the page behind an open sheet on phones and behind a question.
- **Menu** (`menu`): menus and the chord popover, solid, with a 1px line of white at 10%.
- **Mint** (`mint`): only the tuner, when the string is in tune.
- **Error red** (`red`) on **red tint** (`red-tint`): the error message and an invalid chord name.

### Themes
`static/themes.js` draws each one as an SVG and turns it into one PNG the size of the window, so nothing is redrawn while a song plays. CSS gets it as `--sky` and `--sky-size`.
- **Dusk glow** (the first one you get): near-black with an indigo glow at the foot.
- **Night sky**: very dark navy. The quietest.
- **Aurora**: dark green and teal curtains across the upper half.
- **Nebula**: a slanted cloud of plum and violet dust.
- **Spotlight**: one warm lamp, haze in its beam, a pool of light on the floor.

All have faint, still specks. The choice is remembered on the device as `strum_theme`; anything unknown gives Dusk glow.

### Named Rules
**The Sky Only Rule.** A theme changes the background and the browser bar's colour. Text, buttons and layout are the same in all of them, so there is one look to keep working.

**The Still Sky Rule.** The sky never moves. In the star view the word stars are the only thing that should catch the eye.

**The One Picture Rule.** What stays put while the page scrolls under it (the song panel, the dock, the phone tab bar) shows its own part of the same picture, lined up with `--sky-size`, so there is no edge to see. Do not use `background-attachment: fixed`: iPhones ignore it.

**The Contrast Rule.** Text is at least 4.5:1 and the timeline at least 3:1, on the brightest spot of every theme (specks left out). The lowest values: white 10.8, soft 6.0, soft on raised 4.8, rest 4.5, track 3.1. Rest is too quiet on raised, so a looped line uses soft. Check a new theme against all of these, at phone and Mac sizes, before adding it.

## Typography

**Font:** Figtree, variable, self-hosted in two files (Latin and Latin Extended). Chinese falls back to PingFang SC, PingFang TC and Hiragino Sans GB.

**Character:** Round, plain and light. White on dark looks heavier than dark on white, so the weights are low.

### Hierarchy
- **Tuner note** (500, 168px). The dash before you start is 84px in rest.
- **Chord now** (500, up to 56px on phones, up to 96px in the wide column, up to 64px in short wide windows).
- **Chord next** (500, up to 24px on phones, 30px wide). The small letters of both are never under 11px.
- **Page title** (600, 32px, 36px wide, balanced wrap): one per page. The passcode page uses 76px and the song in progress 32px.
- **Section title** (600, 24px): "From Spotify". The song name on the Keep playing card is 20px.
- **Song title in the panel**: 500 at 17px on one centred line on phones. 600 at 20px on up to two lines in the wide column.
- **Lyrics** (500): 17px on phones, 18px wide. The large sheet is 24px and 30px.
- **Chords over words** (600): 14px. The large sheet is 17px and 20px. Lines with only chords use 1.15 times that.
- **Song name in lists** (500, 17px). **Artist and other second lines** (400, 15px). In the cover grid 15px, on up to two lines, and 13px.
- **Body** (400, 16px). Text fields are 16px or more, so iOS does not zoom in.
- **Small text**: phone tab labels 13px, times 14px with tabular numbers, the word "Capo" 12px, theme names 12px (13px wide), the shortcut line 13px.

### Named Rules
**The Three Weights Rule.** 400 for running text and second lines, 500 for names, lyrics, buttons and big chords, 600 for titles, chord names on the sheet and the main button. Nothing heavier.

**The Root First Rule.** In the panel the root of the chord is large and the rest is .45em, so Cmaj7 reads as a big C. In the next chord, which is small already, the rest is .65em, so F#m never reads as F#. The name is sized to fit the room from its number of letters (`--n`) and never wraps.

**The Still Words Rule.** Every sheet line has the same weight. The current line turns white and nothing else about it changes, so no word moves.

**The Large Sheet Rule.** The size button or S switches the sheet size. The choice is remembered. It is off until you choose it: the owner wants as many lines in view as fit (2026-12-25).

**The Many Lines Rule.** The sheet gets the screen. On a 390 by 844 phone at least 4 whole lines are in view when a song opens and 8 while it plays; on a 1440 by 900 window at least 10 and 13. A wrapped line keeps room above it for chords only if it has some.

## Layout

### Phones
The base layout is for a phone held upright.

A bar with four tabs (66px) sits at the bottom: Songs, Playlists, Tuner, Add. It is hidden while a song is open and on the passcode page. Pages have 20px sides, 16px at 380px and below.

An open song has three parts. The chord panel sticks to the top. The sheet scrolls under it. The dock is fixed at the bottom. The panel holds back, title, the star button and More, then the chord now, its diagram, and the next chord with its diagram. The dock holds the timeline, then the capo stepper, play, sheet size and loop.

Between the panel and the sheet, and scrolling away with it: artist, tempo and source link, transpose, Easiest capo, tabs for the chord diagrams and the strumming, and the Easy chords switch, in the row of the tabs. Both rows stay one line down to 320px. Reset keeps its place when it is hidden, so nothing below moves when it comes. The switch is hidden while you edit chords.

### Wide
From 761px, or from 600px when the window is at most 500px high (a phone held sideways), the tabs become a 76px bar at the top with the Strum name on the left and a white "Add a song" button on the right.

The panel becomes a full-height left column, 28vw between 352px and 400px, with the player at its foot. The sheet takes the rest, up to 1000px, with 56px sides. There is no line or colour between the two. Page sides are at least 48px. Pages are at most 1320px wide. Playlist, tuner and add pages are at most 860px.

Short wide windows drop the cover, the artist and the shortcut line, and put the chord now, its diagram and the next chord in one row.

### Lists
The song grid fills with columns of at least 98px (three on most phones), or 140px wide; playlists keep 150px. Gaps are 18px by 12px, or 24px by 16px wide. The list view is one column of 64px covers, at most 860px wide.

### Touch and safe areas
Buttons, fields and tabs are at least 44px tall. The 28px timeline has a 44px touch area. Smaller, on purpose: icon buttons in playlist rows are 40px wide, the capo buttons are 36px wide below 340px, and chords in edit mode are 40px tall. "Keep playing" is 32px, inside a card that is one link. Chords on the sheet are about 24px tall, inside a line that is itself a button.

`--top`, `--foot`, `--left` and `--right` hold the safe-area insets. The panel, dock, tab bar, menus, error message and star view add them to their padding or position. On an iPhone's home screen the sky runs under the status bar.

### Named Rules
**The Glance Rule.** The chord now, the next chord and the current line are readable without looking for them. The sounding chord is a white pill on the sheet as well as large in the panel. While the song plays, the sheet scrolls the current line to the middle of the clear space. After you scroll by hand it waits 4 seconds before it follows again.

**The Capo In Reach Rule.** The capo stepper is in the dock, so it stays in place while the sheet scrolls. Transpose is above the sheet and scrolls away.

**The Hanging Line Rule.** A lyric line that wraps continues 1em in from the left, so it does not read as a new line.

## Elevation & Depth

Nothing has a shadow. The page is the sky with text on it. Three things are lighter than it: raised areas (white at 8%), controls you can pick up (white at 13%), and what opens over the page (the solid menu colour with a thin pale line).

`box-shadow` is used for outlines, and never as a shadow: that thin line, the empty checkbox, the ring around the theme in use, and the ring around the sounding chord in edit mode. On phones an open sheet also uses one, very wide, to dim the page behind it.

On phones, lines that scroll under the panel, the dock, the search bar and the tab bar fade over the last 22 to 26px. That is their own piece of the sky fading out (`mask`), not a gradient over the text.

## Shapes

Controls are full pills or circles: the radius is half the height (22px at 44px).

- **Menus** (26px on phones, 22px wide), **Keep playing card** (20px), **song rows** (16px).
- **Covers** (10px) at every size. **Playlist strip** on its own page (14px).
- **Theme previews** (12px), **chords in edit mode** (12px), **chord choices in the edit bar** (14px).
- **Sounding chord** (.45em).

Icons are inline SVG in the current colour, on a 24px grid with round caps and strokes of 1.8 to 2.4px. The three dots of More use 3.6px. Play and pause are filled.

The app icon is a white guitar pick, tilted 14 degrees to the left, on near-black. Its source is `scripts/icon.html`.

## Components

### Buttons
- **Main:** white with night text. "Keep playing", "Play from the start", "Start tuner", "Save", "Done". The big size is 52px tall.
- **Others:** soft text with no fill, white on hover.
- **Icon button:** a 44px circle with no fill. Hover is white at 13%. On is a white circle with a night icon. While its sheet is open it is white at 13%.
- **Focus:** a 3px white outline, 2px away. It moves inside the edge where it would be cut off.
- **Disabled:** 45% opacity, 30% for icon buttons. A stepper at its end is 32% and does not answer a press, but keeps the keyboard's focus (`aria-disabled`). Easiest capo says "Easiest capo ✓" in rest when it already is.

### States
| State | What you see |
|---|---|
| Pressed | Shrinks to 93% within .09s and gets lighter, a white button turns soft. A menu row 98%, a song 96.5%. A lyric line is raised and does not shrink. It springs back when you let go |
| Hover | Only with a mouse (`@media (hover: hover)`), or the last button you touched would go on looking pressed |
| On | White circle, night icon. The loop icon turns once |
| Waiting | It says what it waits for: a ring runs round Play until the sound is there, covers breathe while a sheet loads, "Opening…" on the passcode page |
| At its end, or already so | Quiet, and does not answer |

**The First Tap Rule.** A tap beside an open menu closes it and does nothing else.

**Switches** (Easy chords, Count in, Keep songs) are 42 by 26px with a round knob: white at 13% with a soft knob when off, white with a night knob when on. **One of a few** (Covers or List, the speeds, Play or Watch) is a raised strip with one white pill that slides to your choice. It can be dragged. All of them are native buttons or radio buttons underneath, so the keyboard works as before.

### Covers and Song Lists
In the grid a square cover fills the column, with the name and artist under it. It grows 3% on hover. In rows the cover is 64px.

The song you played last leads the Songs page as a raised card with an 84px cover, a "Keep playing" button, and a faint constellation behind it that is made from that song's id. An 8px white dot before the name marks a new song. A dot breathes while a song is being made.

A playlist is a strip of thin slices of its first six covers. The playlist page has the same strip, 92px tall. A playlist with no songs has a plain raised strip.

### Chord Panel (signature)
The chord now is on the left with its diagram, and the next chord is at the right in soft. In the wide column the chord now has its own row above the diagrams. Before the song starts the panel shows the first chord. In a loop, the next chord after the last line is the loop's first chord.

### Chord Diagrams
Drawn by chords.js as black lines and coloured with the current text colour. Above the sheet they are in rest, and the sounding one is white. A slash chord with no diagram of its own shows the plain chord, with a note under it such as "Am7 shape".

### Sheet
Chords sit over the word where they change. They have no box at rest. The sounding chord is a white pill with night text. Tapping a chord opens its diagram. A chord that would hang over the edge of the page moves left. Tapping the rest of the line jumps there. A looped line has a raised band across the sheet. Each part of the song starts with its name (15px, 600) and a loop icon in rest, which turns into a white pill while that part loops. Both are drawn 28px tall with a 44px touch area. Chinese characters join without a word gap.

### Star View (signature)
Opened with the star button or V, over the whole window. Closed with the close button, Escape, V or Back: it is an entry of its own in the browser's history. `static/stars.js` cuts the song into scenes and draws them on a canvas; `static/starview.js` is the page around it.
- **Scenes:** whole lines, up to 15 words on a wide window, 14 on an upright phone, 12 on a phone on its side. The same song always makes the same picture.
- **A word:** two streaks fly in, the star lights with a ring, and the word appears in white and swells for as long as it is held. Then it settles to a small size in soft. One word a line, the longest held, stays medium. A thin line reaches each star as its word is sung.
- **Play:** the chord now at the top centre (88 to 128px), the next one above it (28 to 36px), and the sung line with its chords at the foot (24 to 30px). Tap the chord for its diagram.
- **Watch:** only stars and words.
- **Controls** fade after 2.5 seconds while the song plays. Moving the mouse, a tap or a key brings them back. One with keyboard focus does not fade.
- **Everything follows from the time in the song**, so seeking and looping always show the right picture. Stars and the lyric line run 0.15 seconds ahead of it, the time a star takes to light, so a word is lit when you hear it.
- **Reduced motion:** no streaks, rings, swelling or drifting.

### Dock
- **Timeline:** one segment per line, 3px tall, 7px on hover and while you hold it, 14px for looped lines. Played is white, and the line that is sounding fills up. A small tip above your finger says the time and the part of the song, or "Loop 3 lines" while you drag across it to loop them. A 2px gap marks where a part of the song starts. It is only drawn (`clip-path`), so a tap still lands at its time.
- **Capo stepper:** minus, the number (600, 18px) and plus, with no box.
- **Play:** a 52px white circle in the middle. Its two icons cross over, and a ring runs out from it when the music starts. A count-in counts 1, 2, 3 in it.
- **Speed:** a ring that shows how fast, with `1×` in soft or `70%` in white inside. It is a ring so it is not one more white circle. Hold it and slide to change the speed, 24px a step, with a bubble above it that says "70%" and "61 of 87 BPM". A tap opens its sheet: the speed in large type, a dot that beats at that tempo, and the six speeds. On wide screens the sheet opens above the player.
- **Size and loop:** icon buttons.

Keyboard: Space plays, left and right move a line, L loops, Shift with an arrow makes the loop longer, minus and plus move the capo, S changes the size, V opens the star view. The wide player shows this line, except on touch screens and in short windows.

### Edit Bar
Takes the dock's place while you edit chords: a 52px play button, a raised field, and the song's chords as control-coloured buttons. On the sheet, chords become 40px control-coloured buttons. A changed chord is soft with night text, the one you are changing is white, and the sounding one has a white ring. The add button has a dashed outline, the only dashed line in the app. Section names are 40px buttons in the same colours. A picked name uses the same field, with the usual names as quick picks. For a word or chord, the first quick pick is "Start a section here", outlined because it is not a chord. A chord Strum was unsure of has a soft "?" after its name, only while editing, and the bar then has a "Next ?" button.

### Fields
A 50px raised pill with soft placeholder text. The white submit button sits inside it. Focus is a 3px white outline around the whole pill.

### Tabs and Navigation
Tabs are 44px of text. The selected one is white and the others are in rest. In the phone tab bar the current page is white at weight 600 and the others are soft. Behind the chosen one lies a pill of white at 13%, which slides over when you choose another. The wide bar has none.

### Menus
On phones a sheet 10px from the sides and bottom. It rises from the foot, dims the page and has a 36px handle. Pull it down, tap beside it or press Escape to close it. On wide screens it opens under the button, 270px wide. Options are 48px tall, 44px on wide screens. On a phone on its side the Look sheet opens beside its button, as there is no room below it.

The **Look** sheet (the sliders button on Songs) holds "Show songs as: Covers, List" and the five theme previews in one row, 400px wide on wide screens. The preview in use has a white ring. A choice applies at once and the sheet stays open. A song's More menu has "Theme", which opens the same previews. Both are native radio buttons. On the website a third part follows: the switch "Keep songs on this device" (the same as Easy chords) with one soft line under its words that says how big it is, how far it is, or that all songs are here.

### Questions
Deleting, making again and discarding edits ask in the app's own box (`ask()` in `app.js`, a native `<dialog>`), not the browser's: the question at 20px, one soft line if there is something to add, Cancel, and one white button that names what will happen ("Delete", "Discard"). It rises like a sheet on phones and stands in the middle on wide screens. Cancel has the focus. Escape or a press beside it means no. Closing the browser's tab with unsaved edits still gets the browser's own box: a page cannot change that one.

### Error Message
A dark red pill fixed near the bottom, above the tab bar or the dock, up to 560px wide, with a close button.

### Song in Progress
The cover, the title, five 6px steps and a Cancel button. Finished steps are white. The current one breathes. Steps to come are white at 13%.

### Tuner
The note is 168px and white, and mint when the string is in tune. Under it an 8px needle moves over a raised meter with a lighter centre. Six letters name the strings, and the one you are playing sits in a white circle, mint when in tune.

### Exported Page
`STYLE` in sheet.py. Dark ink on white at 18px in one column of 50em, for printing. It names Figtree but does not include it, so another device shows its system font.

### Motion
Movement says where a thing came from, or that your press was heard. It never decorates. `static/motion.js` has what moves by script and the end of `static/style.css` the rest.

| Curve | For | Times |
|---|---|---|
| `--ease`, `cubic-bezier(.16, 1, .3, 1)` | what arrives, slides or fades | .3 to .5s; a theme .7s |
| `--spring`, `cubic-bezier(.3, 1.35, .5, 1)` | what you pressed, coming back a little past its place: buttons, knobs, the sounding chord | down .09s, back .45s |

- **Pages** slide in the way you went: 14px between tabs, 36px in and out of a song or a playlist. What is on them follows one after another, only what is on the screen. Coming back from a song, the list is simply there, where you left it.
- **A song opens:** its cover leaves the list. On wide screens it lands beside the title. On phones it grows and fades behind the words, never brighter than 22%.
- **The chord changes:** the next chord's name and shape move into the place of the chord now. The star view does the same.
- **Numbers** roll in the direction they change. **Playlist rows** glide to their new places.
- **Repeating motion** outside the star view, only while it lasts: the 1.6s breathing of work in progress, covers breathing while a song loads, the ring round a waiting Play, and the dot in the speed sheet.

**The Turn Round Rule.** What opens and closes uses a CSS transition (with `@starting-style`), not an animation, so a second press halfway turns it round from where it is. A press is never held up by a movement.

**The Calm Rule.** With reduced motion there is no animation, no transition and no smooth scrolling. Everything is at once where it would have ended, and nothing is lost: the tip, the bubble and the count still show.

## Do's and Don'ts

### Do:
- **Do** use white, soft and rest for the order of importance.
- **Do** keep one white button a page, and plain text for the rest.
- **Do** let covers be the only strong colour.
- **Do** keep text at 4.5:1 or more on the brightest spot of every theme.
- **Do** keep buttons and fields at least 44px tall, and add the safe-area insets to anything at a screen edge.
- **Do** keep the capo in the dock and keep every keyboard shortcut working.
- **Do** light up the current line with colour alone, so no word moves.
- **Do** let every control answer a press within a tenth of a second, and say so while it waits.
- **Do** respect reduced motion.

### Don't:
- **Don't** use a flat black page or a neon, dashboard look.
- **Don't** add panels or controls around the sheet. Extra actions go in the More menu.
- **Don't** let a theme change anything but the sky.
- **Don't** move the sky.
- **Don't** use rest on a raised area. Use soft.
- **Don't** use a weight above 600.
- **Don't** add a shadow, a glow or a gradient outside the sky.
