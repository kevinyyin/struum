// The star view, over the open song.
import assert from "node:assert/strict";
import {CHINESE, ETUDE, LANTERNS, e2e, hidden, jump, near, openSong, paused, ready, says, soon, text, visible} from "./helpers.mjs";

const LIST = "11111111-aaaa-4bbb-8ccc-000000000001";
const VIEW = "#stars";
const openStars = async (page) => { await page.keyboard.press("v"); await visible(page, VIEW); };
const pressed = async (page) => [await page.locator("#st-m-play").getAttribute("aria-pressed"), await page.locator("#st-m-watch").getAttribute("aria-pressed")];
// How many of the sky's pixels are drawn on, and the picture itself.
const sky = (page) => page.evaluate(() => {
  const c = document.getElementById("st-sky"), {data} = c.getContext("2d").getImageData(0, 0, c.width, c.height);
  let lit = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) lit++;
  return {lit, picture: c.toDataURL()};
});

e2e("The star view", {}, (scenario) => {
  scenario("opens by its button or V; closes by X, Escape, V and the browser's Back", async ({page}) => {
    await openSong(page);
    const closed = async (how) => {
      await hidden(page, VIEW);
      assert.match(page.url(), new RegExp(`#/song/${LANTERNS}$`), how);
      assert.equal(await page.locator("#view-song").isVisible(), true, how);
    };
    await page.locator("#star").click();
    await visible(page, VIEW);
    assert.match(await text(page, "#st-title"), /Paper Lanterns/);
    await page.locator("#st-close").click();
    await closed("X");
    await openStars(page);
    await page.keyboard.press("Escape");
    await closed("Escape");
    await openStars(page);
    await page.keyboard.press("v");
    await closed("V");
    await openStars(page);
    await page.goBack();
    await closed("Back");
    await page.locator("#back").click(); // each way took its own step back: the page's Back still works
    await visible(page, "#view-songs");
  });

  scenario("V in the same moment as it closes opens it again, for good", async ({page}) => {
    await openSong(page);
    await openStars(page);
    // Going back closes the view, and the dialog says so in an event a moment later. V is pressed between the two.
    const rounds = await page.evaluate(async () => {
      const view = document.getElementById("stars"), seen = [], back = history.back;
      let backs = 0;
      history.back = () => { backs++; back.call(history); };
      const next = (target, type) => new Promise((done) => target.addEventListener(type, done, {once: true}));
      for (let i = 0; i < 5; i++) {
        backs = 0;
        const said = next(view, "close");
        window.addEventListener("popstate", () => {
          seen.push(view.open ? "still open" : "closed");
          document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "v", bubbles: true}));
        }, {once: true});
        document.getElementById("st-close").click();
        await said;
        seen.push(view.open ? "open" : "not opened", `${backs} back`); // a second step back would close it again
      }
      history.back = back;
      return seen;
    });
    assert.deepEqual(rounds, Array(5).fill(["closed", "open", "1 back"]).flat());
    await visible(page, VIEW);
    await page.keyboard.press("Escape"); // and it closes as ever
    await hidden(page, VIEW);
    await page.locator("#back").click();
    await visible(page, "#view-songs");
  });

  scenario("Play or Watch, and the finger diagram, are remembered", async ({page}) => {
    await openSong(page);
    await openStars(page);
    assert.deepEqual(await pressed(page), ["true", "false"]);
    await visible(page, "#st-now");
    assert.equal(await text(page, "#st-now"), "C");
    assert.equal(await page.locator("#st-shape svg").count(), 0);
    await page.locator("#st-now").click();
    await visible(page, "#st-shape svg");
    assert.equal(await page.locator("#st-now").getAttribute("aria-expanded"), "true");
    await page.locator("#st-m-watch").click();
    await hidden(page, "#st-now");
    await page.keyboard.press("Escape");
    await hidden(page, VIEW);

    await page.reload();
    await ready(page);
    await openStars(page);
    assert.deepEqual(await pressed(page), ["false", "true"]);
    await hidden(page, "#st-now");
    await page.locator("#st-m-play").click();
    await visible(page, "#st-shape svg");
    await page.locator("#st-now").click();
    assert.equal(await page.locator("#st-shape svg").count(), 0);
  });

  scenario("shows the chord with your capo, and the words of the moment", async ({page}) => {
    await openSong(page);
    await page.locator("#capo-up").click();
    await page.locator("#capo-up").click();
    await openStars(page);
    assert.equal(await text(page, "#st-now"), "Bb");
    assert.match(await text(page, "#st-note"), /Capo 2/);
    await jump(page, 10.2);
    await says(page, "#st-now", "F");
    await soon(async () => assert.match(await text(page, "#st-line"), /harbour/));
  });

  scenario("its slider goes to a place in the song, and Space plays from there", async ({page}) => {
    await openSong(page);
    await openStars(page);
    await page.locator("#st-seek").fill("30.4");
    await near(page, 30.4);
    await says(page, "#st-time", "0:30");
    await soon(async () => assert.match(await text(page, "#st-line"), /hold/));
    await page.locator("#st-seek").press("ArrowRight");
    await near(page, 35.4);
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await paused(page), false));
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await paused(page), true));
  });

  scenario("a playlist moves on inside it, and Back lands on the song that is playing", async ({page, server}) => {
    await server.setPlaylists([{id: LIST, name: "Warm-up", songs: [ETUDE, CHINESE]}]);
    await openSong(page, ETUDE, LIST);
    await openStars(page);
    await jump(page, 11);
    await page.keyboard.press(" ");
    await says(page, "#st-title", "灯火");
    await visible(page, VIEW);
    await soon(async () => assert.equal(await paused(page), false));
    await page.goBack();
    await hidden(page, VIEW);
    await ready(page, "灯火");
    assert.match(page.url(), new RegExp(`#/song/${CHINESE}/in/${LIST}$`));
    assert.equal(await paused(page), false);
    await soon(async () => assert.match(await page.title(), /灯火/));
  });

  scenario("the sky is drawn while words are sung, to watch and to play", async ({page}) => {
    await openSong(page);
    await openStars(page);
    await jump(page, 9.4);
    for (const mode of ["#st-m-play", "#st-m-watch"]) {
      await page.locator(mode).click();
      await soon(async () => assert.ok((await sky(page)).lit > 100, mode));
    }
  });

  scenario("with reduced motion the stars are there and hold still", {reducedMotion: "reduce"}, async ({page}) => {
    await openSong(page);
    await page.evaluate(() => document.fonts.load("500 20px Figtree").then(() => {})); // a font that comes later lays the sky out again
    await openStars(page);
    await jump(page, 8.9); // "lanterns" is sung from 8.8 to 9.2
    const before = await sky(page);
    await jump(page, 9.1);
    const after = await sky(page);
    assert.ok(before.lit > 100);
    assert.ok(before.picture === after.picture, "the sky moved within a word");
    await jump(page, 12.6);
    assert.ok((await sky(page)).picture !== before.picture, "the next line has a sky of its own");
  });
});
