// The Songs page, the song page, the player, and what happens when something does not load.
import assert from "node:assert/strict";
import {CHINESE, ETUDE, FLAT, HOSTILE, LANTERNS, chordOf, chordsOf, e2e, go, hidden, jump, listed, menu, near, openSong, paused, plainTiles, play,
  ready, row, says, soon, still, tapWord, text, time, visible} from "./helpers.mjs";

const NEWEST = ["Paper Lanterns", "灯火", "Flat Key Blues", "Quiet Etude"];
const HOSTILE_TITLE = '<img src=x onerror="window.pwned=1"> & "quotes", a very long title that goes on and on and on';
const showsSongs = (page, want) => soon(async () => assert.deepEqual(await listed(page, "#songs-list"), want));

e2e("Songs", {}, (scenario) => {
  scenario("the newest song comes first, each with its artist and length", async ({page}) => {
    await page.goto("/");
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
    const first = await text(page, "#songs-list li:first-child");
    assert.match(first, /The Harbour Lights/);
    assert.match(first, /0:44/);
  });

  scenario("covers or list, and the theme, are remembered", async ({page}) => {
    const color = () => page.locator("meta[name=theme-color]").getAttribute("content");
    const wide = async () => { await still(page); return (await page.locator("#songs-list li").first().boundingBox()).width; };
    await page.goto("/");
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
    const covers = await wide(), dusk = await color();
    await page.locator("#songs-view").click();
    await page.locator("#look-menu label", {hasText: "List"}).click();
    await page.locator("#look-menu label", {hasText: "Aurora"}).click();
    const list = await wide(), aurora = await color();
    assert.ok(list > covers * 1.5, `a row is as wide as the page: ${covers} -> ${list}`);
    assert.notEqual(aurora, dusk);
    await page.keyboard.press("Escape");
    await hidden(page, "#look-menu");

    await page.reload();
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
    assert.equal(await wide(), list);
    assert.equal(await color(), aurora);
    await page.locator("#songs-view").click();
    const chosen = await page.locator("#look-menu label:has(input:checked)").allTextContents();
    assert.deepEqual(chosen.map((s) => s.trim()), ["List", "Aurora"]);
  });

  scenario("search finds titles and artists, whatever the case or accents", async ({page}) => {
    await page.goto("/");
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
    for (const [typed, found] of [["PAPER", ["Paper Lanterns"]], ["harbour lights", ["Paper Lanterns"]], ["étude", ["Quiet Etude"]], ["海边", ["灯火"]],
      ["e", [...NEWEST.filter((t) => t !== "灯火"), HOSTILE_TITLE]]]) {
      await page.locator("#songs-q").fill(typed);
      await showsSongs(page, found);
    }
    await page.locator("#songs-q").fill("zzz");
    await says(page, "#songs-list", 'None of your songs match "zzz".');
    await page.locator("#songs-q").press("Escape");
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
  });

  scenario("the song you opened last leads the page", async ({page}) => {
    await openSong(page, FLAT);
    await page.locator("#back").click();
    await visible(page, "#view-songs");
    assert.deepEqual(await listed(page, "#songs-list"), ["Flat Key Blues", "Paper Lanterns", "灯火", "Quiet Etude", HOSTILE_TITLE]);
    const first = page.locator("#songs-list li").first();
    assert.match(await first.textContent(), /Keep playing/);
    assert.equal(await page.getByText("Keep playing").count(), 1);
    await first.locator("a").click();
    await ready(page, "Flat Key Blues");
  });

  scenario("a title made of HTML is only ever text", async ({page}) => {
    const unhurt = async () => assert.equal(await page.evaluate(() => window.pwned), undefined);
    await page.goto("/");
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
    await unhurt();
    await openSong(page, HOSTILE);
    assert.equal(await text(page, "#title"), HOSTILE_TITLE);
    assert.match(await text(page, "#artist"), /^<b>Bold<\/b>/);
    await unhurt();
    await page.goto(`/data/${HOSTILE}/sheet.html`); // the saved web page
    assert.match(await text(page, "body"), /<img src=x/);
    await unhurt();
  });

  scenario("a cover that cannot be loaded leaves a plain tile", async ({page, expect}) => {
    expect(/i\.ytimg\.com/);
    await page.route(/i\.ytimg\.com/, (route) => route.abort());
    await page.goto("/");
    await showsSongs(page, [...NEWEST, HOSTILE_TITLE]);
    await plainTiles(page, "#songs-list");
  });
});

e2e("The song page", {}, (scenario) => {
  scenario("shows the sheet: sections, words, and chords over their words", async ({page}) => {
    await openSong(page);
    assert.equal(await text(page, "#title"), "Paper Lanterns");
    assert.equal(await text(page, "#artist"), "The Harbour Lights");
    assert.equal(await page.locator("#sheet .row").count(), 8);
    assert.deepEqual(await page.locator("#sheet .label").allTextContents(), ["Intro", "Instrumental", "Outro"]);
    assert.deepEqual(await chordsOf(page, 0), ["C", "G", "Am", "F"]);
    assert.deepEqual(await chordsOf(page, 1), ["C", "G"]);
    const over = async (chord, word) => {
      const c = await chordOf(page, 1, chord).boundingBox(), w = await row(page, 1).locator(".w").nth(word).boundingBox();
      assert.ok(Math.abs(c.x - w.x) < 24 && c.y < w.y + w.height / 2, `chord ${chord} is over word ${word}`);
    };
    await over(0, 0); // C over "seven"
    await over(1, 5); // G over "quiet"
    const names = await page.locator("#panel-chords figcaption").allTextContents();
    assert.deepEqual(names, ["C", "G", "Am", "F"]);
    await soon(async () => assert.equal(await page.locator("#panel-chords svg").count(), 4));
  });

  scenario("Chinese words are drawn without spaces between the characters", async ({page}) => {
    await openSong(page, CHINESE);
    const words = await row(page, 1).locator(".w").evaluateAll((all) => all.map((w) => { const b = w.getBoundingClientRect(); return [b.left, b.right]; }));
    assert.equal(words.length, 7);
    words.slice(1).forEach(([left], i) => { if (i !== 4 && i !== 3) assert.ok(left - words[i][1] < 6, `a gap before character ${i + 1}`); }); // around a chord there may be one
  });

  scenario("a tap on a chord shows its diagram, until you tap elsewhere or press Escape", async ({page}) => {
    await openSong(page);
    const pop = "#chord-pop";
    await chordOf(page, 1, 1).click();
    await visible(page, pop);
    assert.match(await text(page, pop), /^G/);
    await visible(page, `${pop} svg`);
    assert.equal(await time(page), 0); // and the song does not jump there
    await chordOf(page, 1, 0).click();
    await says(page, pop, /^C/);
    await chordOf(page, 1, 0).click(); // the same chord again
    await hidden(page, pop);
    await chordOf(page, 1, 0).click();
    await visible(page, pop);
    await page.keyboard.press("Escape");
    await hidden(page, pop);
    await page.keyboard.press("Enter"); // Escape left the focus on the chord
    await visible(page, pop);
    await page.locator("#title").click();
    await hidden(page, pop);
  });

  scenario("capo and transpose change the names, and each song remembers its own", async ({page}) => {
    await openSong(page);
    await page.locator("#capo-up").click();
    await page.locator("#capo-up").click();
    assert.deepEqual(await chordsOf(page, 0), ["Bb", "F", "Gm", "Eb"]);
    assert.equal(await text(page, "#now-name"), "Bb");
    await page.locator("#tr-up").click();
    assert.deepEqual(await chordsOf(page, 0), ["B", "F#", "G#m", "E"]);
    await page.keyboard.press("-");
    await page.keyboard.press("+");

    await page.reload();
    await ready(page);
    assert.deepEqual(await chordsOf(page, 0), ["B", "F#", "G#m", "E"]);
    assert.equal(await text(page, "#capo"), "2");
    assert.equal(await text(page, "#transpose"), "+1");
    await go(page, `#/song/${ETUDE}`);
    await ready(page, "Quiet Etude");
    assert.equal(await text(page, "#capo"), "0");
    await go(page, "#/");
    await soon(async () => assert.match(await text(page, `#songs-list a[data-id="${LANTERNS}"]`), /Capo 2/));
  });

  scenario("Easiest capo picks the easiest shapes; Reset goes back", async ({page}) => {
    await openSong(page);
    await hidden(page, "#reset");
    await page.locator("#capo-up").click();
    await page.locator("#suggest").click();
    const easy = await chordsOf(page, 0);
    assert.ok(!easy.some((n) => ["F", "Bb", "B", "Fm", "Bm", "F#m"].includes(n)), `no barre chords: ${easy}`);
    await page.locator("#reset").click();
    assert.deepEqual(await chordsOf(page, 0), ["C", "G", "Am", "F"]);
    assert.equal(await text(page, "#capo"), "0");
    await hidden(page, "#reset");
    await page.reload();
    await ready(page);
    assert.deepEqual(await chordsOf(page, 0), ["C", "G", "Am", "F"]);
  });

  scenario("the Chords and Strumming tabs swap their panels", async ({page}) => {
    await openSong(page);
    await visible(page, "#panel-chords");
    await page.getByRole("tab", {name: "Strumming"}).click();
    await visible(page, "#panel-strum");
    await hidden(page, "#panel-chords");
    assert.match(await text(page, "#panel-strum"), /D\s+D U.*96 BPM/s);
    await page.getByRole("tab", {name: "Chords"}).click();
    await visible(page, "#panel-chords");
    await hidden(page, "#panel-strum");
  });

  scenario("S switches the large sheet, and it stays", async ({page}) => {
    const size = () => row(page, 1).evaluate((r) => parseFloat(getComputedStyle(r.querySelector(".w")).fontSize));
    await openSong(page);
    const small = await size();
    await page.keyboard.press("s");
    const large = await size();
    assert.ok(large > small, `${small} -> ${large}`);
    assert.equal(await page.locator("#large").getAttribute("aria-pressed"), "true");
    await page.reload();
    await ready(page);
    assert.equal(await size(), large);
    await page.locator("#large").click();
    assert.equal(await size(), small);
  });

  scenario("playing never makes the sheet large, nor does the choice the first play used to store", async ({page}) => {
    const size = () => row(page, 1).evaluate((r) => parseFloat(getComputedStyle(r.querySelector(".w")).fontSize));
    const pressed = () => page.locator("#large").getAttribute("aria-pressed");
    await openSong(page);
    const small = await size();
    await play(page);
    assert.equal(await size(), small);
    assert.equal(await pressed(), "false");
    await page.evaluate(() => localStorage.setItem("strum_large", "1"));
    await page.reload();
    await ready(page);
    assert.equal(await size(), small);
    assert.equal(await pressed(), "false");
    await page.locator("#large").click(); // your own choice still counts
    await page.reload();
    await ready(page);
    assert.ok(await size() > small);
    assert.equal(await pressed(), "true");
  });

  scenario("the sheet can be saved as text and as a web page", async ({page}) => {
    await openSong(page);
    await page.locator("#more").click();
    for (const [link, first] of [["#save-txt", /Paper Lanterns/], ["#save-html", /^<!doctype html>/i]]) {
      const saved = await page.request.get(await page.locator(link).getAttribute("href"));
      assert.equal(saved.status(), 200);
      const body = await saved.text();
      assert.match(body, first);
      assert.match(body, /lanterns/);
    }
  });

  scenario("Back returns to Songs and stops the music", async ({page}) => {
    await openSong(page);
    await play(page);
    await page.locator("#back").click();
    await visible(page, "#view-songs");
    await hidden(page, "#player");
    assert.equal(await paused(page), true);
    await page.goBack();
    await ready(page, "Paper Lanterns");
  });

  scenario("the theme can be changed from a song too", async ({page}) => {
    await openSong(page);
    const color = () => page.locator("meta[name=theme-color]").getAttribute("content"), before = await color();
    await menu(page, "#pick-theme");
    await page.locator("#theme-menu label", {hasText: "Nebula"}).click();
    assert.notEqual(await color(), before);
  });
});

e2e("The player", {}, (scenario) => {
  const looped = (page) => page.locator("#sheet .row").evaluateAll((rows) => rows.flatMap((r, i) => (r.classList.contains("loop") ? [i] : [])));
  const current = (page, i) => soon(async () => assert.deepEqual(
    await page.locator("#sheet .row").evaluateAll((rows) => rows.flatMap((r, k) => (r.classList.contains("now") ? [k] : []))), [i]));
  const back = (page, before) => page.waitForFunction((t) => { const a = document.getElementById("audio"); return a.currentTime < t && !a.paused; }, before);
  // Where a moment of the song is on the bar.
  const spot = async (page, t) => {
    const box = await page.locator("#track").boundingBox(), d = await page.evaluate(() => document.getElementById("audio").duration);
    return [box.x + t / d * box.width, box.y + box.height / 2];
  };

  scenario("plays and pauses by its button and by Space", async ({page}) => {
    await openSong(page);
    await play(page);
    await soon(async () => assert.equal(await page.locator("#play").getAttribute("aria-label"), "Pause"));
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await paused(page), true));
    await soon(async () => assert.equal(await page.locator("#play").getAttribute("aria-label"), "Play"));
    await page.keyboard.press(" ");
    await soon(async () => assert.equal(await paused(page), false));
    await page.locator("#play").click();
    await soon(async () => assert.equal(await paused(page), true));
  });

  scenario("a tap on a line goes there; the arrows step from line to line", async ({page}) => {
    await openSong(page);
    await tapWord(page, 3, 1);
    await near(page, 16);
    await current(page, 3);
    await page.keyboard.press("ArrowLeft");
    await near(page, 12);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await near(page, 20);
    await jump(page, 25);
    await page.keyboard.press("ArrowLeft"); // first back to the start of this line
    await near(page, 20);
    await row(page, 2).focus();
    await page.keyboard.press("Enter");
    await near(page, 12);
  });

  scenario("L repeats the line until L is pressed again", async ({page}) => {
    await openSong(page);
    await jump(page, 9);
    await page.keyboard.press("l");
    assert.deepEqual(await looped(page), [1]);
    assert.equal(await page.locator("#loop").getAttribute("aria-pressed"), "true");
    await jump(page, 10.5);
    await play(page);
    await back(page, 10);
    assert.ok(await time(page) >= 7.9);
    await page.keyboard.press("l");
    assert.deepEqual(await looped(page), []);
    await jump(page, 11.8);
    await page.waitForFunction(() => document.getElementById("audio").currentTime > 12.2); // on into the next line
  });

  scenario("Shift and an arrow grow the loop, and it repeats as a whole", async ({page}) => {
    await openSong(page);
    await jump(page, 13);
    await page.keyboard.press("l");
    await page.keyboard.press("Shift+ArrowRight");
    assert.deepEqual(await looped(page), [2, 3]);
    await page.keyboard.press("Shift+ArrowLeft");
    assert.deepEqual(await looped(page), [1, 2, 3]);
    await jump(page, 15.7);
    await play(page);
    await page.waitForFunction(() => document.getElementById("audio").currentTime > 16.2); // inside, it plays on
    await jump(page, 19.6);
    await back(page, 12);
    assert.ok(await time(page) >= 7.9);
  });

  scenario("a click on the bar goes there; a drag across it loops the lines", async ({page}) => {
    await openSong(page);
    await page.mouse.click(...await spot(page, 25));
    await near(page, 25, .3);
    await current(page, 4);
    assert.deepEqual(await looped(page), []);
    await page.mouse.move(...await spot(page, 9));
    await page.mouse.down();
    await page.mouse.move(...await spot(page, 13), {steps: 3});
    await page.mouse.move(...await spot(page, 17), {steps: 3});
    await page.mouse.up();
    assert.deepEqual(await looped(page), [1, 2, 3]);
    await near(page, 8); // 25 was outside the loop
    await page.locator("#loop").click();
    assert.deepEqual(await looped(page), []);
  });

  scenario("the line, the chord and the clock follow the music", async ({page}) => {
    await openSong(page);
    const sounding = (name) => soon(async () => assert.deepEqual(await page.locator("#sheet .chord.now").allTextContents(), [name]));
    await jump(page, 9.6);
    await current(page, 1);
    await sounding("C");
    await play(page);
    await sounding("G");
    assert.equal(await text(page, "#now-name"), "G");
    assert.equal(await text(page, "#next-name"), "Am");
    await current(page, 2); // plays on into the next line
    await sounding("Am");
    await says(page, "#t-now", /^0:1[2-5]$/);
    await soon(async () => { // and that line is on the screen
      const line = await row(page, 2).boundingBox();
      assert.ok(line.y > 0 && line.y < 800, `the line is at ${line.y}`);
    });
  });

  scenario("a loop on the last line starts over at the end of the song", async ({page}) => {
    await openSong(page);
    await jump(page, 39);
    await page.keyboard.press("l");
    assert.deepEqual(await looped(page), [7]);
    await jump(page, 42.5);
    await play(page);
    await back(page, 41);
    assert.ok(await time(page) >= 37.9);
  });

  scenario("without a loop the song stops at its end, and can be played again", async ({page}) => {
    await openSong(page, ETUDE);
    await jump(page, 10.5);
    await play(page);
    await soon(async () => assert.equal(await paused(page), true));
    await soon(async () => assert.equal(await page.locator("#play").getAttribute("aria-label"), "Play"));
    await page.locator("#play").click();
    await back(page, 5);
  });
});

e2e("When something does not load", {}, (scenario) => {
  scenario("songs that cannot be loaded are not reported as no songs", async ({page, expect}) => {
    expect(/\/api\/library/);
    await page.route("**/api/library", (route) => route.fulfill({status: 500, body: "crashed"}));
    await page.goto("/");
    await says(page, "#songs-list", /Could not load your songs/);
    assert.doesNotMatch(await text(page, "#songs-list"), /No songs yet/);
    await page.unroute("**/api/library");
    await page.reload();
    await soon(async () => assert.equal((await listed(page, "#songs-list")).length, 5));
  });

  scenario("audio that cannot be loaded is reported after one more try, and plays at one press once it can", async ({page, expect}) => {
    expect(/audio\.mp3/);
    let asked = 0, gone = true;
    await page.route(/audio\.mp3/, (route) => { asked++; return gone ? route.fulfill({status: 404, body: ""}) : route.fallback(); });
    await page.goto(`/#/song/${LANTERNS}`);
    await visible(page, "#error");
    assert.match(await text(page, "#error-text"), /audio/);
    assert.equal(asked, 2);
    await page.locator("#play").click();
    await soon(async () => assert.ok(asked > 2, "Play tries again"));
    await page.waitForFunction(() => { const a = document.getElementById("audio"); return a.error && a.paused; }); // that try failed too
    await soon(async () => assert.equal(await page.locator("#play").getAttribute("aria-label"), "Play"));
    await says(page, "#error-text", /audio/);
    gone = false;
    await play(page); // one press
  });

  scenario("audio that fails once is loaded again without a word", async ({page, expect}) => {
    expect(/audio\.mp3/);
    let asked = 0;
    await page.route(/audio\.mp3/, (route) => (asked++ ? route.fallback() : route.fulfill({status: 404, body: ""})));
    await openSong(page);
    await play(page);
    assert.equal(await page.locator("#error").isVisible(), false);
  });

  scenario("the address of a song that is gone leads back to Songs", async ({page, expect}) => {
    expect(/goneforgood/);
    await page.goto("/#/song/goneforgood");
    await says(page, "#error-text", /Could not open that song/);
    await visible(page, "#view-songs");
  });
});
