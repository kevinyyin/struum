// Movement: every slide, glide and roll of the page starts here. With reduced motion nothing moves and everything is where it ends.
// style.css has the rest: what a control does while it is pressed, and how menus open.
const EASE = "cubic-bezier(.16, 1, .3, 1)"; // --ease in style.css
const REST = {opacity: 1, translate: "0 0", scale: 1, rotate: "0deg"};
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// from: how it starts. It ends at rest.
export function move(e, from, ms = 320, delay = 0) {
  if (!e || calm.matches) return;
  const to = Object.fromEntries(Object.keys(from).map((k) => [k, REST[k]]));
  e.animate([from, to], {duration: ms, delay, easing: EASE, fill: "backwards"});
}

// One after another, only what is on screen.
export function cascade(list, from = {opacity: 0, translate: "0 18px"}, gap = 26, ms = 460) {
  if (calm.matches) return;
  let k = 0;
  for (const e of list) {
    const box = e.getBoundingClientRect();
    if (box.height && box.bottom > 0 && box.top < innerHeight) move(e, from, ms, Math.min(k++ * gap, 420));
  }
}

// From where something was, the box `was`, to where it is now, at the size it had there.
export function fly(e, was, ms = 360) {
  if (!e || !was?.height || calm.matches) return;
  e.getAnimations().forEach((a) => { if (a.id === "fly") a.cancel(); });
  const now = e.getBoundingClientRect();
  if (!now.height) return;
  const from = `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.height / now.height})`;
  e.animate([{transformOrigin: "0 0", transform: from, opacity: .7}, {transformOrigin: "0 0", transform: "none", opacity: 1}], {duration: ms, easing: EASE, id: "fly"});
}

// A list drawn again: its rows glide from their old places, new ones fade in. Call it before; call what it returns after.
export function glide(list) {
  const was = new Map([...list.children].map((e) => [e.dataset.id, e.getBoundingClientRect().top]));
  return () => {
    if (!was.size) return;
    for (const e of list.children) {
      const top = was.get(e.dataset.id), d = top - e.getBoundingClientRect().top;
      if (top === undefined) move(e, {opacity: 0, translate: "0 12px"}, 350);
      else if (d) move(e, {translate: `0 ${d}px`}, 380);
    }
  };
}

// A song opens: its cover, src, leaves the list from the box `was`. On wide screens it lands on the song's cover, goal. On phones
// there is none: it grows and fades behind the words, inside `page`.
export function liftCover(src, was, goal, page) {
  if (calm.matches) return;
  const lands = goal?.width > 0, img = document.createElement("img"), ms = lands ? 620 : 1000;
  const to = lands ? goal : {left: 0, top: 0, width: innerWidth, height: innerHeight * .84}, k = lands ? goal.width / was.width : 3.2;
  img.className = "flight";
  img.src = src;
  img.alt = "";
  for (const side of ["left", "top", "width", "height"]) img.style[side] = `${was[side]}px`;
  if (lands) document.body.append(img); else { page.prepend(img); page.classList.add("flying"); }
  const x = to.left + to.width / 2 - was.left - was.width / 2, y = to.top + to.height / 2 - was.top - was.height / 2;
  if (!lands) img.animate([{opacity: 1}, {opacity: .22, offset: .2}, {opacity: 0}], {duration: ms, easing: "ease-out", fill: "forwards"});
  img.animate([{transform: "none"}, {transform: `translate(${x}px, ${y}px) scale(${k})`}], {duration: ms, easing: EASE, fill: "forwards"}).onfinish = () => {
    img.remove();
    if (!page.querySelector(".flight")) page.classList.remove("flying");
  };
}

// A ring runs out from a button that was pressed.
export function ring(button) {
  if (calm.matches) return;
  button.animate([{opacity: .7, scale: 1}, {opacity: 0, scale: 1.55}], {duration: 600, easing: EASE, pseudoElement: "::before"});
}

// A new sky fades in over the old one, where the browser can.
export const fadePage = (change) => (document.startViewTransition && !calm.matches ? document.startViewTransition(change) : change());

// The pill behind the chosen one of a few. Its first place is taken at once, without a slide.
export function mark(box, chosen) {
  if (!chosen?.offsetWidth || box.classList.contains("pull")) return;
  box.classList.add("choose");
  for (const [k, v] of [["--x", chosen.offsetLeft], ["--y", chosen.offsetTop], ["--w", chosen.offsetWidth]]) box.style.setProperty(k, `${v}px`);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("placed")));
}

// That pill can also be dragged. It picks what it is over as it goes, through the radio buttons it lies behind.
export function draggable(box) {
  let from = null, dragged = false;
  const chosen = () => box.querySelector("label:has(:checked)");
  box.addEventListener("pointerdown", (e) => { from = e.clientX; dragged = false; });
  box.addEventListener("pointermove", (e) => {
    if (from === null || (!dragged && Math.abs(e.clientX - from) < 7)) return;
    if (!dragged) { dragged = true; box.setPointerCapture(e.pointerId); box.classList.add("pull"); }
    const all = box.getBoundingClientRect(), w = chosen().offsetWidth, x = Math.max(0, Math.min(all.width - w, e.clientX - all.left - w / 2));
    box.style.setProperty("--x", `${x}px`);
    const near = [...box.querySelectorAll("label")].reduce((a, b) => (Math.abs(b.offsetLeft - x) < Math.abs(a.offsetLeft - x) ? b : a));
    if (near === chosen()) return;
    const input = near.querySelector("input");
    input.checked = true;
    input.dispatchEvent(new Event("change", {bubbles: true}));
  });
  for (const end of ["pointerup", "pointercancel"]) box.addEventListener(end, () => {
    from = null;
    if (!dragged) return;
    box.classList.remove("pull");
    mark(box, chosen());
    setTimeout(() => { dragged = false; }, 50); // after the click that ends the drag
  });
  box.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true); // that click picks nothing
}

// Hold a button and slide: slide(steps) gets how many steps to the right of where it began, one every `step` pixels, and at the
// end nothing. A tap stays a tap.
export function slidable(button, step, slide) {
  let from = null, slid = false;
  button.addEventListener("pointerdown", (e) => { from = e.clientX; slid = false; button.setPointerCapture(e.pointerId); });
  button.addEventListener("pointermove", (e) => {
    if (from === null || (!slid && Math.abs(e.clientX - from) < 9)) return;
    slid = true;
    slide(Math.round((e.clientX - from) / step));
  });
  for (const end of ["pointerup", "pointercancel"]) button.addEventListener(end, () => {
    from = null;
    if (!slid) return;
    slide();
    setTimeout(() => { slid = false; }, 50); // after the click that ends the slide
  });
  button.addEventListener("click", (e) => { if (slid) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}

// A sheet at the foot of a phone follows the finger down, and closes when it is let go far enough or fast enough.
export function pullDown(sheet, close) {
  let from = null, y = 0, speed = 0, at = 0;
  sheet.addEventListener("touchstart", (e) => {
    const can = matchMedia("(max-width: 760px)").matches && getComputedStyle(sheet).position === "fixed" && sheet.scrollTop <= 0 && !e.target.closest(".few");
    from = can && e.touches.length === 1 ? e.touches[0].clientY : null;
    y = speed = 0;
    at = e.timeStamp;
  }, {passive: true});
  sheet.addEventListener("touchmove", (e) => {
    if (from === null) return;
    const to = Math.max(e.touches[0].clientY - from, 0);
    if (!y && to < 6) return;
    e.preventDefault(); // the sheet moves, not the list in it
    speed = (to - y) / Math.max(e.timeStamp - at, 1);
    at = e.timeStamp;
    y = to;
    sheet.classList.add("pulled");
    sheet.style.translate = `0 ${y}px`;
  }, {passive: false});
  for (const end of ["touchend", "touchcancel"]) sheet.addEventListener(end, () => {
    from = null;
    if (!y) return;
    sheet.classList.remove("pulled");
    sheet.offsetHeight; // the way back, or down, starts from here
    sheet.style.translate = "";
    if (end === "touchend" && (speed > .4 || y > sheet.offsetHeight * .3)) close();
    y = 0;
  });
}
