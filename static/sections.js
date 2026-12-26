// The parts of a song, worked out from its sheet: [{name, from, to}], row numbers, in order, never overlapping.
// The chorus is the block of lines that comes back most. A song without one gets only Intro, Instrumental and Outro.

const SOLO = 12; // seconds of chords only that make a part of their own, even inside a chorus

const lineWords = (row) => row.words.map((w) => w.text).join(" ").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
const alike = (a, b) => { // 7 words in 10 the same, in any order
  const x = new Set(a), y = new Set(b);
  return x.size > 0 && [...x].filter((w) => y.has(w)).length / Math.max(x.size, y.size) >= .7;
};

// Where the chorus is sung, as lyric line numbers: {len, at: [first line of each]}, or null.
function chorus(rows) {
  const lines = rows.map(lineWords), n = lines.length, same = lines.map((a) => lines.map((b) => alike(a, b)));
  const times = (a, len) => { // every place the block at line a is sung
    const at = [a];
    for (let b = a + len; b + len <= n; b++) {
      if (b < at.at(-1) + len || !same[a][b]) continue;
      let hits = 0;
      for (let k = 0; k < len; k++) hits += same[a + k][b + k];
      if (hits / len >= .6) at.push(b); // a chorus often ends on a changed line
    }
    return at;
  };
  let best = null, top = 0;
  for (let len = 3; len <= 12; len++) {
    for (let a = 0; a + len <= n; a++) {
      const at = times(a, len);
      const score = (at.length - 1) * len + (at.length > 2 ? len / 2 : 0); // lines that are repeats; three times or more is more like a chorus
      if (at.length > 1 && score > top) { top = score; best = {len, at}; }
    }
  }
  if (!best) return null;
  // A last line that never comes back is the chorus's own only if the singer rests after it. Otherwise the next verse has begun.
  const {at} = best, rest = (k) => at.reduce((sum, a) => sum + (rows[a + k + 1] ? rows[a + k + 1].start - rows[a + k].end : 0), 0);
  const ends = (k) => at.slice(1).some((a) => same[at[0] + k][a + k]) || rest(k) > rest(k - 1);
  let {len} = best;
  while (len > 3 && !ends(len - 1)) len--;
  return {len, at: times(at[0], len)}; // a shorter one may fit once more at the end
}

// marks: a Map from the first row of each part to its name. n: how many rows there are.
export const spans = (marks, n) => [...marks].sort(([a], [b]) => a - b).map(([from, name], k, all) => ({name, from, to: (all[k + 1]?.[0] ?? n) - 1}));

// fixed: [{name, time}] once the parts were named by hand. By time, so a song made again keeps them: each goes to the row that starts nearest.
export function sections(rows, fixed = null) {
  if (fixed) {
    const marks = new Map(), off = (i, t) => Math.abs(rows[i].start - t);
    for (const {name, time} of rows.length ? fixed : []) {
      const row = rows.reduce((best, _, i) => (off(i, time) < off(best, time) ? i : best), 0);
      if (!marks.has(row)) marks.set(row, name);
    }
    return spans(marks, rows.length);
  }
  const lyric = rows.flatMap((r, i) => (r.type === "instrumental" ? [] : [i]));
  if (!rows.length) return [];
  if (!lyric.length) return [{name: "Intro", from: 0, to: rows.length - 1}];
  const names = Array(rows.length).fill(""); // each row's part
  const words = lyric.map((i) => lineWords(rows[i]));
  const found = chorus(lyric.map((i) => rows[i]));
  if (found) {
    const parts = words.map((_, k) => (found.at.some((a) => k >= a && k < a + found.len) ? "Chorus" : "Verse"));
    parts.forEach((p, k) => { if (p === "Verse" && parts[k - 1] === "Chorus" && (parts[k + 1] !== "Verse" || lyric[k + 1] > lyric[k] + 1)) parts[k] = "Chorus"; }); // one line left over, before chords or another chorus
    const last = parts.lastIndexOf("Chorus");
    parts.fill("Outro", last + 1);
    // Before the last of three choruses: a bridge, unless it brings back a line of a verse.
    const to = parts.lastIndexOf("Verse"), from = parts.lastIndexOf("Chorus", to) + 1;
    const choruses = parts.filter((p, k) => p === "Chorus" && parts[k - 1] !== "Chorus").length;
    const back = words.slice(from, to + 1).some((w) => words.slice(0, from).some((v, k) => parts[k] === "Verse" && alike(w, v)));
    if (choruses > 2 && !back) parts.fill("Bridge", from, to + 1);
    parts.forEach((p, k) => { names[lyric[k]] = p; });
  }
  for (let i = 0; i < rows.length; i++) { // the rows of chords only
    if (rows[i].type !== "instrumental") continue;
    let end = i;
    while (rows[end + 1]?.type === "instrumental") end++;
    const before = names[i - 1], long = rows[end].end - rows[i].start >= SOLO;
    const inside = before === "Chorus" && names[end + 1] === "Chorus" && !long;
    for (let k = i; k <= end; k++) names[k] = k < lyric[0] ? "Intro" : k > lyric.at(-1) ? "Outro" : !inside && rows[k].chords.length >= 3 ? "Instrumental" : names[k - 1];
    i = end;
  }
  const out = [];
  names.forEach((name, i) => {
    if (name && name === out.at(-1)?.name && out.at(-1).to === i - 1) out.at(-1).to = i;
    else if (name) out.push({name, from: i, to: i});
  });
  return out;
}
