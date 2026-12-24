# Dark look with themes, and star view

Status: approved by the owner on 2026-12-24, with Campfire and Album light taken out and a lighter font. Build steps: `docs/superpowers/plans/2026-12-24-dark-look-and-star-view.md`.

Two parts, built in this order:

1. **Dark look.** Every screen goes dark, with one set of text colours and five backgrounds to choose from. The eight paints go away.
2. **Star view.** A full-screen view of an open song. Each sung word lights a star, and the stars of a few lines join into a constellation.

## Why

The owner saw a lyrics app (Verci, "Constellation" style) in an Instagram video and wants that in Strum: https://www.instagram.com/p/DfghiokAFXG/. They called it "insanely clean" and Strum's current design "super super clunky". They like the overall feel of the current look but find its many colours distracting.

They will use the star view in two ways: playing guitar along, and just watching.

## What the owner decided

- The whole app goes dark, with no paints. This replaces "Paint chips" (chosen 2026-12-22) and its rule against dark screens.
- Flat pitch black on its own was "a lil bland". Of the four backgrounds they were shown (flat black, night sky, dusk glow, album light) they like all of them, and asked for themes to choose from. They then dropped flat black and asked for about four more. From my picks they kept Aurora, Nebula and Spotlight. Campfire and Album light were taken out.
- The font looked "a lil weird maybe too bold", so the weights drop (see Colours).
- Mock-ups come before building.
- The star view should look like the video: dark, one soft colour, a few big words, small words under scattered stars, and nothing else.
- The star view serves both uses, so it has two modes, Play and Watch.

They have seen and used a throwaway demo of the star view (`static/stars-demo.html`) and an early mock-up in flat black. `static/screens-demo.html` showed every screen in the themes, including the theme picker, and is the reference for Part 1. Everything below marked **(my call)** was not discussed with them.

## Goals

- Opening the star view from a song feels like one app, not a jump to another.
- In Play, someone with a guitar in hand can read the chord now, the next chord and the words without touching the screen.
- In Watch, there is nothing on screen but stars and words.
- Every screen has fewer visible boxes and colours than now.

## Not doing

- No light theme. **(my call)** The cost: a dark app is harder to read in a sunny room. White text for the chord and the current line is the only remedy planned.
- No theme maker, no colour pickers, no theme per song or playlist, and no syncing of the theme between devices.
- Themes change only the background. Text colours, buttons, layout and sizes are the same in all five, so there is one look to keep working, not five.
- No layout changes to existing screens beyond what is listed here. Same positions, same controls, same shortcuts.
- No other Verci styles, no video export, no lock-screen lyrics.
- No changes to how songs are made or stored. Every word already has a time.

## What would make this a failure

- The star view is pretty, but you cannot play a song from it.
- Boxes or colours creep back in. If something can be plain text on the background, it is. The only glow outside the star view is the theme's own background.
- A theme looks good but makes the words harder to read.
- Stars or words lag behind the singing, or stutter on the phone.

## Approaches considered

**Star view**

| | Trade-off |
|---|---|
| **A layer over the open song (picked)** | Shares the song's audio, capo, transpose, loop, playlist and shortcuts. The music does not stop when you switch. |
| A page of its own, like the demo | Simplest to write, but the audio restarts when you switch, and it needs a second player. |
| Stars behind the lyric sheet | One screen for everything, but two things to read on top of each other. This is the clutter the owner objects to. |

**Dark look**

| | Trade-off |
|---|---|
| **Restyle in place (picked)** | Change the colour values and the few parts built around paint. Layout and behaviour stay as they are. |
| Keep the paints as one more theme | Paints change text, buttons and layout too, so every screen would need two versions. The owner finds the colours distracting. |

**Themes**

| | Trade-off |
|---|---|
| **Swap only the background (picked)** | One set of text colours that is readable on all five. A new theme later is one more background. |
| A full set of colours for each theme | More variety, but every colour has to be checked five times on every screen. |

The owner picked the outcome. The choice of how to build each one is **my call**.

---

# Part 1: Dark look

## Colours

| Name | Value | Used for |
|---|---|---|
| Background | set by the theme | Every page, bar, panel and dock |
| White | `#ffffff` | Main text, the current line, the chord now, the main button (white with near-black `#0a0b14` text), what is switched on |
| Soft | `#bcc0d8` | Second lines, labels, unselected tabs, the next line to sing, the next chord |
| Rest | `#a2a6c0` | Sheet lines that are not current or next. Inside a loop these use soft. |
| Raised | white at 8% | The few surfaces that need an edge: fields, the Keep playing card, a looped line, row hover |
| Menu | `#1a1c2b` | Menus, the Look sheet and the chord popover. Solid, because they cover other things. |
| Control | white at 13% | Buttons that must look like buttons on a raised surface, and chords in edit mode |
| Track | `#8488aa` | The unplayed timeline, unchecked checkboxes |
| In tune | `#a5dcc0` | The tuner's note when the string is in tune. Nothing else. |
| Error | `#ffb4a8` on `#3a1512` | Error messages and an invalid chord name |

Lowest contrast measured on the brightest part of every theme, at four window sizes: white 10.8, soft 6.0, soft on raised 4.7, rest 4.5, track 3.1, and track against the played white 3.5. Error text is 9.5. Text must stay at 4.5 or more, and the timeline at 3 or more on both sides, in every theme. The scattered specks are left out of this: they are at most a few pixels wide.

Rules:
- Album covers are the only pictures and the only strong colour.
- Secondary buttons have no fill. They are soft text, and white on hover.
- An icon button that is switched on (loop, sheet size) is a filled white circle with a black icon, as in the mock-up. A loop has to be visible at a glance.
- No shadows. Menus and popovers stand out by the menu colour and a thin pale line.
- No glow or gradient except the theme's background.

Figtree stays, with the same sizes, in three weights instead of eight: 400 for running text and second lines, 500 for lyrics, names, buttons and the chord now, and 600 for page titles, chord names on the sheet and the main button. The old weights (up to 850) were chosen for dark ink on pale paint. White text on a dark page looks thicker at the same weight. The current line is marked by its colour alone, with no stroke.

## Themes

| Theme | Background |
|---|---|
| Dusk glow | Near-black at the top, rising to a deep indigo glow at the foot, with faint stars |
| Night sky | Very dark navy with faint stars. The quietest one. |
| Aurora | Curtains of dark green and teal light across the upper half, with faint stars |
| Nebula | A slanted cloud of plum and violet dust, with faint stars |
| Spotlight | One warm lamp above, haze in its beam, and a pool of light on the floor |

The picker shows them in this order. The drawings in `static/skies-demo.js` are the reference, and can move into the app as they are. Each is one still picture made in code, so there are no image files to load.

- One colour family per theme. No theme moves: the word stars are the only thing that should catch the eye. **(my call)**
- **First time:** Dusk glow. **(my call)**
- **Choosing:** a Look button on the Songs page, where the covers-or-list button is now, opens a sheet with "Show songs as: Covers, List" and "Theme". It costs one more tap to switch between covers and list, and saves a second button. A song's More menu gets "Theme", which opens the same sheet without the covers-or-list part. **(my call)**
- Each theme is a small preview with its name under it, all five in one row. The one in use has a white ring. Picking one changes the app at once, and the sheet stays open so you can try another. It closes like the other menus: Escape, or a tap outside.
- It works by keyboard and screen reader as one group of choices.
- The star view uses the same theme. There is no separate setting.
- The choice is remembered on that device, like covers or list. The phone and the Mac can differ, and so can the hosted copy and the Mac's own.
- Opening the app never flashes another theme first. A saved theme the app does not know counts as Dusk glow.
- The background stays still while pages scroll, and is not redrawn as a song plays, so it costs the phone nothing during play.
- The sheet must not show through the sticky panel or the dock in any theme.

## Screen by screen

- **Songs:** the covers-or-list button becomes the Look button (above). Covers are square and fill the tile, with 10px corners and no colour around them. List rows are the same at 64px. The Keep playing card is raised, with a faint constellation made from that song, the same one each time. **(my call)** The "new song" dot moves from the cover's corner to just before the song name, in white, because a dot on a cover can vanish. **(my call)**
- **Open song:** the panel, sheet and dock share the background, with nothing between them but space. The chord sounding on the sheet is a white pill with near-black text. Diagrams are white lines with no tile behind them. The chord shape sounding now is white and the others are soft.
- **Edit chords:** chords are control-coloured buttons. A changed one is soft-coloured with black text, the one being changed is white with black text, and the sounding one has a 3px white ring. These four must be easy to tell apart.
- **Playlists:** a playlist's strip shows thin slices of its first six covers, like record spines, in place of six paints. An empty playlist shows a raised strip. The playlist page uses the same strip at its current height. **(my call)**
- **Tuner:** no panel colour. The note, needle and strings are white, and the note turns the in-tune green when the string is in tune. The words under it still say so too. The yellow "hearing you" colour goes away, since the note appearing already says that. **(my call)**
- **Song in progress:** no panel colour. Finished steps are white, the current one breathes, and steps to come are control-coloured.
- **Add a song:** "Open sheet" is white text, "queued" is soft text. The labels already say what the colours said.
- **Passcode:** a raised field and a white button.
- **Browser and phone:** the browser's bar and the iPhone status bar match the top edge of the theme in use. The installed app's opening screen can only have one colour, so it uses Dusk glow's `#080914`. Form controls and scrollbars use the dark scheme.
- **App icon:** the same tilted pick, white on black, from `scripts/icon.html`. An icon already on a home screen only changes when it is added again. **(my call)**
- **Saved web page and text file:** no change. They are for printing and stay black on white.

The code that chooses a paint for each song goes away. DESIGN.md and PRODUCT.md are updated to describe this look, including the record that the owner replaced Paint chips on 2026-12-24. The README's line about the painted panel and `.impeccable/design.json` change with them.

---

# Part 2: Star view

The demo is the reference for look and timing. This section says what it must do. The numbers come from the demo and are starting points.

## Opening and closing

- A star button sits at the top of the song page, just left of More, on phone and Mac. On a phone the title stays centred and long titles are cut off a little sooner. The V key does the same. **(my call)**
- It opens over the whole page. The music carries on, or stays paused if it was.
- A close button, Escape, V, and the phone's Back gesture all return to the sheet at the current line.
- It cannot be opened while editing chords.
- When a playlist moves on to its next song, the star view stays open and shows the new song. In Play, if the playlist stops because the capo has to change, the star view shows that same message ("Move the capo to 3, then press play") in place of the lyric line. In Watch the playlist does not stop for the capo, because nobody is playing. **(my call)**
- Back still closes the star view after a playlist has moved on.
- When a song ends with nothing after it, the last stars fade and the controls return.

## The sky

- The song is cut into scenes of whole lines: up to 15 words on a wide window, 14 on an upright phone and 12 on a phone on its side. A line longer than that is split evenly. A gap of more than 6 seconds, or a change between singing and chords only, starts a new scene.
- The theme's background shows behind. Its faint stars stay still and are much dimmer than the word stars.
- Each scene starts with no words or word stars. The last one fades in 0.4 seconds, before the first word of the next. When the singing leaves no room for that, the last word still stays up for at least 0.35 seconds after it is sung, and the two scenes overlap for a moment.
- Each word has a four-pointed star, with its word above or below it. Stars are scattered over the sky. No word may cover another at its resting size, and a line avoids running through words where it can.
- A thin line joins each star to the one before and arrives exactly as the word is sung.
- The same song always makes the same picture.

## Each word

- **As it is sung:** two short streaks fly in just before, then the star lights, a ring ripples out from it, and the word appears in white. The longer the singer holds the word, the bigger it gets while it is held.
- **After it is sung:** it settles back to the soft colour and a small size. One word in each line, the longest-held one that is not a filler word such as "the" or "and", stays medium.
- Words under a swollen word fade while it passes.
- Chinese songs work the same way, with one star per character. The filler list is English only.
- Rows with chords only, such as intros and solos, make a star per chord. Play shows the chord names. Watch shows only the stars.

## Play and Watch

- **Play** shows the chord now, large at the top centre, with "Next" and the next chord above it. Along the bottom is the line being sung, with its chords over the words. Both must be readable from a stand: the sung line is as big as today's large sheet (24px on a phone, up to 30px on the Mac) and the next chord is 28px to 36px. The sky gets the room that is left. The sung part is white and the rest is soft. The next line takes its place as soon as the last word of this one has been sung, and never more than 3 seconds before it starts.
- Tapping the chord shows its finger diagram beside it, and tapping again hides it. The choice is remembered. It is off at first. **(my call: the owner needs diagrams for barre chords, and the demo left them out)**
- **Watch** shows only stars and words.
- The last mode used is remembered. The first time is Play.

## Controls

- Song name, Play and Watch, and close are at the top. Play, the timeline and the time are at the bottom. All are plain text or thin lines.
- If a capo is set or a loop is on, the song name is followed by "Capo 3" or "Loop". There are no buttons for the capo, transpose or loop here. On a phone you change them on the sheet. **(my call)**
- While the song plays, the controls fade after 2.5 seconds, in both modes. Moving the mouse, a tap or a key brings them back. A control that has keyboard focus does not fade.
- Every song shortcut keeps working: Space, the arrows, L and Shift with the arrows, minus and plus. S does nothing here. A loop repeats here as it does on the sheet.
- Chord names follow the capo and transpose, as on the sheet.
- The screen stays on while the song plays, as it does now.

## Quality

- What is drawn depends only on the song's time, so seeking, looping and jumping lines always show the right picture. That includes the stars' slow drift, which stops when the song is paused.
- Nothing is drawn while the view is closed. While paused, it draws only when something changes.
- Smooth on the owner's phone: no visible stutter through a whole song. The demo takes about half a millisecond a frame to draw on the Mac. It has not been tried on a phone.
- With reduced motion on, there are no streaks, ripples, swelling or drifting. Words and lines simply appear.
- The lyric line is real text. The sky is decoration and is hidden from screen readers, so in Watch the lyric line stays available to them.

---

## Constraints

- Plain JavaScript modules, no build step and no new packages. The page is static files, also served by the hosted copy.
- Works on an upright phone, a phone on its side, and a Mac window.
- Buttons and fields are at least 44px tall, with the exceptions DESIGN.md already lists.
- Focus rings stay visible (white, 3px).

## How we will know it works

- The existing tests still pass.
- New tests for the star view's logic: scenes never exceed their limit or lose a word, no words overlap at rest at the three window sizes, the last word of a scene is never cut off, the same song gives the same layout, and long-held words get bigger sizes. They use a made-up English song, a made-up Chinese song and a 32-word line, not the owner's saved lyrics.
- A test that the theme choice is remembered, and that an unknown saved theme gives Dusk glow.
- Contrast is worked out for every text colour on the brightest part of every theme, not judged by eye.
- A look at every screen in Dusk glow, and at Songs, an open song and the star view in the other four themes, at phone, phone-on-its-side and Mac sizes, including edit mode, an open menu, an error, an empty playlist, the tuner and a song in progress.
- Star view checked by playing real songs: English, Chinese, one with long solos, and a loop.
- Phone smoothness can only be checked on the hosted copy, because the Mac's server accepts only the Mac itself. Putting it there needs the owner's go-ahead.

## Left to the builder

- How the star view's code is split up, and how it hears about the song's time.
- The exact scatter method, easing and sizes, as long as they match the demo's look.
- Which old styles to delete or merge.

## Clean-up

Delete `static/stars-demo.html`, `static/screens-demo.html` and `static/skies-demo.js` when the star view works in the app. None of them should be committed.
