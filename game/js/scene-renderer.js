// scene-renderer.js — every picture in the game, painted procedurally.
// One drawScene(ctx, scene, variant) paints both panels: variant 'orig' is
// the original, variant 'spot' is the altered twin. The ONLY branches on
// variant are the registered differences, so the panels are pixel-identical
// everywhere else. Scatter (stars, waves, snow) uses a fixed seed shared by
// both variants — decoration can never masquerade as a difference.

import { PANEL_W, PANEL_H } from './scenes-data.js';

const INK = '#1B2748';        // paper-cut outline used across all scenes
const PAPER = '#FFF6E5';
const GOLD = '#FFC93C';
const GOLD_EDGE = '#B97E10';

// ---------- tiny deterministic random (same seed => same scatter) ----------
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- shape helpers (flat colour + ink outline = paper cut-out) ----------
function grad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  return g;
}
function glow(ctx, x, y, r, colour) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function shape(ctx, fill, lw = 3) {
  ctx.fillStyle = fill; ctx.fill();
  if (lw > 0) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function circle(ctx, x, y, r, fill, lw = 3) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); shape(ctx, fill, lw);
}
function ellipse(ctx, x, y, rx, ry, fill, lw = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); shape(ctx, fill, lw);
}
// Irregular rounded landmass: smooth closed curve through jittered points,
// so a continent reads as coastline, not a stacked ellipse.
function blob(ctx, pts, fill) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}
function rrect(ctx, x, y, w, h, r, fill, lw = 3) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); shape(ctx, fill, lw);
}
function poly(ctx, pts, fill, lw = 3) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); shape(ctx, fill, lw);
}
function stroke(ctx, colour, lw, path) {
  ctx.beginPath(); path(ctx);
  ctx.strokeStyle = colour; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke();
}
function shadow(ctx, x, y, rx) { ellipse(ctx, x, y, rx, rx * 0.22, 'rgba(27,39,72,0.22)'); }
function cloud(ctx, x, y, s, fill = 'rgba(255,246,229,0.95)') {
  ctx.beginPath();
  ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 30 * s, y + 4 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x - 30 * s, y + 6 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 4 * s, y - 12 * s, 20 * s, 0, Math.PI * 2);
  shape(ctx, fill, 0);
}
function star4(ctx, x, y, r, fill = '#FFE9A8') {
  poly(ctx, [[x, y - r], [x + r * 0.28, y - r * 0.28], [x + r, y], [x + r * 0.28, y + r * 0.28],
             [x, y + r], [x - r * 0.28, y + r * 0.28], [x - r, y], [x - r * 0.28, y - r * 0.28]], fill, 2);
}
function pine(ctx, x, yBase, h, green = '#1E6B52', dark = '#14503C') {
  rrect(ctx, x - 5, yBase - h * 0.16, 10, h * 0.18, 3, '#7A4A2B', 2.5);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.52 - i * 0.13), top = yBase - h + i * h * 0.24, bot = top + h * 0.42;
    poly(ctx, [[x - w / 2, bot], [x, top], [x + w / 2, bot]], i % 2 ? dark : green, 3);
  }
}
function gull(ctx, x, y, s = 1) {
  stroke(ctx, INK, 3.5, (c) => {
    c.moveTo(x - 20 * s, y); c.quadraticCurveTo(x - 9 * s, y - 12 * s, x, y - 2 * s);
    c.quadraticCurveTo(x + 9 * s, y - 12 * s, x + 20 * s, y);
  });
  circle(ctx, x, y + 2 * s, 4.5 * s, PAPER, 2);
}
function person(ctx, x, yBase, h, coat, skin = '#F2C49B') {
  shadow(ctx, x, yBase + 4, h * 0.3);
  stroke(ctx, coat, h * 0.13, (c) => {                       // arms
    c.moveTo(x - h * 0.14, yBase - h * 0.52); c.quadraticCurveTo(x - h * 0.3, yBase - h * 0.38, x - h * 0.26, yBase - h * 0.2);
    c.moveTo(x + h * 0.14, yBase - h * 0.52); c.quadraticCurveTo(x + h * 0.3, yBase - h * 0.38, x + h * 0.26, yBase - h * 0.2);
  });
  rrect(ctx, x - h * 0.16, yBase - h * 0.62, h * 0.32, h * 0.62, h * 0.12, coat, 3); // coat
  stroke(ctx, 'rgba(255,246,229,0.75)', 4, (c) => {          // belt stripe
    c.moveTo(x - h * 0.15, yBase - h * 0.3); c.lineTo(x + h * 0.15, yBase - h * 0.3);
  });
  circle(ctx, x, yBase - h * 0.79, h * 0.185, skin, 3);                                // head
  circle(ctx, x - h * 0.06, yBase - h * 0.8, 2.2, INK, 0);
  circle(ctx, x + h * 0.06, yBase - h * 0.8, 2.2, INK, 0);
  stroke(ctx, INK, 2.5, (c) => { c.moveTo(x - h * 0.05, yBase - h * 0.7); c.quadraticCurveTo(x, yBase - h * 0.66, x + h * 0.05, yBase - h * 0.7); });
}
function cat(ctx, x, y, fur = '#F2994A') {
  shadow(ctx, x, y + 26, 34);
  stroke(ctx, fur, 9, (c) => { c.moveTo(x + 24, y + 18); c.quadraticCurveTo(x + 48, y + 6, x + 42, y - 22); });
  stroke(ctx, INK, 2, (c) => { c.moveTo(x + 24, y + 18); c.quadraticCurveTo(x + 48, y + 6, x + 42, y - 22); });
  ellipse(ctx, x, y + 8, 27, 21, fur, 3);
  circle(ctx, x - 12, y - 14, 17, fur, 3);
  poly(ctx, [[x - 26, y - 24], [x - 22, y - 42], [x - 12, y - 28]], fur, 2.5);
  poly(ctx, [[x - 6, y - 29], [x + 2, y - 44], [x + 6, y - 25]], fur, 2.5);
  circle(ctx, x - 18, y - 15, 2.4, INK, 0); circle(ctx, x - 6, y - 15, 2.4, INK, 0);
  stroke(ctx, INK, 2, (c) => { c.moveTo(x + 2, y + 2); c.lineTo(x + 16, y); c.moveTo(x + 2, y + 8); c.lineTo(x + 16, y + 10); });
}

// ---------- scene 1 · harbour dawn ----------
function paintHarbour(ctx, spot) {
  ctx.fillStyle = grad(ctx, 0, 330, [[0, '#FFD9A0'], [0.55, '#FFB59E'], [1, '#FF9E9E']]);
  ctx.fillRect(0, 0, PANEL_W, 335);
  glow(ctx, 258, 98, 120, 'rgba(255,214,120,0.75)');
  circle(ctx, 258, 98, 38, '#FFD166', 3);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    stroke(ctx, '#F2A93B', 5, (c) => {
      c.moveTo(258 + Math.cos(a) * 50, 98 + Math.sin(a) * 50);
      c.lineTo(258 + Math.cos(a) * 66, 98 + Math.sin(a) * 66);
    });
  }
  cloud(ctx, 395, 72, 0.9); cloud(ctx, 95, 58, 0.7); cloud(ctx, 540, 185, 0.65);
  gull(ctx, 425, 155); gull(ctx, 548, 168, 0.85);
  if (!spot) gull(ctx, 490, 120, 1.1);                       // diff: gull vanishes
  // far ridge + sea
  poly(ctx, [[0, 335], [0, 285], [120, 238], [235, 282], [330, 245], [455, 295], [600, 262], [600, 335]],
       'rgba(146,110,160,0.55)', 0);
  if (spot) {                                                // diff: extra pine, planted on the ridge peak
    ellipse(ctx, 330, 250, 26, 7, 'rgba(90,62,110,0.45)', 0);  // ground shadow so it sits on the slope
    pine(ctx, 330, 252, 60);
  }
  ctx.fillStyle = grad(ctx, 330, PANEL_H, [[0, '#2E9DB4'], [1, '#146B8C']]);
  ctx.fillRect(0, 330, PANEL_W, PANEL_H - 330);
  const rnd = seeded(1101);
  ctx.strokeStyle = 'rgba(255,246,229,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = 16 + rnd() * 568, y = 348 + rnd() * 190, w = 14 + rnd() * 20;
    ctx.beginPath(); ctx.arc(x, y, w / 2, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  }
  // sandy shore under the houses (right)
  poly(ctx, [[338, 392], [372, 352], [600, 352], [600, 430], [420, 438], [352, 420]], '#F6D8A0', 3);
  // three shore houses; the middle roof is a difference
  const houses = [
    { x: 390, wall: '#FFF1D6', roof: '#E4572E' },
    { x: 465, wall: '#DFF3EE', roof: spot ? '#7C5CBF' : '#F2C14E' },   // diff: roof colour
    { x: 540, wall: '#FFE3EC', roof: '#2A9D8F' },
  ];
  for (const h of houses) {
    shadow(ctx, h.x, 376, 42);
    rrect(ctx, h.x - 33, 302, 66, 70, 6, h.wall, 3);
    poly(ctx, [[h.x - 42, 306], [h.x, 256], [h.x + 42, 306]], h.roof, 3);
    rrect(ctx, h.x - 11, 330, 22, 42, 8, '#8A5A33', 2.5);
    circle(ctx, h.x - 19, 322, 8, '#BDE8F5', 2.5); circle(ctx, h.x + 19, 322, 8, '#BDE8F5', 2.5);
    circle(ctx, h.x, 288, 7, '#FFF6E5', 2.5);
  }
  // lighthouse (left), lamp glass is a difference
  shadow(ctx, 110, 402, 58);
  poly(ctx, [[52, 408], [78, 362], [142, 362], [172, 408]], '#7C6A8A', 3);
  poly(ctx, [[84, 368], [92, 196], [128, 196], [136, 368]], PAPER, 3);
  poly(ctx, [[88, 320], [132, 320], [134, 352], [86, 352]], '#E4572E', 0);
  poly(ctx, [[90, 252], [130, 252], [131, 282], [89, 282]], '#E4572E', 0);
  rrect(ctx, 78, 182, 64, 14, 5, INK, 0);
  rrect(ctx, 90, 128, 40, 56, 8, spot ? '#2EC4B6' : '#FFD166', 3);     // diff: lamp colour
  stroke(ctx, INK, 3, (c) => { c.moveTo(110, 128); c.lineTo(110, 184); });
  poly(ctx, [[84, 130], [110, 100], [136, 130]], '#C93B22', 3);
  circle(ctx, 110, 94, 6, GOLD, 2.5);
  rrect(ctx, 99, 330, 22, 38, 9, '#5B4B8A', 2.5);
  // lifebuoy appears on the water
  if (spot) {
    shadow(ctx, 335, 412, 34);
    circle(ctx, 335, 385, 27, '#F2762E', 3);
    circle(ctx, 335, 385, 13, '#1E86A8', 3);
    for (const a of [0.6, 2.2, 3.8, 5.4]) {
      stroke(ctx, PAPER, 9, (c) => {
        c.moveTo(335 + Math.cos(a) * 15, 385 + Math.sin(a) * 15);
        c.lineTo(335 + Math.cos(a) * 26, 385 + Math.sin(a) * 26);
      });
    }
  }
  // dock + barrels (rightmost barrel is a difference)
  poly(ctx, [[0, 560], [0, 492], [300, 472], [330, 560]], '#A9713F', 3);
  stroke(ctx, 'rgba(27,39,72,0.35)', 3, (c) => {
    for (let i = 0; i < 5; i++) { c.moveTo(6, 502 + i * 14); c.lineTo(312 - i * 4, 484 + i * 15); }
  });
  for (const bx of [138, 183]) barrel(ctx, bx, 452);
  if (!spot) barrel(ctx, 228, 452);                          // diff: one barrel fewer
  crate(ctx, 62, 462); crate(ctx, 66, 424, 0.8);
  // fishing boat (right), its flag slides down the mast
  shadow(ctx, 500, 528, 78);
  stroke(ctx, '#7A4A2B', 6, (c) => { c.moveTo(535, 492); c.lineTo(535, 398); });
  const flagY = spot ? 442 : 408;                            // diff: flag position
  poly(ctx, [[535, flagY], [535, flagY + 24], [568, flagY + 12]], '#EF476F', 2.5);
  poly(ctx, [[535, 404], [535, 486], [478, 486]], 'rgba(255,246,229,0.96)', 3);
  poly(ctx, [[428, 488], [578, 488], [552, 526], [456, 526]], '#C93B22', 3);
  rrect(ctx, 428, 478, 150, 14, 6, '#F2C14E', 3);
  circle(ctx, 478, 506, 8, PAPER, 2.5); circle(ctx, 512, 506, 8, PAPER, 2.5);
}
function barrel(ctx, x, y) {
  shadow(ctx, x, y + 34, 26);
  rrect(ctx, x - 21, y - 30, 42, 62, 10, '#B07B45', 3);
  stroke(ctx, INK, 3, (c) => { c.moveTo(x - 21, y - 12); c.lineTo(x + 21, y - 12); c.moveTo(x - 21, y + 14); c.lineTo(x + 21, y + 14); });
  ellipse(ctx, x, y - 30, 21, 7, '#D9A05B', 3);
}
function crate(ctx, x, y, s = 1) {
  shadow(ctx, x, y + 26 * s, 30 * s);
  rrect(ctx, x - 27 * s, y - 24 * s, 54 * s, 50 * s, 5, '#C98F52', 3);
  stroke(ctx, 'rgba(27,39,72,0.55)', 3, (c) => {
    c.moveTo(x - 27 * s, y - 24 * s); c.lineTo(x + 27 * s, y + 26 * s);
    c.moveTo(x + 27 * s, y - 24 * s); c.lineTo(x - 27 * s, y + 26 * s);
  });
}

// ---------- scene 2 · dusk market ----------
function paintMarket(ctx, spot) {
  ctx.fillStyle = grad(ctx, 0, 430, [[0, '#5B4B8A'], [0.55, '#B85C7E'], [1, '#F2994A']]);
  ctx.fillRect(0, 0, PANEL_W, 445);
  glow(ctx, 300, 430, 260, 'rgba(255,170,90,0.5)');
  circle(ctx, 300, 442, 52, '#FFD9A0', 0);
  if (!spot) {                                               // diff: crescent moon vanishes
    ctx.beginPath(); ctx.arc(548, 78, 27, 0, Math.PI * 2); shape(ctx, '#FFF3C4', 3);
    ctx.beginPath(); ctx.arc(562, 68, 23, 0, Math.PI * 2); shape(ctx, '#6A558F', 0);
  }
  const rnd = seeded(2202);
  for (let i = 0; i < 22; i++) circle(ctx, 14 + rnd() * 460, 16 + rnd() * 130, 2 + rnd() * 1.6, 'rgba(255,233,168,0.85)', 0);
  // string lights: two swags; one bulb turns magenta
  const bulbs = [];
  for (const [x0, x1, sag] of [[-10, 305, 118], [305, 612, 108]]) {
    stroke(ctx, 'rgba(27,39,72,0.8)', 3, (c) => {
      c.moveTo(x0, 42); c.quadraticCurveTo((x0 + x1) / 2, sag + 42, x1, 42);
    });
    for (let i = 1; i < 8; i++) {
      const t = i / 8, mx = (x0 + x1) / 2;
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1;
      const y = (1 - t) * (1 - t) * 42 + 2 * (1 - t) * t * (sag + 42) + t * t * 42;
      bulbs.push([x, y + 12]);
    }
  }
  bulbs.push([140, 105]);                                    // the odd bulb, front and centre-left
  for (const [x, y] of bulbs) {
    const odd = x === 140 && y === 105;
    if (!odd && Math.hypot(x - 140, y - 105) < 46) continue;   // keep the odd bulb readable
    glow(ctx, x, y, odd ? 34 : 24, odd && spot ? 'rgba(239,71,111,0.8)' : 'rgba(255,209,102,0.65)');
    circle(ctx, x, y, odd ? 11 : 8.5, odd && spot ? '#EF476F' : '#FFD166', 2.5);  // diff: bulb colour
  }
  // ground
  ctx.fillStyle = grad(ctx, 440, PANEL_H, [[0, '#7A4A5E'], [1, '#4A2E4A']]);
  ctx.fillRect(0, 440, PANEL_W, PANEL_H - 440);
  const rnd2 = seeded(3303);
  for (let i = 0; i < 30; i++) ellipse(ctx, 12 + rnd2() * 576, 452 + rnd2() * 96, 12 + rnd2() * 16, 3.5, 'rgba(255,209,102,0.16)');
  // three stalls
  stall(ctx, 125, spot ? '#3E7CB1' : '#D64541', PAPER);      // diff: awning stripes recolour
  stall(ctx, 310, '#2A9D8F', PAPER);
  stall(ctx, 495, '#7C4DBE', PAPER);
  // left stall goods: fruit piles
  fruitPile(ctx, 88, 392, '#E4572E'); fruitPile(ctx, 132, 392, '#F2C14E'); fruitPile(ctx, 172, 392, '#7C5CBF');
  // centre stall: steamer stack loses its top layer
  const layers = spot ? 3 : 4;                               // diff: steamer count
  for (let i = 0; i < layers; i++) {
    const y = 372 - i * 27;
    rrect(ctx, 296, y - 25, 68, 26, 8, i % 2 ? '#E8C184' : '#D9A05B', 3);
    stroke(ctx, 'rgba(27,39,72,0.4)', 2.5, (c) => { c.moveTo(302, y - 12); c.lineTo(358, y - 12); });
  }
  ellipse(ctx, 330, 372 - layers * 27, 36, 9, '#B07B45', 3);
  stroke(ctx, 'rgba(255,246,229,0.85)', 4, (c) => {
    c.moveTo(316, 372 - layers * 27 - 14); c.quadraticCurveTo(306, 372 - layers * 27 - 34, 318, 372 - layers * 27 - 48);
    c.moveTo(344, 372 - layers * 27 - 14); c.quadraticCurveTo(354, 372 - layers * 27 - 34, 342, 372 - layers * 27 - 48);
  });
  fruitPile(ctx, 252, 392, '#EF476F'); fruitPile(ctx, 392 - 24, 392, '#4CAF7D');
  // right stall: hanging sign, its fish icon vanishes
  stroke(ctx, INK, 3, (c) => { c.moveTo(452, 168); c.lineTo(452, 188); c.moveTo(504, 168); c.lineTo(504, 188); });
  rrect(ctx, 434, 188, 88, 54, 10, '#FFF1D6', 3);
  if (!spot) {                                               // diff: fish sign blank
    ellipse(ctx, 472, 215, 24, 13, '#2E9DB4', 2.5);
    poly(ctx, [[492, 215], [510, 202], [510, 228]], '#2E9DB4', 2.5);
    circle(ctx, 460, 211, 3, PAPER, 0);
  }
  fruitPile(ctx, 458, 392, '#F2994A'); fruitPile(ctx, 502, 392, '#D64541'); fruitPile(ctx, 542, 392, '#F2C14E');
  // shoppers; the left one's hat recolours
  person(ctx, 95, 512, 108, '#3E7CB1');
  poly(ctx, [[72, 438], [95, 404], [118, 438]], spot ? '#F2762E' : '#2EC4B6', 3);  // diff: hat colour
  rrect(ctx, 68, 434, 54, 9, 4, spot ? '#F2762E' : '#2EC4B6', 2.5);
  person(ctx, 205, 528, 92, '#EF476F');
  circle(ctx, 205, 528 - 92 * 0.98, 13, '#5B4B8A', 2.5);     // bun
  person(ctx, 300, 520, 100, '#4CAF7D');
  rrect(ctx, 326, 462, 30, 36, 6, '#F2C14E', 2.5);           // shopping bag
  // paper lantern on the ground, shifted right in the twin
  const lx = spot ? 438 : 385, ly = spot ? 488 : 468;        // diff: lantern moves
  glow(ctx, lx, ly, 52, 'rgba(255,180,90,0.55)');
  ellipse(ctx, lx, ly, 25, 29, '#FF8F5E', 3);
  stroke(ctx, 'rgba(27,39,72,0.45)', 2.5, (c) => {
    c.moveTo(lx - 25, ly - 12); c.quadraticCurveTo(lx, ly - 4, lx + 25, ly - 12);
    c.moveTo(lx - 25, ly + 12); c.quadraticCurveTo(lx, ly + 20, lx + 25, ly + 12);
  });
  rrect(ctx, lx - 10, ly - 36, 20, 9, 3, '#C93B22', 2.5);
  if (spot) cat(ctx, 525, 488);                              // diff: a cat appears
}
function stall(ctx, cx, stripe, paper) {
  shadow(ctx, cx, 452, 92);
  stroke(ctx, '#5E3A22', 7, (c) => { c.moveTo(cx - 78, 448); c.lineTo(cx - 78, 262); c.moveTo(cx + 78, 448); c.lineTo(cx + 78, 262); });
  rrect(ctx, cx - 86, 392, 172, 58, 8, '#8A5A33', 3);
  rrect(ctx, cx - 92, 378, 184, 20, 8, '#A9713F', 3);
  // striped awning with scalloped edge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 98, 268); ctx.lineTo(cx - 70, 196); ctx.lineTo(cx + 70, 196); ctx.lineTo(cx + 98, 268);
  for (let i = 0; i < 7; i++) ctx.arc(cx + 84 - i * 28, 268, 14, 0, Math.PI, false);
  ctx.closePath(); ctx.clip();
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? paper : stripe; ctx.fillRect(cx - 100 + i * 25, 190, 25, 96); }
  ctx.restore();
  stroke(ctx, INK, 3, (c) => {
    c.moveTo(cx - 98, 268); c.lineTo(cx - 70, 196); c.lineTo(cx + 70, 196); c.lineTo(cx + 98, 268);
  });
  circle(ctx, cx, 188, 7, GOLD, 2.5);
}
function fruitPile(ctx, x, y, colour) {
  shadow(ctx, x, y + 16, 30);
  poly(ctx, [[x - 30, y], [x + 30, y], [x + 22, y + 18], [x - 22, y + 18]], '#7A4A2B', 2.5);
  for (const [dx, dy] of [[-17, -8], [0, -13], [17, -8], [-8, -22], [9, -22], [0, -31]]) {
    circle(ctx, x + dx, y + dy, 10.5, colour, 2.5);
    circle(ctx, x + dx - 3.5, y + dy - 3.5, 3, 'rgba(255,255,255,0.65)', 0);
  }
}

// ---------- scene 3 · snow cabin ----------
function paintSnow(ctx, spot) {
  ctx.fillStyle = grad(ctx, 0, 400, [[0, '#16213E'], [1, '#2C4A73']]);
  ctx.fillRect(0, 0, PANEL_W, 410);
  const rnd = seeded(4404);
  for (let i = 0; i < 70; i++) circle(ctx, 8 + rnd() * 584, 10 + rnd() * 300, 1.4 + rnd() * 1.8, 'rgba(255,246,229,0.9)', 0);
  star4(ctx, 120, 80, 11); star4(ctx, 330, 58, 9); star4(ctx, 205, 140, 8);
  if (!spot) star4(ctx, 472, 72, 17);                        // diff: the big star vanishes
  glow(ctx, 545, 92, 86, 'rgba(255,243,196,0.5)');
  circle(ctx, 545, 92, 34, '#FFF3C4', 3);
  circle(ctx, 533, 82, 7, '#E8D9A8', 0); circle(ctx, 556, 104, 5, '#E8D9A8', 0);
  // snowy ridge + pine silhouettes
  poly(ctx, [[0, 410], [0, 330], [130, 278], [260, 332], [400, 288], [600, 345], [600, 410]], '#3E5C8A', 0);
  poly(ctx, [[0, 410], [0, 368], [180, 322], [360, 372], [600, 330], [600, 410]], '#5E7FA8', 0);
  for (const [x, h] of [[36, 120], [168, 96], [452, 104], [572, 132]]) pine(ctx, x, 412, h, '#1B4A5E', '#12384A');
  // snow ground
  ctx.fillStyle = grad(ctx, 400, PANEL_H, [[0, '#F2F7FD'], [1, '#D7E6F5']]);
  ctx.fillRect(0, 400, PANEL_W, PANEL_H - 400);
  ellipse(ctx, 110, 528, 130, 26, 'rgba(150,180,220,0.35)');
  ellipse(ctx, 500, 540, 140, 24, 'rgba(150,180,220,0.35)');
  // cabin
  shadow(ctx, 312, 468, 140);
  rrect(ctx, 202, 302, 220, 162, 10, '#8A5A3B', 3.5);
  stroke(ctx, 'rgba(27,39,72,0.35)', 3, (c) => {
    for (const y of [336, 368, 400, 432]) { c.moveTo(206, y); c.lineTo(418, y); }
  });
  poly(ctx, [[182, 308], [312, 208], [442, 308]], '#6E4527', 3.5);
  // roof snow cap; its right patch greys in the twin
  poly(ctx, [[196, 300], [312, 212], [352, 244], [300, 262], [252, 246], [222, 276]], '#F4F8FC', 0);
  poly(ctx, [[352, 244], [428, 300], [386, 306], [340, 272]], spot ? '#B9C9DE' : '#F4F8FC', 0);  // diff: snow patch
  // chimney + smoke rings (one fewer in the twin)
  rrect(ctx, 388, 196, 38, 108, 5, '#9A4A3A', 3);
  rrect(ctx, 382, 186, 50, 16, 6, '#F4F8FC', 3);
  const rings = spot ? 2 : 3;                                // diff: smoke count
  for (let i = 0; i < rings; i++) {
    circle(ctx, 407 + i * 9, 162 - i * 30, 13 + i * 5, 'rgba(234,242,251,0.92)', 2.5);
  }
  // windows: left one turns ice blue
  glow(ctx, 258, 355, 58, spot ? 'rgba(127,209,240,0.55)' : 'rgba(255,200,87,0.6)');
  glow(ctx, 368, 355, 58, 'rgba(255,200,87,0.6)');
  windowPane(ctx, 258, 355, spot ? '#7FD1F0' : '#FFC857');   // diff: window light
  windowPane(ctx, 368, 355, '#FFC857');
  rrect(ctx, 292, 378, 44, 86, 10, '#5E3A22', 3);
  circle(ctx, 314, 410, 11, '#2E7D52', 2.5);                 // wreath
  circle(ctx, 314, 410, 5.5, '#8A5A3B', 0);
  circle(ctx, 314, 399, 3.4, '#E4572E', 0); circle(ctx, 325, 410, 3.4, '#E4572E', 0); circle(ctx, 303, 410, 3.4, '#E4572E', 0);
  circle(ctx, 328, 426, 4, GOLD, 2);
  // big pines flanking; left one gains a red bauble
  pine(ctx, 80, 452, 215);
  pine(ctx, 528, 448, 185);
  for (const [x, y, c] of [[62, 330, '#FFC93C'], [98, 356, '#EF476F'], [74, 392, '#2EE6D6'], [512, 352, '#FFC93C'], [544, 386, '#EF476F']]) {
    circle(ctx, x, y, 7, c, 2);
  }
  if (spot) { circle(ctx, 80, 275, 13, '#E4572E', 3); circle(ctx, 75, 270, 4, 'rgba(255,255,255,0.8)', 0); }  // diff: bauble
  // snowman; his scarf vanishes
  shadow(ctx, 125, 522, 46);
  circle(ctx, 125, 486, 36, '#F4F8FC', 3.5);
  circle(ctx, 125, 428, 25, '#F4F8FC', 3.5);
  poly(ctx, [[125, 428], [158, 436], [125, 440]], '#F2762E', 2.5);
  circle(ctx, 116, 420, 3.2, INK, 0); circle(ctx, 133, 420, 3.2, INK, 0);
  circle(ctx, 125, 476, 4, INK, 0); circle(ctx, 125, 496, 4, INK, 0);
  stroke(ctx, '#6E4527', 5, (c) => { c.moveTo(94, 472); c.lineTo(58, 440); c.moveTo(156, 472); c.lineTo(188, 444); });
  if (!spot) {                                               // diff: scarf gone
    rrect(ctx, 98, 444, 54, 15, 7, '#E4572E', 3);
    rrect(ctx, 136, 456, 15, 34, 6, '#E4572E', 3);
    stroke(ctx, PAPER, 3, (c) => { c.moveTo(106, 444); c.lineTo(106, 459); c.moveTo(124, 444); c.lineTo(124, 459); });
  }
  // fence bottom-right; one post missing in the twin
  stroke(ctx, '#7A4A2B', 6, (c) => { c.moveTo(432, 462); c.lineTo(592, 462); c.moveTo(432, 492); c.lineTo(592, 492); });
  for (let i = 0; i < 6; i++) {
    if (spot && i === 3) continue;                           // diff: fence post count
    const x = 444 + i * 27;
    rrect(ctx, x - 6, 440, 12, 72, 5, '#96683F', 2.5);
    ellipse(ctx, x, 440, 9, 5, '#F4F8FC', 0);
  }
  // footprints from the door, shifted right in the twin
  const shift = spot ? 36 : 0;                               // diff: footprints move
  for (let i = 0; i < 5; i++) {
    const x = 306 - i * 13 + shift, y = 478 + i * 15;
    ellipse(ctx, x - 7, y, 6.5, 10, 'rgba(120,155,200,0.75)');
    ellipse(ctx, x + 8, y + 7, 6.5, 10, 'rgba(120,155,200,0.75)');
  }
  // falling snow, same seed both panels
  const rnd2 = seeded(5505);
  for (let i = 0; i < 46; i++) circle(ctx, 6 + rnd2() * 588, 8 + rnd2() * 540, 1.8 + rnd2() * 2.2, 'rgba(255,255,255,0.85)', 0);
}
function windowPane(ctx, x, y, light) {
  rrect(ctx, x - 26, y - 30, 52, 60, 8, light, 3.5);
  stroke(ctx, INK, 3, (c) => { c.moveTo(x, y - 30); c.lineTo(x, y + 30); c.moveTo(x - 26, y); c.lineTo(x + 26, y); });
  ellipse(ctx, x, y - 34, 30, 8, '#F4F8FC', 0);
}

// ---------- scene 4 · moon greenhouse ----------
function paintMoon(ctx, spot) {
  ctx.fillStyle = grad(ctx, 0, 420, [[0, '#0B1026'], [1, '#1D2A52']]);
  ctx.fillRect(0, 0, PANEL_W, 430);
  const rnd = seeded(6606);
  for (let i = 0; i < 90; i++) circle(ctx, 6 + rnd() * 588, 8 + rnd() * 360, 1.2 + rnd() * 1.9, 'rgba(255,246,229,0.9)', 0);
  star4(ctx, 215, 70, 10); star4(ctx, 395, 130, 8); star4(ctx, 70, 235, 8);
  if (!spot) star4(ctx, 480, 90, 18, '#FFF3C4');             // diff: brightest star vanishes
  // Earth, one continent turns sandy. Coastlines are irregular blobs over a
  // shaded ocean, with wispy cloud streaks and a soft terminator, so it reads
  // as a planet rather than stacked ellipses. Only the main continent's
  // colour branches on variant; every shape is identical in both panels.
  glow(ctx, 105, 105, 96, 'rgba(110,190,255,0.45)');
  ctx.save(); ctx.beginPath(); ctx.arc(105, 105, 52, 0, Math.PI * 2); ctx.clip();
  const ocean = ctx.createRadialGradient(82, 76, 8, 105, 105, 74);
  ocean.addColorStop(0, '#6FC3F2'); ocean.addColorStop(0.55, '#3E8FE0'); ocean.addColorStop(1, '#2563B8');
  ctx.fillStyle = ocean; ctx.fillRect(53, 53, 104, 104);
  // main continent (upper left) — the registered colour difference
  blob(ctx, [[60, 84], [66, 66], [84, 57], [104, 60], [120, 70], [115, 85],
             [103, 90], [105, 106], [92, 115], [81, 103], [68, 99], [59, 94]],
       spot ? '#DFAF52' : '#3FA46A');                                   // diff: continent colour
  blob(ctx, [[74, 74], [88, 66], [100, 72], [94, 86], [96, 99], [86, 102], [78, 88], [71, 82]],
       spot ? '#C9953C' : '#2E8A56');                                   // inland shading follows suit
  // second continent (lower right) and a small island (lower left)
  blob(ctx, [[112, 112], [130, 104], [146, 114], [144, 132], [128, 144],
             [112, 138], [105, 124]], '#3FA46A');
  blob(ctx, [[120, 118], [134, 114], [138, 126], [126, 134], [116, 128]], '#2E8A56');
  blob(ctx, [[56, 120], [70, 112], [82, 120], [78, 136], [62, 140], [53, 130]], '#47B273');
  // polar cap + wispy cloud streaks (thin, broken, never a solid band)
  ellipse(ctx, 105, 53, 19, 6, 'rgba(255,255,255,0.92)');
  ellipse(ctx, 92, 96, 24, 4.5, 'rgba(255,255,255,0.55)');
  ellipse(ctx, 126, 84, 17, 3.8, 'rgba(255,255,255,0.65)');
  ellipse(ctx, 84, 128, 19, 4, 'rgba(255,255,255,0.5)');
  ellipse(ctx, 132, 140, 14, 3.4, 'rgba(255,255,255,0.45)');
  // terminator shading on the lower-right limb + a top-left highlight
  const shade = ctx.createRadialGradient(78, 74, 30, 118, 122, 92);
  shade.addColorStop(0, 'rgba(10,20,60,0)'); shade.addColorStop(1, 'rgba(10,20,60,0.34)');
  ctx.fillStyle = shade; ctx.fillRect(53, 53, 104, 104);
  ellipse(ctx, 80, 72, 17, 9, 'rgba(255,255,255,0.28)');
  ctx.restore();
  ctx.beginPath(); ctx.arc(105, 105, 52, 0, Math.PI * 2);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
  // moon surface
  ctx.fillStyle = grad(ctx, 415, PANEL_H, [[0, '#D8DDE6'], [1, '#A9B2C2']]);
  ctx.beginPath();
  ctx.moveTo(0, 448); ctx.quadraticCurveTo(150, 414, 320, 436);
  ctx.quadraticCurveTo(480, 456, 600, 430); ctx.lineTo(600, PANEL_H); ctx.lineTo(0, PANEL_H);
  ctx.closePath(); ctx.fill();
  crater(ctx, 70, 512, 30); crater(ctx, 520, 532, 36); crater(ctx, 350, 528, 22);
  if (spot) crater(ctx, 255, 515, 24);                       // diff: one more crater
  const rnd2 = seeded(7707);
  for (let i = 0; i < 26; i++) ellipse(ctx, 10 + rnd2() * 580, 452 + rnd2() * 96, 4 + rnd2() * 8, 2.5, 'rgba(90,105,135,0.4)');
  // glass dome greenhouse
  shadow(ctx, 300, 478, 185);
  ctx.beginPath(); ctx.arc(300, 470, 198, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = 'rgba(155,231,224,0.30)'; ctx.fill();
  // plants inside (drawn before the glass sheen)
  plant(ctx, 215, 452, 0.9); plant(ctx, 388, 452, 1.0);
  // tomato vine: five red tomatoes, four in the twin
  stroke(ctx, '#2E7D52', 5, (c) => { c.moveTo(300, 458); c.quadraticCurveTo(292, 400, 300, 352); });
  for (const [x, y, a] of [[272, 392, -0.7], [328, 392, 0.7], [276, 430, -0.5], [326, 430, 0.5]]) {
    ellipse(ctx, x, y, 22, 11, '#4CAF7D', 2.5);
  }
  const tomatoes = [[272, 372], [300, 358], [330, 372], [278, 408], [324, 408]];
  tomatoes.forEach(([x, y], i) => {
    if (spot && i === 1) return;                             // diff: tomato count
    circle(ctx, x, y, 13, '#E4572E', 3);
    circle(ctx, x - 4, y - 4, 3.6, 'rgba(255,255,255,0.75)', 0);
    star4(ctx, x, y - 13, 6, '#2E7D52');
  });
  rrect(ctx, 262, 450, 76, 26, 8, '#B5654D', 3);
  // dome frame + sheen + crack
  ctx.beginPath(); ctx.arc(300, 470, 198, Math.PI, 0);
  ctx.strokeStyle = '#9BE7E0'; ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.arc(300, 470, 198, Math.PI, 0);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  for (const a of [Math.PI * 1.22, Math.PI * 1.5, Math.PI * 1.78]) {
    stroke(ctx, 'rgba(155,231,224,0.75)', 5, (c) => {
      c.moveTo(300 + Math.cos(a) * 196, 470 + Math.sin(a) * 196);
      c.quadraticCurveTo(300 + Math.cos(a) * 90, 470 + Math.sin(a) * 150 - 30, 300, 276);
    });
  }
  stroke(ctx, 'rgba(255,255,255,0.55)', 10, (c) => { c.moveTo(176, 392); c.quadraticCurveTo(196, 322, 252, 292); });
  if (spot) {                                                // diff: crack in the glass
    // Fine spiderweb fracture: a small impact point, thin kinked radial
    // branches, and broken concentric arcs joining them — glass, not graffiti.
    const cx = 405, cy = 315;
    const branches = [
      [[cx, cy], [392, 296], [380, 284]], [[cx, cy], [404, 292], [410, 276]],
      [[cx, cy], [424, 298], [438, 292]], [[cx, cy], [428, 316], [442, 322]],
      [[cx, cy], [420, 334], [430, 348]], [[cx, cy], [402, 338], [396, 354]],
      [[cx, cy], [384, 330], [372, 340]], [[cx, cy], [382, 312], [366, 306]],
    ];
    for (const [lw, colour] of [[3.2, 'rgba(27,39,72,0.35)'], [1.7, 'rgba(255,255,255,0.95)']]) {
      stroke(ctx, colour, lw, (c) => {
        for (const pts of branches) {
          c.moveTo(pts[0][0], pts[0][1]);
          c.lineTo(pts[1][0], pts[1][1]); c.lineTo(pts[2][0], pts[2][1]);
        }
      });
      // broken rings between the radials, offset so they never close neatly
      stroke(ctx, colour, lw * 0.8, (c) => {
        c.arc(cx, cy, 15, -2.6, -0.7); c.moveTo(cx + 14, cy + 6); c.arc(cx, cy, 15, 0.4, 2.2);
        c.moveTo(cx + 24, cy - 12); c.arc(cx, cy, 27, -0.5, 1.1);
        c.moveTo(cx - 20, cy + 18); c.arc(cx, cy, 27, 2.4, 3.9);
      });
    }
    circle(ctx, cx, cy, 3, 'rgba(255,255,255,0.95)', 0);     // impact point
  }
  rrect(ctx, 96, 462, 408, 20, 9, '#8E9BB5', 3);
  // little flag on top of the dome recolours
  stroke(ctx, INK, 5, (c) => { c.moveTo(300, 274); c.lineTo(300, 216); });
  poly(ctx, [[300, 216], [300, 244], [340, 230]], spot ? '#2EC4B6' : '#F2762E', 3);  // diff: flag colour
  circle(ctx, 300, 212, 6, GOLD, 2.5);
  // antenna tower (right); its beacon slides down a rung
  stroke(ctx, '#8E9BB5', 6, (c) => {
    c.moveTo(528, 470); c.lineTo(545, 238); c.lineTo(562, 470);
    c.moveTo(534, 400); c.lineTo(556, 400); c.moveTo(538, 336); c.lineTo(552, 336); c.moveTo(541, 282); c.lineTo(549, 282);
  });
  const beaconY = spot ? 268 : 226;                          // diff: beacon position
  glow(ctx, 545, beaconY, 40, 'rgba(255,90,90,0.6)');
  circle(ctx, 545, beaconY, 11, '#FF4757', 3);
  // astronaut (left); chest badge recolours
  shadow(ctx, 120, 522, 44);
  rrect(ctx, 88, 448, 64, 66, 20, '#F2F5FA', 3.5);
  rrect(ctx, 66, 458, 24, 48, 11, '#C9D4E8', 3);             // backpack
  circle(ctx, 120, 420, 30, '#F2F5FA', 3.5);                 // helmet
  ellipse(ctx, 120, 422, 20, 17, '#2C4A73', 3);              // visor
  ellipse(ctx, 112, 414, 8, 5, 'rgba(255,255,255,0.8)');
  circle(ctx, 120, 455, 12, spot ? '#3E8FE0' : '#E4572E', 3);  // diff: badge colour
  star4(ctx, 120, 455, 6.5, PAPER);
  rrect(ctx, 96, 478, 48, 10, 5, '#C9D4E8', 2.5);
  stroke(ctx, '#F2F5FA', 15, (c) => { c.moveTo(150, 466); c.quadraticCurveTo(176, 452, 182, 428); });
  stroke(ctx, INK, 2.5, (c) => { c.moveTo(150, 466); c.quadraticCurveTo(176, 452, 182, 428); });
  rrect(ctx, 92, 510, 24, 16, 6, '#8E9BB5', 3); rrect(ctx, 126, 510, 24, 16, 6, '#8E9BB5', 3);
  // rover (right); its antenna vanishes
  shadow(ctx, 478, 528, 72);
  if (!spot) {                                               // diff: rover antenna gone
    stroke(ctx, INK, 4, (c) => { c.moveTo(452, 458); c.lineTo(452, 402); });
    circle(ctx, 452, 394, 10, '#FFD166', 3);
    stroke(ctx, 'rgba(255,209,102,0.8)', 3.5, (c) => {
      c.arc(452, 394, 20, -0.7, 0.7); c.moveTo(452 + 30, 394 - 18); c.arc(452, 394, 32, -0.6, 0.6);
    });
  }
  rrect(ctx, 416, 452, 128, 44, 12, '#E8EDF5', 3.5);
  rrect(ctx, 436, 424, 58, 32, 9, '#C9D4E8', 3);
  circle(ctx, 465, 440, 10, '#2C4A73', 3); circle(ctx, 461, 436, 3.4, 'rgba(255,255,255,0.85)', 0);
  rrect(ctx, 500, 464, 34, 18, 6, '#F2C14E', 2.5);
  for (const wx of [440, 482, 524]) {
    circle(ctx, wx, 508, 19, '#5E6B84', 3.5);
    circle(ctx, wx, 508, 8, '#C9D4E8', 2.5);
  }
}
function crater(ctx, x, y, r) {
  ellipse(ctx, x, y, r, r * 0.34, '#98A4BA', 3);
  ellipse(ctx, x, y - 2, r * 0.72, r * 0.22, '#7E8CA6', 0);
}
function plant(ctx, x, yBase, s) {
  rrect(ctx, x - 24 * s, yBase - 24 * s, 48 * s, 26 * s, 7, '#B5654D', 3);
  stroke(ctx, '#2E7D52', 4.5, (c) => { c.moveTo(x, yBase - 22 * s); c.lineTo(x, yBase - 62 * s); });
  for (const [dx, dy, r] of [[-24, -66, 17], [0, -84, 20], [24, -66, 17], [-12, -48, 14], [13, -48, 14]]) {
    circle(ctx, x + dx * s, yBase + dy * s, r * s, '#4CAF7D', 2.5);
  }
  circle(ctx, x - 14 * s, yBase - 74 * s, 5.5 * s, '#FF8FAB', 2);
  circle(ctx, x + 16 * s, yBase - 58 * s, 5.5 * s, '#FFC93C', 2);
}

// ---------- public entry points ----------
const PAINTERS = { harbour: paintHarbour, market: paintMarket, snow: paintSnow, moon: paintMoon };

export function drawScene(ctx, scene, variant) {
  ctx.clearRect(0, 0, PANEL_W, PANEL_H);
  PAINTERS[scene.id](ctx, variant === 'spot');
  // gentle vignette so the twin pictures feel like prints, not screenshots
  const v = ctx.createRadialGradient(300, 270, 240, 300, 280, 470);
  v.addColorStop(0, 'rgba(16,24,43,0)');
  v.addColorStop(1, 'rgba(16,24,43,0.16)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, PANEL_W, PANEL_H);
}

// The gold ring + check badge stamped on both panels for every find.
// scale animates the pop-in; 1 is the resting size shown in screenshots.
export function drawFoundRing(ctx, diff, scale = 1) {
  // Slimmer, slightly smaller ring so the difference itself stays visible
  // inside it; the dark edge + gold core still read at thumbnail size.
  const r = diff.r * 0.88 * scale;
  ctx.beginPath(); ctx.arc(diff.x, diff.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = GOLD_EDGE; ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.arc(diff.x, diff.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(diff.x, diff.y, r - 4.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,246,229,0.5)'; ctx.lineWidth = 1.8; ctx.stroke();
  const bx = diff.x + r * 0.72, by = diff.y - r * 0.72;
  circle(ctx, bx, by, 16, GOLD, 3.5);
  stroke(ctx, INK, 5.5, (c) => { c.moveTo(bx - 8, by + 0.5); c.lineTo(bx - 2.5, by + 6.5); c.lineTo(bx + 8.5, by - 6.5); });
}

// Cyan double pulse for a hint: shows the neighbourhood, not the answer.
export function drawHintPulse(ctx, diff, phase) {
  for (const off of [0, 0.5]) {
    const t = (phase + off) % 1;
    ctx.beginPath(); ctx.arc(diff.x, diff.y, 22 + t * 52, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(46,230,214,${0.95 * (1 - t)})`;
    ctx.lineWidth = 5; ctx.stroke();
  }
  circle(ctx, diff.x, diff.y, 5.5, PAPER, 2.5);
}

export function drawWrongCross(ctx, x, y, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  for (const [colour, lw] of [['#8E2434', 13], ['#FF4757', 8]]) {
    stroke(ctx, colour, lw, (c) => {
      c.moveTo(x - 19, y - 19); c.lineTo(x + 19, y + 19);
      c.moveTo(x + 19, y - 19); c.lineTo(x - 19, y + 19);
    });
  }
  ctx.restore();
}

// Keyboard crosshair, only after the player first touches the arrow keys.
export function drawCrosshair(ctx, x, y) {
  ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,246,229,0.95)'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(27,39,72,0.6)'; ctx.lineWidth = 7;
  ctx.setLineDash([6, 10]); ctx.stroke(); ctx.setLineDash([]);
  circle(ctx, x, y, 4, GOLD, 2);
}
