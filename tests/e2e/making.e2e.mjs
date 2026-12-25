// Making a song from a link, making it again, and deleting it. serve_local.py's stand-ins take a second or two;
// "failvideo01" cannot be downloaded and "slowvideo01" runs until it is cancelled.
import assert from "node:assert/strict";
import {CHINESE, LANTERNS, chordsOf, e2e, go, hidden, listed, menu, openSong, ready, row, says, soon, text, visible} from "./helpers.mjs";

const LIST = "11111111-aaaa-4bbb-8ccc-000000000001";
const paste = async (page, id) => {
  await page.goto("/#/add");
  await page.locator("#url").fill(`https://www.youtube.com/watch?v=${id}`);
  await page.locator("#go button").click();
};
const cancel = async (page) => {
  await page.locator("#job-cancel").click();
  await visible(page, "#view-songs");
};
const songs = (page) => listed(page, "#songs-list");

e2e("Making a song", {}, (scenario) => {
  scenario("a link becomes a sheet, with its progress shown", async ({page}) => {
    await paste(page, "freshsong01");
    await visible(page, "#view-job");
    await says(page, "#job-step", /step [1-5] of 5/);
    await ready(page, "New Song");
    assert.equal(await text(page, "#artist"), "The Fakes");
    assert.match(await row(page, 0).textContent(), /brand/);
    assert.match(page.url(), /#\/song\/freshsong01$/);
    await page.locator("#back").click();
    assert.deepEqual((await songs(page)).slice(0, 2), ["New Song", "Paper Lanterns"]);
    await hidden(page, "#making-link");
  });

  scenario("you can look around while a song is made; it then shows up as new", async ({page}) => {
    await paste(page, "freshsong01");
    await visible(page, "#view-job");
    await go(page, "#/");
    await says(page, "#making", /Making… [1-5] of 5/);
    await visible(page, "#making-link");
    await soon(async () => assert.equal((await songs(page))[0], "New Song"));
    await visible(page, "#view-songs"); // it did not take you away
    await visible(page, '#songs-list li:first-child [title="New"]');
    assert.equal(await page.locator("#making li").count(), 0);
    await page.locator("#songs-list a", {hasText: "New Song"}).click();
    await ready(page, "New Song");
    await page.locator("#back").click();
    assert.equal(await page.locator('[title="New"]').count(), 0); // seen
  });

  scenario("a video that fails says why", async ({page}) => {
    await paste(page, "failvideo01");
    await says(page, "#error-text", "That video could not be downloaded.");
    await hidden(page, "#view-job");
    await hidden(page, "#making-link");
    assert.equal(await page.locator("#go button").isDisabled(), false);
  });

  scenario("something that is not a video link is refused, and you can paste another", async ({page, expect}) => {
    expect(/\/api\/songs/);
    await page.goto("/#/add");
    await page.locator("#url").fill("https://example.com/watch");
    await page.locator("#go button").click();
    await says(page, "#error-text", "That is not a link to a single YouTube video.");
    await visible(page, "#view-add");
    await hidden(page, "#making-link");
    assert.equal(await page.locator("#go button").isDisabled(), false);
  });

  scenario("Cancel stops it, and nothing is left behind", async ({page}) => {
    await paste(page, "slowvideo01");
    await says(page, "#job-step", /step [2-5] of 5/);
    await cancel(page);
    assert.equal(await page.locator("#error").isVisible(), false);
    await hidden(page, "#making-link");
    assert.equal((await songs(page)).length, 5);
  });

  scenario("a reload picks the song up again", async ({page}) => {
    await paste(page, "slowvideo01");
    await says(page, "#job-step", /step [2-5] of 5/);
    await page.reload();
    await visible(page, "#view-job");
    await says(page, "#job-step", /step [2-5] of 5/);
    await go(page, "#/");
    await says(page, "#making", /Making…/);
    await page.locator("#making a").click();
    await cancel(page);
    await page.reload(); // cancelled: nothing to pick up
    await soon(async () => assert.equal((await songs(page)).length, 5));
    await hidden(page, "#making-link");
  });

  scenario("one song at a time, also from a second window", async ({page, open, expect}) => {
    expect(/\/api\/songs/);
    await paste(page, "slowvideo01");
    await says(page, "#job-step", /step [2-5] of 5/);
    await go(page, "#/add");
    assert.equal(await page.locator("#go button").isDisabled(), true);
    const second = await open();
    await paste(second, "freshsong01");
    await says(second, "#error-text", /Another song is still processing/);
    await visible(second, "#view-add");
    await go(page, "#/job");
    await cancel(page);
  });

  scenario("Make again replaces the sheet", async ({page, server, say, dialogs}) => {
    await openSong(page);
    say.yes = false;
    await menu(page, "#remake");
    assert.match(dialogs[0], /Make "Paper Lanterns" again/);
    await visible(page, "#view-song");
    say.yes = true;
    await menu(page, "#remake");
    await visible(page, "#view-job");
    await ready(page, "Paper Lanterns");
    assert.deepEqual(await page.locator("#panel-chords figcaption").allTextContents(), ["G", "D", "Em", "C"]);
    assert.match(await text(page, "#sheet"), /brand/);
    assert.equal((await server.sheet(LANTERNS)).duration, 20);
    await page.locator("#back").click();
    assert.equal((await songs(page)).filter((t) => t === "Paper Lanterns").length, 1);
  });

  scenario("Make again that cannot start comes back to the song", async ({page, expect}) => {
    expect(/\/remake/);
    await page.route("**/remake", (route) => route.fulfill({status: 409, json: {detail: "Another song is still processing."}}));
    await openSong(page);
    await menu(page, "#remake");
    await says(page, "#error-text", /Another song is still processing/);
    await visible(page, "#view-song");
    await soon(() => assert.match(page.url(), new RegExp(`#/song/${LANTERNS}$`)));
    assert.deepEqual(await chordsOf(page, 0), ["C", "G", "Am", "F"]);
  });

  scenario("Delete takes the song out of Songs and the playlists", async ({page, server, say, dialogs}) => {
    await server.setPlaylists([{id: LIST, name: "Warm-up", songs: [LANTERNS, CHINESE]}]);
    await openSong(page);
    say.yes = false;
    await menu(page, "#delete-song");
    assert.match(dialogs[0], /Delete "Paper Lanterns"/);
    await visible(page, "#view-song");
    await server.sheet(LANTERNS); // still there
    say.yes = true;
    await menu(page, "#delete-song");
    await visible(page, "#view-songs");
    assert.deepEqual((await songs(page)).slice(0, 2), ["灯火", "Flat Key Blues"]);
    assert.deepEqual((await server.playlists())[0].songs, [CHINESE]);
    await go(page, `#/playlist/${LIST}`);
    assert.deepEqual(await listed(page, "#pl-songs"), ["灯火"]);
    const {video_id: kept} = await server.sheet(`trash/${LANTERNS}`); // and it can be taken back
    assert.equal(kept, LANTERNS);
  });
});
