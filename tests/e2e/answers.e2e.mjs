// Every control answers: it shows a press at once, tells its true state, and says so while it waits.
import assert from "node:assert/strict";
import {ETUDE, LANTERNS, chordsOf, e2e, go, hidden, jump, openSong, paused, says, soon, still, text, time, visible} from "./helpers.mjs";

const PHONE = {viewport: {width: 390, height: 844}};
const style = (page, selector, what) => page.locator(selector).evaluate((e, k) => getComputedStyle(e)[k], what);
const middle = async (page, selector) => { const b = await page.locator(selector).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
// Press at one place, let go at another.
const drag = async (page, from, to, meanwhile = async () => {}) => {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, {steps: 8});
  await meanwhile();
  await page.mouse.up();
};
const speed = (page) => page.evaluate(() => document.getElementById("audio").playbackRate);

e2e("Controls", {}, (scenario) => {
  scenario("a pressed button shows it, one at its end does not", PHONE, async ({page}) => {
    await openSong(page);
    for (const [selector, answers] of [["#play", true], ["#loop", true], ["#tab-strum", true], ["#capo-up", true], ["#suggest", true], ["#capo-down", false]]) {
      await page.mouse.move(...await middle(page, selector));
      await page.mouse.down();
      if (answers) await soon(async () => assert.equal(await style(page, selector, "scale"), "0.93", selector), 1000);
      else { await page.waitForTimeout(150); assert.equal(await style(page, selector, "scale"), "none", selector); }
      await page.mouse.move(5, 300); // let go beside it: nothing is chosen
      await page.mouse.up();
    }
  });

  scenario("the capo stops at its ends and says when it is the easiest", async ({page}) => {
    await openSong(page);
    const off = (id) => page.locator(id).getAttribute("aria-disabled");
    assert.deepEqual([await off("#capo-down"), await off("#capo-up")], ["true", "false"]);
    const top = async () => { await still(page); return (await page.locator("#sheet").boundingBox()).y; };
    const before = await top();
    for (let i = 0; i < 7; i++) await page.locator("#capo-up").click();
    assert.deepEqual([await off("#capo-down"), await off("#capo-up")], ["false", "true"]);
    assert.equal(await top(), before, "Reset came without moving the sheet");
    await page.locator("#suggest").click();
    assert.equal(await text(page, "#suggest"), "Easiest capo ✓");
    const chords = await chordsOf(page, 0);
    await page.locator("#suggest").click({force: true}); // force: it says it is disabled
    assert.deepEqual(await chordsOf(page, 0), chords);
  });

  scenario("the speed button slides, and a tap still opens its sheet", PHONE, async ({page}) => {
    await openSong(page);
    const [x, y] = await middle(page, "#rate");
    await drag(page, [x, y], [x - 72, y], async () => {
      assert.equal(await text(page, "#ratetip b"), "70%");
      await soon(async () => assert.equal(await style(page, "#ratetip", "opacity"), "1"));
    });
    assert.equal(await speed(page), .7);
    await hidden(page, "#speed-menu");
    await soon(async () => assert.equal(await style(page, "#ratetip", "opacity"), "0"));
    await drag(page, [x, y], [x + 80, y]);
    assert.equal(await speed(page), 1); // as fast as it goes
    await page.locator("#rate").click();
    await visible(page, "#speed-menu");
  });

  scenario("the pill in the speed sheet can be dragged, and the sheet stays", PHONE, async ({page}) => {
    await openSong(page);
    await page.locator("#rate").click();
    await still(page);
    const at = (label) => middle(page, `#speed-menu label:has-text("${label}")`);
    await drag(page, await at("100%"), await at("60%"));
    assert.equal(await speed(page), .6);
    assert.equal(await text(page, "#tempo b"), "60%");
    assert.equal(await page.locator("#speed-menu input:checked").getAttribute("value"), "0.6");
    await visible(page, "#speed-menu");
  });

  scenario("a touch on the bar says where it is, a drag how many lines loop", async ({page}) => {
    await openSong(page);
    const b = await page.locator("#track").boundingBox(), at = (t) => [b.x + b.width * t / 44, b.y + 14];
    await page.mouse.move(...at(9));
    await page.mouse.down();
    assert.match(await text(page, "#tip"), /^0:0[89]/);
    await page.mouse.move(...at(17), {steps: 6});
    assert.equal(await text(page, "#tip"), "Loop 3 lines");
    await page.mouse.up();
    await soon(async () => assert.equal(await style(page, "#tip", "opacity"), "0"));
  });

  scenario("play shows that the sound is on its way", async ({page}) => {
    let send;
    const wait = new Promise((done) => { send = done; });
    await page.route(/audio\.mp3/, async (route) => { await wait; await route.fallback(); });
    await page.goto(`/#/song/${LANTERNS}`);
    await page.locator("#play").click();
    await page.locator("#play.wait").waitFor();
    send();
    await soon(async () => assert.ok(await time(page) > 0));
    assert.equal(await page.locator("#play.wait").count(), 0);
  });

  scenario("the count-in counts in the play button, and Pause clears it", async ({page}) => {
    await page.addInitScript(() => localStorage.setItem("strum_count", "on"));
    await openSong(page);
    await jump(page, 10);
    await page.locator("#loop").click();
    await page.locator("#play").click();
    for (const n of ["1", "2", "3"]) await says(page, "#play .beat", n);
    await page.locator("#play").click();
    assert.equal(await page.locator(".beat").count(), 0);
    await page.locator("#play").click();
    await soon(async () => assert.equal(await paused(page), false));
    assert.equal(await page.locator(".beat").count(), 0);
  });
});

e2e("Menus and questions", {}, (scenario) => {
  scenario("a press beside an open menu closes it and does nothing else", PHONE, async ({page}) => {
    await page.goto("/");
    await page.locator("#songs-list a").first().waitFor();
    await page.locator("#songs-view").click();
    await still(page);
    await page.mouse.click(...await middle(page, "#songs-list a"));
    await hidden(page, "#look-menu");
    assert.equal(new URL(page.url()).hash, "");
    await page.locator("#songs-list a").first().click(); // and the next one counts
    await visible(page, "#view-song");
  });

  scenario("the keys are the page's again as soon as a speed is picked", async ({page}) => {
    await openSong(page);
    await page.locator("#rate").click();
    await page.locator("#speed-menu label", {hasText: "80%"}).click();
    await page.keyboard.press("l");
    assert.equal(await page.locator("#loop").getAttribute("aria-pressed"), "true");
  });

  scenario("a sheet can be pulled down", {...PHONE, hasTouch: true}, async ({page}) => {
    await openSong(page);
    const touch = await page.context().newCDPSession(page);
    const pull = async (by) => {
      await page.locator("#more").tap();
      await still(page);
      const {x, y} = await page.locator("#more-menu").boundingBox(), at = (dy) => [{x: x + 180, y: y + 12 + dy}];
      await touch.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: at(0)});
      for (let k = 1; k <= 10; k++) {
        await touch.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: at(by * k / 10)});
        await page.waitForTimeout(30);
      }
      await touch.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
    };
    await pull(40); // not far, and slowly: it goes back
    await still(page);
    await visible(page, "#more-menu");
    await page.keyboard.press("Escape");
    await hidden(page, "#more-menu");
    await pull(260);
    await hidden(page, "#more-menu");
  });

  scenario("a question waits for an answer, Escape is a no, and the page behind it hears no keys", async ({page, server, say, dialogs}) => {
    say.yes = null;
    await openSong(page);
    const ask = async () => { await page.locator("#more").click(); await page.locator("#delete-song").click(); await visible(page, ".ask[open]"); };
    await ask();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Cancel");
    await page.keyboard.press("l");
    assert.equal(await page.locator("#loop").getAttribute("aria-pressed"), "false");
    await page.keyboard.press("Escape");
    await soon(async () => assert.equal(await page.locator(".ask").count(), 0));
    await ask();
    await page.mouse.click(5, 5); // beside it
    await soon(async () => assert.equal(await page.locator(".ask").count(), 0));
    assert.deepEqual(dialogs, Array(2).fill('Delete "Paper Lanterns"?'));
    await server.sheet(LANTERNS); // still there
    await visible(page, "#view-song");
  });
});

e2e("Movement", {}, (scenario) => {
  scenario("Back returns to where you were in the list", {viewport: {width: 320, height: 480}}, async ({page}) => {
    await openSong(page, ETUDE); // so opening it again below does not change the list
    await page.locator("#back").click();
    await visible(page, "#view-songs");
    await still(page);
    await page.locator("#main").evaluate((m) => m.scrollTo({top: 150, behavior: "instant"}));
    const top = () => page.locator("#main").evaluate((m) => m.scrollTop), was = await top();
    assert.ok(was > 60, `the list scrolls: ${was}`);
    await page.locator(`#songs-list a[href="#/song/${ETUDE}"]`).evaluate((a) => a.click());
    await visible(page, "#view-song");
    await page.locator("#back").click();
    await visible(page, "#view-songs");
    assert.equal(await top(), was);
    await go(page, "#/tuner");
    await visible(page, "#view-tuner");
    assert.equal(await top(), 0); // another page starts at its top
  });

  scenario("going in and out quickly leaves nothing behind", PHONE, async ({page}) => {
    await page.goto("/");
    await page.locator("#songs-list img.in").first().waitFor();
    for (let i = 0; i < 5; i++) {
      await page.locator("#songs-list a").first().evaluate((a) => a.click());
      await visible(page, "#view-song");
      await page.locator("#back").evaluate((a) => a.click());
      await visible(page, "#view-songs");
    }
    await still(page);
    await soon(async () => assert.equal(await page.locator(".flight, .flying, .opening").count(), 0));
  });

  scenario("with reduced motion nothing moves, and it all still works", {...PHONE, reducedMotion: "reduce"}, async ({page}) => {
    await page.goto("/");
    const moving = () => page.evaluate(() => document.getAnimations().length);
    await page.locator("#songs-list a").first().click();
    await visible(page, "#view-song");
    assert.equal(await moving(), 0);
    await page.locator("#capo-up").click();
    await page.locator("#rate").click();
    assert.equal(await moving(), 0);
    await page.locator("#speed-menu label", {hasText: "70%"}).click();
    assert.equal(await page.locator("#speed-menu").isVisible(), false);
    assert.equal(await speed(page), .7);
  });
});
