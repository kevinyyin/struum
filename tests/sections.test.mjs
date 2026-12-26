import test from "node:test";
import assert from "node:assert/strict";
import { sections } from "../static/sections.js";

// "V: one two three" is a lyric line; "3" is a chord-only row of three chords. Rows are 4 seconds long.
const rows = (...list) => list.map((x, i) => (typeof x === "number"
  ? {type: "instrumental", start: i * 4, end: i * 4 + 4, chords: Array.from({length: x}, (_, k) => ({name: "C", time: i * 4 + k}))}
  : {type: "lyrics", start: i * 4, end: i * 4 + 4, words: (/[一-鿿]/.test(x) ? [...x] : x.split(" ")).map((text) => ({text, start: i * 4, chords: []}))}));
const shown = (r) => sections(r).map((s) => `${s.name} ${s.from}-${s.to}`);

const CHORUS = ["keep a little room for me", "beside the window by the sea", "the tide that finds your door"];
const V1 = ["you left the porch light on", "and I came home the long way", "still folded in my coat"];
const V2 = ["the kettle sings its only tune", "two of us remember right", "with paper on the floor"];
const BRIDGE = ["if morning comes too soon", "hang a blanket on the moon"];

test("the block of lines that comes back is the chorus, the rest are verses", () => {
  assert.deepEqual(shown(rows(4, ...V1, ...CHORUS, ...V2, ...CHORUS, 2)),
    ["Intro 0-0", "Verse 1-3", "Chorus 4-6", "Verse 7-9", "Chorus 10-12", "Outro 13-13"]);
});

test("new words before the last of three choruses are the bridge", () => {
  assert.deepEqual(shown(rows(...V1, ...CHORUS, ...V2, ...CHORUS, ...BRIDGE, ...CHORUS)),
    ["Verse 0-2", "Chorus 3-5", "Verse 6-8", "Chorus 9-11", "Bridge 12-13", "Chorus 14-16"]);
});

test("a chorus sung with a few other words is still the chorus", () => {
  const changed = [CHORUS[0], CHORUS[1], "the tide that found your open door"];
  assert.deepEqual(shown(rows(...V1, ...CHORUS, ...V2, ...changed)), ["Verse 0-2", "Chorus 3-5", "Verse 6-8", "Chorus 9-11"]);
});

test("a chorus sung twice in a row is one section", () => {
  assert.deepEqual(shown(rows(...V1, ...CHORUS, ...V2, ...CHORUS, ...CHORUS)), ["Verse 0-2", "Chorus 3-5", "Verse 6-8", "Chorus 9-14"]);
});

test("chord-only rows: three chords or more between sections are named, fewer stay with the lines before them", () => {
  assert.deepEqual(shown(rows(...V1, 2, ...CHORUS, 4, 4, ...V2, ...CHORUS)),
    ["Verse 0-3", "Chorus 4-6", "Instrumental 7-8", "Verse 9-11", "Chorus 12-14"]);
});

test("a row of chords in the middle of the chorus does not cut it in two", () => {
  const [a, b, c] = CHORUS;
  assert.deepEqual(shown(rows(...V1, a, b, 4, c, ...V2, a, b, 4, c)), ["Verse 0-2", "Chorus 3-6", "Verse 7-9", "Chorus 10-13"]);
});

test("one line left over after a chorus belongs to it", () => {
  assert.deepEqual(shown(rows(...V1, ...CHORUS, "after you", 1, ...V2, ...CHORUS)), ["Verse 0-2", "Chorus 3-7", "Verse 8-10", "Chorus 11-13"]);
});

test("words after the last chorus are the outro, with the chords that end the song", () => {
  assert.deepEqual(shown(rows(...V1, ...CHORUS, ...V2, ...CHORUS, ...BRIDGE, 4)), ["Verse 0-2", "Chorus 3-5", "Verse 6-8", "Chorus 9-11", "Outro 12-14"]);
});

test("a verse that comes back before the last chorus is not a bridge", () => {
  assert.deepEqual(shown(rows(...V1, ...CHORUS, ...V2, ...CHORUS, V1[0], ...BRIDGE, ...CHORUS)).at(-2), "Verse 12-14");
});

test("two choruses at the end, a line between them: the bridge is still found", () => {
  assert.deepEqual(shown(rows(...V1, ...CHORUS, ...V2, ...CHORUS, ...BRIDGE, ...CHORUS, "one more time", ...CHORUS)).slice(-2), ["Bridge 12-13", "Chorus 14-20"]);
});

test("a solo inside the chorus's lines is still a solo", () => {
  const [a, b, c] = CHORUS;
  assert.deepEqual(shown(rows(...V1, a, b, 4, 4, 4, 4, c, ...V2, a, b, c)), ["Verse 0-2", "Chorus 3-4", "Instrumental 5-8", "Chorus 9-9", "Verse 10-12", "Chorus 13-15"]);
});

test("Chinese lyrics, one character a word", () => {
  const verse = ["桥下的船慢慢走", "我在窗边数灯火", "风把信吹到海上"], chorus = ["等雨停了再回家", "你的歌还在路上", "把今天唱成明天"], more = ["山那边天快亮了", "谁还记得那条街", "一盏灯照着旧门"];
  assert.deepEqual(shown(rows(...verse, ...chorus, ...more, ...chorus)), ["Verse 0-2", "Chorus 3-5", "Verse 6-8", "Chorus 9-11"]);
});

test("with nothing that comes back, only the parts without words are named", () => {
  assert.deepEqual(shown(rows(4, ...V1, 3, ...V2, 1, BRIDGE[0], 3)), ["Intro 0-0", "Instrumental 4-4", "Outro 10-10"]);
  assert.deepEqual(shown(rows(4, V1[0])), ["Intro 0-0"]);
});

test("no lyrics at all, and no rows", () => {
  assert.deepEqual(shown(rows(8, 4)), ["Intro 0-1"]);
  assert.deepEqual(sections([]), []);
});

test("names given by hand replace the found ones, and go by time", () => {
  const song = rows(...V1, ...CHORUS, ...V2, ...CHORUS), fixed = [{name: "Hook", time: 24.4}, {name: "Verse", time: 4}, {name: "Hook", time: 36}]; // rows start at 0, 4, 8, …
  assert.deepEqual(sections(song, fixed), [{name: "Verse", from: 1, to: 5}, {name: "Hook", from: 6, to: 8}, {name: "Hook", from: 9, to: 11}]);
  assert.deepEqual(sections(song, []), []); // every name taken away
  assert.deepEqual(sections([], fixed), []);
  assert.deepEqual(sections(song, [{name: "A", time: 8}, {name: "B", time: 8.1}, {name: "C", time: 999}]), [{name: "A", from: 2, to: 10}, {name: "C", from: 11, to: 11}]);
});
