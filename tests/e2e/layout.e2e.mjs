// What a keyboard or a screen reader needs, and that every page fits its window.
import assert from "node:assert/strict";
import {CHINESE, ETUDE, FLAT, HOSTILE, LANTERNS, chordOf, e2e, go, jump, menu, openSong, overlaps, paused, play, soon, startEditing, still, tapWord,
  visible} from "./helpers.mjs";

const LIST = "11111111-aaaa-4bbb-8ccc-000000000001", OTHER = "11111111-aaaa-4bbb-8ccc-000000000002";
const PHONE = {viewport: {width: 375, height: 780}}, SIDEWAYS = {viewport: {width: 812, height: 375}}, DESK = {viewport: {width: 1280, height: 800}};

e2e("Accessibility", {}, (scenario) => {
  // Controls inside a button, which a screen reader cannot reach.
  const nested = (page) => page.evaluate(() => [...document.querySelectorAll('[role=button], button')].flatMap((b) =>
    [...b.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.getClientRects().length)
      .map((x) => `${x.outerHTML.slice(0, 80)} in ${b.outerHTML.slice(0, 80)}`)));

  scenario("no control sits inside a button", async ({page, server}) => {
    await server.setPlaylists([{id: LIST, name: "Warm-up", songs: [LANTERNS]}]);
    await openSong(page);
    assert.deepEqual(await nested(page), []);
    await menu(page, "#add-pl");
    await visible(page, "#pl-menu");
    assert.deepEqual(await nested(page), []);
    await page.keyboard.press("Escape");
    await startEditing(page);
    assert.deepEqual(await nested(page), []);
    await chordOf(page, 1, 0).click();
    assert.deepEqual(await nested(page), []);
  });

  scenario("while editing, chords and words can be reached and picked by keyboard", async ({page}) => {
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 1, 0).focus();
    await page.keyboard.press("Enter");
    await visible(page, "#eb-edit");
    assert.equal(await page.locator("#eb-name").inputValue(), "C");
    await page.keyboard.press("Escape");
    await chordOf(page, 1, 0).focus();
    await page.keyboard.press("Tab"); // on to the word under it
    assert.match(await page.evaluate(() => document.activeElement.textContent), /^seven$/);
    await page.keyboard.press("Enter");
    await visible(page, "#eb-edit");
    assert.equal(await page.locator("#eb-name").inputValue(), "");
  });

  scenario("Add to playlist is a set of checkboxes that work with the keyboard", async ({page, server}) => {
    await server.setPlaylists([{id: LIST, name: "Warm-up", songs: []}, {id: OTHER, name: "Slow songs", songs: [LANTERNS]}]);
    await openSong(page);
    await menu(page, "#add-pl");
    assert.notEqual(await page.locator("#pl-menu").getAttribute("role"), "menu");
    const warmUp = page.getByRole("checkbox", {name: "Warm-up"}), slow = page.getByRole("checkbox", {name: "Slow songs"});
    const focused = () => page.evaluate(() => document.activeElement.textContent.trim());
    assert.equal(await warmUp.isChecked(), false);
    assert.equal(await slow.isChecked(), true);
    assert.equal(await focused(), "Warm-up");
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await warmUp.isChecked(), true));
    assert.equal(await paused(page), true); // Space did not start the player
    await soon(async () => assert.deepEqual((await server.playlists())[0].songs, [LANTERNS]));
    await page.keyboard.press("ArrowDown");
    assert.equal(await focused(), "Slow songs");
    await page.keyboard.press("ArrowUp");
    assert.equal(await focused(), "Warm-up");
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.activeElement.id), "more");
  });

  scenario("the strip of chord diagrams can be reached by keyboard", async ({page}) => {
    await openSong(page);
    await page.locator("#tab-strum").focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "easy");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "panel-chords");
  });

  scenario("on a phone every chord is big enough to tap", PHONE, async ({page}) => {
    for (const id of [LANTERNS, CHINESE, FLAT, ETUDE]) {
      await openSong(page, id);
      const small = await page.locator("#sheet .chord").evaluateAll((all) => all.flatMap((c) => {
        const {width, height} = c.getBoundingClientRect();
        return width < 23.99 || height < 23.99 ? [`${c.textContent} ${width.toFixed(1)}x${height.toFixed(1)}`] : [];
      }));
      assert.deepEqual(small, [], id);
    }
  });
});

e2e("Layout", {}, (scenario) => {
  const fits = async (page, what) => {
    await still(page);
    const over = await page.evaluate(() => [document.documentElement, document.getElementById("main")].flatMap((e) =>
      (e.scrollWidth > e.clientWidth ? [`${e.tagName} is ${e.scrollWidth} wide in ${e.clientWidth}`] : [])));
    assert.deepEqual(over, [], what);
  };
  for (const [name, size] of [["a phone", PHONE], ["a phone on its side", SIDEWAYS], ["a laptop", DESK]]) {
    scenario(`nothing overflows sideways on ${name}`, size, async ({page, server}) => {
      await server.setPlaylists([{id: LIST, name: "A playlist with quite a long name, longer than the phone is wide", songs: [HOSTILE, LANTERNS, FLAT]}]);
      await page.goto("/");
      await soon(async () => assert.equal(await page.locator("#songs-list li").count(), 5));
      await fits(page, "Songs");
      for (const [hash, view] of [["#/add", "#view-add"], ["#/playlists", "#view-playlists"], [`#/playlist/${LIST}`, "#view-playlist"], ["#/tuner", "#view-tuner"]]) {
        await go(page, hash);
        await visible(page, view);
        if (hash === "#/playlists") await page.locator("#pls-list a").waitFor(); // before they are here, a playlist's address leads to Songs
        await fits(page, hash);
      }
      for (const id of [LANTERNS, CHINESE, FLAT, ETUDE, HOSTILE]) {
        await openSong(page, id, id === FLAT ? LIST : ""); // one of them with its playlist's buttons
        await fits(page, id);
      }
      await openSong(page, FLAT);
      await page.keyboard.press("s");
      await fits(page, "the large sheet");
      await startEditing(page);
      await fits(page, "chord editing");
      await tapWord(page, 1, 1);
      await fits(page, "a word picked");
    });
  }

  // Paper Lanterns with other rows, for this page only. rows(the song's own rows) returns them.
  const redraw = async (page, server, rows) => {
    const sheet = await server.sheet(LANTERNS);
    await page.route(`**/data/${LANTERNS}/sheet.json`, (route) => route.fulfill({json: {...sheet, rows: rows(sheet.rows)}}));
  };
  // A lyric row sung from `start` on, for `length` seconds.
  const sungAt = (row, start, length) => {
    const at = (t) => start + (t - row.start) / (row.end - row.start) * length;
    return {...row, start, end: start + length,
      words: row.words.map((w) => ({...w, start: at(w.start), chords: w.chords.map((c) => ({...c, time: at(c.time)}))}))};
  };
  // How many lyric lines can be read in full, words and chords, once the sheet has stopped scrolling. top, bottom: what covers the sheet.
  const wholeLines = (page, top, bottom) => page.evaluate(async ([above, below]) => {
    const main = document.getElementById("main"), until = performance.now() + 5000;
    for (let still = 0, at = -1; still < 15;) {
      if (performance.now() > until) throw new Error("the sheet does not stop scrolling");
      await new Promise(requestAnimationFrame);
      still = main.scrollTop === at ? still + 1 : 0;
      at = main.scrollTop;
    }
    const from = above ? document.querySelector(above).getBoundingClientRect().bottom : 0;
    const to = below ? document.querySelector(below).getBoundingClientRect().top : innerHeight;
    const whole = (row) => [...row.children].every((w) => { const b = w.getBoundingClientRect(); return b.top >= from && b.bottom <= to; });
    const lines = [...document.querySelectorAll("#sheet .row:not(.inst)")].filter(whole);
    return {count: lines.length, current: lines.some((r) => r.classList.contains("now"))};
  }, [top, bottom]);
  for (const [name, width, height, covers, opening, playing] of [["a phone", 390, 844, [".deck", "#player"], 4, 8], ["a laptop", 1440, 900, [], 10, 13]]) {
    scenario(`a long song shows many lines at once on ${name}`, {viewport: {width, height}}, async ({page, server}) => {
      await redraw(page, server, (rows) => { // a short intro, then 28 lines in the 44 seconds of audio
        const lyrics = rows.filter((r) => r.type === "lyrics"), intro = {...rows[0], end: 2, chords: rows[0].chords.map((c) => ({...c, time: c.time / 4}))};
        return [intro, ...Array.from({length: 28}, (_, i) => sungAt(lyrics[i % lyrics.length], 2 + i * 1.45, 1.45))];
      });
      await openSong(page);
      assert.equal(await page.locator("#sheet .row:not(.inst)").count(), 28);
      const first = await wholeLines(page, ...covers);
      assert.ok(first.count >= opening, `${first.count} lines on opening`);
      await jump(page, 2 + 13 * 1.45);
      await play(page);
      const middle = await wholeLines(page, ...covers);
      assert.equal(await paused(page), false);
      assert.ok(middle.count >= playing, `${middle.count} lines while playing`);
      assert.ok(middle.current, "the line being sung is one of them");
    });
  }

  scenario("a wrapped line without chords keeps no room for them", {viewport: {width: 390, height: 844}}, async ({page, server}) => {
    await redraw(page, server, (rows) => [{...rows[3], words: rows[3].words.map((w, i) => (i ? {...w, chords: []} : w))}]);
    await openSong(page);
    const {bottoms, line} = await page.locator("#sheet .row").evaluate((row) => ({
      bottoms: [...new Set([...row.children].map((w) => Math.round(w.getBoundingClientRect().bottom)))], // one for each line
      line: parseFloat(getComputedStyle(row).lineHeight)}));
    assert.ok(bottoms.length >= 2, "it wraps");
    bottoms.slice(1).forEach((b, i) => assert.ok(b - bottoms[i] <= line + 5, `line ${i + 2} takes ${b - bottoms[i]} px for ${line} px of text`));
  });

  for (const [width, height] of [[320, 568], [390, 844]]) {
    scenario(`long chord names fit at ${width}x${height}`, {viewport: {width, height}}, async ({page, server}) => {
      const long = ["C#m7b5/G#", "Bbmaj7/D", "F#7sus4", "Ebm9"];
      await redraw(page, server, (rows) => rows.slice(0, 6).map((r, i) => (r.type === "lyrics" // over every other word and the last, so some hang at the edge
        ? {...r, words: r.words.map((w, k) => ({...w, chords: k % 2 && k < r.words.length - 1 ? [] : [{name: long[(i + k) % 4], time: w.start}]}))}
        : {...r, chords: r.chords.map((c, k) => ({...c, name: long[k % 4]}))})));
      await openSong(page);
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      const check = async (mode) => {
        await fits(page, mode);
        const past = await page.locator("#sheet .chord").evaluateAll((all) => all.flatMap((c) => {
          const {left, right} = c.getBoundingClientRect();
          return left < 0 || right > innerWidth + .5 ? [`${c.textContent} from ${left.toFixed(1)} to ${right.toFixed(1)}`] : [];
        }));
        assert.deepEqual(past, [], `${mode}: chords past the edge`);
        for (const t of [.5, 2.5, 4.5, 6.5]) { // each of the four in turn
          await jump(page, t);
          await still(page);
          const {name, letters, shape, next} = await page.evaluate(() => {
            const box = (id) => { // what is drawn, also where it sticks out of its element
              const range = document.createRange();
              range.selectNodeContents(document.getElementById(id));
              const {left, right, top, bottom} = range.getBoundingClientRect();
              return {left, right, top, bottom};
            };
            return {name: document.getElementById("now-name").textContent, letters: box("now-name"), shape: box("now-shape"), next: box("next-chord")};
          });
          const what = `${mode}, ${name}`;
          assert.ok(name.length >= 4 && shape.right > shape.left && next.right > next.left, `${what}: all three are shown`);
          assert.ok(letters.left >= 0 && (letters.right <= shape.left || letters.bottom <= shape.top), `${what}: the name ends at ${letters.right}, its diagram starts at ${shape.left}`);
          assert.ok(next.left >= 0 && next.right <= width + .5, `${what}: the next chord is from ${next.left} to ${next.right}`);
        }
      };
      await check("normal");
      await page.keyboard.press("s");
      await check("large");
      await page.keyboard.press("s");
      await startEditing(page);
      await check("editing");
    });
  }

  scenario("on a phone on its side, the title, the chord and the edit bar keep apart", SIDEWAYS, async ({page}) => {
    for (const id of [LANTERNS, FLAT, HOSTILE]) {
      await openSong(page, id);
      await startEditing(page);
      const parts = ["#title", "#now-name", "#editbar"];
      assert.deepEqual(await overlaps(page, parts), [], id);
      await tapWord(page, 1, 1);
      await visible(page, "#eb-edit");
      assert.deepEqual(await overlaps(page, parts), [], `${id}, a word picked`);
      await page.keyboard.press("Escape");
      await page.locator("#eb-cancel").click();
    }
  });

  scenario("on a phone on its side, the Look menu is wholly on the screen", SIDEWAYS, async ({page}) => {
    await page.goto("/");
    await page.locator("#songs-view").click();
    await visible(page, "#look-menu");
    await soon(async () => { // it may slide in
      const b = await page.locator("#look-menu").boundingBox();
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 812 && b.y + b.height <= 375, JSON.stringify(b));
    }, 2000);
    await page.locator("#look-menu label").last().click(); // and its last choice can be reached
    assert.equal(await page.locator("#look-menu input").last().isChecked(), true);
  });
});
