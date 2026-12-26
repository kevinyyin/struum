// Editing chords on the song page, as saved by the server.
import assert from "node:assert/strict";
import {FLAT, LANTERNS, chordOf, chordsOf, e2e, go, hidden, near, openSong, paused, ready, row, says, soon, startEditing, tapWord, text, time, typeChord,
  visible} from "./helpers.mjs";

const PUT = /\/api\/songs\/[\w-]+\/chords$/;
const save = async (page) => { await page.locator("#eb-save").click(); await hidden(page, "#editbar"); };
const names = (holder) => holder.chords.map((c) => c.name);
const change = async (page, r, k, name) => { await chordOf(page, r, k).click(); await typeChord(page, name); };
const remove = async (page, r, k) => { await chordOf(page, r, k).click(); await page.locator("#eb-remove").click(); };

// Holds the answers to Save back until release(). sent: how many the page sent.
async function holdSaves(page) {
  const held = {sent: 0};
  const open = new Promise((done) => { held.release = done; });
  await page.route(PUT, async (route) => { held.sent++; await open; await route.continue(); });
  return held;
}

e2e("Chord editing", {}, (scenario) => {
  scenario("change, remove and add chords; Save keeps them on the server and in the saved files", async ({page, server}) => {
    await openSong(page);
    const before = (await server.sheet(LANTERNS)).rows;
    await startEditing(page);
    await hidden(page, "#player");
    await chordOf(page, 2, 0).click();
    assert.equal(await page.locator("#eb-name").inputValue(), "Am");
    await typeChord(page, "Dm7");
    await remove(page, 1, 1);
    await tapWord(page, 1, 2); // "lanterns", which has no chord
    assert.equal(await page.locator("#eb-name").inputValue(), "");
    await typeChord(page, "Em");
    await row(page, 0).getByRole("button", {name: "Add a chord to this row"}).click();
    await typeChord(page, "Bm");
    assert.deepEqual(await chordsOf(page, 0), ["C", "G", "Am", "F", "Bm"]);
    assert.deepEqual(await chordsOf(page, 1), ["C", "Em"]);
    assert.match(await text(page, "#eb-msg"), /^4 changes/);
    assert.deepEqual((await server.sheet(LANTERNS)).rows, before); // nothing is saved before Save
    await save(page);
    await visible(page, "#player");

    const {rows} = await server.sheet(LANTERNS);
    assert.deepEqual(rows[0].chords.slice(0, 4), before[0].chords);
    assert.equal(rows[0].chords[4].name, "Bm");
    assert.ok(rows[0].chords[4].time > 6 && rows[0].chords[4].time <= 8, `at ${rows[0].chords[4].time}`);
    assert.deepEqual(names(rows[1].words[2]), ["Em"]);
    assert.ok(Math.abs(rows[1].words[2].chords[0].time - 8.8) < .01);
    assert.equal(rows[1].words.flatMap(names).join(" "), "C Em");
    assert.deepEqual(rows[2].words[0].chords, [{...before[2].words[0].chords[0], name: "Dm7"}]);
    assert.deepEqual(rows.slice(3), before.slice(3));
    for (const file of ["sheet.txt", "sheet.html"]) assert.match(await (await page.request.get(`/data/${LANTERNS}/${file}`)).text(), /Dm7/, file);
    await page.reload();
    await ready(page);
    assert.deepEqual(await chordsOf(page, 1), ["C", "Em"]);
  });

  scenario("quick picks offer the song's own chords; an invalid name is marked and goes nowhere", async ({page, server}) => {
    await openSong(page);
    await startEditing(page);
    await tapWord(page, 2, 1);
    assert.deepEqual(await page.locator("#eb-chips button:not(.part)").allTextContents(), ["C", "G", "Am", "F"]);
    await typeChord(page, "Hello");
    assert.equal(await page.locator("#eb-name").getAttribute("aria-invalid"), "true");
    await visible(page, "#eb-edit");
    assert.deepEqual(await chordsOf(page, 2), ["Am", "F"]);
    await page.locator("#eb-chips button:not(.part)", {hasText: "G"}).click();
    assert.deepEqual(await chordsOf(page, 2), ["Am", "G", "F"]);
    await save(page);
    assert.deepEqual(names((await server.sheet(LANTERNS)).rows[2].words[1]), ["G"]);
  });

  scenario("Cancel and Escape ask before they lose changes", async ({page, server, say, dialogs}) => {
    await openSong(page);
    const before = await server.sheet(LANTERNS);
    await startEditing(page);
    await page.locator("#eb-cancel").click(); // nothing to lose
    await hidden(page, "#editbar");
    assert.deepEqual(dialogs, []);

    await startEditing(page);
    await change(page, 1, 0, "Em");
    say.yes = false;
    await page.locator("#eb-cancel").click();
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
    await chordOf(page, 1, 1).click();
    await page.keyboard.press("Escape"); // closes the chord only
    await visible(page, "#eb-idle");
    assert.equal(dialogs.length, 1);
    await page.keyboard.press("Escape");
    await visible(page, "#editbar");
    say.yes = true;
    await page.locator("#eb-cancel").click();
    await hidden(page, "#editbar");
    assert.equal(dialogs.length, 3);
    dialogs.forEach((d) => assert.match(d, /Discard 1 chord change/));
    assert.deepEqual(await chordsOf(page, 1), ["C", "G"]);
    assert.deepEqual(await server.sheet(LANTERNS), before);
  });

  scenario("leaving the song with unsaved changes asks too", async ({page, say, dialogs}) => {
    await openSong(page);
    await startEditing(page);
    await change(page, 1, 0, "Em");
    say.yes = false;
    await page.locator("#back").click();
    await soon(() => assert.equal(dialogs.length, 1));
    await soon(() => assert.match(page.url(), new RegExp(`#/song/${LANTERNS}$`)));
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
    say.yes = true;
    await page.locator("#back").click();
    await visible(page, "#view-songs");
    await hidden(page, "#editbar");
  });

  scenario("chords typed with a capo are stored in the song's own key", async ({page, server}) => {
    await openSong(page);
    await page.locator("#capo-up").click();
    await page.locator("#capo-up").click();
    await startEditing(page);
    assert.deepEqual(await chordsOf(page, 1), ["Bb", "F"]);
    await change(page, 1, 0, "Gm"); // with capo 2 it sounds as Am
    await save(page);
    assert.deepEqual(await chordsOf(page, 1), ["Gm", "F"]);
    const {rows} = await server.sheet(LANTERNS);
    assert.deepEqual(names(rows[1].words[0]), ["Am"]);
    assert.deepEqual(names(rows[2].words[0]), ["Am"]); // untouched
  });

  scenario("a row without chords goes away, and an edit made below it lands in its own row", async ({page, server}) => {
    await openSong(page);
    await startEditing(page);
    for (let i = 0; i < 4; i++) await remove(page, 0, 0);
    await change(page, 1, 0, "Em");
    await save(page);
    const {rows} = await server.sheet(LANTERNS);
    assert.equal(rows.length, 7);
    assert.deepEqual(names(rows[0].words[0]), ["Em"]);
    assert.equal(rows[0].words[0].text, "seven");
    assert.equal(await page.locator("#sheet .row").count(), 7);
    await tapWord(page, 1, 1); // the lines on the page still lead to their own times
    await near(page, 12);
  });

  scenario("removing an intro's first chord leaves the others in time", async ({page, server}) => {
    await openSong(page);
    await startEditing(page);
    await remove(page, 0, 0);
    await save(page);
    assert.deepEqual((await server.sheet(LANTERNS)).rows[0].chords.map((c) => [c.name, c.time]), [["G", 2], ["Am", 4], ["F", 6]]);
    assert.deepEqual(await row(page, 0).locator(".chord").evaluateAll((all) => all.map((c) => Number(c.dataset.time))), [2, 4, 6]);
  });

  scenario("the edit bar plays from the line you are fixing", async ({page}) => {
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 3, 0).click();
    await page.locator("#eb-play").click();
    await soon(async () => assert.equal(await paused(page), false));
    await soon(async () => assert.ok(await time(page) > 16));
    assert.ok(await time(page) < 20);
    await page.locator("#eb-play").click();
    await soon(async () => assert.equal(await paused(page), true));
  });

  scenario("Save pressed twice sends the changes once", async ({page, server}) => {
    const held = await holdSaves(page);
    await openSong(page);
    await startEditing(page);
    await change(page, 1, 0, "Em");
    await page.evaluate(() => { const b = document.getElementById("eb-save"); b.click(); b.click(); });
    await soon(() => assert.equal(held.sent, 1));
    held.release();
    await hidden(page, "#editbar");
    assert.equal(held.sent, 1);
    assert.deepEqual(names((await server.sheet(LANTERNS)).rows[1].words[0]), ["Em"]);
  });

  scenario("a save that ends after you opened another song touches only its own song", async ({page, server, dialogs}) => {
    const held = await holdSaves(page), other = await server.sheet(FLAT);
    await openSong(page);
    await startEditing(page);
    await change(page, 1, 0, "Em");
    await page.locator("#eb-save").click();
    await soon(() => assert.equal(held.sent, 1));
    await go(page, `#/song/${FLAT}`);
    await ready(page, "Flat Key Blues");
    const chords = await page.locator("#sheet .chord").allTextContents();
    const answered = page.waitForResponse(PUT);
    held.release();
    await answered;
    await soon(async () => assert.deepEqual(names((await server.sheet(LANTERNS)).rows[1].words[0]), ["Em"]));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done)))); // the page has handled the answer
    assert.equal(await text(page, "#title"), "Flat Key Blues");
    assert.deepEqual(await page.locator("#sheet .chord").allTextContents(), chords);
    assert.equal(await page.locator("#editbar").isVisible(), false);
    assert.deepEqual(await server.sheet(FLAT), other);
    assert.deepEqual(dialogs, []);
    await go(page, `#/song/${LANTERNS}`);
    await ready(page, "Paper Lanterns");
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
  });

  scenario("a save the server refuses says why and keeps the changes", async ({page, expect}) => {
    expect(/\/chords/);
    await page.route(PUT, (route) => route.fulfill({status: 409, json: {detail: "This sheet was changed on the website. Reload and try again."}}));
    await openSong(page);
    await startEditing(page);
    await change(page, 1, 0, "Em");
    await page.locator("#eb-save").click();
    await says(page, "#error-text", /changed on the website/);
    await visible(page, "#editbar");
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
    await page.unroute(PUT);
    await save(page);
  });

  scenario("Escape with the More menu open closes only the menu", async ({page, dialogs}) => {
    await openSong(page);
    await startEditing(page);
    await change(page, 1, 0, "Em");
    await page.locator("#more").click();
    await visible(page, "#more-menu");
    await page.keyboard.press("Escape");
    await hidden(page, "#more-menu");
    await visible(page, "#editbar");
    assert.deepEqual(dialogs, []);
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
  });
});
