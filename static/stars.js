// The star view's picture: each word of the song lights a star, and a thin line joins it to the word before.
// Everything here follows from the time in the song, so seeking and looping always show the right picture.
// starview.js owns the page around it.
import {rnd} from "./themes.js"; // relative, so the tests can load it too

const CJK = /[぀-ヿ㐀-鿿가-힯]/;
const SOFT = [188, 192, 216]; // --soft in style.css
const FILLER = new Set("a an the and or but if so to of in on at by for from with up out as is are am was were be been i i'm i'll i've i'd you you're you'll your we we're he he's she she's it it's its they them me my our us his her him this that that's there do does did don't can can't could would will won't just not no oh ooh yeah uh when what who how all some have has had got let let's than then too".split(" "));
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (x) => 1 - (1 - x) ** 3;
const mix = (a, b, p) => a + (b - a) * p;
export const font = (size) => `500 ${size}px Figtree, "PingFang SC", "PingFang TC", "Hiragino Sans GB", system-ui, sans-serif`;

const isPhone = (W) => W < 600, isFlat = (H) => H < 500; // upright, and on its side
export const wordLimit = (W, H) => (isPhone(W) ? 14 : isFlat(H) ? 12 : 15);

/* ---------- the song, cut into scenes ---------- */

// The sheet's rows as lines of words. A row of chords only is a line whose words are its chords. name(chord): as shown, with the capo.
export function songLines(sheet, name) {
  return sheet.rows.map((row) => {
    const solo = row.type === "instrumental";
    const words = solo ? row.chords.map((c) => ({text: name(c), start: c.time, chord: ""}))
      : row.words.map((w) => ({text: w.text, start: w.start, chord: w.chords.map(name).join(" ")}));
    const end = Math.max(row.end ?? 0, ...words.map((w) => w.start + .4));
    words.forEach((w, k) => {
      const next = words[k + 1];
      w.held = Math.min((next?.start ?? end) - w.start, 2);
      w.space = !(next && CJK.test(w.text.slice(-1)) && CJK.test(next.text[0]));
    });
    if (!solo && words.length) { // one word a line stays medium: the one held longest, small words like "the" aside
      const plain = (w) => w.text.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      const real = words.filter((w) => plain(w) && !FILLER.has(plain(w)));
      (real.length ? real : words).reduce((a, b) => (b.held > a.held ? b : a)).big = true;
    }
    return {solo, words, end};
  }).filter((l) => l.words.length);
}

// scenes: a few whole lines that share the sky. texts: the same lines as text to read along the bottom.
export function cutScenes(lines, cap, songEnd) {
  const scenes = [], texts = [];
  let s = null;
  for (const line of lines) {
    const n = Math.ceil(line.words.length / cap), size = Math.ceil(line.words.length / n);
    for (let i = 0; i < n; i++) {
      const words = line.words.slice(i * size, (i + 1) * size), start = words[0].start, before = texts.at(-1);
      if (!s || s.solo !== line.solo || s.stars.length + words.length > cap || start - s.last > 6) scenes.push(s = {solo: line.solo, start, stars: [], texts: []});
      const text = {solo: line.solo, words, show: before ? Math.max(Math.min(start, before.words.at(-1).start + .4), start - 3) : 0}; // early, to read ahead
      texts.push(text);
      s.texts.push(text);
      s.stars.push(...words.map((w) => ({w})));
      s.last = words.at(-1).start;
      s.end = Math.max(i === n - 1 ? line.end : 0, s.last + .5);
    }
  }
  scenes.forEach((x, n) => {
    const next = scenes[n + 1];
    x.hide = Math.max(Math.min(next ? next.start - .4 : songEnd - .4, x.end + 3), x.last + .35); // the last word always gets its moment
    if (next) x.texts.push(next.texts[0]); // it is on screen before this scene leaves
  });
  return {scenes, texts};
}

/* ---------- where the stars go ---------- */

// Sizes of the text around the sky, and the room left between. safe: the camera cut-out and home bar.
export function room(W, H, play, safe = {top: 0, right: 0, bottom: 0, left: 0}) {
  const phone = isPhone(W), flat = isFlat(H);
  const line = flat ? 20 : clamp(W * .022, 24, 30), chord = flat ? 58 : clamp(W * .095, 88, 128), side = phone ? 18 : 28;
  const chordTop = safe.top + (flat ? 6 : phone ? 58 : H * .05);
  const lineFoot = safe.bottom + (flat ? 50 : 68);
  return {W, H, play, safe, line, chord, side, chordTop, lineFoot, flat,
    top: play ? chordTop + chord + (flat ? 14 : phone ? 66 : 84) : safe.top + (flat ? 50 : phone ? 70 : H * .11),
    edge: phone ? 14 : W * .07};
}

const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const through = (p, q, b) => { for (let i = 1; i < 30; i++) { const x = mix(p.x, q.x, i / 30), y = mix(p.y, q.y, i / 30); if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true; } return false; };
const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const cross = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

// The words of a text as the page shows them. push: a chord hangs over the words after it, as on the sheet, and only where
// two chords would touch is the next word pushed along.
export function textWords({solo, words}, size, measure) {
  let reach = 0; // how far the last chord still sticks out
  return words.map((w, k) => {
    const text = w.text + (solo ? "   " : w.space ? " " : ""), push = w.chord && k ? Math.max(reach, 0) : 0;
    if (w.chord) reach = measure(`${w.chord}  `, size * .82);
    const wide = measure(text, size);
    reach -= wide;
    return {text, push, wide};
  });
}
export function textRows(text, r, measure) {
  const room = r.W - 2 * r.side - r.safe.left - r.safe.right;
  let rows = 1, x = 0;
  for (const {wide, push} of textWords(text, r.line, measure)) {
    if (x && x + push + wide > room) { rows++; x = 0; }
    x += push + wide;
  }
  return rows;
}

export function placeScene(scene, n, r, measure) {
  const tall = (text) => textRows(text, r, measure) * r.line * (text.words.some((w) => w.chord) ? 2.27 : 1.2); // a row with chords over it is taller
  const low = r.H - (r.play ? r.lineFoot + Math.max(...scene.texts.map(tall)) + 14 : r.safe.bottom + (r.flat ? 56 : r.H * .13));
  for (let shrink = 1; shrink > .5; shrink *= .9) if (scatter(scene, n, r, low, shrink, measure)) break;
}

// Star by star: try many spots and keep the one that covers no word, crosses the fewest and leaves room around it.
function scatter(scene, n, {W, top, play, edge, safe}, low, shrink, measure) {
  const x0 = edge + safe.left, x1 = W - edge - safe.right;
  const small = clamp(W * .019, 17, 25) * shrink, large = clamp(W * .066, 44, 92) * shrink, across = Math.hypot(x1 - x0, low - top);
  const stars = scene.stars;
  let clean = true;
  stars.forEach((s, k) => {
    const hold = clamp((s.w.held - .28) / .6); // the longer a word is held, the bigger it gets while it is sung
    s.bare = scene.solo && !play; // nobody reads chords while watching: a solo is only stars
    s.size = Math.max(small * 1.15, mix(small, large, s.w.big ? Math.max(hold, .75) : hold * .85)); // drawn at this size, scaled down once sung
    const wide = s.bare ? 0 : measure(s.w.text, s.size);
    if (wide > x1 - x0) s.size *= (x1 - x0) / wide; // a very long word on a phone
    s.rest = Math.min((s.w.big ? Math.max(large * .52, small) : small) / s.size, 1);
    s.r = (s.w.big ? clamp(W * .019, 14, 24) : clamp(W * .0085, 7, 11)) * shrink;
    const half = Math.max(Math.min(wide, x1 - x0) / 2, s.r), tall = s.bare ? s.r : s.r + s.size * 1.12; // while sung
    const halfRest = Math.max(half * s.rest, s.r), tallRest = s.bare ? s.r : s.r + s.size * s.rest * 1.12; // after
    const from = stars[k - 1];
    let best = null;
    for (let i = 0; i < 260; i++) {
      const id = n * 4001 + k * 263 + i, up = rnd(id, 3) < .4 && !s.bare; // up: the word is above its star
      const x = mix(x0 + half, x1 - half, rnd(id, 1)), y = up ? mix(top + tall, low - s.r, rnd(id, 2)) : mix(top + s.r, low - tall, rnd(id, 2));
      const area = (h, v) => ({x0: x - h - 9, x1: x + h + 9, y0: y - (up ? v : s.r) - 7, y1: y + (up ? s.r : v) + 7});
      const box = area(halfRest, tallRest), swell = area(half, tall), spot = {x, y};
      let bad = 0, near = 1e9;
      for (let j = 0; j < k; j++) {
        const o = stars[j];
        if (hits(box, o.box)) bad += 1000; else if (hits(swell, o.box)) bad += 260;
        near = Math.min(near, Math.hypot((o.x - x) * .8, o.y - y));
        if (best && bad - 52 > best.bad) break; // no room bonus below (52 at most) can save this spot
        if (j !== k - 1 && through(from, spot, o.box)) bad += 70;
        if (j && through(stars[j - 1], o, box)) bad += 70;
        if (j && j < k - 1 && cross(stars[j - 1], o, from, spot)) bad += 12;
      }
      if (from) {
        const d = Math.hypot(from.x - x, from.y - y) / across;
        bad += Math.max(0, .16 - d) * 300 + Math.max(0, d - .42) * 260;
        if (through(from, spot, from.up ? {...from.box, y1: from.y - from.r - 3} : {...from.box, y0: from.y + from.r + 3})) bad += 40;
      } else bad += x / W * 60;
      bad -= Math.min(near, across * .2) / across * 260;
      if (!best || bad < best.bad) best = {bad, x, y, up, box, swell};
    }
    if (best.bad > 800) clean = false;
    Object.assign(s, best);
  });
  return clean;
}

/* ---------- drawing ---------- */

let halo = null; // a soft round light, drawn once
function glow() {
  if (halo) return halo;
  halo = document.createElement("canvas");
  halo.width = halo.height = 128;
  const x = halo.getContext("2d"), r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "#ffffffcc"); r.addColorStop(.3, "#d5d9ff44"); r.addColorStop(1, "#d5d9ff00");
  x.fillStyle = r;
  x.fillRect(0, 0, 128, 128);
  return halo;
}

function sparkle(g, x, y, r) {
  const c = r * .16;
  g.beginPath(); g.moveTo(x, y - r);
  g.quadraticCurveTo(x + c, y - c, x + r, y); g.quadraticCurveTo(x + c, y + c, x, y + r); g.quadraticCurveTo(x - c, y + c, x - r, y); g.quadraticCurveTo(x - c, y - c, x, y - r);
  g.fill();
}

// The time to draw for a time in the song. A star takes a moment to light up, so it starts early: lit when its word is heard, not after.
// loop: {end} in seconds, or null. The word after a loop must not flash up at its end.
export function ahead(t, loop = null, still = false) {
  if (still) return t;
  return loop && t < loop.end ? Math.min(t + .15, loop.end - .01) : t + .15;
}

export const onScreen = (scene, t) => t >= scene.start - .4 && t < scene.hide + .4;

// still: no streaks, ripples, swelling or drifting (reduced motion). Words and lines simply appear.
export function drawScene(g, scene, n, t, still) {
  if (!onScreen(scene, t)) return;
  const st = scene.stars, fade = 1 - clamp((t - scene.hide) / .4);
  const tone = (a) => `rgb(${SOFT.map((c) => Math.round(mix(c, 255, a))).join(" ")})`;
  const live = st.map((s, k) => { // 1 while its word is the one being sung, then it settles back
    if (t < s.w.start) return 0;
    const next = st[k + 1]?.w.start ?? s.w.start + Math.max(s.w.held, .8);
    return still ? Number(t < next) : ease(clamp((t - s.w.start) / .2)) * (1 - ease(clamp((t - next) / .35)));
  });
  const at = st.map((s, k) => (still ? s : {x: s.x + Math.sin(t / 2.6 + rnd(n, k) * 9) * 2.5, y: s.y + Math.cos(t / 3.1 + rnd(k, n) * 9) * 2.5}));
  for (let k = 1; k < st.length; k++) { // the line reaches each star exactly as its word is sung
    const go = st[k].w.start, d = still ? Number(t >= go) : clamp((t - go) / Math.min(.4, Math.max(go - st[k - 1].w.start, .05)) + 1);
    if (!d) continue;
    g.globalAlpha = fade * mix(.5, .95, live[k]); g.strokeStyle = tone(live[k]); g.lineWidth = mix(1.2, 2.2, live[k]);
    g.beginPath(); g.moveTo(at[k - 1].x, at[k - 1].y); g.lineTo(mix(at[k - 1].x, at[k].x, d), mix(at[k - 1].y, at[k].y, d)); g.stroke();
  }
  const last = st.findLastIndex((s) => s.w.start <= t);
  const word = (s, k, a, on) => {
    if (s.bare) return;
    const swell = still ? 0 : a;
    if (k !== last && !still && hits(s.box, st[last].swell)) on *= 1 - .85 * live[last]; // step back while a big word passes over
    const {x, y} = at[k], big = mix(s.rest, 1, swell), gap = s.r + s.size * big * .2;
    g.save();
    g.translate(x, s.up ? y - gap : y + gap + s.size * big * .74); g.scale(big, big);
    g.font = font(s.size); g.textAlign = "center"; g.lineJoin = "round";
    g.globalAlpha = fade * on;
    g.globalCompositeOperation = "destination-out"; g.lineWidth = s.size * .22; g.strokeText(s.w.text, 0, 0); // clear an edge around it: no line runs through the letters
    g.globalCompositeOperation = "source-over"; g.fillStyle = tone(a); g.fillText(s.w.text, 0, 0);
    g.restore();
  };
  const star = (s, k, a, on, age) => {
    const {x, y} = at[k], r = s.r * (still ? 1 : mix(1, 1.3, a) * mix(.3, 1, on));
    if (a > .01) { const h = r * 3.2; g.globalAlpha = fade * a * .65; g.drawImage(glow(), x - h, y - h, h * 2, h * 2); }
    g.globalAlpha = fade * on; g.fillStyle = tone(mix(.35, 1, a)); sparkle(g, x, y, r);
    const ring = clamp(age / .55);
    if (ring < 1 && !still) { g.globalAlpha = fade * (1 - ring) * .9; g.strokeStyle = "#fff"; g.lineWidth = Math.max(1.2, s.r * .14); g.beginPath(); g.arc(x, y, s.r * mix(.7, 2.1, ease(ring)), 0, 7); g.stroke(); }
  };
  for (const k of [...st.keys()].sort((p, q) => live[p] - live[q])) { // the word being sung goes on top
    const s = st[k], age = t - s.w.start;
    if (age < 0) {
      if (k === last + 1 && age > -.28 && !still) for (let i = 0; i < 2; i++) { // two streaks fly in and light the star
        const go = 1 + age / .28, way = rnd(n * 97 + k, i) * 6.28, far = mix(90, 0, go * go), len = 16 * (1 - go * .5);
        g.globalAlpha = go * .8; g.strokeStyle = "#fff"; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(at[k].x + Math.cos(way) * far, at[k].y + Math.sin(way) * far); g.lineTo(at[k].x + Math.cos(way) * (far + len), at[k].y + Math.sin(way) * (far + len)); g.stroke();
      }
      continue;
    }
    const on = still ? 1 : ease(clamp(age / .2));
    word(s, k, live[k], on);
    star(s, k, live[k], on, age);
  }
  g.globalAlpha = 1;
}
