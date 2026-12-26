// The hosted copy: the same page behind a passcode, on the api/ functions and a stand-in for the Blob store.
import assert from "node:assert/strict";
import {LANTERNS, chordOf, chordsOf, e2e, go, hidden, listed, openSong, play, ready, says, soon, spotifySong, startEditing, stubSpotify, text, typeChord,
  visible} from "./helpers.mjs";

const songs = (page) => listed(page, "#songs-list");
const enter = async (page, passcode) => {
  await page.locator("#passcode").fill(passcode);
  await page.locator("#passcode").press("Enter");
};
// Opens the page and logs in.
async function login(page, expect) {
  expect(/status of 401/); // what the page asks for before it has the passcode
  await page.goto("/");
  await visible(page, "#view-login");
  await enter(page, "test-passcode");
  await soon(async () => assert.equal((await songs(page)).length, 5));
}
// The page looks at the queue when you come back to it.
const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

e2e("The hosted copy", {hosted: true}, (scenario) => {
  scenario("shows nothing before the passcode, and everything after it", async ({page, expect}) => {
    expect(/status of 401/);
    await page.goto(`/#/song/${LANTERNS}`);
    await visible(page, "#view-login");
    assert.equal(await page.locator("#view-song").isVisible(), false);
    assert.equal((await page.request.get(`/data/${LANTERNS}/sheet.json`)).status(), 401);
    await enter(page, "nope");
    await says(page, "#error-text", "Wrong passcode.");
    await enter(page, "test-passcode");
    await ready(page, "Paper Lanterns"); // the address you came for
    assert.equal(await page.locator("#error").isVisible(), false);
    await page.reload(); // and it stays open
    await ready(page, "Paper Lanterns");
    await go(page, "#/");
    await soon(async () => assert.equal((await songs(page)).length, 5));
  });

  scenario("songs play through the store's signed link", async ({page, expect}) => {
    await login(page, expect);
    const link = page.waitForResponse((r) => r.url().includes("/__blob/"));
    await openSong(page);
    assert.ok([200, 206].includes((await link).status()));
    await play(page);
  });

  scenario("what only the Mac can do is not offered", async ({page, expect}) => {
    await login(page, expect);
    await go(page, "#/add");
    await visible(page, "#view-add");
    assert.equal(await page.locator("#url").isVisible(), false);
    await openSong(page);
    await page.locator("#more").click();
    await visible(page, "#edit-chords");
    for (const local of ["#remake", "#delete-song"]) assert.equal(await page.locator(local).isVisible(), false, local);
  });

  scenario("a chord edit is saved in the store and asks the Mac to fetch it", async ({page, server, expect}) => {
    await login(page, expect);
    await openSong(page);
    for (const name of ["Em", "Dm"]) { // the second edit does not ask twice
      await startEditing(page);
      await chordOf(page, 1, 0).click();
      await typeChord(page, name);
      await page.locator("#eb-save").click();
      await hidden(page, "#editbar");
    }
    const [first] = (await server.read(`songs/${LANTERNS}/sheet.json`)).rows[1].words;
    assert.deepEqual(first.chords, [{name: "Dm", time: 8}]);
    assert.deepEqual((await server.read("queue.json")).map((x) => [x.type, x.video_id, x.status]), [["pull", LANTERNS, "waiting"]]);
    await page.reload();
    await ready(page);
    assert.deepEqual(await chordsOf(page, 1), ["Dm", "G"]);
    await go(page, "#/");
    assert.equal(await page.locator("#making li").count(), 0); // it is no song being made
  });

  scenario("Make sheet asks the Mac, and the song appears when it is done", async ({page, server, expect}) => {
    expect(/spotifypick\/audio\.mp3/); // the test puts no audio in the store
    await stubSpotify(page);
    await login(page, expect);
    await go(page, "#/add");
    await spotifySong(page, "Fresh Tune").getByRole("button", {name: "Make sheet"}).click();
    await says(page, "#making .who", "Waiting for your Mac");
    await spotifySong(page, "Fresh Tune").getByRole("button", {name: "Waiting for Mac"}).waitFor();
    const [item] = await server.read("queue.json");
    assert.deepEqual([item.title, item.artist, item.duration, item.status], ["Fresh Tune", "The Fakes", 20, "waiting"]);
    await go(page, "#/");
    await visible(page, "#making li");

    await server.put("queue.json", [{...item, status: "making", at: Date.now()}]);
    await comeBack(page);
    await says(page, "#making .who", "Making on your Mac…");
    const made = {...await server.read(`songs/${LANTERNS}/sheet.json`), video_id: "spotifypick", title: "Fresh Tune", artist: "The Fakes"};
    await server.put("songs/spotifypick/sheet.json", made);
    await server.put("library.json", [{video_id: "spotifypick", title: made.title, artist: made.artist, duration: 20, art: "", made: 900}, ...await server.read("library.json")]);
    await server.put("queue.json", [{...item, status: "done", video_id: "spotifypick", at: Date.now()}]);
    await comeBack(page);
    await soon(async () => assert.equal((await songs(page))[0], "Fresh Tune"));
    assert.equal(await page.locator("#making li").count(), 0);
    await visible(page, '#songs-list li:first-child [title="New"]');
    await page.locator("#songs-list a", {hasText: "Fresh Tune"}).click();
    await visible(page, "#view-song");
    assert.equal(await text(page, "#title"), "Fresh Tune");
  });

  scenario("a song the Mac could not make stays listed with the reason", async ({page, server, expect}) => {
    await server.put("queue.json", [{id: "q1", title: "Lost Tune", artist: "Someone", duration: 20, art: "", status: "failed", error: "No matching video was found.", at: Date.now(), tries: 1}]);
    await login(page, expect);
    await says(page, "#making .who", "Couldn't make it: No matching video was found.");
  });

  scenario("while the store is down, playlists are not shown as empty or saved over", async ({page, server, expect}) => {
    expect(/\/api\//);
    const mine = [{id: "one", name: "Old list", songs: [LANTERNS]}];
    await server.put("playlists.json", mine);
    await login(page, expect);
    await server.down({reads: true});
    await page.goto("/#/playlists");
    await page.reload();
    await says(page, "#pls-list", /^Could not load your playlists/);
    await page.locator("#pl-new-name").fill("New list");
    await page.locator("#pl-new-name").press("Enter");
    await visible(page, "#error");
    assert.deepEqual(await server.read("playlists.json"), mine);

    await server.down({reads: false});
    await page.reload();
    await soon(async () => assert.deepEqual(await listed(page, "#pls-list"), ["Old list"]));
  });

  scenario("the capo and the section names are saved on the website, behind the passcode", async ({page, server, expect}) => {
    await login(page, expect);
    assert.equal((await fetch(`${server.url}/api/settings`)).status, 401);
    await openSong(page);
    await page.locator("#capo-up").click();
    await startEditing(page);
    await page.locator("#sheet .label button").first().click();
    await page.locator("#eb-name").fill("Opening");
    await page.locator("#eb-name").press("Enter");
    await page.locator("#eb-save").click();
    await soon(async () => {
      const mine = (await server.read("settings.json"))[LANTERNS];
      assert.deepEqual([mine?.capo, mine?.parts?.[0].name], [1, "Opening"]);
    });
  });

  scenario("while the store is down, every request gets a 503 that says so", async ({page, server, expect}) => {
    expect(/\/api\//);
    await login(page, expect);
    await server.down({reads: true, writes: true});
    for (const [method, path, data] of [["GET", "/api/library"], ["POST", "/api/queue", {title: "Sofia", artist: "Clairo", duration: 188}],
      ["GET", "/api/settings"], ["PUT", "/api/settings", {songs: {}}], ["PUT", "/api/playlists", {playlists: [], etag: null}], ["PUT", `/api/songs/${LANTERNS}/chords`, {ops: [{row: 0, word: null, names: ["C"]}]}]]) {
      const answer = await page.request.fetch(path, {method, data});
      assert.equal(answer.status(), 503, `${method} ${path}`);
      const {error} = await answer.json();
      assert.ok(typeof error === "string" && error, `${method} ${path}`);
    }
  });

  scenario("while the store is down, a chord edit is kept on the page and can be saved later", async ({page, server, expect}) => {
    expect(/\/chords/);
    await login(page, expect);
    await openSong(page);
    await startEditing(page);
    await chordOf(page, 1, 0).click();
    await typeChord(page, "Em");
    await server.down({reads: true});
    await page.locator("#eb-save").click();
    await says(page, "#error-text", /Try again/);
    assert.deepEqual(await chordsOf(page, 1), ["Em", "G"]);
    await server.down({reads: false});
    await page.locator("#eb-save").click();
    await hidden(page, "#editbar");
    assert.deepEqual((await server.read(`songs/${LANTERNS}/sheet.json`)).rows[1].words[0].chords, [{name: "Em", time: 8}]);
  });
});

// A server of its own: it remembers that logins are locked.
e2e("The passcode's lock", {hosted: true}, (scenario) => {
  scenario("five wrong passcodes lock logins, for the right one too", async ({page, expect}) => {
    expect(/status of 4(01|29)/);
    await page.goto("/");
    await visible(page, "#view-login");
    for (let i = 1; i <= 5; i++) {
      const answer = page.waitForResponse(/\/api\/login$/);
      await enter(page, `guess ${i}`);
      assert.equal((await answer).status(), 401);
      await says(page, "#error-text", "Wrong passcode.");
    }
    await enter(page, "test-passcode");
    await says(page, "#error-text", /^Too many wrong passcodes/);
    await visible(page, "#view-login");
    assert.equal((await page.request.get("/api/library")).status(), 401);
  });
});
