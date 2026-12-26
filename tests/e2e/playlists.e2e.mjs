import assert from "node:assert/strict";
import {CHINESE, ETUDE, FLAT, LANTERNS, e2e, go, hidden, jump, listed, menu, openSong, paused, plainTiles, play, ready, says, soon, text,
  visible} from "./helpers.mjs";

const LIST = "11111111-aaaa-4bbb-8ccc-000000000001";
const warmUp = (...songs) => [{id: LIST, name: "Warm-up", songs}];
const openList = async (page) => { await page.goto(`/#/playlist/${LIST}`); await visible(page, "#view-playlist"); };
const shows = (page, want) => soon(async () => assert.deepEqual(await listed(page, "#pl-songs"), want));
const stored = (server, want) => soon(async () => assert.deepEqual((await server.playlists()).map((p) => [p.name, p.songs]), want));
const song = (page, title) => page.locator("#pl-songs li", {hasText: title});

e2e("Playlists", {}, (scenario) => {
  scenario("a new playlist opens, takes songs, and is there after a reload", async ({page, server}) => {
    await page.goto("/#/playlists");
    await says(page, "#pls-list", /^No playlists yet/);
    await page.locator("#pl-new-name").fill("Campfire");
    await page.locator("#pl-new-name").press("Enter");
    await visible(page, "#view-playlist");
    assert.equal(await text(page, "#pl-title"), "Campfire");
    for (const title of ["Quiet Etude", "Paper Lanterns"]) {
      await page.locator("#pl-add li", {hasText: title}).getByRole("button", {name: "Add"}).click();
      await soon(async () => assert.ok((await listed(page, "#pl-songs")).includes(title)));
    }
    await shows(page, ["Quiet Etude", "Paper Lanterns"]);
    assert.equal(await page.locator("#pl-add li").count(), 3);
    assert.match(await text(page, "#pl-sub"), /2 songs · 0:56/);
    await stored(server, [["Campfire", [ETUDE, LANTERNS]]]);
    await page.reload();
    await shows(page, ["Quiet Etude", "Paper Lanterns"]);
    await go(page, "#/playlists");
    assert.deepEqual(await listed(page, "#pls-list"), ["Campfire"]);
  });

  scenario("songs can be moved, removed, and brought back", async ({page, server}) => {
    await server.setPlaylists(warmUp(LANTERNS, CHINESE, ETUDE));
    await openList(page);
    assert.equal(await song(page, "Paper Lanterns").getByRole("button", {name: "Move up"}).isDisabled(), true);
    assert.equal(await song(page, "Quiet Etude").getByRole("button", {name: "Move down"}).isDisabled(), true);
    await song(page, "Paper Lanterns").getByRole("button", {name: "Move down"}).click();
    await shows(page, ["灯火", "Paper Lanterns", "Quiet Etude"]);
    await song(page, "Quiet Etude").getByRole("button", {name: "Move up"}).click();
    await shows(page, ["灯火", "Quiet Etude", "Paper Lanterns"]);
    await stored(server, [["Warm-up", [CHINESE, ETUDE, LANTERNS]]]);

    await song(page, "Quiet Etude").getByRole("button", {name: "Remove from playlist"}).click();
    await shows(page, ["灯火", "Paper Lanterns"]);
    await stored(server, [["Warm-up", [CHINESE, LANTERNS]]]);
    await page.getByRole("button", {name: /Undo removing/}).click();
    await shows(page, ["灯火", "Quiet Etude", "Paper Lanterns"]); // back in its place
    await stored(server, [["Warm-up", [CHINESE, ETUDE, LANTERNS]]]);
    assert.equal(await page.getByRole("button", {name: /Undo removing/}).count(), 0);
  });

  scenario("rename and delete", async ({page, server, say, dialogs}) => {
    await server.setPlaylists(warmUp(LANTERNS));
    await openList(page);
    await page.locator("#pl-rename-btn").click();
    assert.equal(await page.locator("#pl-rename-name").inputValue(), "Warm-up");
    await page.locator("#pl-rename-name").fill("Not this");
    await page.locator("#pl-rename-name").press("Escape");
    assert.equal(await text(page, "#pl-title"), "Warm-up");
    await page.locator("#pl-rename-btn").click();
    await page.locator("#pl-rename-name").fill("Sundays");
    await page.locator("#pl-rename-name").press("Enter");
    await visible(page, "#pl-title");
    assert.equal(await text(page, "#pl-title"), "Sundays");
    await stored(server, [["Sundays", [LANTERNS]]]);

    say.yes = false;
    await page.locator("#pl-delete").click();
    assert.match(dialogs[0], /"Sundays"/);
    assert.equal((await server.playlists()).length, 1);
    say.yes = true;
    await page.locator("#pl-delete").click();
    await visible(page, "#view-playlists");
    await says(page, "#pls-list", /^No playlists yet/);
    await stored(server, []);
    await go(page, "#/");
    assert.equal((await listed(page, "#songs-list")).length, 5); // its songs stay
  });

  scenario("a song's own menu adds it to a playlist, takes it out, and starts a new one", async ({page, server}) => {
    await server.setPlaylists(warmUp(CHINESE));
    await openSong(page);
    await menu(page, "#add-pl");
    const box = page.locator("#pl-menu").getByText("Warm-up");
    await box.click();
    await stored(server, [["Warm-up", [CHINESE, LANTERNS]]]);
    await box.click();
    await stored(server, [["Warm-up", [CHINESE]]]);
    await page.locator("#pl-menu input").fill("Evenings");
    await page.keyboard.press("Enter");
    await stored(server, [["Warm-up", [CHINESE]], ["Evenings", [LANTERNS]]]);
    await visible(page, "#pl-menu"); // it stays open for the next one
  });

  scenario("Previous and Next go through the playlist, and Back returns to it", async ({page, server}) => {
    await server.setPlaylists(warmUp(FLAT, LANTERNS, CHINESE));
    await openList(page);
    await page.locator("#pl-play").click();
    await ready(page, "Flat Key Blues");
    const bar = page.locator("#pl-context"), next = bar.getByText("Next song"), previous = bar.getByText("Previous");
    assert.match(await bar.textContent(), /Warm-up, 1 of 3/);
    assert.equal(await previous.getAttribute("aria-disabled"), "true");
    await next.click();
    await ready(page, "Paper Lanterns");
    await next.click();
    await ready(page, "灯火");
    assert.match(await bar.textContent(), /3 of 3/);
    assert.equal(await next.getAttribute("aria-disabled"), "true");
    await previous.click();
    await ready(page, "Paper Lanterns");
    await page.locator("#back").click();
    await visible(page, "#view-playlist");
    await openSong(page); // opened from Songs, it has no playlist
    await hidden(page, "#pl-context");
  });

  scenario("at the end of a song the next one plays", async ({page, server}) => {
    await server.setPlaylists(warmUp(ETUDE, CHINESE));
    await openSong(page, ETUDE, LIST);
    await jump(page, 10.5);
    await page.locator("#play").click(); // not play(): the song may be over before it looks
    await ready(page, "灯火");
    await page.waitForFunction(() => { const a = document.getElementById("audio"); return !a.paused && a.currentTime > .2 && a.currentTime < 8; });
    assert.match(await text(page, "#pl-context"), /2 of 2/);
    await jump(page, 19.4); // and after the last song it stops
    await soon(async () => assert.equal(await paused(page), true));
    assert.equal(await text(page, "#title"), "灯火");
  });

  scenario("it waits when the capo has to move first", async ({page, server}) => {
    await server.setPlaylists(warmUp(ETUDE, CHINESE));
    await page.addInitScript((id) => localStorage.setItem("strum_capo", JSON.stringify({[id]: [3, 0]})), CHINESE);
    await openSong(page, ETUDE, LIST);
    await jump(page, 10.5);
    await page.locator("#play").click(); // not play(): the song may be over before it looks
    await ready(page, "灯火");
    const note = page.getByRole("button", {name: "Move the capo to 3, then press play"});
    await note.waitFor();
    assert.equal(await paused(page), true);
    await note.click();
    await soon(async () => assert.equal(await paused(page), false));
    await note.waitFor({state: "hidden"});
  });

  scenario("a change made on another device is kept", async ({page, server, expect}) => {
    expect(/\/api\/playlists/); // the page's first save is refused, then done again on the newer list
    await page.goto("/#/playlists");
    await says(page, "#pls-list", /^No playlists yet/);
    await server.setPlaylists(warmUp(LANTERNS)); // after this page read the list
    await page.locator("#pl-new-name").fill("Mine");
    await page.locator("#pl-new-name").press("Enter");
    await visible(page, "#view-playlist");
    await stored(server, [["Warm-up", [LANTERNS]], ["Mine", []]]);
    await go(page, "#/playlists");
    assert.deepEqual(await listed(page, "#pls-list"), ["Warm-up", "Mine"]);
  });

  scenario("playlists that cannot be loaded are not reported as none", async ({page, expect}) => {
    expect(/\/api\/playlists/);
    await page.route("**/api/playlists", (route) => route.fulfill({status: 502, json: {detail: "Could not load your playlists."}}));
    await page.goto("/#/playlists");
    await says(page, "#pls-list", /^Could not load your playlists/);
  });

  scenario("a cover that cannot be loaded leaves a plain tile", async ({page, server, expect}) => {
    expect(/i\.ytimg\.com/);
    await server.setPlaylists(warmUp(LANTERNS, FLAT));
    await page.route(/i\.ytimg\.com/, (route) => route.abort());
    await openList(page);
    for (const list of ["#pl-strip", "#pl-songs", "#pl-add"]) await plainTiles(page, list);
    await go(page, "#/playlists");
    await plainTiles(page, "#pls-list");
  });
});
