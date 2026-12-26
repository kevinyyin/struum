// The backgrounds you can choose from. Only the background changes with the theme: text, buttons and layout stay the same.
// Each one is a still picture drawn here, so there are no image files.

// top: the colour of the picture's top edge, for the browser's own bar
export const THEMES = {
  dusk: {name: "Dusk glow", top: "#080914"},
  night: {name: "Night sky", top: "#0a0d1f"},
  aurora: {name: "Aurora", top: "#060a12"},
  nebula: {name: "Nebula", top: "#09070f"},
  spotlight: {name: "Spotlight", top: "#0d0b0d"},
};
export const themeId = (saved) => (Object.hasOwn(THEMES, saved ?? "") ? saved : "dusk");

// "Random" numbers that are the same every time, so a picture never changes between visits. 0 to 1.
export const rnd = (a, b = 0) => {
  let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 7, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
};

const svg = (w, h, inside) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none">${inside}</svg>`;
const dataUrl = (picture) => `data:image/svg+xml,${encodeURIComponent(picture)}`;
const rect = (w, h, fill, more = "") => `<rect width="${w}" height="${h}" fill="${fill}"${more}/>`;
const stops = (list) => list.map(([at, c, o = 1]) => `<stop offset="${at}" stop-color="${c}" stop-opacity="${o}"/>`).join("");
const down = (id, list) => `<linearGradient id="${id}" x2="0" y2="1">${stops(list)}</linearGradient>`;

// Faint specks. `high` keeps most of them near the top; `big` enlarges them for the small previews.
function dust(w, h, strength, {high = false, big = 1, tint = "#d9dcf5"} = {}) {
  return Array.from({length: Math.round(w * h / 4200 / big)}, (_, i) => {
    const y = rnd(i, 2) ** (high ? 1.7 : 1) * h, r = (.35 + rnd(i, 3) ** 3 * .95) * big;
    return `<circle cx="${(rnd(i, 1) * w).toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${tint}" opacity="${((.12 + rnd(i, 4) ** 2 * .6) * strength).toFixed(2)}"/>`;
  }).join("");
}

// How bright these may be is set by the quietest text (style.css: --rest), which needs 4.5:1 on the brightest spot.
const SCENES = {
  dusk: (w, h, big) => `<defs><radialGradient id="g" cx="0" cy="0" r="1" gradientTransform="translate(.5 1.08) scale(1.5 .62)">${stops([[0, "#3f417c"], [.34, "#242653"], [.66, "#11122b"], [1, "#080914"]])}</radialGradient></defs>${rect(w, h, "url(#g)")}${dust(w, h, .8, {high: true, big})}`,

  night: (w, h, big) => `<defs>${down("g", [[0, "#0a0d1f"], [.7, "#06070f"]])}</defs>${rect(w, h, "url(#g)")}${dust(w, h, 1, {big})}`,

  // curtains of light: thin upright rays whose feet follow a slow wave
  aurora: (w, h, big) => {
    const n = 70;
    const rays = (base, tall, lean, bright) => Array.from({length: n}, (_, i) => {
      const x = i / (n - 1), foot = h * (base + .07 * Math.sin(x * 5.2 + lean) + .03 * Math.sin(x * 13 + lean * 2)), len = h * tall * (.7 + .5 * rnd(i, 21 + lean));
      const o = bright * (.35 + .65 * rnd(i, 31 + lean)) * (.45 + .55 * Math.sin(x * 4 + lean) ** 2);
      return `<rect x="${(x * w * 1.1 - w * .05).toFixed(1)}" y="${(foot - len).toFixed(1)}" width="${(w / n * 1.7).toFixed(1)}" height="${len.toFixed(1)}" fill="url(#a)" opacity="${o.toFixed(2)}"/>`;
    }).join("");
    return `<defs>${down("g", [[0, "#060a12"], [1, "#050a0d"]])}${down("a", [[0, "#3b3a78", 0], [.4, "#24506a", .4], [.82, "#1a6a58", .95], [1, "#1a6a58", 0]])}
      <filter id="b" x="-.1" y="-.1" width="1.2" height="1.2"><feGaussianBlur stdDeviation="${(w * .013).toFixed(1)} ${(h * .02).toFixed(1)}"/></filter></defs>
      ${rect(w, h, "url(#g)")}${dust(w, h, .8, {big})}<g filter="url(#b)">${rays(.42, .4, 1, .53)}${rays(.6, .34, 4, .4)}</g>`;
  },

  // two clouds of dust along one slanted band
  nebula: (w, h, big) => {
    const m = Math.max(w, h);
    const cloud = (id, seed, [r, g, b], k) => `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${(2.6 / m).toFixed(5)}" numOctaves="5" seed="${seed}"/><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${k} 0 0 0 ${-k * .36}"/></filter>`;
    return `<defs>${cloud("p", 8, [.44, .13, .34], 2.6)}${cloud("q", 23, [.25, .16, .46], 2.4)}
      <radialGradient id="m" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${w * .55} ${h * .5}) rotate(${w > h ? -24 : -52}) scale(${m * .72} ${m * .27})">${stops([[0, "#fff"], [.45, "#fff", .7], [1, "#fff", 0]])}</radialGradient><mask id="k">${rect(w, h, "url(#m)")}</mask></defs>
      ${rect(w, h, "#09070f")}<g mask="url(#k)">${rect(w, h, "#000", ` filter="url(#q)" opacity=".7"`)}${rect(w, h, "#000", ` filter="url(#p)" opacity=".8"`)}</g>${dust(w, h, 1, {big, tint: "#f0dcec"})}`;
  },

  // one lamp above the stage, haze in its beam, a pool of light on the floor
  spotlight: (w, h, big) => {
    const lamp = w * .74, floor = w * .44, spread = Math.min(w * .5, h * .55), m = Math.min(w, h);
    const beam = (k, o, blur) => `<path d="M${lamp - w * .012} ${-h * .1}L${lamp + w * .012} ${-h * .1}L${floor + spread * k} ${h * .95}L${floor - spread * k} ${h * .95}Z" fill="url(#a)" opacity="${o}" filter="url(#${blur})"/>`;
    const blur = (id, r) => `<filter id="${id}" x="-.5" y="-.2" width="2" height="1.4"><feGaussianBlur stdDeviation="${(m * r).toFixed(1)}"/></filter>`;
    return `<defs>${down("g", [[0, "#0d0b0d"], [1, "#0a090a"]])}${down("a", [[0, "#ffe3b8", .5], [.3, "#ffe3b8", .2], [.75, "#ffe3b8", .07], [1, "#ffe3b8", .03]])}
      <radialGradient id="f">${stops([[0, "#ffe3b8", .15], [.5, "#ffe3b8", .07], [1, "#ffe3b8", 0]])}</radialGradient>${blur("b", .09)}${blur("c", .035)}</defs>
      ${rect(w, h, "url(#g)")}${beam(1.15, .5, "b")}${beam(.62, .37, "c")}<ellipse cx="${floor}" cy="${h * .94}" rx="${spread * 1.35}" ry="${h * .13}" fill="url(#f)"/>${dust(w, h, .7, {big, tint: "#ffe9cc"})}`;
  },
};

export const scene = (id, w, h, big = 1) => svg(w, h, SCENES[id](w, h, big));

// The small preview in the picker.
export const swatch = (id) => `url("${dataUrl(scene(id, 300, 300, 3.2))}")`;

// A four-pointed star as an SVG path.
const spark = (x, y, r) => {
  const c = r * .16, p = (a, b) => `${(x + a).toFixed(1)} ${(y + b).toFixed(1)}`;
  return `M${p(0, -r)}Q${p(c, -c)} ${p(r, 0)}Q${p(c, c)} ${p(0, r)}Q${p(-c, c)} ${p(-r, 0)}Q${p(-c, -c)} ${p(0, -r)}Z`;
};

// A faint constellation of a song's own, made from its id: each star goes where it has room and is near the one before.
export function constellation(songId, w, h) {
  const seed = [...songId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7), pts = [];
  for (let k = 0; k < 9; k++) {
    let best = null;
    const last = pts.at(-1);
    for (let i = 0; i < 60; i++) {
      const x = w * (.06 + .88 * rnd(seed + k * 97 + i, 1)), y = h * (.08 + .84 * rnd(seed + k * 97 + i, 2));
      const room = Math.min(w * .22, ...pts.map((p) => Math.hypot(p.x - x, p.y - y)));
      const bad = -room * 2 + (last ? Math.abs(Math.hypot(last.x - x, last.y - y) - w * .27) : x);
      if (!best || bad < best.bad) best = {x, y, bad};
    }
    pts.push(best);
  }
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
  return `url("${dataUrl(svg(w, h, `<path d="${line}" fill="none" stroke="#a9adc8" opacity=".1"/>${pts.map((p, i) => `<path d="${spark(p.x, p.y, i % 4 === 1 ? 9 : 5)}" fill="#dfe1f0" opacity=".2"/>`).join("")}`))}")`;
}

/* ---------- putting it on the page ---------- */

// The picture as a PNG at the screen's own sharpness. Drawn once: as an SVG the browser would run its blurs and clouds
// again whenever a chord changes on top of it.
async function bitmap(id, w, h) {
  const img = new Image(), c = document.createElement("canvas"), d = Math.min(devicePixelRatio || 1, 2);
  img.src = dataUrl(scene(id, w, h));
  await img.decode();
  c.width = Math.round(w * d); c.height = Math.round(h * d);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : no(new Error("no picture"))), "image/png"));
}

let theme = "dusk", drawing = 0, onPage = "";
// show(change): how the new picture replaces the old one.
export async function paintTheme(id, show = (change) => change()) {
  theme = id;
  const mine = ++drawing, w = innerWidth, h = innerHeight, root = document.documentElement.style;
  document.querySelector("meta[name=theme-color]").content = THEMES[id].top;
  const picture = await bitmap(id, w, h).catch(() => dataUrl(scene(id, w, h)));
  if (mine !== drawing) { if (picture.startsWith("blob:")) URL.revokeObjectURL(picture); return; } // a newer choice or size is on its way
  show(() => {
    root.setProperty("--sky", `url("${picture}")`);
    root.setProperty("--sky-size", `${w}px ${h}px`);
  });
  const old = onPage;
  onPage = picture;
  if (old.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(old), 1000); // once the new one is showing
}
if (typeof window !== "undefined") {
  let timer = 0;
  window.addEventListener("resize", () => {
    document.documentElement.style.setProperty("--sky-size", `${innerWidth}px ${innerHeight}px`); // stretched until it is drawn again
    clearTimeout(timer);
    timer = setTimeout(() => paintTheme(theme), 200);
  });
}
