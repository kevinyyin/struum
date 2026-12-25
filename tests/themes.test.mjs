import assert from "node:assert";
import {test} from "node:test";
import {THEMES, themeId, scene, swatch, constellation} from "../static/themes.js";

const SIZES = [[375, 780], [1280, 800], [812, 375]];

test("five themes, dusk glow first", () => {
  assert.deepEqual(Object.keys(THEMES), ["dusk", "night", "aurora", "nebula", "spotlight"]);
  for (const t of Object.values(THEMES)) assert.match(t.top, /^#[0-9a-f]{6}$/);
});

test("a saved theme that is missing or gone falls back to dusk glow", () => {
  assert.equal(themeId("aurora"), "aurora");
  for (const saved of [null, undefined, "", "campfire", "toString", "__proto__"]) assert.equal(themeId(saved), "dusk");
});

test("every theme draws one clean picture, the same each time", () => {
  for (const id of Object.keys(THEMES)) for (const [w, h] of SIZES) {
    const svg = scene(id, w, h);
    assert.equal(svg, scene(id, w, h));
    assert.match(svg, /^<svg [^>]*>.*<\/svg>$/s);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    assert.match(svg, new RegExp(`viewBox="0 0 ${w} ${h}"`));
  }
  assert.equal(new Set(Object.keys(THEMES).map((id) => scene(id, 375, 780))).size, 5); // five different pictures
});

test("a preview is one CSS picture", () => {
  for (const id of Object.keys(THEMES)) assert.match(swatch(id), /^url\("data:image\/svg\+xml,[^"]+"\)$/);
});

test("each song has a constellation of its own", () => {
  assert.equal(constellation("4lqYdS-Ell8", 335, 140), constellation("4lqYdS-Ell8", 335, 140));
  assert.match(constellation("4lqYdS-Ell8", 335, 140), /^url\("data:image\/svg\+xml,[^"]+"\)$/);
  assert.notEqual(constellation("4lqYdS-Ell8", 335, 140), constellation("8JW6qzPCkE8", 335, 140));
  assert.doesNotMatch(constellation("", 335, 140), /NaN|undefined/);
});
