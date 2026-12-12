// Enhanced Launcher website: one continuous Minecraft world behind everything below the hero.
// Scrolling down digs through it: the sky (memory), the grass surface and a stone cave
// (features), an amethyst geode in the deepslate (ad free), an ancient city deep down
// (comparison) and bedrock where the page ends (footer).
//
// The terrain is built once into a low-resolution canvas (1 art pixel = 4 CSS pixels, 16×16
// art pixels per block, like Minecraft textures) that scrolls with the page. Small transparent
// canvases on top of it hold the parts that move: stars and clouds, torch light, crystal
// sparkles, soul lanterns. They only animate while on screen, and stay still for visitors who
// prefer reduced motion.
(() => {
  "use strict";
  const PX = 4, B = 16;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  // Colours are packed for a Uint32 view of ImageData (little-endian: A B G R).
  const C = (h) => { const n = parseInt(h.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0; };
  const P = (list) => list.map(C);
  const shade = (c, f) => {
    const r = Math.min(255, (c & 255) * f), g = Math.min(255, ((c >> 8) & 255) * f), b = Math.min(255, ((c >> 16) & 255) * f);
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  };

  // ---------- Palettes ----------
  const SKY = ["#141a3d", "#1c2552", "#283468", "#3a4683", "#57589a", "#8a63a0", "#c2708c", "#e98f6e"];
  const PAL = {
    grass: P(["#5d9c3a", "#6aab44", "#4f8a30", "#77b84f", "#5a9536"]),
    dirt: P(["#866043", "#79553a", "#966c4a", "#6c4c33", "#8b6646"]),
    stone: P(["#7f7f7f", "#747474", "#8a8a8a", "#6f6f6f", "#868686", "#7a7a7a"]),
    cobble: P(["#7a7a7a", "#8d8d8d", "#6a6a6a", "#959595", "#737373"]),
    andesite: P(["#8a8a8c", "#7d7d80", "#949497", "#88898c", "#717174"]),
    granite: P(["#9a6b58", "#8a5d4b", "#a87765", "#7f5546", "#b0826f"]),
    diorite: P(["#bdbdbd", "#d0d0d0", "#a9a9a9", "#e0e0e0", "#c6c6c6"]),
    tuff: P(["#6c6d66", "#5f605a", "#777870", "#656660", "#71726b"]),
    deepslate: P(["#4a4a50", "#424248", "#505057", "#3c3c42", "#46464c"]),
    basalt: P(["#4a4a4f", "#45454a", "#505055", "#3f3f44"]),
    calcite: P(["#e2e2dc", "#d6d6cf", "#ebebe6", "#cbcbc4"]),
    amethyst: P(["#8a5ac4", "#7a4cb3", "#9b6dd6", "#6b3fa3", "#b48ce8"]),
    bedrock: P(["#474747", "#262626", "#5e5e5e", "#181818", "#373737", "#505050"]),
  };
  const ORES = {
    coal: P(["#1f1f1f", "#3a3a3a"]), iron: P(["#c99d7f", "#e8cbb5"]), copper: P(["#d8704b", "#6cc4a2"]),
    gold: P(["#f2c934", "#fff2a0"]), redstone: P(["#b31616", "#ff4d4d"]), lapis: P(["#2448b8", "#5f86ff"]),
    diamond: P(["#4fd6cb", "#c4fff9"]),
  };

  // ---------- Block textures: each writes a 16×16 block into the pixel buffer ----------
  function makePainter(buf, W, H) {
    const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c; };
    const noise = (x0, y0, pal, r) => { for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) put(x0 + x, y0 + y, pick(r, pal)); };
    const T = {
      dirt: (x0, y0, r) => {
        noise(x0, y0, PAL.dirt, r);
        for (let i = 0; i < 6; i++) put(x0 + Math.floor(r() * B), y0 + Math.floor(r() * B), C("#5a3f2a"));
      },
      grass: (x0, y0, r) => {
        T.dirt(x0, y0, r);
        for (let x = 0; x < B; x++) {
          const d = 3 + (r() < 0.45 ? 1 : 0) + (r() < 0.2 ? 1 : 0);
          for (let y = 0; y < d; y++) put(x0 + x, y0 + y, pick(r, PAL.grass));
        }
      },
      stone: (x0, y0, r) => {
        noise(x0, y0, PAL.stone, r);
        // A few short darker smudges, as in stone.
        for (let i = 0; i < 4; i++) {
          const x = Math.floor(r() * 13), y = Math.floor(r() * B), l = 2 + Math.floor(r() * 3);
          for (let k = 0; k < l; k++) put(x0 + x + k, y0 + y, C("#6a6a6a"));
        }
      },
      cobble: (x0, y0, r) => {
        // Irregular chunks: every pixel joins its nearest seed, chunk edges are dark mortar.
        const seeds = Array.from({ length: 7 }, () => [r() * B, r() * B, pick(r, PAL.cobble)]);
        const own = new Int8Array(B * B);
        for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
          let best = 0, bd = 1e9;
          seeds.forEach(([sx, sy], i) => { const d = Math.abs(sx - x) + Math.abs(sy - y); if (d < bd) { bd = d; best = i; } });
          own[y * B + x] = best;
        }
        for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
          const i = own[y * B + x];
          const edge = (x < B - 1 && own[y * B + x + 1] !== i) || (y < B - 1 && own[(y + 1) * B + x] !== i);
          put(x0 + x, y0 + y, edge ? C("#4d4d4d") : shade(seeds[i][2], 0.92 + r() * 0.16));
        }
      },
      andesite: (x0, y0, r) => noise(x0, y0, PAL.andesite, r),
      granite: (x0, y0, r) => noise(x0, y0, PAL.granite, r),
      diorite: (x0, y0, r) => noise(x0, y0, PAL.diorite, r),
      tuff: (x0, y0, r) => noise(x0, y0, PAL.tuff, r),
      deepslate: (x0, y0, r) => {
        // Horizontal grain: tones in short runs along each row.
        for (let y = 0; y < B; y++) {
          let tone = pick(r, PAL.deepslate);
          for (let x = 0; x < B; x++) { if (r() < 0.3) tone = pick(r, PAL.deepslate); put(x0 + x, y0 + y, tone); }
        }
      },
      basalt: (x0, y0, r) => noise(x0, y0, PAL.basalt, r),
      calcite: (x0, y0, r) => noise(x0, y0, PAL.calcite, r),
      amethyst: (x0, y0, r) => {
        // Faceted: diagonal bands of light and dark purple.
        for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
          const band = Math.floor((x + y + (r() < 0.2 ? 1 : 0)) / 4) % 4;
          put(x0 + x, y0 + y, PAL.amethyst[[0, 2, 1, 3][band] + (r() < 0.1 ? 1 : 0)] || PAL.amethyst[4]);
        }
      },
      bedrock: (x0, y0, r) => {
        // Rough, high-contrast blotches.
        for (let y = 0; y < B; y += 2) for (let x = 0; x < B; x += 2) {
          const c = pick(r, PAL.bedrock);
          put(x0 + x, y0 + y, c); put(x0 + x + 1, y0 + y, r() < 0.7 ? c : pick(r, PAL.bedrock));
          put(x0 + x, y0 + y + 1, r() < 0.7 ? c : pick(r, PAL.bedrock)); put(x0 + x + 1, y0 + y + 1, c);
        }
      },
    };
    const ore = (base, kind) => (x0, y0, r) => {
      T[base](x0, y0, r);
      const [dark, lite] = ORES[kind];
      const n = 3 + Math.floor(r() * 3);
      const spots = [];
      for (let i = 0; i < n; i++) {
        const x = 1 + Math.floor(r() * 12), y = 1 + Math.floor(r() * 12);
        put(x0 + x, y0 + y, dark); put(x0 + x + 1, y0 + y, dark); put(x0 + x, y0 + y + 1, dark);
        put(x0 + x + 1, y0 + y + 1, lite);
        if (r() < 0.5) put(x0 + x + 2, y0 + y + 1, dark);
        spots.push([x0 + x + 1, y0 + y + 1]);
      }
      return spots;
    };
    return { put, T, ore };
  }

  // ---------- Build the world ----------
  const world = document.getElementById("world");
  const main = document.getElementById("main");
  if (!world || !main) return;
  const overlays = [];

  function measure() {
    const top = main.getBoundingClientRect().top + scrollY;
    const box = (el) => {
      const b = el.getBoundingClientRect();
      return { x0: b.left / PX, x1: b.right / PX, y0: (b.top + scrollY - top) / PX, y1: (b.bottom + scrollY - top) / PX };
    };
    const q = (s) => document.querySelector(s);
    return {
      W: Math.ceil(main.clientWidth / PX), H: Math.ceil(main.scrollHeight / PX),
      sky: box(q("#ram")), feat: box(q("#features")), geode: box(q("#geode")), cmp: box(q("#compare")), foot: box(q("footer.bedrock")),
      featBody: { ...box(q("#features .inner")), y0: box(q("#feat-h")).y0, y1: box(q("#caption")).y1, x0: box(q("#ach")).x0, x1: box(q("#ach")).x1 },
      sign: box(q("#geode .sign")),
      table: box(q("#compare .cmp")),
    };
  }

  function build() {
    const L = measure();
    const { W, H } = L;
    world.style.height = H * PX + "px";
    world.textContent = "";
    for (const o of overlays) o.io.disconnect();
    overlays.length = 0;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    cv.style.top = "0"; cv.style.width = W * PX + "px"; cv.style.height = H * PX + "px";
    world.appendChild(cv);
    const g = cv.getContext("2d");
    const img = g.createImageData(W, H);
    const buf = new Uint32Array(img.data.buffer);
    const { put, T, ore } = makePainter(buf, W, H);
    const r = rng(1234);

    // --- Sky: solid bands with ragged, scattered seams (down to the grass line).
    const yS = Math.round(L.feat.y0);
    {
      const sr = rng(3), band = yS / SKY.length, spread = Math.min(7, band / 4);
      const rgb = P(SKY);
      const waves = SKY.map(() => [sr() * 6.28, sr() * 6.28, 9 + sr() * 10, 4 + sr() * 5]);
      const off = waves.map((wv) => Array.from({ length: W }, (_, x) => Math.sin(x / wv[2] + wv[0]) * 2.2 + Math.sin(x / wv[3] + wv[1]) * 1.2 + (sr() - 0.5) * 1.5));
      const reach = Array.from({ length: W }, () => 0.45 + sr() * 0.9);
      for (let y = 0; y < yS; y++) for (let x = 0; x < W; x++) {
        const j = Math.min(SKY.length - 1, Math.max(1, Math.round(y / band)));
        const pos = y + off[j][x] + (sr() + sr() - 1) * spread * reach[x];
        buf[y * W + x] = rgb[Math.min(SKY.length - 1, Math.max(0, Math.floor(pos / band)))];
      }
      // Setting sun, low on the right, partly behind the hills.
      const sx = Math.floor(W * 0.88), sy = yS - 10;
      for (let y = sy - 13; y <= sy + 13; y++) for (let x = sx - 13; x <= sx + 13; x++) {
        if (y < yS && y >= 0) { const i = y * W + x; if (x >= 0 && x < W) buf[i] = shade(buf[i], 1.12); }
      }
      for (let y = sy - 9; y <= sy + 9; y++) for (let x = sx - 9; x <= sx + 9; x++) if (y < yS) put(x, y, C("#ffcf6e"));
    }

    // --- Block grid, with rows lined up so the grass top sits exactly on the sky's edge.
    const rowTop0 = (yS % B) - B;
    const cols = Math.ceil(W / B), rows = Math.ceil((H - rowTop0) / B);
    const kind = new Array(cols * rows).fill(null);   // block type, null = air
    const wall = new Array(cols * rows).fill(null);   // what the back wall is made of, for air
    const at = (bx, by) => (bx < 0 || bx >= cols || by < 0 || by >= rows ? "x" : kind[by * cols + bx]);

    const hill = Array.from({ length: cols }, (_, bx) => (Math.sin(bx * 0.55 + 1.3) + Math.sin(bx * 0.23 + 4) > 1.15 ? 1 : 0));
    const dirtDepth = Array.from({ length: cols }, () => 2 + (r() < 0.5 ? 1 : 0));
    const coarse = Array.from({ length: (Math.ceil(cols / 3) + 2) * (Math.ceil(rows / 3) + 2) }, () => r());
    const cw = Math.ceil(cols / 3) + 2;
    const yDeep = L.geode.y0 - B * 1.5;                // stone turns to deepslate around here
    const yRock = L.foot.y0;                           // bedrock begins in the footer

    // Caves, as rectangles with ragged block edges.
    const fb = L.featBody;
    const caveF = { x0: fb.x0 - B * 1.5, x1: fb.x1 + B * 1.5, y0: Math.max(yS + B * 4.5, fb.y0 - B * 0.9), y1: fb.y1 + B * 1.2 };
    if (W < 140) { caveF.x0 = -B; caveF.x1 = W + B; }
    const caveC = { x0: W < 140 ? -B : B * 1.2, x1: W < 140 ? W + B : W - B * 1.2, y0: L.cmp.y0 + B * 1.1, y1: L.cmp.y1 - B * 1.6 };
    const jag = (bx, by, salt) => { const v = Math.sin(bx * 12.9898 + by * 78.233 + salt) * 43758.5453; return v - Math.floor(v); };
    const inRect = (c, x, y, bx, by) =>
      x > c.x0 + (jag(0, by, 1) < 0.4 ? B : 0) && x < c.x1 - (jag(0, by, 2) < 0.4 ? B : 0) &&
      y > c.y0 + (jag(bx, 0, 3) < 0.35 ? B : 0) && y < c.y1 - (jag(bx, 0, 4) < 0.35 ? B : 0);
    // Geode: an ellipse in whole blocks, shells from the outside in: basalt, calcite, amethyst.
    const gc = { x: W / 2, y: (L.geode.y0 + L.geode.y1) / 2 };
    // Sized so the hollow holds the sign with room to spare, with three block-thick shells.
    const gry = Math.min((L.geode.y1 - L.geode.y0) / 2 - B * 0.5, (L.sign.y1 - L.sign.y0) / 2 + 28 + B * 4.5);
    const grx = Math.max((L.sign.x1 - L.sign.x0) / 2 + B * 5, gry * 1.25);
    const layer = (cx, cy) => {
      for (let k = 0; k < 4; k++) {
        const rx = grx - k * B, ry = gry - k * B;
        if (rx <= 0 || ry <= 0 || Math.hypot((cx - gc.x) / rx, (cy - gc.y) / ry) >= 1) return k;
      }
      return 4;
    };

    for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
      const y = rowTop0 + by * B, x = bx * B, cx = x + B / 2, cy = y + B / 2;
      const surf = yS - hill[bx] * B;
      if (y + B <= surf) continue; // sky
      const depth = Math.round((y - surf) / B);
      let k;
      if (depth === 0) k = "grass";
      else if (depth <= dirtDepth[bx]) k = "dirt";
      else {
        const deep = cy > yDeep + (jag(bx, by, 9) - 0.5) * B * 2.5;
        const n = coarse[Math.floor(by / 3) * cw + Math.floor(bx / 3)];
        const n2 = coarse[(Math.floor(by / 3) + 1) * cw + Math.floor(bx / 3) + 1];
        if (deep) k = n > 0.82 && n2 > 0.5 ? "tuff" : "deepslate";
        else if (n > 0.86) k = "granite";
        else if (n > 0.78 && n2 > 0.4) k = "andesite";
        else if (n < 0.04) k = "diorite";
        else if (n2 > 0.88) k = "cobble";
        else k = "stone";
        // Ores: shallow ones near the top, rarer ones deeper.
        if ((k === "stone" || k === "deepslate") && r() < 0.075) {
          const d = Math.min(1, (cy - yS) / Math.max(1, L.cmp.y1 - yS));
          const options = d < 0.25 ? ["coal", "coal", "iron", "copper"] : d < 0.55 ? ["iron", "coal", "gold", "redstone", "lapis"] : ["redstone", "gold", "lapis", "diamond", "iron"];
          k = k + ":" + pick(r, options);
        }
      }
      if (cy > yRock) {
        const row = (cy - yRock) / B;
        if (row > 1.6 || r() < 0.3 + row * 0.4) k = "bedrock";
      }
      // Carve caves, remembering the rock behind them for the back wall.
      const base = k.split(":")[0];
      if (inRect(caveF, cx, cy, bx, by) && base !== "grass" && base !== "dirt") { wall[by * cols + bx] = base === "bedrock" ? "stone" : base; continue; }
      if (inRect(caveC, cx, cy, bx, by) && base !== "bedrock") { wall[by * cols + bx] = "deepslate"; continue; }
      const lv = layer(cx, cy);
      if (lv === 1) k = "basalt";
      else if (lv === 2) k = "calcite";
      else if (lv === 3) k = "amethyst";
      else if (lv === 4) { wall[by * cols + bx] = "amethyst"; continue; }
      kind[by * cols + bx] = k;
    }

    // Paint solid blocks, and darkened back walls behind the air in caves.
    const oreSpots = [];
    const tex = (k, x, y, br) => {
      const [base, o] = k.split(":");
      if (o) { const s = ore(base, o)(x, y, br); if (s) oreSpots.push(...s.map(([px, py]) => [px, py, o])); }
      else T[base](x, y, br);
    };
    for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
      const k = kind[by * cols + bx], wk = wall[by * cols + bx];
      const x = bx * B, y = rowTop0 + by * B, br = rng(bx * 7919 + by * 104729 + 17);
      if (k) { tex(k, x, y, br); continue; }
      if (!wk) continue;
      T[wk](x, y, br);
      const dim = wk === "amethyst" ? 0.22 : wk === "deepslate" ? 0.1 : 0.3;
      for (let py = y; py < y + B; py++) for (let px = x; px < x + B; px++) {
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        // Shadow along any side that touches solid rock.
        let f = dim;
        const sides = [[px - x, at(bx - 1, by)], [x + B - 1 - px, at(bx + 1, by)], [py - y, at(bx, by - 1)], [y + B - 1 - py, at(bx, by + 1)]];
        for (const [d, nb] of sides) if (nb && nb !== "x" && d < 4) f *= [0.5, 0.62, 0.75, 0.88][d];
        buf[py * W + px] = shade(buf[py * W + px], f);
      }
    }
    // Solid blocks next to air get a darker inner edge, so rock reads as a wall face.
    for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
      if (!kind[by * cols + bx]) continue;
      const x = bx * B, y = rowTop0 + by * B;
      const airUp = at(bx, by - 1) === null && wall[(by - 1) * cols + bx];
      if (airUp) for (let px = x; px < x + B; px++) { put(px, y, shade(buf[Math.max(0, y) * W + Math.min(W - 1, px)] || 0, 1.18)); }
    }
    g.putImageData(img, 0, 0);

    // --- Amethyst clusters growing from the inner shell into the hollow.
    const crystals = [];
    const crystal = (x, y, dir, size) => {
      // dir: 0 up, 1 down, 2 left, 3 right. Drawn as a pointed column with a light core.
      const len = 3 + size * 2;
      for (let i = 0; i < len; i++) {
        const wdt = Math.max(1, Math.round((size + 1) * (1 - i / len)) );
        for (let j = -wdt; j <= wdt; j++) {
          const c = j === 0 ? "#e7cfff" : Math.abs(j) === wdt ? "#6b3fa3" : "#a77be0";
          let px = x, py = y;
          if (dir === 0) { px = x + j; py = y - i; } else if (dir === 1) { px = x + j; py = y + i; } else if (dir === 2) { px = x - i; py = y + j; } else { px = x + i; py = y + j; }
          g.fillStyle = c; g.fillRect(px, py, 1, 1);
          if (j === 0 && i === len - 1) crystals.push([px, py]);
        }
      }
    };
    for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
      if (kind[by * cols + bx] !== "amethyst") continue;
      const x = bx * B, y = rowTop0 + by * B;
      const hollow = (nx, ny) => at(nx, ny) === null && wall[ny * cols + nx] === "amethyst";
      const cr = rng(bx * 31 + by * 977);
      if (hollow(bx, by - 1) && cr() < 0.75) crystal(x + 3 + Math.floor(cr() * 10), y - 1, 0, Math.floor(cr() * 3));
      if (hollow(bx, by + 1) && cr() < 0.6) crystal(x + 3 + Math.floor(cr() * 10), y + B, 1, Math.floor(cr() * 3));
      if (hollow(bx - 1, by) && cr() < 0.6) crystal(x - 1, y + 3 + Math.floor(cr() * 10), 2, Math.floor(cr() * 3));
      if (hollow(bx + 1, by) && cr() < 0.6) crystal(x + B, y + 3 + Math.floor(cr() * 10), 3, Math.floor(cr() * 3));
    }

    // --- Torches on the side walls of the stone cave.
    const torches = [];
    for (let by = 0; by < rows; by++) {
      const y = rowTop0 + by * B;
      if (y < caveF.y0 + B * 2 || y > caveF.y1 - B * 3) continue;
      if ((by % 5) !== 2) continue;
      for (let bx = 1; bx < cols - 1; bx++) {
        if (kind[by * cols + bx] || !wall[by * cols + bx]) continue;
        const leftWall = kind[by * cols + bx - 1] && kind[by * cols + bx - 1] !== "x";
        const rightWall = kind[by * cols + bx + 1] && kind[by * cols + bx + 1] !== "x";
        if (leftWall || rightWall) {
          const tx = leftWall ? bx * B + 3 : bx * B + B - 4, ty = y + 5;
          g.fillStyle = "#6b4a24"; g.fillRect(tx, ty + 2, 1, 6);
          g.fillStyle = "#3d2a14"; g.fillRect(tx, ty + 7, 1, 1);
          g.fillStyle = "#ffb341"; g.fillRect(tx, ty, 1, 2);
          g.fillStyle = "#fff1b0"; g.fillRect(tx, ty + 1, 1, 1);
          torches.push({ x: tx, y: ty + 1, p: r() * 6.28 });
          if (rightWall) break;
        }
      }
    }

    // --- The ancient city inside the deep cave.
    const city = drawCity(g, r, caveC, W);

    // ---------- Overlays for the parts that move ----------
    const addOverlay = (y0, y1, draw, state) => {
      y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H, Math.ceil(y1));
      const o = document.createElement("canvas");
      o.width = W; o.height = y1 - y0;
      Object.assign(o.style, { top: y0 * PX + "px", width: W * PX + "px", height: (y1 - y0) * PX + "px" });
      world.appendChild(o);
      const ov = { cv: o, ctx: o.getContext("2d"), y0, w: W, h: y1 - y0, draw, s: state, visible: false };
      ov.io = new IntersectionObserver(([en]) => (ov.visible = en.isIntersecting), { rootMargin: "120px" });
      ov.io.observe(o);
      overlays.push(ov);
      draw(ov.ctx, ov.s, performance.now() / 1000, ov);
    };

    // Sky: twinkling stars and drifting clouds.
    {
      const sr = rng(7);
      const stars = Array.from({ length: Math.round(W * yS * 0.0016) }, () => ({ x: Math.floor(sr() * W), y: Math.floor(sr() * yS * 0.6), p: sr() * 6.28, s: 0.6 + sr() * 1.6 }));
      const cloud = () => {
        const cwid = 14 + Math.floor(sr() * 26), ch = 3 + Math.floor(sr() * 3), cells = [];
        for (let y = 0; y < ch; y++) for (let x = 0; x < cwid; x++) {
          const keep = y === 0 ? x > 3 && x < cwid - 4 && sr() > 0.25 : y === ch - 1 ? sr() > 0.15 : true;
          if (keep) cells.push([x, y]);
        }
        return cells;
      };
      const clouds = [0, 1].flatMap((layer) => Array.from({ length: 5 + layer * 2 }, () => ({ cells: cloud(), x: sr() * (W + 60), y: 8 + Math.floor(sr() * yS * 0.62), layer })));
      addOverlay(0, yS, (c, s, t, o) => {
        c.clearRect(0, 0, o.w, o.h);
        for (const st of s.stars) {
          const a = 0.35 + 0.65 * Math.abs(Math.sin(t * st.s + st.p));
          c.fillStyle = `rgba(255,255,240,${a * Math.max(0, 1 - st.y / (o.h * 0.6))})`;
          c.fillRect(st.x, st.y, 1, 1);
        }
        for (const cl of s.clouds) {
          const speed = cl.layer ? 2.2 : 1.1;
          const x = Math.floor((((cl.x - t * speed) % (o.w + 60)) + o.w + 60) % (o.w + 60)) - 50;
          c.fillStyle = cl.layer ? "rgba(255,236,236,.85)" : "rgba(220,200,230,.45)";
          for (const [px, py] of cl.cells) c.fillRect(x + px * 2, cl.y + py * 2, 2, 2);
        }
      }, { stars, clouds });
    }

    // Stone cave: torch light that flickers, embers, and ore glints in the walls.
    const fy0 = yS, fy1 = L.geode.y0;
    addOverlay(fy0, fy1, (c, s, t, o) => {
      c.clearRect(0, 0, o.w, o.h);
      for (const tc of s.torches) {
        const f = 0.85 + 0.1 * Math.sin(t * 9 + tc.p) + 0.05 * Math.sin(t * 23 + tc.p * 2);
        const y = tc.y - o.y0;
        for (const [rad, a] of [[30, 0.03], [20, 0.04], [12, 0.06], [6, 0.09]]) {
          c.fillStyle = `rgba(255,170,70,${a * f})`; c.fillRect(tc.x - rad, y - rad, rad * 2 + 1, rad * 2 + 1);
        }
        c.fillStyle = `rgba(255,${200 + Math.round(f * 40)},120,${f})`; c.fillRect(tc.x, y - 1, 1, 1);
        if (s.r() < 0.02) s.embers.push({ x: tc.x, y, v: 0.2 + s.r() * 0.3, life: 1 });
      }
      s.embers = s.embers.filter((e) => {
        e.y -= e.v; e.life -= 0.02; e.x += (s.r() - 0.5) * 0.6;
        c.fillStyle = `rgba(255,190,90,${Math.max(0, e.life)})`; c.fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
        return e.life > 0;
      });
      for (const [px, py, i] of s.glints) {
        if (Math.sin(t * 0.8 + i * 1.7) > 0.97) {
          const y = py - o.y0;
          c.fillStyle = "rgba(255,255,255,.9)";
          c.fillRect(px, y - 1, 1, 3); c.fillRect(px - 1, y, 3, 1);
        }
      }
    }, { torches, embers: [], r: rng(5), glints: oreSpots.filter(([, py]) => py >= fy0 && py < fy1).map(([x, y], i) => [x, y, i]) });

    // Geode: crystals catch the light, and purple motes drift in the hollow.
    addOverlay(L.geode.y0, L.geode.y1, (c, s, t, o) => {
      c.clearRect(0, 0, o.w, o.h);
      s.tips.forEach(([px, py], i) => {
        const a = Math.max(0, Math.sin(t * 1.1 + i * 2.3));
        if (a < 0.6) return;
        const y = py - o.y0;
        c.fillStyle = `rgba(245,225,255,${(a - 0.6) * 2.2})`;
        c.fillRect(px, y, 1, 1);
        if (a > 0.92) { c.fillRect(px - 1, y, 3, 1); c.fillRect(px, y - 1, 1, 3); }
      });
      if (s.motes.length < 50 && s.r() < 0.25) s.motes.push({ x: gc.x + (s.r() - 0.5) * grx * 1.4, y: gc.y - o.y0 + (s.r() - 0.2) * gry, p: s.r() * 6.28, life: 1 });
      s.motes = s.motes.filter((m) => {
        m.y -= 0.08; m.life -= 0.004;
        c.fillStyle = `rgba(200,150,255,${Math.max(0, Math.sin(m.life * Math.PI)) * 0.75})`;
        c.fillRect(Math.round(m.x + Math.sin(t + m.p) * 3), Math.round(m.y), 1, 1);
        return m.life > 0;
      });
    }, { tips: crystals, motes: [], r: rng(9) });

    // Ancient city: soul lanterns, faint lights in the ruins, souls drifting up.
    addOverlay(L.cmp.y0, L.foot.y0, (c, s, t, o) => {
      c.clearRect(0, 0, o.w, o.h);
      for (const fl of s.city.farLights) {
        const a = 0.35 + 0.3 * Math.sin(t * 2.1 + fl.p) + 0.1 * Math.sin(t * 7.3 + fl.p);
        const y = fl.y - o.y0;
        c.fillStyle = `rgba(41,223,235,${a * 0.18})`; c.fillRect(fl.x - 2, y - 2, 5, 5);
        c.fillStyle = `rgba(120,240,250,${a})`; c.fillRect(fl.x, y, 1, 1);
      }
      for (const ln of s.city.lanterns) {
        const f = 0.85 + 0.1 * Math.sin(t * 3.1 + ln.p) + 0.05 * Math.sin(t * 11.7 + ln.p);
        const x = ln.x, y = ln.y - o.y0;
        for (const [rad, a] of [[36, 0.018], [26, 0.026], [17, 0.04], [10, 0.06]]) {
          c.fillStyle = `rgba(41,223,235,${a * f})`; c.fillRect(x - rad, y + 6 - rad, rad * 2 + 1, rad * 2 + 1);
        }
        c.fillStyle = "#0a1a1e"; c.fillRect(x - 2, y, 5, 2); c.fillRect(x - 3, y + 2, 7, 1); c.fillRect(x - 3, y + 9, 7, 2);
        c.fillStyle = "#16343b"; c.fillRect(x - 3, y + 3, 7, 6);
        c.fillStyle = `rgba(70,225,240,${f})`; c.fillRect(x - 2, y + 4, 5, 4);
        c.fillStyle = `rgba(190,255,255,${f})`; c.fillRect(x - 1, y + 5, 3, 2);
        c.fillStyle = "#0a1a1e"; c.fillRect(x - 3, y + 3, 1, 6); c.fillRect(x + 3, y + 3, 1, 6);
        if (s.souls.length < 40 && s.r() < 0.03) s.souls.push({ x, y: y - 1, v: 0.12 + s.r() * 0.2, p: s.r() * 6.28, life: 1 });
      }
      if (s.souls.length < 40 && s.r() < 0.05) s.souls.push({ x: caveC.x0 + s.r() * (caveC.x1 - caveC.x0), y: caveC.y1 - o.y0 - 1, v: 0.1 + s.r() * 0.2, p: s.r() * 6.28, life: 1 });
      s.souls = s.souls.filter((p) => {
        p.y -= p.v; p.life -= 0.004;
        c.fillStyle = `rgba(150,245,255,${Math.max(0, p.life) * 0.8})`;
        c.fillRect(Math.floor(p.x + Math.sin(t * 1.3 + p.p) * 2), Math.floor(p.y), 1, 1);
        return p.y > caveC.y0 - o.y0 && p.life > 0;
      });
    }, { city, souls: [], r: rng(11) });
  }

  // The ancient city, drawn into a cave rectangle (world coordinates).
  function drawCity(g, r, cave, W) {
    const x0 = Math.max(0, Math.round(cave.x0)), x1 = Math.min(W, Math.round(cave.x1));
    const top0 = Math.round(cave.y0), floor = Math.round(cave.y1);
    const w = x1 - x0, h = floor - top0;
    // Pointed dripstone hanging from the ceiling.
    g.fillStyle = "#0b0c0f";
    for (let x = x0; x < x1;) {
      const sw = 3 + Math.floor(r() * 6), len = 4 + Math.floor(r() * (h * 0.1));
      for (let i = 0; i < sw; i++) {
        const k = Math.min(i, sw - 1 - i);
        g.fillRect(x + i, top0, 1, Math.round(len * (0.35 + 0.65 * (k + 1) / Math.ceil(sw / 2))));
      }
      x += sw + Math.floor(r() * 5);
    }
    const pillar = (x, base, ph, pw, col, cap) => {
      g.fillStyle = col;
      g.fillRect(x, base - ph, pw, ph);
      g.fillRect(x - 1, base - ph, pw + 2, 2);
      g.fillRect(x - 1, base - 3, pw + 2, 3);
      if (cap) { g.fillStyle = cap; g.fillRect(x - 1, base - ph, pw + 2, 1); }
    };
    // Ruins in the haze: arched pairs, lone broken pillars, low walls, unevenly spaced.
    const farLights = [];
    const col = "#0e1b23", cap = "#16303a";
    for (let x = x0 + 2; x < x1 - 6;) {
      const kind = r();
      if (kind < 0.4) {
        const pw = 4 + Math.floor(r() * 3), gap = 10 + Math.floor(r() * 12), ph = Math.round(h * (0.3 + r() * 0.25));
        if (x + pw * 2 + gap > x1) break;
        pillar(x, floor, ph, pw, col, cap);
        pillar(x + pw + gap, floor, ph, pw, col, cap);
        g.fillStyle = col;
        const ay = floor - ph, steps = Math.min(4, gap >> 2);
        g.fillRect(x, ay - 3, pw * 2 + gap, 3);
        for (let s = 0; s < steps; s++) { g.fillRect(x + pw, ay + s, s + 2, 1); g.fillRect(x + pw + gap - s - 2, ay + s, s + 2, 1); }
        g.fillStyle = cap; g.fillRect(x - 1, ay - 3, pw * 2 + gap + 2, 1);
        if (r() < 0.7) farLights.push({ x: x + pw + (gap >> 1), y: ay + 5, p: r() * 6.28 });
        x += pw * 2 + gap + 8 + Math.floor(r() * 22);
      } else if (kind < 0.7) {
        const pw = 5 + Math.floor(r() * 5), ph = Math.round(h * (0.12 + r() * 0.5));
        pillar(x, floor, ph, pw, col, cap);
        if (r() < 0.35) farLights.push({ x: x + (pw >> 1), y: floor - ph - 2, p: r() * 6.28 });
        x += pw + 6 + Math.floor(r() * 26);
      } else {
        const ww = Math.min(x1 - x, 14 + Math.floor(r() * 20)), wh = Math.round(h * (0.06 + r() * 0.08));
        g.fillStyle = col; g.fillRect(x, floor - wh, ww, wh);
        for (let k = 0; k < ww; k += 4) g.fillRect(x + k, floor - wh - 2, 2, 2);
        g.fillStyle = cap; g.fillRect(x, floor - wh, ww, 1);
        x += ww + 6 + Math.floor(r() * 18);
      }
    }
    // The great stepped frame.
    const legW = Math.max(6, Math.round(w * 0.045)), bar = Math.max(6, Math.round(h * 0.04));
    const L = x0 + Math.round(w * 0.04), R = x1 - Math.round(w * 0.04);
    const top = top0 + Math.round(h * 0.12);
    const stone = "#16262e", stone2 = "#1b2d36", rim = "#24596a", mortar = "#0c171c";
    const rect = (x, y, ww, hh, c) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
    const s1 = Math.max(4, legW >> 1);
    const fr = document.createElement("canvas");
    fr.width = W; fr.height = floor + 2;
    const fg = fr.getContext("2d");
    const frect = (x, y, ww, hh, c) => { fg.fillStyle = c; fg.fillRect(x, y, ww, hh); };
    frect(L + s1 * 2, top, R - L - s1 * 4, bar, stone);
    frect(L + s1, top + bar, R - L - s1 * 2, bar, stone);
    frect(L, top + bar * 2, legW + s1, floor - top - bar * 2, stone);
    frect(R - legW - s1, top + bar * 2, legW + s1, floor - top - bar * 2, stone);
    fg.globalCompositeOperation = "source-atop";
    for (let y = top; y < floor; y += 4) {
      const row = Math.floor((y - top) / 4);
      frect(0, y, W, 1, mortar);
      for (let x = L + (row % 2 ? 4 : 0); x < R; x += 8) frect(x, y + 1, 1, 3, mortar);
      for (let x = L; x < R; x += 8) if (r() < 0.18) frect(x + (row % 2 ? 5 : 1), y + 1, 7, 3, stone2);
    }
    fg.globalCompositeOperation = "source-over";
    frect(L + s1 * 2, top, R - L - s1 * 4, 1, rim);
    frect(L + s1, top + bar, s1, 1, rim); frect(R - s1 * 2, top + bar, s1, 1, rim);
    frect(L, top + bar * 2, s1, 1, rim); frect(R - s1, top + bar * 2, s1, 1, rim);
    frect(L + legW + s1 - 1, top + bar * 2, 1, floor - top - bar * 2, "#152f39");
    frect(R - legW - s1, top + bar * 2, 1, floor - top - bar * 2, "#152f39");
    fg.fillStyle = "#0f4a58";
    for (const lx of [L + 2, R - legW - s1 + 2]) for (let v = 0; v < 3; v++) {
      let x = lx + Math.floor(r() * (legW + s1 - 4)), y = floor - 1;
      for (let k = 0; k < h * 0.25; k++) {
        fg.fillRect(x, y, 1, 1);
        y -= 1; if (r() < 0.35) x += r() < 0.5 ? 1 : -1;
        x = Math.max(lx, Math.min(lx + legW + s1 - 5, x));
      }
    }
    g.drawImage(fr, 0, 0);
    const inL = L + legW + s1, inR = R - legW - s1;
    const lanterns = [0.18, 0.82].map((f) => {
      const x = Math.round(inL + (inR - inL) * f), chain = Math.round(h * 0.06);
      for (let y = top + bar * 2; y < top + bar * 2 + chain; y++) rect(x, y, 1, 1, y % 2 ? "#1a2a30" : "#0d181c");
      return { x, y: top + bar * 2 + chain, p: r() * 6.28 };
    });
    return { lanterns, farLights };
  }

  // ---------- Run ----------
  let pending = 0;
  const rebuild = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => { try { build(); } catch (e) { console.error(e); } }); };
  let lastW = 0, lastH = 0;
  new ResizeObserver(() => {
    if (main.clientWidth !== lastW || Math.abs(main.scrollHeight - lastH) > 8) { lastW = main.clientWidth; lastH = main.scrollHeight; rebuild(); }
  }).observe(main);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild);
  addEventListener("load", rebuild);

  if (!reduce) {
    let last = 0;
    const frame = (now) => {
      if (now - last > 32 && !document.hidden) {
        last = now;
        for (const o of overlays) if (o.visible) o.draw(o.ctx, o.s, now / 1000, o);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // ---------- Pixel icons for the advancement cards (10×10 art) ----------
  const ICONS = {
    play: ["..........", ".gggggggg.", ".gGGGGGGg.", ".gGGwGGGg.", ".gGGwwGGg.", ".gGGwwwGg.", ".gGGwwGGg.", ".gGGwGGGg.", ".gggggggg.", ".........."],
    chest: ["..........", ".bbbbbbbb.", ".bBBBBBBb.", ".bBBBBBBb.", ".kkkyykkk.", ".bBBByBBb.", ".bBBBBBBb.", ".bBBBBBBb.", ".bbbbbbbb.", ".........."],
    layers: ["....cc....", "..ccCCcc..", "cCCCCCCCCc", "..ccCCcc..", "..gg..gg..", "ggGGggGGgg", "..gggggg..", "..pp..pp..", "ppPPppPPpp", "..pppppp.."],
    cape: ["..........", ".rrrrrrrr.", ".rRRRRRRr.", ".rRRyyRRr.", ".rRRyyRRr.", ".rRRRRRRr.", ".rRRRRRRr.", ".rRRRRRRr.", ".rRr..rRr.", ".rr....rr."],
    frame: ["bbbbbbbbbb", "bBBBBBBBBb", "bBsssssBBb", "bBssysssBb", "bBsssssssb", "bBgggsssBb", "bBGGgggsBb", "bBGGGGggBb", "bBBBBBBBBb", "bbbbbbbbbb"],
    shield: ["..........", ".kkkkkkkk.", ".kWWWWWWk.", ".kWWgWWWk.", ".kWggWWWk.", ".kWgWggWk.", "..kWWggk..", "..kWWWWk..", "...kWWk...", "....kk...."],
  };
  const IPAL = { g: "#0c6b3b", G: "#27ce40", w: "#ffffff", b: "#5c3a1a", B: "#a8743c", k: "#2a2a2a", y: "#ffd84a", c: "#1a6b7a", C: "#5ee8e2", p: "#5b2c86", P: "#a96be0", r: "#8f1d1d", R: "#d63a3a", s: "#6fb7ff", W: "#e9e9e9" };
  for (const img of document.querySelectorAll("img[data-icon]")) {
    const map = ICONS[img.dataset.icon];
    if (!map) continue;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 10;
    const g = cv.getContext("2d");
    map.forEach((row, y) => [...row].forEach((ch, x) => { if (IPAL[ch]) { g.fillStyle = IPAL[ch]; g.fillRect(x, y, 1, 1); } }));
    img.src = cv.toDataURL();
  }

  // ---------- Reveal on scroll ----------
  const reveal = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); reveal.unobserve(e.target); }
  }, { threshold: 0.25 });
  const stacks = document.getElementById("stacks");
  if (stacks) reveal.observe(stacks);
  document.querySelectorAll(".card").forEach((card, i) => { card.style.transitionDelay = `${(i % 3) * 90}ms`; reveal.observe(card); });

  // ---------- Screenshot showcase ----------
  const CAPTIONS = [
    "Built to feel like the official Minecraft Launcher, with a pixel font, Minecraft-style blocks and a PLAY button you already know.",
    "Search Modrinth and CurseForge inside the launcher and install mods, shaders and modpacks with their dependencies.",
    "Four themes, any accent colour, custom backgrounds and smooth animations. Tweak every nook and cranny.",
  ];
  const tabs = [...document.querySelectorAll(".tabbtn")];
  const shots = [...document.querySelectorAll(".screen img")];
  const caption = document.getElementById("caption");
  let current = 0, paused = false;
  const show = (i) => {
    current = (i + shots.length) % shots.length;
    shots.forEach((s, k) => s.classList.toggle("on", k === current));
    tabs.forEach((b, k) => b.setAttribute("aria-selected", String(k === current)));
    if (caption) caption.textContent = CAPTIONS[current];
  };
  tabs.forEach((b, k) => b.addEventListener("click", () => { show(k); paused = true; }));
  const showcase = document.querySelector(".showcase");
  if (showcase && !reduce) {
    showcase.addEventListener("pointerenter", () => (paused = true));
    showcase.addEventListener("pointerleave", () => (paused = false));
    setInterval(() => { if (!paused && !document.hidden) show(current + 1); }, 6000);
  }
})();
