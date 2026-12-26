// "Keep songs on this device" on the hosted copy, with the network really gone: the server stops answering.
import assert from "node:assert/strict";
import {CHINESE, FLAT, LANTERNS, chordOf, chordsOf, e2e, go, hidden, jump, listed, menu, near, openSong, play, ready, says, soon, startEditing, text, typeChord,
  visible} from "./helpers.mjs";

const PHONE = {viewport: {width: 390, height: 844}}, SMALL = {viewport: {width: 320, height: 568}};
const songs = (page) => listed(page, "#songs-list");
async function login(page, expect) {
  expect(/status of 401/);
  await page.goto("/");
  await page.locator("#passcode").fill("test-passcode");
  await page.locator("#passcode").press("Enter");
  await soon(async () => assert.equal((await songs(page)).length, 5));
}
const openLook = async (page) => { await go(page, "#/"); await page.locator("#songs-view").click(); await visible(page, "#keep-songs"); };
const ALL = "All 5 songs open and play with no signal.";
async function keepAll(page, expect) {
  await login(page, expect);
  await openLook(page);
  await page.locator("#keep-songs").click();
  await says(page, "#keep-note", ALL);
  await page.keyboard.press("Escape");
}
// "gone": nothing answers and the browser knows. "weak": the browser thinks it is online, and waits for ever.
async function lose(page, server, expect, how = "gone") {
  expect(/ERR_|Failed to load resource|network|connection/i);
  await server.down({network: how});
  await page.context().setOffline(how === "gone");
}
async function back(page, server) {
  await server.down({network: ""});
  await page.context().setOffline(false);
}

e2e("Songs kept on this device", {hosted: true}, (scenario) => {
  scenario("open, play, loop and seek with no signal", PHONE, async ({page, server, expect}) => {
    await keepAll(page, expect);
    await lose(page, server, expect);
    await page.reload();
    await soon(async () => assert.equal((await songs(page)).length, 5));
    await soon(async () => assert.ok(await page.locator("#songs-list img").first().evaluate((i) => i.naturalWidth > 0), "the covers are here too"));
    await openSong(page);
    await play(page);
    await jump(page, 38); // a piece from the middle of the file
    await near(page, 38, 1);
    await jump(page, 10);
    await page.locator("#loop").click();
    await jump(page, 11.8);
    await page.waitForFunction(() => { const a = document.getElementById("audio"); return a.currentTime < 11 && !a.paused; });
    await openSong(page, FLAT); // never opened before the signal went
    await play(page);
    await page.locator("#star").click();
    await visible(page, "#stars");
    await page.keyboard.press("Escape");
    await go(page, "#/tuner");
    await visible(page, "#tn-start");
  });

  scenario("the capo changed with no signal is shared when it is back", async ({page, server, expect}) => {
    await keepAll(page, expect);
    await lose(page, server, expect);
    await page.reload();
    await openSong(page);
    await page.locator("#capo-up").click();
    await go(page, "#/");
    await new Promise((r) => setTimeout(r, 300));
    assert.deepEqual(await server.read("settings.json"), {});
    await back(page, server);
    await soon(async () => assert.equal((await server.read("settings.json"))[LANTERNS]?.capo, 1));
  });

  scenario("what needs a signal says so, and nothing is lost", async ({page, server, expect}) => {
    await server.put("playlists.json", [{id: "p1", name: "Warm-up", songs: [LANTERNS, FLAT]}]);
    await keepAll(page, expect);
    await lose(page, server, expect);
    await page.reload();
    await openSong(page, FLAT, "p1"); // playlists still play
    await says(page, "#pl-context > span:first-child", "Warm-up, 2 of 2");
    await menu(page, "#edit-chords");
    await says(page, "#error-text", "You're offline. Chords can be changed when you're back online.");
    assert.equal(await page.locator("#editbar").isVisible(), false);
    await menu(page, "#save-txt");
    await says(page, "#error-text", "You're offline. The sheet can be saved when you're back online.");
    await go(page, "#/playlists");
    await page.locator("#pl-new-name").fill("Slow ones");
    await page.locator("#pl-new-name").press("Enter");
    await says(page, "#error-text", "You're offline. Playlists can be changed when you're back online.");
    assert.equal(await page.locator("#pl-new-name").inputValue(), "Slow ones");
    assert.deepEqual(await listed(page, "#pls-list"), ["Warm-up"]);
    await go(page, "#/add");
    await says(page, "#error-text", "You're offline. Songs can be added when you're back online.");
    await back(page, server);
    await go(page, "#/playlists");
    await page.locator("#pl-new-name").press("Enter");
    await soon(async () => assert.deepEqual((await server.read("playlists.json")).map((p) => p.name), ["Warm-up", "Slow ones"]));
  });

  scenario("a weak signal does not keep you waiting", async ({page, server, expect}) => {
    await keepAll(page, expect);
    await lose(page, server, expect, "weak");
    const from = Date.now();
    await page.reload();
    await soon(async () => assert.equal((await songs(page)).length, 5), 15000);
    await openSong(page);
    await play(page);
    assert.ok(Date.now() - from < 12000, `${Date.now() - from} ms until it played`);
  });

  scenario("only what changed is fetched the next time", async ({page, server, expect}) => {
    await keepAll(page, expect);
    await openSong(page, CHINESE); // opening a song is no change
    await go(page, "#/");
    const path = `songs/${LANTERNS}/sheet.json`, sheet = await server.read(path);
    sheet.rows[1].words[0].chords[0].name = "Em";
    await server.put(path, sheet);
    await server.put("library.json", (await server.read("library.json")).filter((s) => s.video_id !== FLAT));
    await server.read("heard");
    await page.reload();
    const all = [];
    await soon(async () => { all.push(...await server.read("heard")); assert.ok(all.some((u) => u.startsWith(`/data/${LANTERNS}/sheet.json?keep`)), "the changed sheet"); });
    await openLook(page);
    await says(page, "#keep-note", ALL.replace("5", "4"));
    all.push(...await server.read("heard"));
    assert.deepEqual(all.filter((u) => u.startsWith("/data/")), [`/data/${LANTERNS}/sheet.json?keep`]);
    assert.equal(all.filter((u) => u.startsWith("/api/versions")).length, 1);
    await soon(async () => assert.equal(await page.evaluate(async (id) => (await (await caches.open("strum")).keys()).some((r) => r.url.includes(id)), FLAT), false, "a deleted song leaves"));
    await lose(page, server, expect);
    await page.reload();
    await openSong(page);
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
  });

  scenario("a chord you edited here is kept as you left it", async ({page, server, expect}) => {
    await keepAll(page, expect);
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 1, 0).click();
    await typeChord(page, "Dm");
    await page.locator("#eb-save").click();
    await hidden(page, "#editbar");
    await lose(page, server, expect);
    await page.reload();
    await ready(page);
    assert.deepEqual(await chordsOf(page, 1), ["Dm", "G"]);
  });

  scenario("a new version of the page is shown at once, and saved whole", async ({page, server, expect}) => {
    await keepAll(page, expect);
    const next = (name) => page.context().route(`**/static/${name}*`, async (route) => { const r = await route.fetch(); return route.fulfill({response: r, body: `${await r.text()}\n/* newer */`}); });
    const has = (name) => page.evaluate(async (n) => (await (await (await caches.open("strum")).match(`/static/${n}`)).text()).includes("/* newer */"), name);
    await next("style.css");
    await page.context().route("**/static/tuner.js?keep", (route) => route.abort());
    expect(/ERR_FAILED|Failed to load/);
    await page.reload();
    assert.match(await page.evaluate(() => fetch("/static/style.css").then((r) => r.text())), /newer/);
    await openLook(page);
    await soon(async () => assert.match(await text(page, "#keep-note"), /^All 5/));
    assert.equal(await has("style.css"), false, "one file could not be fetched: the old ones stay together");
    await page.context().unroute("**/static/tuner.js?keep");
    await page.reload();
    await soon(async () => assert.equal(await has("style.css"), true));
  });

  scenario("a broken-off download goes on when the signal is back", async ({page, expect}) => {
    await login(page, expect);
    expect(/ERR_|Failed to load/);
    await page.context().route(`**/data/${FLAT}/audio.mp3?keep`, (route) => route.abort());
    await openLook(page);
    await page.locator("#keep-songs").click();
    await soon(async () => assert.match(await text(page, "#keep-note"), /^\d of 5 saved\. The rest follow when you're online\.$/));
    await page.context().unroute(`**/data/${FLAT}/audio.mp3?keep`);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await says(page, "#keep-note", ALL);
  });

  scenario("a song that isn't saved says why it doesn't open", async ({page, server, expect}) => {
    await login(page, expect);
    await lose(page, server, expect);
    await go(page, `#/song/${LANTERNS}`);
    await says(page, "#error-text", "You're offline. That song isn't saved on this device yet.");
  });

  scenario("switching it off deletes the songs", async ({page, expect}) => {
    await keepAll(page, expect);
    await openLook(page);
    assert.equal(await page.locator("#keep-songs").getAttribute("aria-checked"), "true");
    await page.locator("#keep-songs").click();
    await soon(async () => assert.match(await text(page, "#keep-note"), /^Opens and plays with no signal\. \d+\sMB\.$/));
    await soon(async () => assert.deepEqual(await page.evaluate(async () => [await caches.keys(), (await navigator.serviceWorker.getRegistrations()).length]), [[], 0]));
    for (let i = 0; i < 3; i++) await page.locator("#keep-songs").click(); // on, off, on
    await says(page, "#keep-note", ALL);
    await page.locator("#keep-songs").click();
    await page.reload();
    await openSong(page);
    await play(page);
    await soon(async () => assert.deepEqual(await page.evaluate(() => caches.keys()), []));
  });

  scenario("online, a passcode that no longer counts is asked again", async ({page, expect}) => {
    await keepAll(page, expect);
    await page.context().clearCookies();
    await page.reload();
    await visible(page, "#view-login");
    assert.equal(await page.locator("#songs-list").isVisible(), false);
  });

  scenario("the switch fits on a small phone", SMALL, async ({page, expect}) => {
    await login(page, expect);
    await openLook(page);
    const b = await page.locator("#keep-songs").boundingBox();
    assert.ok(b.height >= 44 && b.x >= 0 && b.x + b.width <= 320, JSON.stringify(b));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  });
});

e2e("On the Mac", {}, (scenario) => {
  scenario("there is nothing to keep: the songs are here", async ({page}) => {
    await page.goto("/");
    await page.locator("#songs-view").click();
    await visible(page, "#look-menu");
    assert.equal(await page.locator("#keep-songs").count(), 0);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  });
});
