# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner, an intermediate guitarist. They know the common open chords and need diagrams for barre and unusual shapes. While playing they mostly read it from a phone on a stand or desk, and sometimes from a MacBook at arm's length, with the guitar in their hands.

## Product Purpose

Turns any song into a guitar chord sheet: lyrics with each chord placed over the word where it changes. Chords come from the audio itself (AI models), so it works for songs nobody has transcribed. Success is picking a song and strumming along within a minute or two, with chords that match what you hear.

## Positioning

Chords are detected from the recording, not scraped from chord sites. The sheet is timed to the audio file it was made from, so it can play the song and follow along word by word.

## Operating Context

- Songs come from the owner's Spotify (recently played, top tracks, liked) or a pasted YouTube link.
- A new song takes about a minute on the Mac. The page shows progress in five steps (finding audio, separating stems, detecting chords, getting lyrics, building the sheet). A song already made opens instantly.
- The owner uses a sheet four ways: playing along while it scrolls with the audio, practising parts (jumping to lines and learning changes), a quick look at chords and capo before playing from memory, and coming back to songs already made.
- Hands are on the guitar while playing, so whatever happens during playback must work at a glance and with few clicks.

## Capabilities and Constraints

- Exists today: Spotify login (PKCE in the browser) with three lists; paste a YouTube link; five-step job with progress; sheet with chords over words and chord-only rows for intro and solos; playback with the current line and chord highlighted and auto-scroll; click a line to jump; transpose (−6 to +6) and capo (0 to 7) with an "Easiest capo" button; an "Easy chords" switch; capo, transpose, easy chords and section names remembered per song and shared between devices; one diagram per distinct chord following capo and transpose; tempo and a suggested strum pattern; download as .txt and .html; the source video link.
- Lyrics may be English or Chinese (one character per word, chord boxes above characters).
- One job at a time; a second request while one runs gets a "busy" message. A running job can be cancelled from its progress page.
- A finished song has two exits in its More menu, on the Mac only: "Make again" (re-runs the models on the same video and replaces the sheet, chord edits included) and "Delete song" (moves it to `data/trash/`, recoverable, and out of every playlist). The hosted copy cannot make, re-make or delete songs.
- Also: a library of songs already made (grid or list), playlists, a tuner, chord editing, looping lines or a whole verse or chorus to practise, slowing a song down, a count-in before a loop, marks on chords the model was unsure of, songs kept on the phone for playing without a signal, a big chord panel showing the chord now and the next one, and a star view where each sung word lights a star, for playing along or just watching.
- FastAPI on 127.0.0.1:8000, plain ES-module JavaScript, no build step. A passcode-protected copy runs on Vercel (page and saved sheets there, processing stays on the Mac), so the page stays static files.
- Chord fingerings come from the vendored chords-db dataset (static/guitar.json, MIT).

## Brand Commitments

- Look: one dark look with five backgrounds to choose from, picked by the owner on 2026-12-24 from rendered options. It replaced "Paint chips" (a colour for every song), whose many colours they found distracting and clunky. They also found flat black bland and heavy type odd. DESIGN.md has the system.
- Working name in the page title: "Strum". Undecided whether that stays.
- Owner said a polished result would still feel wrong if it is too techy (dashboard, neon, production-software look) or too busy (panels and controls competing with the sheet). Plain is fine.

## Evidence on Hand

- Real cached sheets in data/: "Let It Be" (The Beatles), "晴天" (Jay Chou, Chinese), "Look After You" (The Fray).
- No logo, illustrations or photography exist. None should be invented as if they were real assets.

## Product Principles

1. The sheet is the product. Everything else gets out of its way once a song is open.
2. Readable at arm's length with a guitar in hand: chords above all, then lyrics.
3. Controls that matter while playing (play/pause, capo, transpose) are reachable without hunting.
4. Waiting a minute for a new song should feel calm and informative, not broken.
5. Honest output: show which video was used and never hide a doubtful match.

## Accessibility & Inclusion

Keyboard use already works (lines are focusable buttons; Enter jumps). Keep that, keep text real text, and keep contrast readable from arm's length.
