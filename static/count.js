// The count-in: one bar of soft clicks on the song's own beat, so you come in with it.

// The clicks before the song starts at t: [{before: seconds before t, strong: a bar starts here}], first one first.
// They carry the song's beats on backwards from the first beat at or after t, so a line that starts between two beats does so
// after the count too. Without known bars: four, all alike.
export function clicks(sheet, t) {
  const {beats = [], bars = [], bpm} = sheet, n = [3, 4, 6].includes(sheet.beats_per_bar) ? sheet.beats_per_bar : 4;
  if (beats.length < 2) { // a sheet from before beats were kept
    const gap = 60 / (bpm || 100);
    return Array.from({length: n}, (_, k) => ({before: (n - k) * gap, strong: false}));
  }
  const near = beats.findIndex((b) => b > t), mid = near < 0 ? beats.length - 1 : near;
  const gaps = beats.slice(Math.max(0, mid - 5), mid + 5).map((b, i, a) => a[i + 1] - b).slice(0, -1).sort((a, b) => a - b);
  const gap = gaps[gaps.length >> 1];
  let i = beats.findIndex((b) => b >= t - gap / 4); // a beat just before t is the one it starts on
  let from = i < 0 ? t : beats[i];
  if (i < 0) i = beats.length;
  while (from - gap >= t - gap / 4) { from -= gap; i--; } // before the first beat, or where none was heard: count on back
  const bar = bars.findLast((b) => b <= i) ?? bars[0];
  return Array.from({length: n}, (_, k) => ({before: t - (from - (n - k) * gap), strong: bar !== undefined && (i - bar + k - n) % n === 0}));
}

let ctx = null;
// Browsers only let sound start from a tap: call this in one.
export function wakeClicks() {
  try { ctx ??= new AudioContext(); if (ctx.state !== "running") ctx.resume().catch(() => {}); } catch { ctx = null; } // no Web Audio: the count is silent
}
const ring = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* only iPhones have it */ } };

// Clicks, then calls done. speed: the clicks slow down with the song. show(n): click n sounds now, 0 when it is over.
// Returns a function that stops it.
export function countIn(list, speed, done, show = () => {}) {
  wakeClicks();
  ring("playback"); // else an iPhone on silent plays the song but not the clicks
  const lead = .06, wait = lead + list[0].before / speed, nodes = [];
  const shown = list.map((c, k) => setTimeout(show, (wait - c.before / speed) * 1000, k + 1));
  let timer = 0, over = false;
  const end = () => { if (!over) { stop(); done(); } };
  function stop() {
    over = true;
    clearTimeout(timer);
    shown.forEach(clearTimeout);
    show(0);
    for (const n of nodes) { n.onended = null; try { n.stop(); } catch { /* not started */ } n.disconnect(); }
    ring("auto"); // the tuner needs the microphone
  }
  if (ctx) {
    const at = ctx.currentTime;
    const tone = (when, hz, volume, length) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(volume, when);
      gain.gain.exponentialRampToValueAtTime(.0001, when + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(when);
      osc.stop(when + length);
      nodes.push(osc);
      return osc;
    };
    for (const c of list) tone(at + wait - c.before / speed, c.strong ? 1320 : 880, c.strong ? .3 : .2, .06);
    // The sound card's clock ends the count: it keeps time in a tab in the background, where timers run late.
    tone(at, 440, .0001, wait).onended = end;
  }
  timer = setTimeout(end, wait * 1000 + (ctx?.state === "running" ? 250 : 0));
  return stop;
}
