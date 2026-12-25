// Picking songs from Spotify, with every call to it answered here.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {e2e, hidden, listed, plainTiles, ready, says, soon, spotifySong, stubSpotify, text, visible} from "./helpers.mjs";

const lists = (page, want) => soon(async () => assert.deepEqual(await listed(page, "#sp-list"), want));
const tab = (page, name) => page.locator("#sp-tabs").getByRole("tab", {name});

e2e("Spotify", {}, (scenario) => {
  scenario("logging in goes out with a PKCE challenge and comes back to your lists", async ({page, server}) => {
    const asked = await stubSpotify(page, {loggedIn: false});
    await page.goto("/#/add");
    await page.locator("#sp-login").click();
    await page.waitForURL("https://accounts.spotify.com/**");
    const q = Object.fromEntries(asked.logins[0]);
    assert.equal(q.response_type, "code");
    assert.equal(q.client_id, "test-client");
    assert.equal(q.redirect_uri, `${server.url}/`);
    assert.equal(q.code_challenge_method, "S256");
    assert.ok(q.state.length >= 20 && q.code_challenge.length === 43);

    await page.goto(`/?code=the-code&state=${encodeURIComponent(q.state)}`);
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
    await visible(page, "#view-add");
    await hidden(page, "#sp-login");
    assert.doesNotMatch(page.url(), /code|state/);
    assert.equal(asked.tokens.length, 1);
    const sent = Object.fromEntries(asked.tokens[0]);
    assert.equal(sent.grant_type, "authorization_code");
    assert.equal(sent.code, "the-code");
    assert.equal(createHash("sha256").update(sent.code_verifier).digest("base64url"), q.code_challenge);
    await page.reload(); // still logged in
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
    assert.equal(asked.tokens.length, 1);
  });

  scenario("a return with another state is refused", async ({page}) => {
    const asked = await stubSpotify(page, {loggedIn: false});
    await page.goto("/#/add");
    await page.locator("#sp-login").click();
    await page.waitForURL("https://accounts.spotify.com/**");
    await page.goto("/?code=the-code&state=someone-elses");
    await says(page, "#sp-msg", /state mismatch/);
    await visible(page, "#sp-login");
    assert.deepEqual(asked.tokens, []);
    await page.goto(`/?code=the-code&state=${asked.logins[0].get("state")}`); // the right one works once only
    await says(page, "#sp-msg", /state mismatch/);
    assert.deepEqual(asked.tokens, []);
  });

  scenario("each list has its tab", async ({page}) => {
    await stubSpotify(page);
    await page.goto("/#/add");
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
    await tab(page, "Top tracks").click();
    await lists(page, ["Top One"]);
    assert.equal(await tab(page, "Top tracks").getAttribute("aria-selected"), "true");
    await tab(page, "Liked").click();
    await lists(page, ["Liked One"]);
    assert.match(await text(page, "#sp-list"), /Someone/);
  });

  scenario("an expired token is renewed once for all the lists", async ({page, expect}) => {
    expect(/api\.spotify\.com/);
    const asked = await stubSpotify(page, {loggedIn: false});
    await page.addInitScript(() => { localStorage.setItem("sp_token", "expired"); localStorage.setItem("sp_refresh", "refresh-1"); });
    await page.goto("/#/add");
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
    assert.deepEqual(asked.tokens.map((t) => [t.get("grant_type"), t.get("refresh_token")]), [["refresh_token", "refresh-1"]]);
    assert.equal(await page.evaluate(() => localStorage.getItem("sp_refresh")), "refresh-2"); // the newest is kept
  });

  scenario("a login Spotify no longer accepts asks you to log in again", async ({page, expect}) => {
    expect(/spotify\.com/);
    await stubSpotify(page, {loggedIn: false});
    await page.route("https://accounts.spotify.com/api/token", (route) => route.fulfill({status: 400, headers: {"access-control-allow-origin": "*"}, json: {error: "invalid_grant"}}));
    await page.addInitScript(() => { localStorage.setItem("sp_token", "expired"); localStorage.setItem("sp_refresh", "revoked"); });
    await page.goto("/#/add");
    await says(page, "#sp-msg", /login expired/);
    await visible(page, "#sp-login");
  });

  scenario("search shows ten songs and More results adds the next", async ({page}) => {
    const asked = await stubSpotify(page);
    await page.goto("/#/add");
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
    const numbered = (n) => Array.from({length: n}, (_, i) => `harbour ${i + 1}`);
    await page.locator("#sp-q").fill("harbour");
    await lists(page, numbered(10));
    const more = page.getByRole("button", {name: "More results"});
    await more.click();
    await lists(page, numbered(20));
    await more.click();
    await lists(page, numbered(25));
    assert.equal(await more.count(), 0);
    assert.equal(asked.paths.filter((p) => p === "/v1/search").length, 3);
    await page.locator("#sp-q").press("Escape");
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
  });

  scenario("a playlist of your own opens", async ({page}) => {
    await stubSpotify(page);
    await page.goto("/#/add");
    await tab(page, "Playlists").click();
    await lists(page, ["Road songs"]);
    assert.match(await text(page, "#sp-list"), /2 songs · by Me/);
    await page.locator("#sp-list").getByRole("button", {name: "Open"}).click();
    await lists(page, ["Road songs", "On The Road", "Quiet Etude"]); // its name on top
    await page.getByRole("button", {name: "All playlists"}).click();
    await lists(page, ["Road songs"]);
  });

  scenario("Make sheet makes the song; one you have says Open sheet", async ({page, server}) => {
    await stubSpotify(page);
    await page.goto("/#/add");
    await spotifySong(page, "Fresh Tune").getByRole("button", {name: "Make sheet"}).click();
    await visible(page, "#view-job");
    assert.equal(await text(page, "#job-title"), "Fresh Tune");
    await ready(page, "Fresh Tune");
    assert.equal((await server.sheet("spotifypick")).artist, "The Fakes");

    await page.locator("#back").click(); // a song's page has no tabs to other pages
    await page.locator("#nav-add").click();
    await spotifySong(page, "Fresh Tune").getByRole("button", {name: "Open sheet"}).waitFor();
    await spotifySong(page, "Paper Lanterns").getByRole("button", {name: "Open sheet"}).click();
    await ready(page, "Paper Lanterns");
  });

  scenario("a cover that cannot be loaded leaves a plain tile", async ({page, expect}) => {
    expect(/i\.scdn\.co/);
    await stubSpotify(page);
    await page.route("https://i.scdn.co/**", (route) => route.abort());
    await page.goto("/#/add");
    await lists(page, ["Fresh Tune", "Paper Lanterns"]);
    await plainTiles(page, "#sp-list");
    await tab(page, "Playlists").click();
    await lists(page, ["Road songs"]);
    await plainTiles(page, "#sp-list");
  });
});
