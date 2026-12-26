import test from "node:test";
import assert from "node:assert/strict";
import { applyChordEdits, EditError } from "../api/_edit.js";
import * as chords from "../static/chords.js";

const { CHORD } = chords;

const sheet = () => ({
  title: "t", video_id: "abcdefghijk",
  rows: [
    { type: "instrumental", start: 0, end: 4, chords: [{ time: 0, name: "G" }, { time: 2, name: "C" }] },
    { type: "lyrics", start: 4, end: 8, words: [
      { text: "My", start: 4, chords: [{ time: 4.2, name: "G" }] },
      { text: "friends", start: 5, chords: [] },
      { text: "are", start: 6.5, chords: [] },
    ] },
  ],
});

test("changing a chord keeps its time; lyrics are untouched", () => {
  const out = applyChordEdits(sheet(), [{ row: 1, word: 0, names: ["Em"] }]);
  assert.deepEqual(out.rows[1].words[0].chords, [{ time: 4.2, name: "Em" }]);
  assert.equal(out.rows[1].words[1].text, "friends");
  assert.ok(out.edited > 0);
});

test("adding a chord to a word starts it at that word", () => {
  const out = applyChordEdits(sheet(), [{ row: 1, word: 1, names: ["C"] }]);
  assert.deepEqual(out.rows[1].words[1].chords, [{ time: 5, name: "C" }]);
  const two = applyChordEdits(sheet(), [{ row: 1, word: 1, names: ["C", "D"] }]);
  assert.deepEqual(two.rows[1].words[1].chords.map((c) => c.time), [5, 5.75]); // spread across the word
});

test("removing chords; an emptied chord-only row disappears", () => {
  const out = applyChordEdits(sheet(), [{ row: 0, word: null, names: [] }, { row: 1, word: 0, names: [] }]);
  assert.equal(out.rows.length, 1);
  assert.deepEqual(out.rows[0].words[0].chords, []);
});

test("bad edits are refused", () => {
  for (const ops of [[], [{ row: 9, word: 0, names: ["C"] }], [{ row: 1, word: 7, names: ["C"] }],
    [{ row: 0, word: 1, names: ["C"] }], [{ row: 1, word: null, names: ["C"] }], [{ row: 1, word: "length", names: ["C"] }],
    [{ row: 1, word: "at", names: ["C"] }], [{ row: 1, word: 0.5, names: ["C"] }], [{ row: "length", word: 0, names: ["C"] }], [{ row: 0.5, word: 0, names: ["C"] }],
    [{ row: "map", word: 0, names: ["C"] }], [null], [5], [{ row: 1, word: 0, names: ["<b>"] }], [{ row: 1, word: 0, names: Array(9).fill("C") }]]) {
    assert.throws(() => applyChordEdits(sheet(), ops), EditError, JSON.stringify(ops));
  }
});

test("chord names: the usual guitar spellings pass, anything else does not", () => {
  for (const ok of ["C", "F#m", "Bb7", "Cmaj7", "Dsus4", "G/B", "Am7/G", "C#m7b5", "E7sus4", "Aadd9"]) assert.ok(CHORD.test(ok), ok);
  for (const bad of ["", "H", "c", "C/", "C D", "C<", "Cmaj7extra12", "../x"]) assert.ok(!CHORD.test(bad), bad);
});

/* the times of a slot's chords after an edit, on the page and on the server */

const INTRO = [["C", 0], ["G", 3], ["Am", 8.5]];
const list = (pairs) => pairs.map(([name, time]) => ({ name, time }));
const retimed = (old, names, start = 0, end = 9) => {
  const before = list(old), out = chords.retime(before, names, start, end);
  assert.deepEqual(before, list(old), "the old chords are left as they were");
  assert.deepEqual(out.map((c) => c.name), names);
  return out.map((c) => c.time);
};
const inOrder = (times, why) => times.forEach((t, i) => assert.ok(Number.isFinite(t) && (!i || t > times[i - 1]), `${why}: ${times}`));

test("removing chords never moves the ones that stay", () => {
  const four = [["C", 0], ["G", 3], ["Am", 5.5], ["F", 8.5]];
  for (let keep = 0; keep < 16; keep++) {
    const left = four.filter((_, i) => keep & (1 << i));
    assert.deepEqual(retimed(four, left.map(([n]) => n)), left.map(([, t]) => t), left.join(" "));
  }
  assert.deepEqual(retimed([["C", 0], ["G", 2], ["C", 4], ["F", 6]], ["G", "C", "F"]), [2, 4, 6]); // the first C went, not the second
});

test("renaming chords, or swapping two neighbours, moves no time", () => {
  assert.deepEqual(retimed(INTRO, ["C", "Dm", "Am"]), [0, 3, 8.5]);
  assert.deepEqual(retimed(INTRO, ["F", "Dm", "E"]), [0, 3, 8.5]);
  assert.deepEqual(retimed(INTRO, ["G", "C", "Am"]), [0, 3, 8.5]); // a swap
  assert.deepEqual(retimed([["C", 0], ["G", 2]], ["G", "C"], 0, 4), [0, 2]);
});

test("saving a removal and an addition at the end in one go gives the same times as one after the other", () => {
  const row = { type: "instrumental", start: 0, end: 8, chords: list([["C", 0], ["G", 2], ["Am", 4], ["F", 6]]) };
  const save = (from, names) => applyChordEdits(from, [{ row: 0, word: null, names }]);
  const chordsOf = (s) => s.rows[0].chords.map((c) => `${c.name}@${c.time}`);
  const inOne = save({ rows: [row] }, ["G", "Am", "F", "C"]);
  const inTwo = save(save({ rows: [row] }, ["G", "Am", "F"]), ["G", "Am", "F", "C"]);
  assert.deepEqual(chordsOf(inOne), ["G@2", "Am@4", "F@6", "C@7"]);
  assert.deepEqual(chordsOf(inTwo), chordsOf(inOne));
});

test("a chord added anywhere falls between its neighbours, which keep their times", () => {
  assert.deepEqual(retimed(INTRO, ["C", "F", "G", "Am"]).filter((_, i) => i !== 1), [0, 3, 8.5]);
  assert.deepEqual(retimed(INTRO, ["C", "G", "F", "Am"]).filter((_, i) => i !== 2), [0, 3, 8.5]);
  assert.deepEqual(retimed(INTRO, ["C", "G", "Am", "F"]).slice(0, 3), [0, 3, 8.5]);
  for (let at = 0; at <= 3; at++) for (const added of [["F"], ["F", "Dm"], ["F", "Dm", "E"]]) {
    const names = INTRO.map(([n]) => n);
    names.splice(at, 0, ...added);
    const times = retimed(INTRO, names);
    inOrder(times, names.join(" "));
    assert.ok(times[0] >= 0 && times.at(-1) <= 9, `${names}: ${times}`);
  }
});

test("a chord added in front of one on the slot's very start takes the start", () => {
  assert.deepEqual(retimed([["C", 5]], ["F", "C"], 5, 6.5), [5, 5.75]);
  const times = retimed(INTRO, ["F", "C", "G", "Am"]);
  assert.equal(times[0], 0);
  assert.ok(times[1] > 0 && times[1] < 3);
  assert.deepEqual(times.slice(2), [3, 8.5]);
});

test("adding to a chord late in its row stays inside the row", () => {
  const row = { type: "lyrics", start: 10, end: 14, words: [{ text: "a", start: 10, chords: [] }, { text: "b", start: 12.8, chords: [{ name: "C", time: 13 }] }] };
  const times = (names) => applyChordEdits({ rows: [row] }, [{ row: 0, word: 1, names }]).rows[0].words[1].chords.map((c) => c.time);
  const after = times(["C", "G"]);
  assert.equal(after[0], 13);
  assert.ok(after[1] > 13 && after[1] <= 14, String(after));
  const before = times(["G", "C"]);
  assert.equal(before[1], 13);
  assert.ok(before[0] >= 12.8 && before[0] < 13, String(before));
});

test("a chord the models put just before its word stays there, and additions still run forwards", () => {
  assert.deepEqual(retimed([["Bb", 7.5]], ["Bb"], 8, 8.8), [7.5]);
  const times = retimed([["Bb", 7.5]], ["Bb", "F", "Gm"], 8, 8.8);
  assert.equal(times[0], 7.5);
  inOrder(times, "after an early chord");
  assert.ok(times.at(-1) <= 8.8, String(times));
});

test("a slot without any length still gives usable times", () => {
  assert.deepEqual(retimed([], ["C", "G"], 4, 4), [4, 4]);
  assert.deepEqual(retimed([["C", 4]], [], 4, 4), []);
});

test("removing the first chord of an intro row through a save leaves the later ones in time", () => {
  const out = applyChordEdits(sheet(), [{ row: 0, word: null, names: ["C"] }]);
  assert.deepEqual(out.rows[0].chords, [{ time: 2, name: "C" }]);
});

test("an edit clears the unsure marks in its slot, except those it says still stand", () => {
  const doc = sheet();
  doc.rows[0].chords = [{ time: 0, name: "G", unsure: true }, { time: 2, name: "C", unsure: true }];
  doc.rows[1].words[0].chords[0].unsure = true;
  const out = applyChordEdits(doc, [{ row: 0, word: null, names: ["G", "D"], unsure: [0] }]);
  assert.deepEqual(out.rows[0].chords, [{ time: 0, name: "G", unsure: true }, { time: 2, name: "D" }]);
  assert.equal(out.rows[1].words[0].chords[0].unsure, true); // not looked at
  assert.deepEqual(applyChordEdits(doc, [{ row: 1, word: 0, names: ["G"] }]).rows[1].words[0].chords, [{ time: 4.2, name: "G" }]); // right as it was
  for (const unsure of [5, "0", Array(9).fill(0)]) assert.throws(() => applyChordEdits(doc, [{ row: 1, word: 0, names: ["G"], unsure }]), EditError);
});
