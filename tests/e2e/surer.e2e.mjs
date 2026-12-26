// Coming in on the beat, and checking the chords Strum was not sure of.
import assert from "node:assert/strict";
import {LANTERNS, chordOf, e2e, go, hidden, jump, near, openSong, paused, play, ready, says, soon, startEditing, still, text, time} from "./helpers.mjs";

const SMALL = {viewport: {width: 320, height: 568}}, DESK = {viewport: {width: 1280, height: 800}};
const pick = async (page, label) => { await page.locator("#rate").click(); await page.locator("#speed-menu label", {hasText: label}).click(); };

e2e("Count-in", {}, (scenario) => {
  // the test songs have a beat every .625 s, four to a bar: 2.5 s of clicks
  const turnOn = async (page) => { await page.locator("#rate").click(); await page.locator("#count-in").click(); await page.keyboard.press("Escape"); };
  const button = (page) => page.locator("#play").getAttribute("aria-label");
  const wait = async (page) => { const t = Date.now(); await soon(async () => assert.equal(await paused(page), false), 8000); return Date.now() - t; };
  const pressPlay = (page) => page.locator("#play").click();

  scenario("it is off at first; then play waits one bar in a loop, and not without one", async ({page}) => {
    await openSong(page);
    await page.locator("#rate").click();
    assert.equal(await page.locator("#count-in").getAttribute("aria-checked"), "false");
    await page.keyboard.press("Escape");
    await turnOn(page);
    await play(page);
    assert.ok(await time(page) < 2, "no clicks without a loop");
    await pressPlay(page);
    await jump(page, 10);
    await page.locator("#loop").click();
    await pressPlay(page);
    assert.equal(await button(page), "Pause");
    assert.equal(await paused(page), true);
    const ms = await wait(page);
    assert.ok(ms > 1700 && ms < 3500, `${ms} ms`);
    assert.equal(await button(page), "Pause");
  });

  scenario("the loop counts in each time it starts over", async ({page}) => {
    await openSong(page);
    await turnOn(page);
    await jump(page, 10);
    await page.locator("#loop").click();
    const [from, to] = await page.locator("#sheet .row.loop").evaluate((r) => { const s = [...document.querySelectorAll("#sheet .row")].indexOf(r); return [s, s + 1]; });
    const {rows} = await page.evaluate(async (id) => (await fetch(`/data/${id}/sheet.json`)).json(), LANTERNS);
    await pressPlay(page);
    await wait(page);
    await jump(page, rows[to].start - .5);
    await wait(page).catch(() => {}); // jumping counts nothing: it was playing
    await soon(async () => assert.equal(await paused(page), true), 4000);
    await near(page, rows[from].start, .1);
    assert.equal(await button(page), "Pause");
    await wait(page);
    await soon(async () => assert.ok(await time(page) > rows[from].start + .1));
  });

  scenario("Pause stops the clicks, slower means slower clicks, and the choice is kept", async ({page}) => {
    await openSong(page);
    await turnOn(page);
    await page.reload();
    await ready(page);
    await jump(page, 10);
    await page.locator("#loop").click();
    await pressPlay(page);
    await pressPlay(page);
    assert.equal(await button(page), "Play");
    await page.waitForTimeout(3000);
    assert.equal(await paused(page), true, "it stays stopped");
    await pick(page, "50%");
    await pressPlay(page);
    const ms = await wait(page);
    assert.ok(ms > 3800 && ms < 6500, `${ms} ms`);
  });

  scenario("leaving the song, editing it or ending the loop does not leave clicks behind", async ({page}) => {
    await openSong(page);
    await turnOn(page);
    await jump(page, 10);
    await page.locator("#loop").click();
    await pressPlay(page);
    await startEditing(page);
    await page.waitForTimeout(3000);
    assert.equal(await paused(page), true);
    await page.locator("#eb-cancel").click();
    await pressPlay(page);
    await go(page, "#/");
    await page.waitForTimeout(3000);
    assert.equal(await paused(page), true);
  });

  for (const [what, size] of [["a small phone", SMALL], ["a laptop", DESK]]) {
    scenario(`the switch fits in the speed menu on ${what}`, size, async ({page}) => {
      await openSong(page);
      await page.locator("#rate").click();
      await still(page);
      const b = await page.locator("#count-in").boundingBox();
      assert.ok(b.height >= 44 && b.x >= 0 && b.x + b.width <= size.viewport.width && b.y >= 0 && b.y + b.height <= size.viewport.height, JSON.stringify(b));
    });
  }
});

e2e("Chords Strum was unsure of", {}, (scenario) => {
  const doubtful = async (page, server) => {
    const sheet = await server.sheet(LANTERNS);
    sheet.rows[0].chords[1].unsure = true;
    sheet.rows[2].words[0].chords[0].unsure = true;
    await page.route(`**/data/${LANTERNS}/sheet.json`, (route) => route.fulfill({json: sheet}));
    await openSong(page);
    return sheet;
  };
  const marks = (page) => page.locator("#sheet .chord.unsure").count();

  scenario("they show only while editing, and Next unsure goes to each and plays it", async ({page, server}) => {
    const sheet = await doubtful(page, server);
    assert.equal(await marks(page), 0);
    await startEditing(page);
    assert.equal(await marks(page), 2);
    await says(page, "#eb-msg", /^2 unsure chords/);
    await page.locator("#eb-next").click();
    assert.equal(await page.locator("#eb-name").inputValue(), sheet.rows[0].chords[1].name);
    await soon(async () => assert.equal(await paused(page), false));
    await soon(async () => assert.equal(await paused(page), true), 8000); // it stops by itself
    await page.keyboard.press("Enter"); // right as it is
    assert.equal(await marks(page), 1);
    await says(page, "#eb-msg", /^1 change/);
    await page.locator("#eb-next").click();
    assert.equal(await page.locator("#eb-name").inputValue(), sheet.rows[2].words[0].chords[0].name);
    await page.locator("#eb-name").fill("Em");
    await page.keyboard.press("Enter");
    assert.equal(await marks(page), 0);
    await hidden(page, "#eb-next");
    const sent = page.waitForRequest("**/chords");
    await page.locator("#eb-save").click();
    assert.deepEqual((await sent).postDataJSON().ops, [{row: 0, word: null, names: sheet.rows[0].chords.map((c) => c.name)}, {row: 2, word: 0, names: ["Em"]}]);
  });

  scenario("changing one chord in a row leaves the marks of the others", async ({page, server}) => {
    await doubtful(page, server);
    await startEditing(page);
    await chordOf(page, 0, 0).click();
    await page.locator("#eb-name").fill("Em");
    await page.keyboard.press("Enter");
    assert.equal(await marks(page), 2);
    const sent = page.waitForRequest("**/chords");
    await page.locator("#eb-save").click();
    assert.deepEqual((await sent).postDataJSON().ops[0].unsure, [1]);
  });

  for (const [what, size] of [["a small phone", SMALL], ["a laptop", DESK]]) {
    scenario(`the mark and the buttons fit on one row on ${what}`, size, async ({page, server}) => {
      await doubtful(page, server);
      await startEditing(page);
      const tops = await Promise.all(["#eb-next", "#eb-cancel", "#eb-save"].map(async (id) => (await page.locator(id).boundingBox()).y));
      assert.equal(new Set(tops).size, 1, JSON.stringify(tops));
      const off = await page.locator("#sheet .chord.unsure").first().evaluate((c) => {
        const r = document.createRange(), box = c.getBoundingClientRect();
        r.selectNodeContents(c);
        const name = r.getBoundingClientRect();
        return Math.abs(name.top + name.height / 2 - box.top - box.height / 2);
      });
      assert.ok(off < 2, `the ? is beside the name, not under it: ${off}px off the middle`);
    });
  }

  scenario("a song with none has no button", async ({page}) => {
    await openSong(page);
    await startEditing(page);
    await hidden(page, "#eb-next");
    await says(page, "#eb-msg", /^Tap a chord/);
  });
});

e2e("Strumming", {}, (scenario) => {
  const as = async (page, server, more) => {
    const sheet = await server.sheet(LANTERNS);
    await page.route(`**/data/${LANTERNS}/sheet.json`, (route) => route.fulfill({json: {...sheet, ...more}}));
    await openSong(page);
    await page.locator("#tab-strum").click();
    return text(page, "#panel-strum");
  };
  scenario("6/8 is counted two to a bar", async ({page, server}) => {
    assert.match(await as(page, server, {bpm: 63.3, beats_per_bar: 6, strum: "D D U  D D U"}), /D D U\s+D D U.*63 BPM in 6\/8/s);
  });
  scenario("a song with a loose beat gets no pattern and no tempo", async ({page, server}) => {
    assert.match(await as(page, server, {bpm: 0, beats_per_bar: 0, strum: "", bars: []}), /^The beat in this song is too loose/);
    assert.doesNotMatch(await text(page, "#by"), /BPM/);
  });
});
