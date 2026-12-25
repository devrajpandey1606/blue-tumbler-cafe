/* Blue Tumbler: the counter, its two machines, and the glass or cup you pour into.
   Drawn on a plain 2D canvas, so it needs no graphics card. Nothing is redrawn while
   nothing moves, and detail drops by itself when frames run late.
   Prices, the order, the chosen cup and $() come from index.html and menu.js. */
(() => {
// ---------- Edit your drinks and recipes here ----------
// c: colour, deep: colour at the bottom of the glass, face: colour of the surface, clear: light passes through
const LIQUIDS = {
  espresso: { name: "Espresso", c: "#4a2211", deep: "#1c0b05", face: "#c08a4e" },
  milk: { name: "Milk", c: "#fbefdc", deep: "#f0dcc0" },
  foam: { name: "Foam", c: "#fffaf0", deep: "#f6e9d5" },
  chai: { name: "Tea", c: "#c08049", deep: "#8d4e24", face: "#d6a06a" },
  soda: { name: "Lime", c: "#cfe06a", deep: "#8fb02c", face: "#e3f0a0", clear: true },
  tea: { name: "Green tea", c: "#e0c94e", deep: "#b8962a", face: "#eee08c", clear: true },
  choc: { name: "Chocolate", c: "#5f301b", deep: "#341509", face: "#8a5538" }
};
const LATTE = { c: "#d29a63", deep: "#c98d54" };   // milk resting on coffee
// Recipes are [what, share of a large cup]; ice is counted in cubes
const DRINKS = {
  "Espresso": { at: "coffee", ink: "#5a2110", mix: [["espresso", 0.24]] },
  "Cappuccino": { at: "coffee", ink: "#c8142c", mix: [["espresso", 0.18], ["milk", 0.18], ["foam", 0.13]] },
  "Cafe latte": { at: "coffee", ink: "#a8500f", mix: [["espresso", 0.14], ["milk", 0.31], ["foam", 0.05]] },
  "Cold coffee": { at: "coffee", ink: "#0b4f9c", mix: [["espresso", 0.18], ["milk", 0.26], ["ice", 3]] },
  "Masala chai": { at: "tea", ink: "#8c2a05", mix: [["chai", 0.48]] },
  "Green tea": { at: "tea", ink: "#33690f", mix: [["tea", 0.48]] },
  "Lime soda": { at: "tea", ink: "#0b7a3b", mix: [["soda", 0.44], ["ice", 3]] },
  "Hot chocolate": { at: "coffee", ink: "#64200f", mix: [["choc", 0.42], ["foam", 0.06]] }
};

// Positions are shares of each photo: button centres, button size, where the spouts end,
// and where the machine stands in the wide photo [left, top, right, bottom].
// pin: where the close-up sits in the counter photo, its left and right edge, and its rows: top,
// start of the plain back wall, tray, bottom. stand: the spot on the tray where the glass stands
const NEAR = {
  coffee: { file: "photos/machine-coffee.jpg", taps: ["espresso", "milk", "foam", "choc", "ice"], x: [0.28, 0.389, 0.5, 0.609, 0.718], y: 0.1945, r: 0.037, end: 0.405, box: [0.363, 0.307, 0.645, 0.745], short: "Coffee machine", stand: 0.925,
    pin: { wx: [0.363, 0.645], wy: [0.359, 0.5169, 0.6496, 0.6947] } },
  tea: { file: "photos/machine-tea.jpg", taps: ["chai", "tea", "milk", "soda", "ice"], x: [0.28, 0.389, 0.5, 0.609, 0.718], y: 0.208, r: 0.037, end: 0.42, box: [0.688, 0.333, 0.957, 0.745], short: "Tea machine", stand: 0.935, extras: true,
    pin: { wx: [0.6905, 0.957], wy: [0.366, 0.5152, 0.6521, 0.6947] } }
};
// Each vessel photo is a square: rim and base heights, centre line, then the inside
// [top, half width there, bottom, half width there], and its height next to the tall glass
const VESSELS = {
  glass: { file: "photos/vessel-glass.jpg", top: 0.075, bot: 0.943, mid: 0.502, in: [0.105, 0.224, 0.808, 0.156], k: 1 },
  cup: { file: "photos/vessel-cup.jpg", top: 0.2, bot: 0.824, mid: 0.447, in: [0.228, 0.33, 0.74, 0.238], k: 0.76 },
  plastic: { file: "photos/vessel-plastic.jpg", top: 0.075, bot: 0.935, mid: 0.502, in: [0.115, 0.252, 0.912, 0.158], k: 1 }
};
const HOLDS = { small: 0.36, large: 0.55 };
const MEASURE = 0.06, RATE = 0.2;         // one click, and pouring speed per second

// ---------- Setup ----------
const canvas = $("glass"), ctx = canvas.getContext("2d", { alpha: false }), stage = document.querySelector(".stage");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const N = 34, backs = {}, goal = { floor: 0, h: 0 };
let W = 0, H = 0, scale = 1, quality = (navigator.hardwareConcurrency || 8) < 4 ? 0.75 : 1;
let view = "wide", move = null, spoutY = 0, spouts = {}, floor = 0;
let h = new Array(N).fill(0), v = new Array(N).fill(0);   // waves across the vessel
let layers = [], queue = [], stream = null, wait = 0;     // drink from the bottom up, and what is still to pour
let drops = [], clouds = [], bodies = [], extras = [];
let cup = { x: 0, h: 0 }, draining = false, pending = null, running = false, visible = true, last = 0, lag = 0;

const rand = (a, b) => a + Math.random() * (b - a);
const total = () => layers.reduce((s, l) => s + l.a, 0);
const amount = (k) => layers.reduce((s, l) => s + (l.k === k ? l.a : 0), 0);
const holds = () => HOLDS[serve.size];
const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const image = (file, done) => { const i = new Image(); if (done) i.onload = done; i.src = file; return i; };
// The counter: a small photo at once, then the full one in exactly the same place
let photo = image("photos/machines-small.jpg", () => { if (W) { repaint(); wake(); } });
const sharper = image("photos/machines.jpg", () => { photo = sharper; if (W) { repaint(); wake(); } });

function sprite(size, draw) { const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size); return c; }
const cloudOf = {};
const cloudSprite = (colour) => cloudOf[colour] ||= sprite(64, (g, s) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, colour); r.addColorStop(0.4, colour + "aa"); r.addColorStop(1, colour + "00"); g.fillStyle = r; g.fillRect(0, 0, s, s);
});
let foamFill = ctx.createPattern(sprite(120, (g, s) => {
  for (let i = 0; i < 150; i++) {
    g.beginPath(); g.arc(rand(5, s - 5), rand(5, s - 5), Math.random() ** 3 * 4.5 + 0.8, 0, 7);
    g.fillStyle = i % 3 ? "rgba(255,255,255,.6)" : "rgba(204,166,120,.28)"; g.fill();
  }
}), "repeat");
// Real photos, cut out so the drink shows through the ice
const PIECES = {
  ice: ["photos/ice-1.png", "photos/ice-2.png", "photos/ice-3.png"].map((f) => image(f, () => wake())),
  lemon: [image("photos/lemon.png", () => wake())],
  ginger: [image("photos/ginger.png", () => wake())],
  cardamom: [image("photos/cardamom.png", () => wake())]
};
// Real milk foam, mirrored so it repeats without a seam
const foamPhoto = image("photos/foam.jpg", () => {
  const n = 170; foamFill = ctx.createPattern(sprite(n * 2, (g) => { for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.save(); g.translate(x ? n * 2 : 0, y ? n * 2 : 0); g.scale(x ? -1 : 1, y ? -1 : 1); g.drawImage(foamPhoto, 0, 0, n, n); g.restore(); } }), "repeat"); wake();
});

// ---------- Backdrops: each is painted once per size ----------
function sheet() {
  const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height;
  const g = c.getContext("2d"); g.setTransform(scale, 0, 0, scale, 0, 0); g.imageSmoothingQuality = "high"; return [c, g];
}
function wash(g, x1, y1, x2, y2, stops) {
  const l = g.createLinearGradient(x1, y1, x2, y2); stops.forEach(([at, c]) => l.addColorStop(at, c)); g.fillStyle = l; g.fillRect(0, 0, W, H);
}
/* ---------- One scene, one camera ----------
   The counter photo already contains both machines exactly as the close-ups show them.
   A camera says where any point of that photo lands on the screen; near a machine, its
   close-up is laid over the same spot to keep it sharp. Nothing is ever swapped. */
const isSmall = () => W < 700 || W < H;
let wideAt = { left: 0, top: 0, w: 1, p: 1 };
function washWide(g) {
  const small = isSmall();
  wash(g, 0, 0, W, 0, small ? [[0, "rgba(8,24,30,.2)"], [1, "rgba(8,24,30,.1)"]] : [[0, "rgba(8,24,30,.7)"], [0.4, "rgba(8,24,30,.05)"], [1, "rgba(8,24,30,0)"]]);
  wash(g, 0, 0, 0, H * 0.5, [[0, small ? "rgba(8,24,30,.82)" : "rgba(8,24,30,.4)"], [1, "rgba(8,24,30,0)"]]);
}
const washNear = (g) => {
  wash(g, 0, 0, W, 0, [[0, "rgba(8,24,30,.5)"], [0.3, "rgba(8,24,30,0)"], [0.7, "rgba(8,24,30,0)"], [1, "rgba(8,24,30,.5)"]]);
  wash(g, 0, H * 0.72, 0, H, [[0, "rgba(8,24,30,0)"], [1, "rgba(8,24,30,.6)"]]);
};
// Where the machine stands on the screen once you are in front of it
function nearAt(id) {
  const m = NEAR[id], upright = W < H, short = H < 560, row = m.x[m.x.length - 1] - m.x[0] + m.r * 2;
  // The whole machine fits on wide screens; phones come close enough for thumbs
  const w = upright ? Math.min((W * 0.94) / row, Math.max(703, W * 0.96)) : Math.max(Math.min(W * 0.96, H * 1.3), Math.min(W * 0.9, 620)), p = w * 0.75, left = (W - w) / 2;
  const top = (upright && W < 700) || short ? Math.min(6, (m.extras && upright ? 84 : 16) - (m.y * p - m.r * w)) : Math.min(40, H * 0.06);
  const stands = H - (short && !upright ? 74 : W <= 620 ? 172 : upright ? 196 : 96);          // where the glass stands, above the controls
  const back = Math.max(top + p * 0.56 + 8, stands - (m.stand - 0.84) * p);                    // where the plain back wall meets the tray
  return { w, p, left, top, back, upright, floor: back + (m.stand - 0.84) * p, rows: [top, top + p * 0.56, back, back + p * 0.16] };
}
const wideCam = () => ({ x: (f) => wideAt.left + f * wideAt.w, y: (f) => wideAt.top + f * wideAt.p, size: wideAt.w });
function nearCam(id) {
  const { wx, wy } = NEAR[id].pin, a = nearAt(id), size = a.w / (wx[1] - wx[0]), tall = size * 0.75, last = wy.length - 1;
  return {
    size, x: (f) => a.left + (f - wx[0]) * size,
    y(f) {
      if (f <= wy[0]) return a.rows[0] - (wy[0] - f) * tall;
      if (f >= wy[last]) return a.rows[last] + (f - wy[last]) * tall;
      let i = 0; while (f > wy[i + 1]) i++;
      return a.rows[i] + ((f - wy[i]) / (wy[i + 1] - wy[i])) * (a.rows[i + 1] - a.rows[i]);
    }
  };
}
const between = (a, b, t) => ({ x: (f) => a.x(f) + (b.x(f) - a.x(f)) * t, y: (f) => a.y(f) + (b.y(f) - a.y(f)) * t });
// Paints the scene through a camera. near: how close we are, 0 on the counter side of the room, 1 at a machine
function paint(g, cam, near) {
  const px = (n) => Math.round(n * scale) / scale, ids = Object.keys(NEAR);
  const rows = [0, ...ids.flatMap((id) => NEAR[id].pin.wy), 1].sort((a, b) => a - b), x1 = px(cam.x(0)), x2 = px(cam.x(1));
  g.globalAlpha = 1; g.fillStyle = "#1b2c35"; g.fillRect(0, 0, W, H);
  if (photo.complete && photo.naturalWidth) {
    const Y = rows.map((f) => px(cam.y(f)));
    // Very wide screens show a little more plain wall and counter on each side
    strips(g, photo, rows, 0, x1, Y, 0, 0.05); strips(g, photo, rows, x2, W, Y, 0.985, 1); strips(g, photo, rows, x1, x2, Y);
  }
  const sharp = soft((near - 0.05) / 0.4);
  for (const id of sharp > 0 ? ids : []) {
    const m = NEAR[id]; if (!m.img?.complete || !m.img.naturalWidth) continue;
    g.globalAlpha = sharp; strips(g, m.img, [0, 0.56, 0.84, 1], px(cam.x(m.pin.wx[0])), px(cam.x(m.pin.wx[1])), m.pin.wy.map((f) => px(cam.y(f))));
  }
  if (near < 1) { g.globalAlpha = 1 - near; washWide(g); }
  if (near > 0) { g.globalAlpha = near; washNear(g); }
  g.globalAlpha = 1; shine(g, cam, near);
}
function strips(g, img, from, x1, x2, Y, a = 0, b = 1) {
  if (x2 <= 0 || x1 >= W || x2 <= x1) return;
  for (let r = 0; r < Y.length - 1; r++) if (Y[r + 1] > Y[r] && Y[r + 1] > 0 && Y[r] < H) g.drawImage(img, a * img.naturalWidth, from[r] * img.naturalHeight, (b - a) * img.naturalWidth, (from[r + 1] - from[r]) * img.naturalHeight, x1, Y[r], x2 - x1, Y[r + 1] - Y[r]);
}

// ---------- The two lamps ----------
// Middle, lower rim and half width of each shade, as shares of the counter photo
const LAMPS = [{ x: 0.4695, y: 0.1473, r: 0.067 }, { x: 0.8465, y: 0.1473, r: 0.067 }];
const lampOn = [true, true], light = [1, 1];
const cone = sprite(200, (g, s) => {       // a soft beam: narrow at the shade, wide and faint at the counter
  const d = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const v = y / (s - 1), u = Math.abs((x / (s - 1)) * 2 - 1) / (0.2 + 0.74 * v), side = soft((1 - u) / 0.75), a = side * (0.25 + 0.75 * (1 - v) ** 1.5) * soft((1 - v) / 0.18), i = (y * s + x) * 4;
    d.data[i] = 255; d.data[i + 1] = 196; d.data[i + 2] = 118; d.data[i + 3] = a * 255;
  }
  g.putImageData(d, 0, 0);
});
const halo = sprite(128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,214,150,1)"); r.addColorStop(0.35, "rgba(255,186,104,.42)"); r.addColorStop(1, "rgba(255,160,80,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
function shine(g, cam, near) {
  const size = cam.x(1) - cam.x(0);
  LAMPS.forEach((l, i) => {
    const on = light[i]; if (on <= 0) return;
    const x = cam.x(l.x), y = cam.y(l.y), r = l.r * size, down = cam.y(0.86) - y, wide = r * 4.6, soften = 1 - near * 0.35;
    g.globalCompositeOperation = "overlay"; g.globalAlpha = 0.72 * on * soften; g.drawImage(cone, x - wide, y, wide * 2, down);
    g.globalCompositeOperation = "screen"; g.globalAlpha = 0.11 * on * soften; g.drawImage(cone, x - wide, y, wide * 2, down);
    g.globalAlpha = 0.6 * on; g.drawImage(halo, x - r * 1.7, y - r * 0.75, r * 3.4, r * 1.7);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.95 * on;
    const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, "#fffaf0"); b.addColorStop(0.55, "#ffe3ac"); b.addColorStop(1, "#f0b25e");
    g.fillStyle = b; g.beginPath(); g.ellipse(x, y - r * 0.01, r * 0.965, r * 0.075, 0, 0, 7); g.fill();
  });
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
}
LAMPS.forEach((l, i) => {
  const b = l.button = document.createElement("button");
  b.type = "button"; b.className = "lamp"; b.setAttribute("aria-label", i ? "Right lamp" : "Left lamp"); b.setAttribute("aria-pressed", "true"); b.title = "Switch the lamp on or off";
  b.addEventListener("click", () => { visible = true; lampOn[i] = !lampOn[i]; b.setAttribute("aria-pressed", String(lampOn[i])); wake(); });
  stage.append(b);
});
const switching = () => light.some((l, i) => l !== +lampOn[i]);
function fadeLamps(ms) {
  if (!switching()) return;
  light.forEach((l, i) => { light[i] = calm ? +lampOn[i] : lampOn[i] ? Math.min(1, l + ms / 260) : Math.max(0, l - ms / 340); });
  if (!switching()) { if (view === "wide") paintWide(); else paintNear(view); }   // settled: keep the finished picture
}
const ease = (p) => 0.5 - Math.cos(Math.PI * Math.min(1, p)) / 2;
function soft(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

function paintWide() {
  const [c, g] = sheet(), small = isSmall(), ratio = 0.75;
  // Tall enough for the lamps above and the counter below
  const w = small ? Math.max(W, H / ratio) : Math.max(W * 0.7, (H * 1.2) / ratio), p = w * ratio;
  const left = small ? Math.max(W - w, Math.min(0, W / 2 - w * 0.66)) : W - w;
  const top = -Math.max(0, Math.min(p - H, 0.78 * p - H * 0.92));   // the machines stand just above the bottom
  wideAt = { left, top, w, p }; paint(g, wideCam(), 0); backs.wide = c;
  const edge = document.querySelector(".head").getBoundingClientRect().left - canvas.getBoundingClientRect().left;
  for (const id in NEAR) {
    const m = NEAR[id], [a, b, e, f] = m.box, sign = $("go-" + id);
    m.rect = [left + a * w, top + b * p, left + e * w, top + f * p];
    sign.style.left = (m.rect[0] + m.rect[2]) / 2 - edge + "px"; sign.style.top = Math.max(20, m.rect[1] - 54) + "px";
  }
  for (const l of LAMPS) {
    const r = Math.max(24, l.r * w), y1 = Math.max(0, top + (l.y - 0.12) * p), y2 = top + (l.y + 0.014) * p;
    l.button.style.cssText = `left:${left + l.x * w - r}px;top:${y1}px;width:${r * 2}px;height:${Math.max(30, y2 - y1)}px`;
  }
}
function paintNear(id) {
  const m = NEAR[id], [c, g] = sheet(), { w, p, left, top, floor: stands, upright } = nearAt(id);
  paint(g, nearCam(id), 1);
  backs[id] = c; spoutY = top + m.end * p; goal.floor = stands; spouts = {};
  const put = (b, x, y, size) => { b.classList.toggle("under", size < 70); b.style.cssText += `;left:${x}px;top:${y}px;width:${size}px;height:${size}px;font-size:${Math.max(13, Math.min(24, size * 0.155))}px`; };
  const y = top + m.y * p, r = m.r * w;
  m.taps.forEach((k, i) => { spouts[k] = left + m.x[i] * w; put(m.knobs[i], spouts[k], y, r * 2); });
  if (m.extras) {
    const n = m.spices.length, size = upright ? Math.min(72, (W - 24) / n - 8) : Math.max(46, Math.min(104, r * 1.65)), gap = size + (upright ? 8 : 14);
    m.spices.forEach((b, i) => {
      if (upright) put(b, W / 2 + (i - (n - 1) / 2) * gap, Math.max(size / 2 + 4, y - r - size / 2 - 6), size);
      else put(b, i < 2 ? left + m.x[0] * w - r - 26 - size / 2 - (1 - i) * gap : left + m.x[m.x.length - 1] * w + r + 26 + size / 2 + (i - 2) * gap, y, size);
    });
  }
}
function repaint() { paintWide(); for (const id in NEAR) delete backs[id]; if (view !== "wide") paintNear(view); }
function rescale() {
  scale = Math.min(devicePixelRatio || 1, 2) * quality;
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale); repaint();
}
function resize() {
  const box = canvas.getBoundingClientRect(); W = box.width; H = box.height;
  rescale(); if (view !== "wide") { stand(true); cup.x = aim(); const i = inside(), y = levelOf(i); drops = []; clouds = []; bodies.forEach((b) => { b.y = y; b.vy = 0; }); } draw(); wake();
}
// Unpacked ahead of time, so the first walk does not stutter
// Until a close-up arrives the counter photo shows the same machine, only softer, so nobody has to wait
const loadNear = (m) => { if (!m.img) { m.img = image(m.file, () => { if (view !== "wide" && W) paintNear(view); wake(); }); m.img.decode?.().catch(() => {}); } };
addEventListener("load", () => setTimeout(() => { Object.values(NEAR).forEach(loadNear); }, 200));
for (const id in VESSELS) VESSELS[id].img = image(VESSELS[id].file, () => wake());

// ---------- Walking up to a machine ----------
function goTo(to, byKeyboard) {
  if (to === view || move) return;
  visible = true;   // someone just used it, so it is on screen
  if (to !== "wide") loadNear(NEAR[to]);
  letGo(); queue = []; stream = null; drops = []; clouds = []; settle();
  const from = view; view = to;
  if (to !== "wide") paintNear(to);
  move = calm ? null : { from, to, p: 0 };
  stage.classList.toggle("near", to !== "wide");
  for (const id in NEAR) { NEAR[id].panel.classList.toggle("on", id === to); NEAR[id].jump.hidden = id === to; }
  if (to !== "wide") {
    if (matchMedia("(max-height: 560px)").matches) stage.scrollIntoView();   // sideways phones: show the whole machine
    else if (scrollY > 4) scrollTo({ top: 0 });
    stand(true); cup.x = aim();
  }
  if (byKeyboard) (to === "wide" ? $("go-" + from) : NEAR[to].knobs[0]).focus({ preventScroll: true });
  wake();
}
const machineAt = (x, y) => view === "wide" ? Object.keys(NEAR).find((id) => { const r = NEAR[id].rect; return x > r[0] && x < r[2] && y > r[1] && y < r[3]; }) : undefined;
function scene() {
  if (!move && switching()) return paint(ctx, view === "wide" ? wideCam() : nearCam(view), view === "wide" ? 0 : 1);
  if (!move) { if (backs[view]) ctx.drawImage(backs[view], 0, 0, W, H); return; }
  const e = ease(move.p);
  // From one machine to the other, the camera slides along the counter
  if (move.from !== "wide" && move.to !== "wide") return paint(ctx, between(nearCam(move.from), nearCam(move.to), e), 1);
  // Walking up: the picture grows at an even pace, like steps towards it
  const q = move.to === "wide" ? 1 - e : e, near = nearCam(move.to === "wide" ? move.from : move.to), S = near.size / wideAt.w;
  paint(ctx, between(wideCam(), near, (S ** q - 1) / (S - 1)), q);
}

// ---------- The glass or cup under the spouts ----------
// It stops at the edge of a narrow screen, as long as the spout still points into it
let under = "";
function aim() {
  const k = queue.find((q) => spouts[q.k] !== undefined)?.k;
  if (k) under = k;
  const x = spouts[under] ?? Object.values(spouts)[2], r = inside().r0, reach = r * 0.8;
  return Math.max(x - reach, Math.min(x + reach, Math.max(r + 8, Math.min(W - r - 8, x))));
}
const spoutX = () => spouts[under] ?? cup.x;
function stand(now) {
  if (view === "wide") return;
  const room = goal.floor - spoutY - Math.max(12, H * 0.025);
  goal.h = Math.max(70, Math.min(room, 480)) * VESSELS[serve.vessel].k * (serve.size === "large" ? 1 : 0.8);
  if (now) { floor = goal.floor; cup.h = goal.h; }
}
// The vessel's inside, in screen pixels
function inside() {
  const s = VESSELS[serve.vessel], S = cup.h / (s.bot - s.top), y = (f) => floor - (s.bot - f) * S;
  return { S, x: cup.x - s.mid * S, y: y(0), y0: y(s.in[0]), r0: s.in[1] * S, y1: y(s.in[2]), r1: s.in[3] * S };
}
const halfAt = (i, y) => i.r1 + (i.r0 - i.r1) * Math.max(0, Math.min(1.1, (i.y1 - y) / (i.y1 - i.y0)));
const levelOf = (i) => i.y1 - (i.y1 - i.y0) * 0.9 * Math.min(1, total() / holds());
const wave = (i, x) => h[Math.max(0, Math.min(N - 1, Math.round(((x - cup.x) / (halfAt(i, levelOf(i)) * 2) + 0.5) * (N - 1))))];
function push(at, force, width = 2) {      // at: 0 is the left wall, 1 the right
  if (calm) return;
  const c = Math.round(Math.max(0, Math.min(1, at)) * (N - 1));
  for (let i = -width; i <= width; i++) if (v[c + i] !== undefined) v[c + i] += force * (1 - Math.abs(i) / (width + 1));
}
function add(k, a) {
  a = Math.min(a, holds() - total());
  if (a <= 0) return 0;
  const mine = layers.find((l) => l.k === k);
  if (mine) mine.a += a;
  else {
    // Foam floats, so other liquids slip in underneath it
    const foamy = k !== "foam" && layers.length && layers[layers.length - 1].k === "foam";
    layers.splice(layers.length - (foamy ? 1 : 0), 0, { k, a });
  }
  return a;
}
function dropPiece(kind) {
  const i = inside(), part = { ice: 0.72, lemon: 0.95, ginger: 0.66, cardamom: 0.56 }[kind], s = i.r0 * part;
  bodies.push({ kind, part, x: spoutX() - cup.x + rand(-0.12, 0.12) * i.r0, y: Math.min(spoutY, i.y0 - s), vx: rand(-20, 20), vy: 0, a: rand(-1, 1), va: rand(-2, 2), s });
}

// ---------- Pouring: one thing at a time, and more clicks add more ----------
const held = {}, MOST_ICE = 4;
const iceIn = () => bodies.filter((b) => b.kind === "ice" && !b.gone).length;
const isLiquid = (k) => !!LIQUIDS[k];
const full = () => total() >= holds() - 0.002;
function press(k) {
  if (view === "wide") return;
  visible = true; pending = null; letGo(k);
  if (k === "ice" && !draining && iceIn() >= MOST_ICE) { say("That is plenty of ice."); return; }
  if (isLiquid(k) && !draining && full()) { say(serve.size === "small" ? "It’s full. Choose Large for more, or drink it." : "It’s full. Drink it to pour another."); return; }
  const same = queue.find((q) => q.k === k);
  if (same) same.left += k === "ice" ? 1 : MEASURE; else queue.push({ k, left: k === "ice" ? 1 : MEASURE });
  held[k] = setTimeout(() => { const q = queue.find((x) => x.k === k) || { k, left: 0 }; q.hold = true; queue = [q]; wake(); }, 280);
  wake();
}
function letGo(k) {
  for (const id of k ? [k] : Object.keys(held)) { clearTimeout(held[id]); delete held[id]; queue.forEach((q) => { if (q.k === id && q.hold) { q.hold = false; q.left = 0; } }); }
}
function spice(k) {
  if (extras.includes(k)) { extras = extras.filter((x) => x !== k); bodies.forEach((b) => { if (b.kind === k) b.gone = true; }); queue = queue.filter((q) => q.k !== k); settle(); }
  else { extras.push(k); queue.push({ k, left: k === "honey" ? 0.02 : 1 }); }
  lightSpices(); wake();
}
const lightSpices = () => NEAR.tea.spices.forEach((b) => b.setAttribute("aria-pressed", String(extras.includes(b.dataset.k))));
let settleTimer = 0;
function settle() { clearTimeout(settleTimer); settleTimer = setTimeout(judge, 500); }

function theDrink() {
  const s = total(), e = amount("espresso"), m = amount("milk"), f = amount("foam"), ice = bodies.some((b) => b.kind === "ice" && !b.gone);
  if (s < 0.02) return ice ? "Just ice" : "";
  // Tea or chocolate let down with milk is still tea or chocolate
  if (amount("chai") > s * 0.35 && amount("chai") + m > s * 0.9) return "Masala chai";
  if (amount("choc") > s * 0.35 && amount("choc") + m + f > s * 0.9) return "Hot chocolate";
  if (amount("tea") > s * 0.7) return "Green tea";
  if (amount("soda") > s * 0.7) return "Lime soda";
  if (e + m + f > s * 0.95) {
    if (e > s * 0.8) return "Espresso";
    if (m > s * 0.85) return "Just milk";
    if (f > s * 0.7) return "All foam";
    if (e > s * 0.1 && m > s * 0.1) return ice ? "Cold coffee" : f > s * 0.18 ? "Cappuccino" : "Cafe latte";
  }
  return "Mystery";
}
let made = "";
let sayTimer = 0;
function say(text) { note(text); clearTimeout(sayTimer); sayTimer = setTimeout(ticket, 3500); }   // a short message, then the price again
const note = (text) => { if (!$("ticket").hidden) $("ticket-note").textContent = text; };
const madeKey = () => keyFor(made, SERVE.extrasFor.includes(made) ? extras : []);
function judge() {
  if (stream || draining || queue.length) return;
  const name = theDrink(), known = DRINKS[name], was = $("ticket").hidden;
  made = known ? name : "";
  $("ticket").hidden = !name;
  if (name) {
    $("ticket-name").textContent = name === "Mystery" ? "Mystery?" : name; $("drink").textContent = name === "Just ice" ? "Empty it" : "Drink it"; $("ticket-name").style.color = known ? known.ink : "";
    $("ticket-photo").hidden = !known; if (known) $("ticket-photo").src = `photos/${SHOWN[name]}.jpg`;
    ticket();
  }
  if (was !== $("ticket").hidden) stand();
  wake();
}
function ticket() {
  $("ticket-add").hidden = !made;
  if (!made) { note("Not on the menu, but we respect it."); return; }
  const line = lineOf(madeKey());
  note(`₹${line.price}. ${line.detail}`);
  $("ticket-add").textContent = order[madeKey()] ? `Added (${order[madeKey()]})` : "Add to order";
}
$("ticket-add").addEventListener("click", () => { if (made) change(madeKey(), 1); });
window.orderChanged = ticket;
let heldAmount = holds();
window.serveChanged = () => {
  // Moving a drink to another size keeps it as full as it was
  layers.forEach((l) => { l.a *= holds() / heldAmount; }); heldAmount = holds();
  const i = inside(); bodies.forEach((b) => { b.x *= 0.7; b.y = Math.min(b.y, i.y0); }); bodies = bodies.filter((b) => !b.gone);
  stand(); ticket(); wake();
};
function drinkUp() { letGo(); queue = []; if (stream) stream.on = false; draining = true; $("ticket").hidden = true; stand(); wake(); }
$("drink").addEventListener("click", drinkUp);

// From the menu: walk to the right machine and make the drink there
window.pourDrink = (name, wanted = []) => {
  const d = DRINKS[name]; if (!d) return;
  scrollTo({ top: 0 }); visible = true;
  if (layers.length || bodies.length || extras.length) { extras = []; lightSpices(); drinkUp(); }
  pending = { at: d.at, mix: d.mix, wanted };
  goTo(d.at); wake();
};

// ---------- Movement, in fixed steps of 1/60 s ----------
function step(dt, t) {
  if (view === "wide") return;
  floor += (goal.floor - floor) * 0.16; cup.h += (goal.h - cup.h) * 0.16;
  if (pending && !draining && view === pending.at && !move) {
    queue = pending.mix.map(([k, a]) => ({ k, left: k === "ice" ? a : (a * holds()) / HOLDS.large }));
    pending.wanted.forEach((k) => { if (!extras.includes(k)) { extras.push(k); queue.push({ k, left: k === "honey" ? 0.02 : 1 }); } });
    lightSpices(); pending = null;
  }
  const i = inside(), y = levelOf(i), half = halfAt(i, y), most = Math.max(3, cup.h * 0.055);
  if (!calm) {
    for (let pass = 0; pass < 2; pass++) {
      for (let n = 0; n < N; n++) v[n] = (v[n] + 0.2 * (h[n ? n - 1 : 0] + h[n < N - 1 ? n + 1 : N - 1] - 2 * h[n]) - 0.0045 * h[n]) * 0.986;
      for (let n = 0; n < N; n++) h[n] = Math.max(-most, Math.min(most, h[n] + v[n]));
    }
  }

  // Slide under the spout that is wanted, once nothing is falling any more
  if (!stream) {
    const dx = (aim() - cup.x) * 0.17;
    if (Math.abs(dx) > 0.05) { cup.x += dx; const lean = Math.max(-0.5, Math.min(0.5, dx * 0.03)); for (let n = 0; n < N; n++) if (!calm) v[n] += lean * (0.5 - n / N); }
    else cup.x = aim();
  }
  if (wait > 0) wait -= dt;
  const next = queue[0];
  if (next && !stream && !draining && !move && wait <= 0 && Math.abs(aim() - cup.x) < 1.5) {
    if (LIQUIDS[next.k] || next.k === "honey") {
      if (LIQUIDS[next.k] && full()) queue.shift(); else stream = { k: next.k, x: spoutX(), head: spoutY - 3, tail: spoutY - 3, speed: 260, on: true };
    } else if (next.k === "ice" && iceIn() >= MOST_ICE) queue.shift();
    else { dropPiece(next.k); next.left -= 1; wait = 0.24; if (next.left <= 0 && !next.hold) queue.shift(); }
    if (!queue.length && !stream) settle();
  }
  if (stream) {
    const s = stream, sweet = s.k === "honey";
    s.speed += (sweet ? 700 : 2200) * dt; s.head = Math.min(y, s.head + s.speed * dt);
    if (!s.on) s.tail += s.speed * dt;
    if (s.head >= y - 2 && s.on) {
      const q = queue[0];
      if (!q || q.k !== s.k) s.on = false;
      else {
        const want = q.hold ? RATE * dt : Math.min(RATE * dt * (sweet ? 0.2 : 1), q.left), got = sweet ? want : add(s.k, want);
        q.left -= want;
        if (got <= 0 || (!q.hold && q.left <= 1e-6)) { s.on = false; queue.shift(); if (full()) queue = queue.filter((x) => !LIQUIDS[x.k]); }
      }
      const off = s.x - cup.x;
      push(0.5 + off / (half * 2), s.k === "foam" || sweet ? 0.25 : 0.7 + Math.sin(t * 23) * 0.4, 2);
      if (!calm && Math.random() < (quality < 0.8 ? 0.3 : 0.6)) {
        const c = sweet ? "#e09a1c" : LIQUIDS[s.k].c;
        if (s.k !== "foam" && !sweet) drops.push({ x: off + rand(-4, 4), y: y - 3, vx: rand(-70, 70), vy: rand(-230, -80), r: rand(1.2, 3), c });
        if (clouds.length < 30) clouds.push({ x: off + rand(-5, 5), y: y + 8, vx: rand(-26, 26), vy: rand(40, 120), r: rand(0.1, 0.24) * half, life: 1, c });
      }
    }
    if (!s.on && s.tail >= y) { stream = null; if (!queue.length) settle(); }
  }

  if (draining) {
    let sip = 0.5 * dt;
    while (sip > 0 && layers.length) { const top = layers[layers.length - 1], take = Math.min(sip, top.a); top.a -= take; sip -= take; if (top.a < 0.0005) layers.pop(); }
    push(0.5, 0.25, 4);
    if (!layers.length) { draining = false; bodies = []; extras = extras.filter((k) => queue.some((q) => q.k === k)); made = ""; clouds = []; lightSpices(); }
  }
  for (const d of drops) { d.vy += 1100 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if ((d.vy > 0 && d.y > y && Math.abs(d.x) < half) || d.y > floor) d.dead = true; }
  for (const c of clouds) { c.x += c.vx * dt; c.y = Math.min(i.y1 - c.r * 0.5, c.y + c.vy * dt); c.vx *= 0.97; c.vy *= 0.96; c.r += 9 * dt; c.life -= 0.7 * dt; if (c.life <= 0) c.dead = true; }

  for (const b of bodies) {
    if (b.gone) { b.dead = true; continue; }
    b.s = i.r0 * b.part;
    const r = b.s * 0.5, wet = y + wave(i, cup.x + b.x), rest = Math.min(wet + b.s * (b.kind === "ice" ? 0.16 : 0.02), i.y1 - r * 0.8);
    if (calm) { b.y = rest; b.a = 0; continue; }
    // Nearly settled: ride the surface quietly, so the page can rest
    if (Math.abs(b.y - rest) < 4 && Math.abs(b.vy) < 50) { b.y += (rest - b.y) * 0.2; b.vy = 0; b.vx = 0; b.va = 0; b.wet = true; const wall = Math.max(0, halfAt(i, b.y) - r * 1.05); b.x = Math.max(-wall, Math.min(wall, b.x)); continue; }
    b.vy += 1500 * dt;
    if (b.y > rest) {
      if (!b.wet && b.vy > 130 && total() > 0.02) { push(0.5 + b.x / (half * 2), Math.min(2.4, b.vy * 0.004), 3); for (let n = 0; n < 5; n++) drops.push({ x: b.x + rand(-r, r), y: wet - 3, vx: rand(-80, 80), vy: rand(-250, -90), r: rand(1.2, 2.8), c: LIQUIDS[layers[layers.length - 1].k].c }); }
      b.wet = true; b.vy -= Math.min(4200, 1500 + (b.y - rest) * 90) * dt; b.vy *= 0.88; b.vx *= 0.92; b.va *= 0.9;
    } else b.wet = false;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    const wall = Math.max(0, halfAt(i, b.y) - r * 1.05); if (Math.abs(b.x) > wall) { b.x = Math.sign(b.x) * wall; b.vx *= -0.3; }
    if (b.y > i.y1 - r * 0.8) { b.y = i.y1 - r * 0.8; b.vy *= -0.2; b.va *= 0.8; b.vx *= 0.9; }
  }
  // Pieces nudge each other apart
  for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) {
    const p = bodies[a], q = bodies[b], dx = q.x - p.x || 0.1, dy = q.y - p.y, d = Math.hypot(dx, dy), near = (p.s + q.s) * 0.4;
    // Floating pieces only make room sideways, so they can come to rest
    if (d < near) { const f = ((near - d) / d) * 0.12; p.x -= dx * f; q.x += dx * f; if (!p.wet || !q.wet) { p.y -= dy * f; q.y += dy * f; } }
  }
  const alive = (o) => !o.dead; drops = drops.filter(alive); clouds = clouds.filter(alive); bodies = bodies.filter(alive);
}

// ---------- Drawing the vessel ----------
// Edge of a layer: across the drink at height y, the near side bulging down and the far side up
function edge(i, y, share, side) {
  const r = halfAt(i, y), flat = r * 0.1, out = [];
  for (let n = 0; n < N; n++) { const u = (n / (N - 1)) * 2 - 1; out.push([cup.x + u * r, y + h[n] * share + side * flat * Math.sqrt(Math.max(0, 1 - u * u))]); }
  return out;
}
function body(i, y, share) {
  ctx.beginPath(); edge(i, y, share, 1).forEach(([x, q], n) => (n ? ctx.lineTo(x, q) : ctx.moveTo(x, q)));
  ctx.lineTo(cup.x + i.r1, i.y1); ctx.ellipse(cup.x, i.y1, i.r1, i.r1 * 0.12, 0, 0, Math.PI); ctx.closePath();
}
// How light falls on a round glass of liquid, worked out once per point: shadow darkens, shine brightens
const bump = (x, at, wide) => Math.exp(-(((x - at) / wide) ** 2));
function lightMap(rgb, amount) {
  return sprite(128, (g, s) => {
    const d = g.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4; d.data[i] = rgb[0]; d.data[i + 1] = rgb[1]; d.data[i + 2] = rgb[2];
      d.data[i + 3] = 255 * Math.max(0, Math.min(1, amount((x / (s - 1)) * 2 - 1, y / (s - 1))));
    }
    g.putImageData(d, 0, 0);
  });
}
const SHADOW = lightMap([18, 7, 3], (u, v) => 0.62 * (1 - Math.sqrt(1 - Math.min(1, u * u))) ** 0.8 + 0.1 * soft((u + 0.1) / 1.1) + 0.34 * bump(Math.abs(u), 0.985, 0.05) + 0.2 * soft((v - 0.72) / 0.28) - 0.12 * bump(u, -0.45, 0.3));
const SHINE = lightMap([255, 246, 228], (u, v) => (0.34 * bump(u, -0.62, 0.1) + 0.1 * bump(u, -0.38, 0.07)) * (1 - 0.55 * v) * (0.75 + 0.25 * soft(v / 0.08)) + 0.13 * bump(u, 0.74, 0.05) + 0.1 * bump(u, -0.1, 0.5) * (1 - v) + 0.26 * bump(Math.abs(u), 0.93, 0.025) * (1 - 0.4 * v) + 0.2 * bump(v, 0.985, 0.03) * (1 - u * u));
const DROP = sprite(24, (g) => {
  const r = g.createRadialGradient(10, 9, 1, 12, 12, 10); r.addColorStop(0, "rgba(255,255,255,.85)"); r.addColorStop(0.35, "rgba(255,255,255,.16)"); r.addColorStop(0.8, "rgba(10,20,24,.34)"); r.addColorStop(1, "rgba(10,20,24,0)");
  g.fillStyle = r; g.beginPath(); g.ellipse(12, 12, 9, 10.5, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(13, 18, 3.6, 1.6, 0, 0, 7); g.fill();
});
// Fixed random spots, so bubbles, droplets and swirls stay where they are from frame to frame
let seed = 7; const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const SPOTS = Array.from({ length: 90 }, () => ({ u: chance() * 2 - 1, v: chance(), s: chance(), t: chance() }));
// Stretches a square picture over the tapered inside of the vessel
function wrap(i, img, from, to) {
  // Thin rows on whole pixels, edge to edge, so no lines show between them
  const n = Math.max(12, Math.min(44, Math.round((to - from) / 6))), row = (k) => Math.round((from + ((to - from) * k) / n) * scale) / scale, part = img.height / n;
  for (let k = 0; k < n; k++) { const y = row(k), tall = row(k + 1) - y; if (tall <= 0) continue; const r = halfAt(i, Math.min(i.y1, y + tall / 2)) + 1; ctx.drawImage(img, 0, k * part, img.width, part, cup.x - r, y, r * 2, tall); }
}
function drawLiquid(i, alpha) {
  const last1 = layers.length - 1, top = levelOf(i), all = total(), tall = i.y1 - top, r = halfAt(i, top);
  const look = (j) => (layers[j].k === "milk" && layers[j - 1]?.k === "espresso" ? LATTE : LIQUIDS[layers[j].k]), lid = look(last1), kind = layers[last1].k;
  const clear = layers.every((l) => LIQUIDS[l.k].clear);
  // Painted from the top layer down, so each one covers the one above
  if (clear) ctx.globalAlpha = 0.88 * alpha;
  let y = top; const joins = [];
  for (let j = last1; j >= 0; j--) {
    const L = look(j), deep = (layers[j].a / all) * tall, above = layers[j + 1] && look(j + 1).c, g = ctx.createLinearGradient(0, y - 3, 0, j ? y + deep + 4 : i.y1 + 4), blend = above ? Math.min(0.55, (r * 0.2) / (deep + 5)) : 0.1;
    g.addColorStop(0, above || mix(L.c, "#ffffff", 0.08)); g.addColorStop(blend * 0.5, above ? mix(above, L.c, 0.4) : L.c); g.addColorStop(blend, L.c); g.addColorStop(1, j ? L.c : L.deep);
    body(i, y, j === last1 ? 1 : 0.4 / (layers.length - j)); ctx.fillStyle = g; ctx.fill();
    if (layers[j].k === "foam") { ctx.fillStyle = foamFill; ctx.fill(); }
    if (above && layers[j + 1].k !== "foam") joins.push([y, above, L.c]);
    y += deep;
  }
  ctx.save(); body(i, top, 1); ctx.clip();
  // Where two layers meet they swirl into each other a little
  for (const [at, upper, lower] of joins) SPOTS.slice(0, 16).forEach((p, n) => { const w = r * (0.24 + p.s * 0.3), q = w * 0.3; ctx.globalAlpha = 0.42 * alpha; ctx.drawImage(cloudSprite(n % 2 ? upper : lower), cup.x + p.u * r * 0.95 - w, at + (n % 2 ? 1 : -1) * p.v * r * 0.13 - q, w * 2, q * 2); });
  for (const c of clouds) { ctx.globalAlpha = Math.max(0, c.life) * 0.7 * alpha; ctx.drawImage(cloudSprite(c.c), cup.x + c.x - c.r, c.y - c.r, c.r * 2, c.r * 2); }
  ctx.globalAlpha = alpha;
  // Light passes through clear drinks and gathers in the middle
  if (clear) { ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.34 * alpha; ctx.drawImage(cloudSprite(mix(lid.c, "#ffffff", 0.25)), cup.x - r * 0.75, top + tall * 0.1, r * 1.5, tall * 1.05); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = alpha; }
  // Golden crema just under the surface of a fresh espresso
  if (kind === "espresso") { const c = Math.min(tall * 0.3, r * 0.16), g = ctx.createLinearGradient(0, top, 0, top + c + r * 0.1); g.addColorStop(0, "#c98d4c"); g.addColorStop(0.55, "#a5662f"); g.addColorStop(1, "rgba(90,45,24,0)"); ctx.fillStyle = g; ctx.fillRect(cup.x - r, top - r * 0.2, r * 2, c + r * 0.4); }
  if (kind === "soda" || amount("soda") > all * 0.5) SPOTS.forEach((p, n) => {
    const wall = n % 3 === 0, v = wall ? p.v : (p.v + 1 - ((last / (5200 + p.s * 5200)) % 1)) % 1, yy = top + r * 0.1 + v * (tall - r * 0.1), x = cup.x + (wall ? Math.sign(p.u) * (0.86 + p.t * 0.1) : p.u * 0.9) * halfAt(i, yy), q = (0.5 + p.s * 1.1) * Math.max(1, r / 60);
    ctx.globalAlpha = (0.35 + p.t * 0.4) * alpha; ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x, yy, q, 0, 7); ctx.stroke();
  });
  ctx.globalAlpha = (clear ? 0.8 : 1) * alpha; wrap(i, SHADOW, top - r * 0.1, i.y1 + i.r1 * 0.12);
  ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = alpha; wrap(i, SHINE, top - r * 0.1, i.y1 + i.r1 * 0.12);
  ctx.restore();

  // The surface, seen slightly from above
  const near = edge(i, top, 1, 1), far = edge(i, top, 0.5, -1), face = LIQUIDS[kind].face || lid.c, flat = r * 0.1;
  const disc = () => { ctx.beginPath(); near.concat([...far].reverse()).forEach(([x, q], n) => (n ? ctx.lineTo(x, q) : ctx.moveTo(x, q))); ctx.closePath(); };
  const line = (pts) => { ctx.beginPath(); pts.forEach(([x, q], n) => (n ? ctx.lineTo(x, q) : ctx.moveTo(x, q))); ctx.stroke(); };
  ctx.save(); disc(); const g = ctx.createLinearGradient(cup.x - r, 0, cup.x + r, 0);
  g.addColorStop(0, mix(face, "#1a0a04", 0.34)); g.addColorStop(0.1, mix(face, "#1a0a04", 0.08)); g.addColorStop(0.36, mix(face, "#ffffff", 0.24)); g.addColorStop(0.75, face); g.addColorStop(1, mix(face, "#1a0a04", 0.36));
  if (clear) ctx.globalAlpha = 0.9 * alpha; ctx.fillStyle = g; ctx.fill(); ctx.clip();
  if (kind === "foam") { ctx.globalAlpha = 0.9 * alpha; ctx.fillStyle = foamFill; ctx.fillRect(cup.x - r, top - flat * 2, r * 2, flat * 4); }
  else if (!clear) { ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.65 * alpha; ctx.fillStyle = foamFill; ctx.fillRect(cup.x - r, top - flat * 2, r * 2, flat * 4); ctx.globalCompositeOperation = "source-over"; }
  // The far side sits in the shade of the rim; a window shines on the left
  const sh = ctx.createLinearGradient(0, top - flat, 0, top + flat); sh.addColorStop(0, "rgba(20,8,3,.34)"); sh.addColorStop(0.5, "rgba(20,8,3,0)"); ctx.globalAlpha = alpha; ctx.fillStyle = sh; ctx.fillRect(cup.x - r, top - flat * 2, r * 2, flat * 4);
  ctx.globalAlpha = (kind === "foam" ? 0.25 : 0.62) * alpha; ctx.drawImage(cloudSprite("#ffffff"), cup.x - r * 0.78, top - flat * 0.72, r * 0.8, flat * 0.95);
  ctx.restore();
  // Tiny bubbles gather at the edge, and the drink climbs the glass a hair's breadth
  if (kind !== "foam") SPOTS.slice(20, 58).forEach((p) => { const a = p.u * Math.PI, d = 0.955 - p.s * 0.05, q = (0.5 + p.t * 1.2) * Math.max(0.9, r / 70); ctx.globalAlpha = (0.3 + p.v * 0.35) * alpha; ctx.fillStyle = mix(face, "#ffffff", 0.55); ctx.beginPath(); ctx.arc(cup.x + Math.cos(a) * r * d, top + Math.sin(a) * flat * d, q, 0, 7); ctx.fill(); });
  ctx.lineWidth = Math.max(1, r / 70); ctx.globalAlpha = 0.6 * alpha; ctx.strokeStyle = mix(face, "#ffffff", 0.6); line(near);
  ctx.globalAlpha = 0.45 * alpha; ctx.strokeStyle = mix(face, "#1a0a04", 0.5); line(far); ctx.globalAlpha = alpha;
}
function drawStream(i, top, alpha) {
  const q = stream, L = q.k === "honey" ? { c: "#e8a322", clear: true } : LIQUIDS[q.k], y = top + 2, from = Math.min(q.tail, y), to = Math.min(q.head, y), t = last / 1000;
  const w = (q.k === "foam" ? 1.5 : q.k === "honey" ? 0.55 : 1) * Math.max(7, Math.min(15, W * 0.0085)); if (to <= from) return;
  // It leaves the spout wide and thins as it falls
  const half = (n) => (w / 2) * (1 - 0.34 * Math.sqrt(n / 10)), at = (n) => from + ((to - from) * n) / 10;
  ctx.beginPath(); ctx.moveTo(q.x - half(0), from);
  for (let n = 1; n <= 10; n++) ctx.lineTo(q.x - half(n) + Math.sin(t * 21 + n * 0.9) * 0.6, at(n));
  for (let n = 10; n >= 0; n--) ctx.lineTo(q.x + half(n) + Math.sin(t * 18 + n * 1.3) * 0.6, at(n));
  ctx.closePath(); ctx.globalAlpha = (L.clear ? 0.86 : 1) * alpha; ctx.fillStyle = L.c; ctx.fill(); ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(q.x - w / 2, 0, q.x + w / 2, 0);
  for (const [a, c] of [[0, "rgba(20,8,2,.55)"], [0.18, "rgba(20,8,2,.12)"], [0.3, "rgba(255,250,238,.8)"], [0.4, "rgba(255,250,238,.1)"], [0.72, "rgba(20,8,2,.12)"], [0.86, "rgba(255,250,238,.28)"], [1, "rgba(20,8,2,.6)"]]) g.addColorStop(a, c);
  ctx.fillStyle = g; ctx.fill();
  if (q.head >= y - 2) { ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1.2; for (const k of [1.1, 1.9]) { const p = (t * 2.4 + k) % 1; ctx.globalAlpha = (1 - p) * 0.6 * alpha; ctx.beginPath(); ctx.ellipse(q.x, y, w * (0.6 + p * 1.7), w * (0.6 + p * 1.7) * 0.16, 0, 0, 7); ctx.stroke(); } ctx.globalAlpha = alpha; }
}
function drawPieces(i, top, alpha) {
  const wet = layers.length && total() > 0.003, clear = wet && layers.every((l) => LIQUIDS[l.k].clear);
  const put = (b) => { const img = b.img ||= PIECES[b.kind][Math.floor(Math.random() * PIECES[b.kind].length)]; if (!img.complete || !img.naturalWidth) return; ctx.save(); ctx.translate(cup.x + b.x, b.y); ctx.rotate(b.a); ctx.drawImage(img, -b.s * 0.56, -b.s * 0.56, b.s * 1.12, b.s * 1.12); ctx.restore(); };
  for (const b of bodies) {
    if (!wet || b.y + b.s < top) { put(b); continue; }
    // Above the waterline it is bright; below, the drink hides most of it
    ctx.save(); ctx.beginPath(); edge(i, top, 1, 1).forEach(([x, q], n) => (n ? ctx.lineTo(x, q) : ctx.moveTo(x, q))); ctx.lineTo(cup.x + W, top); ctx.lineTo(cup.x + W, -10); ctx.lineTo(cup.x - W, -10); ctx.lineTo(cup.x - W, top); ctx.closePath(); ctx.clip(); put(b); ctx.restore();
    ctx.save(); body(i, top, 1); ctx.clip(); ctx.globalAlpha = (clear ? 0.62 : 0.2) * alpha; put(b); ctx.restore();
  }
}
function drawCup(alpha) {
  const s = VESSELS[serve.vessel], i = inside(), top = levelOf(i), wet = layers.length && total() > 0.003, low = wet && LIQUIDS[layers[0].k];
  ctx.save(); ctx.globalAlpha = alpha;
  // Shadow on the tray, tinted by light that came through the drink
  const sh = ctx.createRadialGradient(cup.x, floor, 0, cup.x, floor, i.r1 * 1.9); sh.addColorStop(0, "rgba(0,0,0,.66)"); sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save(); ctx.translate(0, floor); ctx.scale(1, 0.13); ctx.translate(0, -floor); ctx.fillStyle = sh; ctx.fillRect(cup.x - i.r1 * 2, floor - i.r1 * 2, i.r1 * 4, i.r1 * 4); ctx.restore();
  if (wet) { ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.3 * alpha; ctx.drawImage(cloudSprite(mix(low.c, low.deep, 0.4)), cup.x - i.r1 * 0.9, floor - i.r1 * 0.1, i.r1 * 2.5, i.r1 * 0.34); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = alpha; }
  ctx.beginPath(); ctx.moveTo(cup.x - i.r0, i.y0); ctx.lineTo(cup.x + i.r0, i.y0); ctx.lineTo(cup.x + i.r1, i.y1); ctx.ellipse(cup.x, i.y1, i.r1, i.r1 * 0.12, 0, 0, Math.PI); ctx.closePath(); ctx.fillStyle = "rgba(6,18,22,.3)"; ctx.fill();
  if (wet) {
    // The thick glass base picks up the colour above it
    const foot = floor - i.S * 0.02; if (foot - i.y1 > 4) { const g = ctx.createLinearGradient(0, i.y1, 0, foot); g.addColorStop(0, low.deep + "b0"); g.addColorStop(1, low.c + "18"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cup.x - i.r1, i.y1); ctx.lineTo(cup.x + i.r1, i.y1); ctx.lineTo(cup.x + i.r1 * 0.95, foot); ctx.ellipse(cup.x, foot, i.r1 * 0.95, i.r1 * 0.1, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); }
    drawLiquid(i, alpha);
  }
  if (stream) drawStream(i, top, alpha);
  drawPieces(i, top, alpha);
  // Cold drinks mist the outside of the glass
  const ice = wet ? bodies.filter((b) => b.kind === "ice").length : 0;
  if (ice) SPOTS.forEach((p) => { const yy = top + (i.y1 - top) * p.v, q = (1.1 + p.s ** 3 * 3.4) * Math.max(0.75, Math.min(1.25, i.r0 / 75)); ctx.globalAlpha = Math.min(1, ice / 3) * (0.35 + p.t * 0.45) * alpha; ctx.drawImage(DROP, cup.x + p.u * halfAt(i, yy) * 0.94 - q, yy - q, q * 2, q * 2.5); });
  ctx.globalAlpha = alpha;
  // The photo of the glass goes on as light, so its black disappears and only the shine stays
  if (s.img.complete && s.img.naturalWidth) { ctx.globalCompositeOperation = "screen"; ctx.drawImage(s.img, i.x, i.y, i.S, i.S); ctx.globalCompositeOperation = "source-over"; }
  for (const d of drops) { ctx.fillStyle = d.c; ctx.beginPath(); ctx.arc(cup.x + d.x, d.y, d.r, 0, 7); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.65)"; ctx.beginPath(); ctx.arc(cup.x + d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.32, 0, 7); ctx.fill(); }
  ctx.restore();
}
function draw() {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  scene();
  // The glass is set down as the walk ends, and leaves as you step back
  const id = view === "wide" ? move?.from : view; if (!id) return;
  const leave = move ? soft(1 - move.p / 0.3) : 1, arrive = move ? soft((move.p - 0.72) / 0.28) : 1;
  const alpha = !move ? 1 : move.to === "wide" ? leave : move.from === "wide" ? arrive : Math.max(leave, arrive);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha; drawCup(alpha); ctx.globalAlpha = 1;
}

// ---------- The clock ----------
let slow = 0, quiet = 0;
function frame(now) {
  if (!running) return;
  const real = Math.max(0, now - last), gap = Math.min(100, real); last = now;
  if (pending && !move && view !== pending.at) goTo(pending.at);
  if (move && (move.p += Math.min(real, 120) / 1300) >= 1) move = null;   // follows real time, so it never drags
  fadeLamps(Math.min(real, 60));
  slow = gap > 40 && real < 500 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && quality > 0.7) { quality -= 0.2; slow = 0; rescale(); }
  lag = Math.min(lag + gap / 1000, 0.05);
  while (lag >= 1 / 60) { step(1 / 60, now / 1000); lag -= 1 / 60; }
  draw();
  const busy = move || switching() || pending || stream || queue.length || draining || drops.length || clouds.length || (view !== "wide" && (Math.abs(aim() - cup.x) > 0.5 || Math.abs(goal.h - cup.h) > 0.5 || Math.abs(goal.floor - floor) > 0.5 || h.some((y) => Math.abs(y) > 0.35) || bodies.some((b) => Math.abs(b.vy) > 12)));
  quiet = busy ? 0 : quiet + gap;
  if (!visible && move) { move = null; draw(); }   // never leave a walk half finished
  if (!visible || quiet > 700) { running = false; return; }
  requestAnimationFrame(frame);
}
function wake() { quiet = 0; if (running || !visible || !W) return; running = true; last = performance.now(); lag = 0; requestAnimationFrame(frame); }
// Several changes can arrive together: only the newest one counts
new IntersectionObserver((all) => { visible = all[all.length - 1].isIntersecting; if (visible) wake(); }).observe(canvas);
// The order bar on phones stays out of the way of the machine's controls
new IntersectionObserver((all) => document.body.classList.toggle("pouring", all[all.length - 1].intersectionRatio > 0.3), { threshold: [0, 0.3, 0.6] }).observe(canvas);

// ---------- Hands ----------
canvas.addEventListener("click", (e) => { const r = canvas.getBoundingClientRect(), m = machineAt(e.clientX - r.left, e.clientY - r.top); if (m) goTo(m); });
let px = 0;
canvas.addEventListener("pointermove", (e) => {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  canvas.style.cursor = machineAt(x, y) ? "pointer" : "";
  // A pointer across the drink stirs it
  if (view !== "wide" && layers.length) { const i = inside(), half = halfAt(i, levelOf(i)); if (Math.abs(x - cup.x) < half && Math.abs(y - levelOf(i)) < cup.h * 0.25) { push((x - cup.x) / (half * 2) + 0.5, Math.min(1.2, Math.abs(x - px) * 0.05), 2); wake(); } }
  px = x;
});
function holdable(b, k) {
  let pressed = false;
  b.addEventListener("pointerdown", (e) => { if (e.button) return; pressed = true; press(k); try { b.setPointerCapture(e.pointerId); } catch {} });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => b.addEventListener(n, () => letGo(k)));
  b.addEventListener("click", () => { if (!pressed) { press(k); letGo(k); } pressed = false; });
  b.addEventListener("lostpointercapture", () => setTimeout(() => { pressed = false; }, 50));   // keyboard: one press, one measure
  b.addEventListener("contextmenu", (e) => e.preventDefault());
}
function knob(k, name, look, colour) {
  const b = document.createElement("button");
  b.type = "button"; b.className = look; b.dataset.k = k; b.style.setProperty("--c", colour); const label = document.createElement("span"); label.textContent = name; b.append(document.createElement("i"), label); return b;
}
const SPICE = { ginger: "#e3b75c", cardamom: "#8faa55", lemon: "#f6c92a", honey: "#e09a1c" };
for (const id in NEAR) {
  const m = NEAR[id];
  m.panel = document.createElement("div"); m.panel.className = "knobs"; m.panel.setAttribute("role", "group"); m.panel.setAttribute("aria-label", m.short + " buttons: click for a splash, hold to pour");
  m.knobs = m.taps.map((k) => { const b = knob(k, k === "ice" ? "Ice" : LIQUIDS[k].name, "knob", k === "ice" ? "#e8f6ff" : LIQUIDS[k].c); holdable(b, k); return b; });
  m.spices = m.extras ? Object.entries(SERVE.extras).map(([k, name]) => { const b = knob(k, name, "knob spice", SPICE[k] || "#ccc"); b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => spice(k)); return b; }) : [];
  m.panel.append(...m.knobs, ...m.spices); stage.append(m.panel);
  m.jump = document.createElement("button"); m.jump.type = "button"; m.jump.textContent = m.short;
  m.jump.addEventListener("click", (e) => goTo(id, !e.detail)); $("go-others").append(m.jump);
  $("go-" + id).addEventListener("click", (e) => goTo(id, !e.detail));
}
window.stepBack = () => goTo("wide");
$("go-back").addEventListener("click", (e) => goTo("wide", !e.detail));
stage.addEventListener("keydown", (e) => { if (e.key === "Escape") goTo("wide", true); });

addEventListener("resize", () => { const r = canvas.getBoundingClientRect(); if (!r.width) return;   // hidden while the order page is open
  if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) resize(); });
resize();
})();
