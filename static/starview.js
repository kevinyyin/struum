// The star view: a full-window page over the open song. app.js tells it the song, the chord and the time; stars.js draws the sky.
import {ahead, font, wordLimit, songLines, cutScenes, room, placeScene, textWords, onScreen, drawScene} from "./stars.js";
import {mark} from "./motion.js";

const $ = (id) => document.getElementById(id);

// audio: the one player. store: saved choices. shape(name): a chord's diagram. seek(t), toggle(): as the song page does them.
// close(): asks the app to close, because the view is an entry in the browser's history.
export function starView({audio, store, shape, seek, toggle, close}) {
  const box = $("stars"), sky = $("st-sky"), g = sky.getContext("2d"), line = $("st-line"), range = $("st-seek");
  let mode = store.get("strum_stars") === "watch" ? "watch" : "play"; // play the guitar, or just watch
  let diagram = store.get("strum_star_shape") === "1";
  let song = null, lines = [], scenes = [], texts = [], layout = null, still = false;
  let chord = "", next = "", loop = null, message = "";
  let shownText = null, shownSung = -1;

  const measure = (text, size) => { g.font = font(size); return g.measureText(text).width; };

  // Cut the song for this window. Each scene is laid out the first time it is needed.
  function cut() {
    const d = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, pad = getComputedStyle(box);
    const safe = Object.fromEntries(["top", "right", "bottom", "left"].map((k) => [k, parseFloat(pad.getPropertyValue(`padding-${k}`)) || 0]));
    sky.width = Math.round(W * d); sky.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    layout = room(W, H, mode === "play", safe);
    for (const k of ["line", "chord", "side", "chordTop", "lineFoot"]) box.style.setProperty(`--${k}`, `${layout[k]}px`); // the page's text uses the same sizes
    ({scenes, texts} = cutScenes(lines, wordLimit(W, H), audio.duration || song?.duration || 0));
    shownText = null;
  }

  function drawText(t) {
    const early = (x) => loop && t < loop.end && x.words[0].start >= loop.end; // in a loop, the line after it is not next
    const text = message ? null : texts.findLast((x) => x.show <= t && !early(x)) ?? texts[0];
    if (text !== shownText || !text) {
      shownText = text;
      shownSung = -1;
      if (!text) line.textContent = message;
      else {
        const chords = text.words.some((w) => w.chord);
        line.replaceChildren(...textWords(text, layout.line, measure).map((w, k) => {
          const s = document.createElement("span");
          if (chords) { const c = document.createElement("b"); c.textContent = text.words[k].chord; s.append(c); }
          s.append(w.text);
          s.style.marginLeft = `${w.push}px`;
          return s;
        }));
      }
    }
    const sung = text ? text.words.filter((w) => w.start <= t).length : 0;
    if (sung !== shownSung) { shownSung = sung; [...line.children].forEach((s, k) => s.classList.toggle("on", k < sung)); }
  }

  function draw(t) {
    if (!box.open || !song) return;
    const lit = ahead(t, loop, still);
    g.clearRect(0, 0, layout.W, layout.H);
    scenes.forEach((s, n) => {
      if (!onScreen(s, lit)) return;
      if (!s.placed) { placeScene(s, n, layout, measure); s.placed = true; }
      drawScene(g, s, n, lit, still);
    });
    drawText(lit);
    const end = audio.duration || song.duration || 1, m = Math.floor(t / 60);
    range.max = end;
    range.value = t;
    range.style.setProperty("--at", `${t / end * 100}%`);
    const time = `${m}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    if ($("st-time").textContent !== time) { $("st-time").textContent = time; range.setAttribute("aria-valuetext", time); }
  }
  const redraw = () => draw(audio.currentTime);
  const again = () => { if (box.open) { cut(); drawChord(); redraw(); } };

  function drawChord() {
    if (!layout) return; // never opened yet
    const root = chord.match(/^[A-G][#b]?/)?.[0] ?? chord, rest = document.createElement("small");
    rest.textContent = chord.slice(root.length);
    $("st-now").replaceChildren(root, rest);
    const wide = layout.W * (layout.flat ? .5 : 1) - 2 * layout.side - (diagram ? layout.chord + 24 : 0);
    $("st-now").style.fontSize = `${Math.min(layout.chord, wide / (.66 * (root.length + rest.textContent.length / 2)))}px`; // a long name is set smaller
    $("st-now").setAttribute("aria-expanded", String(diagram));
    $("st-next").textContent = next && `Next ${next}`;
    $("st-shape").replaceChildren(...(diagram && chord ? [shape(chord)] : []));
  }

  function setMode(m) {
    mode = m;
    store.set("strum_stars", m);
    drawMode();
    again();
  }
  function drawMode() {
    box.classList.toggle("watch", mode === "watch");
    line.classList.toggle("sr", mode === "watch"); // still there for a screen reader
    $("st-m-play").setAttribute("aria-pressed", String(mode === "play"));
    $("st-m-watch").setAttribute("aria-pressed", String(mode === "watch"));
    mark($("st-m-play").parentElement, $(`st-m-${mode}`));
  }
  $("st-m-play").onclick = () => setMode("play");
  $("st-m-watch").onclick = () => setMode("watch");
  $("st-now").onclick = () => { diagram = !diagram; store.set("strum_star_shape", diagram ? "1" : "0"); drawChord(); };
  $("st-play").onclick = toggle;
  $("st-close").onclick = close;
  range.oninput = () => seek(Number(range.value));
  range.addEventListener("keydown", (e) => { // five seconds a press, as on the song page's timeline
    const d = {ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5}[e.key];
    if (d) { e.preventDefault(); seek(Math.max(0, Math.min(Number(range.max), audio.currentTime + d))); }
  });

  // While the song plays, the controls leave after a moment. Moving the mouse, a tap or a key brings them back.
  let timer = 0;
  const wake = (e) => {
    // a tap brings them back when it is over (its click), or it would also press the hidden control under it
    if (box.classList.contains("idle") && (e?.type === "pointerdown" || (e?.type === "pointermove" && e.pointerType !== "mouse"))) return;
    box.classList.remove("idle");
    clearTimeout(timer);
    timer = setTimeout(() => box.classList.toggle("idle", !audio.paused), 2500);
  };
  for (const e of ["pointermove", "pointerdown", "click", "keydown"]) box.addEventListener(e, wake);
  for (const e of ["play", "pause"]) audio.addEventListener(e, wake);

  box.addEventListener("cancel", (e) => { e.preventDefault(); close(); }); // Escape, and Back on some Android phones
  // closed by the browser itself: the history follows. The event comes a moment later, when V may have opened it again.
  box.addEventListener("close", () => { if (!box.open) close(); });
  window.addEventListener("resize", again);
  audio.addEventListener("loadedmetadata", again); // now the real length is known
  drawMode();

  return {
    isOpen: () => box.open,
    watching: () => box.open && mode === "watch",
    open() {
      still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      box.showModal();
      drawMode(); // while it is closed the buttons have no place yet
      box.focus(); // not a control: a focused control keeps the controls on screen
      again();
      wake();
      if (!document.fonts.check(font(20))) document.fonts.load(font(20)).then(again, () => {});
    },
    close: () => box.close(),
    // name(chord): as the sheet shows it. Called again when the capo or transpose changes.
    song(sheet, title, name) {
      song = sheet;
      lines = songLines(sheet, name);
      $("st-title").textContent = title;
      box.lang = sheet.language || "en";
      again();
    },
    chord(now, after) { chord = now; next = after; drawChord(); },
    // capo: a number. loop: {end} in seconds, or null. message: what to do before the song can go on, in place of the lyric line.
    // speed: as text, or "" for full speed.
    note(capo, looped, text, speed) {
      loop = looped;
      if (text !== message) shownText = null;
      message = text;
      $("st-note").textContent = [capo && `Capo ${capo}`, loop && "Loop", speed].filter(Boolean).join(" · ");
      redraw();
    },
    draw,
  };
}
