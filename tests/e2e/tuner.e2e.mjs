// The tuner, listening to a made-up A string through Chromium's fake microphone.
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {e2e, go, says, soon, text, visible} from "./helpers.mjs";

// One second of 110 Hz with a few harmonics, 16-bit mono. A whole number of periods, so it repeats without a click.
function aString(rate = 48000) {
  const wav = Buffer.alloc(44 + rate * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + rate * 2, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(rate * 2, 40);
  for (let i = 0; i < rate; i++) {
    const v = [.5, .25, .12, .06].reduce((sum, level, k) => sum + level * Math.sin(2 * Math.PI * 110 * (k + 1) * i / rate), 0);
    wav.writeInt16LE(Math.round(v * .6 * 32767), 44 + i * 2);
  }
  return wav;
}
const args = async (folder) => {
  await writeFile(join(folder, "a-string.wav"), aString());
  return ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${join(folder, "a-string.wav")}`];
};
// Keeps the microphones the page opened, to see that it closes them.
const keepMics = (page) => page.addInitScript(() => {
  window.mics = [];
  const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (want) => { const s = await ask(want); window.mics.push(...s.getTracks()); return s; };
});
const mics = (page) => page.evaluate(() => window.mics.map((t) => t.readyState));

e2e("The tuner", {args}, (scenario) => {
  scenario("hears an A string in tune, until Stop", async ({page}) => {
    await keepMics(page);
    await page.goto("/#/tuner");
    await says(page, "#tn-read", /^Press Start/);
    await page.locator("#tn-start").click();
    await says(page, "#tn-read", "In tune · A string");
    assert.equal(await text(page, "#tn-note"), "A");
    assert.deepEqual(await page.locator("#tn-strings li.ok").allTextContents(), ["A"]);
    assert.deepEqual(await mics(page), ["live"]);
    await page.getByRole("button", {name: "Stop"}).click();
    await says(page, "#tn-read", /^Press Start/);
    assert.deepEqual(await mics(page), ["ended"]);
    await page.getByRole("button", {name: "Start tuner"}).click(); // and it can start again
    await says(page, "#tn-read", "In tune · A string");
  });

  scenario("leaving the page turns the microphone off", async ({page}) => {
    await keepMics(page);
    await page.goto("/#/tuner");
    await page.locator("#tn-start").click();
    await says(page, "#tn-read", /In tune/);
    await go(page, "#/");
    await visible(page, "#view-songs");
    await soon(async () => assert.deepEqual(await mics(page), ["ended"]));
    await go(page, "#/tuner");
    await says(page, "#tn-start", "Start tuner");
  });

  scenario("a refused microphone says how to allow it", async ({page}) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Permission denied", "NotAllowedError"); };
    });
    await page.goto("/#/tuner");
    await page.locator("#tn-start").click();
    await says(page, "#error-text", /needs the microphone.*Allow it/);
    assert.equal(await text(page, "#tn-start"), "Start tuner");
    assert.equal(await page.locator("#tn-start").isDisabled(), false);
  });
});
