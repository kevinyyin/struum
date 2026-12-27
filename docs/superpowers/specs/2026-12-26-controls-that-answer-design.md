# Controls that answer: states, movement and the speed button

Status: approved by the owner on 2026-12-26 ("Build it"), after two working mockups. Built the same day on the branch `smooth-controls`. Online since 2026-12-26, after the owner's yes.

## Why

The owner: "buttons should actually reflect the interaction", "everything should be smooth, and feels premium to use", and, after the first mockup, "speed button should also be interactive, i think a little more animation could do".

What was wrong: on a phone a press showed nothing on most buttons, and the last one pressed kept its hover look. Menus and pages appeared at once. A tap beside a menu also pressed what was under it. A stepper at its end looked like one that worked. Play said nothing while the sound loaded. Deleting asked in the browser's grey box.

**Must stay true:** as many lyric lines in view as before; the sky and the current line stay still; one white button a page; no new panels around the sheet; every keyboard shortcut; no new packages; nothing moves with reduced motion.

## What was picked

| Part | Picked | Not picked |
|---|---|---|
| Movement | The browser's own transitions and animations, one small file (`static/motion.js`) | A motion library: a new package for what the browser does |
| Opening and closing | CSS transitions with `@starting-style`. An older browser shows and hides at once | Keyframe animations: they cannot be turned round halfway |
| Speed | A ring you can hold and slide, and a tap for the sheet | A slider that is always there: one more control beside the sheet |
| Speed sheet | Closes after a tap, stays open for a drag or the arrow keys | Always staying open: one more tap each time |
| Questions | One `<dialog>` of our own | The browser's box: another look, and it freezes the page |
| Opening a song on a phone | The cover grows and fades behind the words | A cover above the sheet: it would cost lines |

The rules that came out of it are in `DESIGN.md`, under States, Questions and Motion.

## Build order

1. Movement, states and the new controls (`motion.js`, `app.js`, `style.css`), with the old tests passing again.
2. Tests for what is new (`tests/e2e/answers.e2e.mjs`).
3. `DESIGN.md`, pictures, and a try in the iPhone simulator.
4. Online, only after a separate yes.

## Not in this

New themes, a new layout, sounds or vibration, and any change to saved songs.
