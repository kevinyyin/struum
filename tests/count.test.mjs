import test from "node:test";
import assert from "node:assert/strict";
import { clicks } from "../static/count.js";

const every = (gap, n, start = 0) => Array.from({ length: n }, (_, i) => start + i * gap);
const song = (gap, n, per, start = 0) => ({ bpm: 60 / gap, beats_per_bar: per, beats: every(gap, n, start), bars: every(per, Math.floor(n / per)) });
const before = (list) => list.map((c) => Number(c.before.toFixed(3))), strong = (list) => list.map((c) => (c.strong ? "X" : ".")).join("");

test("a loop that starts on a bar gets that bar's count before it", () => {
  const c = clicks(song(.5, 40, 4), 8);
  assert.deepEqual(before(c), [2, 1.5, 1, .5]);
  assert.equal(strong(c), "X...");
});

test("a line that starts between two beats does so after the count too", () => {
  const c = clicks(song(.5, 40, 4), 8.7); // the next beat is at 9
  assert.deepEqual(before(c), [1.7, 1.2, .7, .2]);
  assert.equal(strong(c), "..X."); // 9 is beat 3, so the clicks are 3 4 1 2
});

test("a line that starts just after a beat starts on it", () => {
  assert.deepEqual(before(clicks(song(.5, 40, 4), 8.06)), [2.06, 1.56, 1.06, .56]);
});

test("3/4 and 6/8 count their own bar", () => {
  assert.equal(strong(clicks(song(.5, 60, 3), 9)), "X..");
  assert.equal(strong(clicks(song(.32, 60, 6), 1.92 * 3)), "X.....");
});

test("the tempo is the one of that part of the song", () => {
  const beats = [...every(.5, 20), ...every(.6, 20, 10)];
  assert.deepEqual(before(clicks({ beats_per_bar: 4, beats, bars: [0], bpm: 110 }, 16)), [2.4, 1.8, 1.2, .6]);
});

test("without bars: four alike; without beats: from the tempo; at the very start and end of a song too", () => {
  const loose = clicks({ beats_per_bar: 0, bpm: 0, beats: every(.8, 20), bars: [] }, 8);
  assert.deepEqual([before(loose), strong(loose)], [[3.2, 2.4, 1.6, .8], "...."]);
  assert.deepEqual(before(clicks({ bpm: 120, beats_per_bar: 4 }, 3)), [2, 1.5, 1, .5]);
  assert.equal(clicks({}, 3).length, 4);
  assert.deepEqual(before(clicks(song(.5, 40, 4, 1), 0)), [2, 1.5, 1, .5]); // the first beat is only at 1
  assert.deepEqual(before(clicks(song(.5, 10, 4), 60)), [2, 1.5, 1, .5]);
});
