// What a keyboard or a screen reader needs, and that every page fits its window.
import assert from "node:assert/strict";
import {CHINESE, ETUDE, FLAT, HOSTILE, LANTERNS, chordOf, e2e, go, menu, openSong, overlaps, paused, soon, startEditing, tapWord,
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
