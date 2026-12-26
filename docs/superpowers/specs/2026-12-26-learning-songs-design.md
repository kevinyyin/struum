# Learning songs: slow down, sections, easy chords, surer chords, offline

Status: design approved by the owner on 2026-12-26. Pictures approved the same day: section names in the sheet (picture B). Stages 1 to 3 are built and online since 2026-12-26, and the 32 saved songs were changed the same day, all after the owner's yes. Stage 4 is online since 2026-12-26.

## Why

Strum finds a song, makes its sheet and plays along. It does little to help you learn one. On 2026-12-26 the owner was shown seven ideas (five features, two fixes) and said to do all of them, in the best way possible.

Success: you can take a song you cannot play yet, find its chorus, slow it down, loop it with a count-in and simpler shapes, trust the chords, and do that on a phone with no signal.

**Must stay true** (PRODUCT.md, and what the owner has said): the sheet is the product; as many lyric lines in view as today; not techy, not busy; mock up a new look before building it; prove changes to saved songs on copies first; ask before anything goes live.

**Not in this:** accounts, sharing, new themes, detecting the real strumming from the recording, removing the voice from the audio, easy chords in the saved .txt and .html.

## Build order

Each stage works on its own and is tested, shown and approved before the next.

| Stage | What you get | Changes saved songs? |
|---|---|---|
| 0 | Pictures of the new controls, to approve | no |
| 1 | Slow down, sections | no |
| 2 | Easy chords, and settings that follow you between Mac and phone | no |
| 3 | Surer chords, right bars and strumming, count-in | yes, after you approve each song |
| 4 | Offline on the phone | no |

Count-in waits for stage 3 because it needs correct bars. Offline is last because it has to store whatever the other stages add, and a page that saves itself is harder to change quickly.

## Stage 1: slow down and sections

### Slow down
- A text button in the dock, `1×`, next to size and loop. It opens a small menu: 50, 60, 70, 80, 90, 100%.
- Same pitch. It works in a loop, in the star view and while editing chords.
- It goes back to 100% when another song opens, so a playlist never starts slow by surprise.
- How: `playbackRate` on the existing `<audio>`, and `defaultPlaybackRate` too, because a new source resets the first. The song is **not** routed through Web Audio: WebKit has an open bug where pitch is not kept there (bug 311000).
- Highlighting, loops and stars already read the audio's own position, so they need no change.

| Way | Trade-off |
|---|---|
| **The browser's own slow-down (picked)** | No new files, works for every song now. Sound at 50% depends on the browser |
| Slowed copies made on the Mac | Best sound, but several more files a song, against a 1 GB limit |
| A stretching library in the page | More code, and it needs the Web Audio path that has the bug |

### Sections
- Labels in the sheet: Verse, Chorus, beside today's Intro, Instrumental and Outro. Tap a label to jump there. Tap its loop icon to loop the whole section. The timeline gets a small gap between sections.
- How: a new `static/sections.js` works them out from the lyrics when the sheet opens. The chorus is the block of 3 to 12 lines that comes back most, allowing up to two lines in five to differ. Nothing is stored, so every saved song gets them at once, on the website too.
- All 32 songs give a chorus. A song without one keeps only Intro, Instrumental and Outro. Whether each block is really the chorus still needs the owner's eye.
- Wrong guesses can be fixed in Edit chords: tap a label to rename or remove it, or add one above any line. Fixes are stored by time, not by row number, so Make again does not move them. They are saved with the stage 2 settings, so this part arrives in stage 2.

| Way | Trade-off |
|---|---|
| **From repeated lyrics (picked)** | Instant, small, works on all saved songs |
| From the sound | Also finds bridges and solos, but needs another model and every song made again |
| By hand only | Always right, but work for every song |

## Stage 2: easy chords and shared settings

### Easy chords
- An "Easy chords" switch at the right of the Chords and Strumming tabs, remembered for each song.
- It drops what comes after the basic chord: Cadd9 and Cmaj7 show as C, G/B as G, Am7 as Am. A chord that is then the same as the one before it in the line is hidden.
- After the capo, a leftover **Bm** shows as **Bm7** (x20202) and a leftover **F** as **Fmaj7** (xx3210). With the best capo these are the usual hard ones left: Bm in 13 songs and F in 6. Other barre chords stay, with their diagram.
- Easiest capo then picks for the easy chords. Examples: "the cure" 74% to 100% open shapes, "About You" 72% to 100%. "That Should Be Me" only 41% to 50%.
- How: one function in `static/chords.js`, used where chord names are drawn, so the sheet, panel, diagrams and star view agree. Edit chords always shows the real chords.

### Settings that follow you
- Capo, transpose, easy chords and section fixes are kept per song in one shared file, `settings.json`, the same way playlists are.
- Once a section is changed by hand, all names of that song are kept, each with its time.
- They are written on the device first, so the page never waits. They are sent 3 seconds after your last change, or when you leave the song. One upload covers many taps: the free plan allows 2,000 uploads a month.
- Two devices: for each song the newest change wins.
- First time: whatever each browser has now is sent up. If the Mac and the phone differ for a song, the one opened first wins.
- Theme and list or covers stay per device.

| Way | Trade-off |
|---|---|
| **One shared file, like playlists (picked)** | Reuses tested code; one read each time the app opens |
| Inside each song's sheet | A capo tap would rewrite the sheet and could clash with chord edits |
| A database | A new service for a few kilobytes |

## Stage 3: surer chords, bars, strumming, count-in

### What the tests showed
Six songs, on copies (675 chords):
- The model reports how sure it is of every chord. Strum throws that away. About 9% of chords are under 60% sure.
- When the same music comes back and the model is sure, the other repeats pick the same chord 103 times out of 106.
- Many differences between repeats are real. "Look After You" ends on different chords, and the model is sure of them. So repeats must never simply be made equal.

### The rule
Change a chord only when all of these hold: the model is under 60% sure, at least three other repeats sound like the same music, at least two thirds of their picks are the same other chord, and the model hears that chord here too (25% or more). On all 32 songs this makes 11 changes in 9 songs. (The first version asked for two repeats and not for the last condition; on all the songs that proposed chords the model did not hear at all.)

So automatic fixes will be few. **The larger gain is knowing where to look:** Edit chords marks the unsure ones, says how many there are, and has a button to go to the next one and hear it. Outside editing the sheet looks as it does now.

| Way | Trade-off |
|---|---|
| **Fix only unsure chords, mark the rest (picked)** | Few changes, each with a reason |
| Make all repeats equal | Would break songs that change on purpose |
| A second chord model to vote | May find more, but slower, and another large dependency. Worth a look later |

### Bars and strumming
- Six songs show "D on every beat". Five were heard as 6 beats a bar: they get a 6/8 pattern, and the tempo is shown the way you count it ("Perfect": 63, not 187.5).
- The sixth, "enough for you", has loose timing and the tracker lost the bars. When bars are that uneven, Strum says it could not tell and shows no pattern.
- "the cure" was counted at double speed for part of the song. Beats that suddenly double are brought back to the main tempo.
- The beat times are saved in the sheet, for the count-in.

### Count-in
- A switch in the speed menu, off at first and remembered. One bar of soft clicks before a loop starts over and when you press play in a loop, at the song's speed there and at the slowed tempo. With no reliable bars it clicks four times at the local beat.
- The song pauses during the clicks, but the screen stays on.

### Your 32 saved songs
- Their separated audio was deleted, so chords and beats have to be worked out again: about 50 seconds a song, about half an hour in all, on the Mac.
- A second listen gives about 5% other chords by chance, so the saved chords stay and are only judged by it.
- Only chords, tempo and beats change. Lyrics and word times stay. "stupid song", which has chords edited by hand, keeps its chords.
- A script writes to copies and makes a before-and-after page with sound for every changed chord. You approve by song. The old sheets are backed up in `~/strum-backups/` first. Uploading is a separate yes.
- The model's raw answers are now kept on the Mac beside each song, so a better rule later does not need the slow step again. They are never uploaded.

## Stage 4: offline

- One switch in the Look menu on the website: **Keep songs on this device**. It saves every song (111 MB now), shows progress, and picks up new and changed songs whenever the app opens.
- Offline you can open, play, loop, slow down and use the star view, the tuner and settings. Settings are sent when you are back online. Making songs, playlist changes and chord edits need a connection and say so.
- How: a small service worker, `/sw.js`, on the website only. For the page and the sheets it tries the network first, for up to 3 seconds, then uses the saved copy, so an update is never stuck behind an old one. Audio comes from the saved copy when there is one. iPhones ask for audio in pieces, so the worker answers with pieces.
- Checked: the file store lets the page save audio. WebKit says home-screen apps are exempt from Safari's 7-day clean-up. If the phone does clear the songs, they download again.
- Added while building: covers are saved too; what changed comes from one listing of the store (`/api/versions`) per opening, not 32 reads; the page's own files are saved all together or not at all, so versions never mix; the worker is there only while the switch is on.
- Checked on an iPhone 17 simulator (iOS 27) from the home screen, with the server stopped: opens, plays and loops, and playback restarts by itself after the count-in. In Safari on the same simulator, server stopped: 50% plays at exactly half speed and the slow count-in restarts by itself; a 440 Hz test tone at 50% stays at 440 Hz (220 with pitch-keeping off). How it sounds, and a real iPhone, are still to be tried.
- **Privacy:** saved songs stay on the phone after the passcode changes. Turning the switch off deletes them.

| Way | Trade-off |
|---|---|
| **One switch, all songs (picked)** | Nothing to manage; 111 MB is small for a phone |
| Choose playlists to keep | Less space, more buttons, and the song you want is the one you forgot |
| Keep only what you played last | No switch, but you cannot tell what will work offline |

## Testing

- Unit tests for the new logic: sections, easy names, the chord rule, bars, settings merging, audio pieces.
- Browser tests for each control on phone and wide sizes, on the local server and the hosted stand-in, including with the network off.
- The existing Many Lines test must still pass, so the new controls take no lyric lines away.
- **Only a real iPhone can settle:** how 50% sounds, whether playback restarts by itself after a count-in, and offline from the home screen. Each is checked before its stage is called done. If restarting after a count-in is blocked, the song keeps running muted during the clicks instead.

## Going live

Work happens on a new branch from `redesign`. Pushing to `main` updates the website, so each stage waits for a yes.
