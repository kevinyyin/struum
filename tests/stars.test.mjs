import assert from "node:assert";
import {test} from "node:test";
import {ahead, wordLimit, songLines, cutScenes, room, placeScene, textRows, textWords} from "../static/stars.js";

const SIZES = [[1280, 800], [375, 812], [812, 375]];
const name = (c) => c.name;
const measure = (text, size) => [...text].reduce((w, c) => w + (c > "⺀" ? 1 : .56), 0) * size;

// A made-up sheet. Each line: [start, seconds a word, "words"] or [start, seconds a chord, ["C", "G"]].
const sheet = (lines) => ({duration: 90, rows: lines.map(([start, gap, words]) => (Array.isArray(words)
  ? {type: "instrumental", start, end: start + gap * words.length, chords: words.map((n, i) => ({name: n, time: start + i * gap}))}
  : {type: "lyrics", start, end: start + gap * words.split(" ").length, words: words.split(" ").map((text, i) => ({text, start: start + i * gap, chords: i ? [] : [{name: "C", time: start}]}))}))});

const ENGLISH = sheet([[0, 1, ["C", "G", "Am", "F"]], [5, .3, "seven paper lanterns over the quiet harbour"], [7.1, .3, "and nobody remembers who lit them"], [8.9, .12, "we counted every window on the hill until the rain came down"],
  [10.3, .4, "hold on"], [20, .5, "morning"], [21, .3, "is a slow train with the lights still on"], [24, 1, ["C", "F"]], [27, .3, "seven paper lanterns"]]);
const CHINESE = sheet([[1, .3, "桥 下 的 船 慢 慢 走"], [3.2, .3, "我 在 窗 边 数 灯 火"], [5.4, .3, "风 把 信 吹 到 海 上 去"], [8, .4, "天 亮 了"]]);
const CHORDS = sheet([[0, 2, ["C", "G", "Am", "F", "C", "G"]], [12, 2, ["Dm7", "G", "Cmaj7"]]]);
const LONG = sheet([[1, .2, Array.from({length: 32}, (_, i) => `word${i}`).join(" ")]]);
const SONGS = {ENGLISH, CHINESE, CHORDS, LONG};

const each = (check) => {
  for (const [song, s] of Object.entries(SONGS)) for (const [W, H] of SIZES) for (const play of [true, false]) {
    const cap = wordLimit(W, H), lines = songLines(s, name), {scenes, texts} = cutScenes(lines, cap, s.duration);
    check({where: `${song} ${W}x${H} ${play ? "play" : "watch"}`, cap, lines, scenes, texts, place: () => scenes.forEach((x, n) => placeScene(x, n, room(W, H, play), measure))});
  }
};

test("the word limit follows the window", () => assert.deepEqual(SIZES.map(([w, h]) => wordLimit(w, h)), [15, 14, 12]));

test("scenes keep to the limit, and every word appears once, in order", () => each(({where, cap, lines, scenes, texts}) => {
  const all = lines.flatMap((l) => l.words);
  for (const s of scenes) assert.ok(s.stars.length <= cap, where);
  assert.deepEqual(scenes.flatMap((s) => s.stars.map((x) => x.w)), all, where);
  assert.deepEqual(texts.flatMap((x) => x.words), all, where);
}));

test("a new scene starts after a long gap and between singing and chords", () => {
  const {scenes} = cutScenes(songLines(ENGLISH, name), 15, 90);
  assert.deepEqual(scenes.map((s) => s.stars[0].w.start), [0, 5, 8.9, 20, 24, 27]);
  assert.deepEqual(scenes.map((s) => s.solo), [true, false, false, false, true, false]);
});

test("a line that is too long is split evenly", () => {
  const sizes = (cap) => cutScenes(songLines(LONG, name), cap, 90).texts.map((x) => x.words.length);
  assert.deepEqual(sizes(15), [11, 11, 10]);
  assert.deepEqual(sizes(12), [11, 11, 10]);
});

test("the last word of a scene always gets its moment, and the last scene is gone when the song ends", () => {
  each(({where, scenes}) => { for (const s of scenes) assert.ok(s.hide >= s.last + .35 - 1e-9, where); });
  const {scenes} = cutScenes(songLines(CHINESE, name), 15, 11);
  assert.ok(scenes.at(-1).hide <= 10.6);
});

test("the next line shows once this one is sung, at most 3 seconds early", () => each(({where, texts}) => texts.forEach((x, i) => {
  if (!i) return assert.equal(x.show, 0);
  const start = x.words[0].start;
  assert.ok(x.show <= start && x.show >= start - 3 && (x.show >= texts[i - 1].words.at(-1).start), where);
})));

test("no word covers another once they are sung, and none leaves the window", () => each(({where, scenes, place}) => {
  place();
  const [W, H] = where.split(" ")[1].split("x").map(Number);
  for (const s of scenes) s.stars.forEach((a, i) => {
    assert.ok(a.box.x0 >= -9 && a.box.x1 <= W + 9 && a.box.y0 >= 0 && a.box.y1 <= H, `${where} ${a.w.text} is outside`);
    for (const b of s.stars.slice(i + 1)) assert.ok(a.box.x0 >= b.box.x1 || a.box.x1 <= b.box.x0 || a.box.y0 >= b.box.y1 || a.box.y1 <= b.box.y0, `${where}: ${a.w.text} and ${b.w.text}`);
  });
}));

test("the same song always makes the same picture", () => each(({where, scenes, place}) => {
  place();
  const once = JSON.stringify(scenes);
  place();
  assert.equal(JSON.stringify(scenes), once, where);
}));

test("a word that is held gets bigger", () => {
  const s = sheet([[1, .1, "quick brown foxes"], [2, 1, "slow"]]), {scenes} = cutScenes(songLines(s, name), 15, 90);
  placeScene(scenes[0], 0, room(1280, 800, true), measure);
  const size = Object.fromEntries(scenes[0].stars.map((x) => [x.w.text, x.size]));
  assert.ok(size.slow > size.quick * 2 && size.slow > size.foxes); // foxes is its line's big word, but not held
});

test("one word a line stays medium, and it is not a filler word", () => {
  const [line] = songLines(sheet([[1, .3, "the lanterns and the"]]), name);
  assert.deepEqual(line.words.filter((w) => w.big).map((w) => w.text), ["lanterns"]);
});

test("a song with nothing in it draws nothing", () => assert.deepEqual(cutScenes(songLines({rows: []}, name), 15, 90), {scenes: [], texts: []}));

test("the lyric text wraps where the page will wrap it, so stars stay clear of it", () => {
  const word = "a".repeat(15), text = cutScenes(songLines(sheet([[1, .3, `${word} ${word} ${word}`]]), name), 14, 90).texts[0]; // each is over half a phone's width
  assert.equal(textRows(text, room(375, 812, true), measure), 3);
});

test("a chord hangs over the words after it, and only pushes the next one where two would touch", () => {
  const text = {solo: false, words: [{text: "a", chord: "F#m7b5", space: true}, {text: "b", chord: "C", space: true}, {text: "lantern", chord: "", space: true}, {text: "c", chord: "G"}]};
  const push = textWords(text, 24, measure).map((w) => w.push);
  assert.ok(push[1] > 0);
  assert.deepEqual([push[0], push[2], push[3]], [0, 0, 0]);
});

test("stars run a little ahead of the song, so a word is lit when it is heard", () => {
  assert.equal(ahead(10), 10.15);
  assert.equal(ahead(10, null, true), 10); // nothing fades in with reduced motion
  assert.ok(ahead(19.95, {end: 20}) < 20); // in a loop, the word after it must not flash up
  assert.equal(ahead(21, {end: 20}), 21.15);
});
