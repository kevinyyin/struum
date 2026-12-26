// Learning a song: its sections in the sheet, and playing it slower.
import assert from "node:assert/strict";
import {CHINESE, ETUDE, LANTERNS, chordOf, chordsOf, e2e, go, hidden, jump, near, openSong, overlaps, paused, play, ready, says, soon, startEditing, still, tapWord, text, visible}
  from "./helpers.mjs";

const PHONE = {viewport: {width: 390, height: 844}}, SMALL = {viewport: {width: 320, height: 568}}, DESK = {viewport: {width: 1280, height: 800}}, SIDEWAYS = {viewport: {width: 812, height: 375}};
const CHORUS = ["keep a little room for me", "beside the window by the sea", "the tide that finds your door"];
const LINES = ["you left the porch light on", "and I came home the long way", "still folded in my coat", ...CHORUS,
  "the kettle sings its only tune", "two of us remember right", "with paper on the floor", ...CHORUS];

// Intro 0-4, Verse 4-13, Chorus 13-22, Verse 22-31, Chorus 31-40, Outro 40-44: a chord row, 12 lines of 3 seconds, a chord row.
const withChorus = async (page, server) => {
  const sheet = await server.sheet(LANTERNS);
  const chords = (start, end) => ({type: "instrumental", start, end, chords: ["C", "G", "Am"].map((name, i) => ({name, time: start + i}))});
  const rows = [chords(0, 4), ...LINES.map((line, i) => {
    const start = 4 + i * 3;
    return {type: "lyrics", start, end: start + 3, words: line.split(" ").map((t, k) => ({text: t, start: start + k * .4, chords: k ? [] : [{name: "C", time: start}]}))};
  }), chords(40, 44)];
  await page.route(`**/data/${LANTERNS}/sheet.json`, (route) => route.fulfill({json: {...sheet, rows}}));
  await openSong(page);
};
const looped = (page) => page.locator("#sheet .row").evaluateAll((rows) => rows.flatMap((r, i) => (r.classList.contains("loop") ? [i] : [])));
const lit = (page) => page.locator("#sheet .label [aria-pressed]").evaluateAll((all) => all.flatMap((b, i) => (b.getAttribute("aria-pressed") === "true" ? [i] : [])));
const name = (page, n) => page.locator("#sheet .label .jump").nth(n), repeat = (page, n) => page.locator("#sheet .label [aria-pressed]").nth(n);
const speed = (page) => page.evaluate(() => document.getElementById("audio").playbackRate);
const pick = async (page, label) => { await page.locator("#rate").click(); await page.locator("#speed-menu label", {hasText: label}).click(); };

e2e("Sections", {}, (scenario) => {
  scenario("the parts of the song are named in the sheet, and a tap on a name goes there", async ({page, server}) => {
    await withChorus(page, server);
    assert.deepEqual(await page.locator("#sheet .label").allTextContents(), ["Intro", "Verse", "Chorus", "Verse", "Chorus", "Outro"]);
    await name(page, 4).click();
    await near(page, 31);
    assert.deepEqual(await looped(page), []);
  });

  scenario("a section's loop button repeats it, and stops when pressed again", async ({page, server}) => {
    await withChorus(page, server);
    await repeat(page, 2).click();
    assert.deepEqual(await looped(page), [4, 5, 6]);
    assert.deepEqual(await lit(page), [2]);
    await near(page, 13);
    await jump(page, 21.6);
    await play(page);
    await page.waitForFunction(() => { const t = document.getElementById("audio").currentTime; return t > 12.9 && t < 15; });
    await repeat(page, 4).click(); // another section takes over
    assert.deepEqual(await looped(page), [10, 11, 12]);
    assert.deepEqual(await lit(page), [4]);
    await repeat(page, 4).click();
    assert.deepEqual(await looped(page), []);
    assert.deepEqual(await lit(page), []);
  });

  scenario("a loop of one line, or L, does not light the section's button", async ({page, server}) => {
    await withChorus(page, server);
    await jump(page, 14);
    await page.keyboard.press("l");
    assert.deepEqual(await looped(page), [4]);
    assert.deepEqual(await lit(page), []);
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("Shift+ArrowRight"); // now it is the whole chorus
    assert.deepEqual(await lit(page), [2]);
  });

  scenario("the timeline shows where the sections start, and a tap still lands at its time", async ({page, server}) => {
    await withChorus(page, server);
    assert.deepEqual(await page.locator("#track .cut").evaluateAll((all) => all.map((s) => Number(s.dataset.row))), [1, 4, 7, 10, 13]);
    const off = await page.evaluate(() => {
      const box = document.getElementById("track").getBoundingClientRect(), end = document.getElementById("audio").duration;
      return [...document.querySelectorAll("#track .cut")].map((s, i) => Math.abs(s.getBoundingClientRect().left - box.left - [4, 13, 22, 31, 40][i] / end * box.width));
    });
    assert.ok(Math.max(...off) < 2.5, `off by ${off} px`);
  });

  scenario("the buttons work with the keyboard, and Space still plays", async ({page, server}) => {
    await withChorus(page, server);
    await name(page, 2).focus();
    await page.keyboard.press("Enter");
    await near(page, 13);
    await page.keyboard.press("Tab");
    assert.match(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), /loop.*chorus/i);
    await page.keyboard.press("Enter");
    assert.deepEqual(await looped(page), [4, 5, 6]);
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await paused(page), false));
    assert.deepEqual(await looped(page), [4, 5, 6]);
  });

  const labels = (page) => page.locator("#sheet .label").allTextContents();
  const FOUND = ["Intro", "Verse", "Chorus", "Verse", "Chorus", "Outro"];

  scenario("in Edit chords a name can be changed, taken away and added, and stays", async ({page, server}) => {
    await withChorus(page, server);
    await startEditing(page);
    assert.equal(await page.locator("#sheet .label .repeat").count(), 0);
    await name(page, 1).click();
    assert.equal(await page.locator("#eb-name").inputValue(), "Verse");
    await page.locator("#eb-name").fill("First verse");
    await page.keyboard.press("Enter");
    await name(page, 3).click();
    await page.locator("#eb-remove").click();
    await tapWord(page, 9, 1);
    await page.locator("#eb-chips button", {hasText: "Start a section here"}).click();
    await page.locator("#eb-chips button", {hasText: "Pre-chorus"}).click();
    await says(page, "#eb-msg", /^3 changes/);
    const want = ["Intro", "First verse", "Chorus", "Pre-chorus", "Chorus", "Outro"];
    assert.deepEqual(await labels(page), want);
    await page.locator("#eb-save").click();
    await hidden(page, "#editbar");
    assert.deepEqual(await labels(page), want);
    await repeat(page, 2).click(); // the chorus now runs up to the new name
    assert.deepEqual(await looped(page), [4, 5, 6, 7, 8]);
    await page.reload();
    await ready(page);
    assert.deepEqual(await labels(page), want);
    await soon(async () => assert.deepEqual((await server.settings())[LANTERNS].parts.map((p) => p.time), [0, 4, 13, 28, 31, 40]));
  });

  scenario("Cancel asks, and brings the names back", async ({page, server, say, dialogs}) => {
    await withChorus(page, server);
    await startEditing(page);
    await name(page, 0).click();
    await page.locator("#eb-remove").click();
    say.yes = false;
    await page.locator("#eb-cancel").click();
    assert.deepEqual(dialogs, ["Discard 1 change?"]);
    await visible(page, "#editbar");
    say.yes = true;
    await page.locator("#eb-cancel").click();
    await hidden(page, "#editbar");
    assert.deepEqual(await labels(page), FOUND);
    assert.deepEqual(await server.settings(), {});
  });

  scenario("chords and names changed in one go are both saved", async ({page, server}) => {
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 1, 0).click();
    await page.locator("#eb-name").fill("Em");
    await page.keyboard.press("Enter");
    await name(page, 0).click();
    await page.locator("#eb-name").fill("Opening");
    await page.keyboard.press("Enter");
    await page.locator("#eb-save").click();
    await hidden(page, "#editbar");
    assert.equal((await labels(page))[0], "Opening");
    assert.equal((await chordsOf(page, 1))[0], "Em");
    assert.equal((await server.sheet(LANTERNS)).rows[1].words[0].chords[0].name, "Em");
  });

  scenario("when the chords cannot be saved, the names wait with them", async ({page, server, expect}) => {
    expect(/\/chords/);
    await page.route("**/chords", (route) => route.fulfill({status: 502, json: {detail: "Could not save your chords."}}));
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 1, 0).click();
    await page.locator("#eb-remove").click();
    await name(page, 0).click();
    await page.locator("#eb-remove").click();
    await page.locator("#eb-save").click();
    await says(page, "#error-text", /Could not save/);
    await visible(page, "#editbar");
    await says(page, "#eb-msg", /^2 changes/);
  });

  for (const [what, size] of [["a small phone", SMALL], ["a phone", PHONE]]) {
    scenario(`a section's two buttons are big enough to tap on ${what}`, size, async ({page, server}) => {
      await withChorus(page, server);
      const small = await page.locator("#sheet .label button").evaluateAll((all) => all.flatMap((b) => {
        const {width, height} = b.getBoundingClientRect(), more = getComputedStyle(b, "::after"), out = (side) => -parseFloat(more[side]) || 0;
        const w = width + out("left") + out("right"), h = height + out("top") + out("bottom");
        return w < 43.9 || h < 43.9 ? [`${b.textContent || "loop"} ${w}x${h}`] : [];
      }));
      assert.deepEqual(small, []);
    });
  }
});

e2e("Speed", {}, (scenario) => {
  scenario("the song plays slower at the same pitch, and the button says so", async ({page}) => {
    await openSong(page);
    assert.equal(await text(page, "#rate"), "1×");
    await pick(page, "50%");
    await hidden(page, "#speed-menu");
    assert.equal(await text(page, "#rate"), "50%");
    assert.equal(await page.evaluate(() => document.getElementById("audio").preservesPitch), true);
    await play(page);
    const [song, clock] = await page.evaluate(async () => {
      const a = document.getElementById("audio"), t = a.currentTime, from = performance.now();
      await new Promise((r) => setTimeout(r, 2000));
      return [a.currentTime - t, (performance.now() - from) / 1000];
    });
    assert.ok(Math.abs(song / clock - .5) < .12, `${song} s of song in ${clock} s`);
    await pick(page, "100%");
    assert.equal(await speed(page), 1);
    assert.equal(await text(page, "#rate"), "1×");
  });

  scenario("another song starts at full speed", async ({page}) => {
    await openSong(page);
    await pick(page, "70%");
    assert.equal(await speed(page), .7);
    await openSong(page, ETUDE);
    assert.equal(await speed(page), 1);
    assert.equal(await text(page, "#rate"), "1×");
  });

  scenario("the speed stays when the audio has to be loaded again", async ({page, expect}) => {
    expect(/audio\.mp3/);
    let asked = 0;
    await page.route(/audio\.mp3/, (route) => (asked++ ? route.fallback() : route.fulfill({status: 404, body: ""})));
    await page.goto(`/#/song/${LANTERNS}`);
    await visible(page, "#rate");
    await pick(page, "60%");
    await play(page);
    assert.ok(asked > 1);
    assert.equal(await speed(page), .6);
  });

  scenario("the menu works with the keyboard and Escape goes back to its button", async ({page}) => {
    await openSong(page);
    await page.locator("#rate").focus();
    await page.keyboard.press("Enter");
    await visible(page, "#speed-menu");
    await page.keyboard.press("ArrowLeft"); // from 100%
    assert.equal(await speed(page), .9);
    await visible(page, "#speed-menu"); // it stays, so the arrows can go on
    await page.keyboard.press("ArrowLeft");
    assert.equal(await speed(page), .8);
    await page.keyboard.press("Escape");
    await hidden(page, "#speed-menu");
    assert.equal(await page.evaluate(() => document.activeElement.id), "rate");
  });

  scenario("the star view says the speed", async ({page}) => {
    await openSong(page);
    await pick(page, "80%");
    await page.keyboard.press("v");
    await soon(async () => assert.match(await text(page, "#st-note"), /80%/));
  });

  for (const [what, size] of [["a small phone", SMALL], ["a phone", PHONE], ["a laptop", DESK], ["a phone on its side", SIDEWAYS]]) {
    scenario(`the player's buttons keep apart and the menu is on the screen, on ${what}`, size, async ({page}) => {
      await openSong(page);
      await pick(page, "70%"); // the widest text
      assert.deepEqual(await overlaps(page, ["#player .step", "#play", "#rate", "#large", "#loop"]), []);
      const rate = await page.locator("#rate").boundingBox();
      assert.ok(rate.width >= 44 && rate.height >= 44, `the speed button is ${rate.width}x${rate.height}`);
      const wide = size.viewport.width, right = await page.locator("#loop").evaluate((b) => b.getBoundingClientRect().right);
      assert.ok(right <= wide, `the last one ends at ${right}`);
      await page.locator("#rate").click();
      await still(page);
      const b = await page.locator("#speed-menu").boundingBox();
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= wide && b.y + b.height <= size.viewport.height, JSON.stringify(b));
      if (wide > 600) assert.deepEqual(await overlaps(page, ["#speed-menu", "#track"]), []); // on a phone it covers the player, like every menu there
    });
  }
});

e2e("Easy chords", {}, (scenario) => {
  const RICH = [["Cmaj7", "C/E", "Am7", "G/B"], ["Bm", "F"]];
  const rich = async (page, server) => { // other chords on the intro and the first line
    const sheet = await server.sheet(LANTERNS);
    const rows = sheet.rows.map((r, i) => (i === 0 ? {...r, chords: r.chords.map((c, k) => ({...c, name: RICH[0][k]}))}
      : i === 1 ? {...r, words: r.words.map((w) => ({...w, chords: w.chords.map((c) => ({...c, name: w === r.words[0] ? "Bm" : "F"}))}))} : r));
    await page.route(`**/data/${LANTERNS}/sheet.json`, (route) => route.fulfill({json: {...sheet, rows}}));
    await openSong(page);
  };
  const isOn = (page) => page.locator("#easy").getAttribute("aria-checked");

  scenario("the switch shows the basic chords everywhere, and gives the real ones back", async ({page, server}) => {
    await rich(page, server);
    assert.deepEqual(await chordsOf(page, 0), RICH[0]);
    await page.locator("#easy").click();
    assert.equal(await isOn(page), "true");
    assert.deepEqual(await chordsOf(page, 0), ["C", "Am", "G"]); // C/E would only repeat C
    assert.deepEqual(await chordsOf(page, 1), ["Bm7", "Fmaj7"]);
    assert.equal(await text(page, "#now-name"), "C");
    assert.equal(await text(page, "#next-name"), "Am");
    assert.ok(!(await page.locator("#panel-chords figcaption").allTextContents()).some((n) => /\/|C.*7/.test(n)));
    await jump(page, 2.5); // where the hidden C/E sounds
    assert.equal(await text(page, "#now-name"), "C");
    await page.locator("#easy").click();
    assert.deepEqual(await chordsOf(page, 0), RICH[0]);
  });

  scenario("it is remembered for this song only, and Space still plays", async ({page, server}) => {
    await rich(page, server);
    await page.locator("#easy").click();
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await paused(page), false));
    assert.equal(await isOn(page), "true");
    await openSong(page, ETUDE);
    assert.equal(await isOn(page), "false");
    await openSong(page);
    assert.equal(await isOn(page), "true");
  });

  scenario("Edit chords shows the real chords", async ({page, server}) => {
    await rich(page, server);
    await page.locator("#easy").click();
    await startEditing(page);
    assert.deepEqual(await chordsOf(page, 0), RICH[0]);
    await hidden(page, "#easy");
    await chordOf(page, 0, 0).click();
    assert.equal(await page.locator("#eb-name").inputValue(), "Cmaj7");
    await page.keyboard.press("Escape");
    await page.locator("#eb-cancel").click();
    assert.deepEqual(await chordsOf(page, 0), ["C", "Am", "G"]);
  });

  scenario("the star view shows them too", async ({page, server}) => {
    await rich(page, server);
    await page.locator("#easy").click();
    await page.keyboard.press("v");
    await soon(async () => assert.equal(await text(page, "#st-now"), "C"));
    assert.equal(await text(page, "#st-next"), "Next Am");
  });

  for (const [what, size] of [["a small phone", SMALL], ["a phone", PHONE], ["a laptop", DESK]]) {
    scenario(`the switch fits beside the tabs on ${what}`, size, async ({page}) => {
      await openSong(page);
      assert.deepEqual(await overlaps(page, ["#tab-chords", "#tab-strum", "#easy", "#suggest"]), []);
      const b = await page.locator("#easy").boundingBox(), tab = await page.locator("#tab-strum").boundingBox();
      assert.ok(b.x >= 0 && b.x + b.width <= size.viewport.width && b.height >= 44, JSON.stringify(b));
      if (size !== DESK) assert.equal(b.y, tab.y, "in the same row");
    });
  }
});

e2e("Settings on two devices", {hosted: false}, (scenario) => {
  const back = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // as when you come back to the app

  scenario("capo, transpose and easy chords follow you", async ({page, server, open}) => {
    await openSong(page);
    const phone = await open();
    await openSong(phone);
    await page.locator("#capo-up").click();
    await page.locator("#capo-up").click();
    await page.locator("#tr-down").click();
    await page.locator("#easy").click();
    await go(page, "#/"); // leaving the song sends them at once
    await soon(async () => assert.equal((await server.settings())[LANTERNS]?.capo, 2), 2500);
    await back(phone);
    await says(phone, "#capo", "2");
    assert.equal(await text(phone, "#transpose"), "-1");
    assert.equal(await phone.locator("#easy").getAttribute("aria-checked"), "true");
    await go(phone, "#/");
    await soon(async () => assert.match(await text(phone, `#songs-list a[data-id="${LANTERNS}"]`), /Capo 2/));
  });

  scenario("a change elsewhere does not disturb an edit", async ({page, server}) => {
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 1, 0).click();
    await page.locator("#eb-name").fill("Em");
    await page.keyboard.press("Enter");
    await server.setSettings({[LANTERNS]: {capo: 5, transpose: 0, easy: false, parts: null, at: Date.now()}});
    await back(page);
    await soon(async () => assert.match(await page.evaluate(() => localStorage.getItem("strum_settings")), /"capo":5/));
    assert.equal((await chordsOf(page, 1))[0], "Em");
    await page.locator("#eb-cancel").click();
    await says(page, "#capo", "5");
  });

  scenario("a capo from before settings were shared is kept and shared", async ({page, server}) => {
    await page.addInitScript((id) => localStorage.setItem("strum_capo", JSON.stringify({[id]: [3, 0]})), CHINESE);
    await openSong(page, CHINESE);
    assert.equal(await text(page, "#capo"), "3");
    await soon(async () => assert.equal((await server.settings())[CHINESE]?.capo, 3));
  });

  scenario("when settings cannot be shared, everything still works on this device", async ({page, expect}) => {
    expect(/\/api\/settings/);
    await page.route("**/api/settings", (route) => route.fulfill({status: 502, json: {detail: "no"}}));
    await openSong(page);
    await page.locator("#capo-up").click();
    await page.reload();
    await ready(page);
    assert.equal(await text(page, "#capo"), "1");
    await hidden(page, "#error");
  });
});
