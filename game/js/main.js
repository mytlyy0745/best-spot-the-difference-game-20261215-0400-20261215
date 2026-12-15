// main.js — presentation layer: HUD, animation loop, effects, cards.
// The rules live in game-state.js, the pictures in scene-renderer.js, the
// sounds in audio-synth.js; this file wires them to the page. The game
// loads straight into scene 1 — no menu between the player and the hunt.

import { SCENES, SHOT_STATES, PANEL_W, PANEL_H } from './scenes-data.js';
import { drawScene, drawFoundRing, drawHintPulse, drawWrongCross, drawCrosshair } from './scene-renderer.js';
import { SpotGame, COMBO_WINDOW } from './game-state.js';
import { SoundBank } from './audio-synth.js';
import { Input } from './input.js';

const $ = (id) => document.getElementById(id);
const els = {
  scenePill: $('scenePill'), counter: $('counter'), counterLabel: $('counterLabel'),
  counterNum: $('counterNum'), counterUnit: $('counterUnit'), counterFrac: $('counterFrac'),
  timer: $('timer'), timerFill: $('timerFill'), score: $('score'),
  hintBtn: $('hintBtn'), hintCount: $('hintCount'),
  pauseBtn: $('pauseBtn'), muteBtn: $('muteBtn'), restartBtn: $('restartBtn'),
  progress: $('progressDots'), levelDots: $('levelDots'),
  comboBox: $('comboBox'), comboLabel: $('comboLabel'), comboFill: $('comboFill'),
  message: $('message'), veil: $('veil'), resumeBtn: $('resumeBtn'),
  overlay: $('overlay'), cardBadge: $('cardBadge'), cardTitle: $('cardTitle'),
  cardLine: $('cardLine'), cardStats: $('cardStats'), cardBtn: $('cardBtn'),
  panels: [$('panelLeft'), $('panelRight')],
  canvases: [$('canvasLeft'), $('canvasRight')],
};
const BACKING = 1.5;                       // canvas pixels per logical pixel
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const game = new SpotGame();
const sound = new SoundBank();
let frozen = false;                        // screenshot states hold the clock
let sceneCache = [null, null];             // pre-painted orig / spot panels
let foundAt = new Map();                   // diff id -> performance.now() of the find
let particles = [];
let floaters = [];
let wrongMark = null;                      // {x, y, side, at}
let hintMark = null;                       // {diff, at} or {diff, phase} when frozen
let cardAction = null;
let lastTimerText = '';

function paintSceneCache() {
  sceneCache = ['orig', 'spot'].map((variant) => {
    const off = document.createElement('canvas');
    off.width = PANEL_W * BACKING;
    off.height = PANEL_H * BACKING;
    const ctx = off.getContext('2d');
    ctx.scale(BACKING, BACKING);
    drawScene(ctx, game.scene, variant);
    return off;
  });
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function setMessage(text, alert = false) {
  els.message.textContent = text;
  els.message.classList.toggle('alert', alert);
}

function syncHud(popCounter = false) {
  els.scenePill.textContent = `第 ${game.sceneIdx + 1} 关 · ${game.scene.name}`;
  const left = game.remaining;
  els.counterLabel.textContent = left === 1 ? '只剩最后' : left === 0 ? '全部' : '还剩';
  els.counterNum.textContent = left === 0 ? '✓' : String(left);
  els.counterUnit.textContent = left === 0 ? '找到！' : '处';
  els.counterFrac.textContent = `${game.foundCount} / ${game.scene.diffs.length}`;
  els.counter.classList.toggle('last-one', left === 1);
  if (popCounter) {
    els.counterNum.classList.remove('pop');
    void els.counterNum.offsetWidth;
    els.counterNum.classList.add('pop');
  }
  els.score.textContent = game.score.toLocaleString('en-US');
  els.hintCount.textContent = String(game.hintsLeft);
  els.hintBtn.disabled = game.hintsLeft <= 0 || game.phase !== 'playing';
  els.progress.innerHTML = game.scene.diffs
    .map((d) => `<span class="dot${game.found.has(d.id) ? ' found' : ''}"></span>`).join('');
  els.levelDots.innerHTML = SCENES.map((_, i) =>
    `<span class="lv${i < game.sceneIdx || game.phase === 'done' ? ' done' : i === game.sceneIdx ? ' now' : ''}"></span>`).join('');
  syncClockHud();
}

function syncClockHud() {
  const text = fmtTime(game.timeLeft);
  if (text !== lastTimerText) { els.timer.textContent = text; lastTimerText = text; }
  const frac = game.timeLeft / game.scene.timeLimit;
  els.timerFill.style.width = `${Math.max(0, frac * 100)}%`;
  const urgent = game.timeLeft <= 15 && game.phase === 'playing';
  els.timer.classList.toggle('urgent', urgent);
  els.timerFill.classList.toggle('urgent', urgent);
  els.comboLabel.textContent = `连击 ×${game.combo}`;
  els.comboFill.style.width = `${(game.comboTimer / COMBO_WINDOW) * 100}%`;
  els.comboBox.classList.toggle('hot', game.combo > 1);
}

// ---------- effects ----------
function burst(diff) {
  if (reducedMotion) return;
  const colours = ['#FFC93C', '#2EE6D6', '#FF8FAB', '#FFF6E5'];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + Math.random() * 0.4;
    particles.push({
      x: diff.x, y: diff.y,
      vx: Math.cos(a) * (55 + Math.random() * 70),
      vy: Math.sin(a) * (55 + Math.random() * 70) - 34,
      r: 3.5 + Math.random() * 3.5,
      colour: colours[i % colours.length],
      at: performance.now(),
    });
  }
}

function floater(x, y, text, colour) {
  floaters.push({ x, y, text, colour, at: performance.now() });
}

function ringScale(diff, now) {
  const age = (now - (foundAt.get(diff.id) ?? -1e9)) / 1000;
  if (age > 0.38) return 1;
  const t = age / 0.38;                                     // easeOutBack pop-in
  const c = 1.9;
  return 0.55 + 0.45 * (1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2));
}

function drawPanel(side, now) {
  const ctx = els.canvases[side].getContext('2d');
  ctx.setTransform(BACKING, 0, 0, BACKING, 0, 0);
  ctx.drawImage(sceneCache[side], 0, 0, PANEL_W, PANEL_H);
  for (const diff of game.scene.diffs) {
    if (game.found.has(diff.id)) {
      drawFoundRing(ctx, diff, ringScale(diff, now));
    } else if (game.phase === 'fail') {
      ctx.beginPath(); ctx.arc(diff.x, diff.y, diff.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(120,135,170,0.95)'; ctx.lineWidth = 5;
      ctx.setLineDash([11, 9]); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (hintMark && side === 1) {
    const phase = hintMark.phase ?? (((now - hintMark.at) / 900) % 1);
    drawHintPulse(ctx, hintMark.diff, phase);
  }
  if (wrongMark && wrongMark.side === side) {
    const age = (now - wrongMark.at) / 1000;
    if (age < 0.95) drawWrongCross(ctx, wrongMark.x, wrongMark.y, age < 0.6 ? 1 : 1 - (age - 0.6) / 0.35);
  }
  for (const p of particles) {
    const age = (now - p.at) / 1000;
    if (age > 0.62) continue;
    ctx.globalAlpha = 1 - age / 0.62;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 130 * age * age, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.colour; ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (side === 1) {
    for (const f of floaters) {
      const age = (now - f.at) / 1000;
      if (age > 1.05) continue;
      ctx.globalAlpha = 1 - age / 1.05;
      ctx.font = '700 30px "Arial Rounded MT Bold", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = '#1B2748';
      const y = f.y - 52 - age * 46;
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.colour; ctx.fillText(f.text, f.x, y);
      ctx.globalAlpha = 1;
    }
    if (input.crosshair && game.phase === 'playing') drawCrosshair(ctx, input.crosshair.x, input.crosshair.y);
  }
}

// ---------- event handling ----------
function handleEvents(events, side = 1) {
  for (const ev of events) {
    if (ev.type === 'found') {
      foundAt.set(ev.diff.id, performance.now());
      burst(ev.diff);
      floater(ev.diff.x, ev.diff.y, `+${ev.gained}`, '#FFC93C');
      if (game.remaining > 0) sound.found();
      setMessage(game.remaining === 1
        ? `找到了：${ev.diff.label} · 只剩最后 1 处！`
        : `找到了：${ev.diff.label} · 还剩 ${game.remaining} 处`);
      syncHud(true);
    } else if (ev.type === 'wrong') {
      wrongMark = { x: ev.x, y: ev.y, side, at: performance.now() };
      floater(ev.x, ev.y, '−5s', '#FF4757');
      sound.wrong();
      setMessage('这里一样哦，−5 秒、−30 分', true);
      if (!reducedMotion) {
        els.panels[side].classList.remove('shake');
        void els.panels[side].offsetWidth;
        els.panels[side].classList.add('shake');
      }
      syncHud();
    } else if (ev.type === 'lockout') {
      setMessage('慢慢看，别乱点——先停 1.5 秒', true);
    } else if (ev.type === 'hint') {
      hintMark = { diff: ev.diff, at: performance.now() };
      sound.hint();
      setMessage('青圈附近藏着一处，−50 分');
      syncHud();
    } else if (ev.type === 'tick') {
      sound.tick(ev.seconds <= 3);
    } else if (ev.type === 'clear') {
      sound.win();
      syncHud(true);
      setTimeout(() => showClearCard(ev), 850);
    } else if (ev.type === 'fail') {
      sound.timeUp();
      syncHud();
      setTimeout(() => showFailCard(ev), 650);
    }
  }
}

function statRows(rows) {
  els.cardStats.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}

function showClearCard(ev) {
  if (ev.final) {
    els.cardBadge.textContent = game.rating();
    els.cardTitle.textContent = '四关全清！';
    els.cardLine.textContent = game.verdictLine(ev);
    statRows([
      ['总分', game.score.toLocaleString('en-US')],
      ['总用时', fmtTime(game.totalTimeUsed)],
      ['点错', `${game.totalMistakes} 次`],
      ['提示', `${game.totalHintsUsed} 次`],
      ['评级', `${game.rating()} 级`],
    ]);
    els.cardBtn.textContent = '再来一局';
    cardAction = () => { game.resetRun(); enterScene('next'); };
  } else {
    els.cardBadge.textContent = '★';
    els.cardTitle.textContent = `${game.scene.name} · 全部找到！`;
    els.cardLine.textContent = game.verdictLine(ev);
    statRows([
      ['本关用时', fmtTime(ev.timeUsed)],
      ['时间奖励', `+${ev.timeBonus}`],
      ...(ev.flawlessBonus ? [['无提示奖励', `+${ev.flawlessBonus}`]] : []),
      ['点错', `${ev.mistakes} 次`],
      ['总分', game.score.toLocaleString('en-US')],
    ]);
    els.cardBtn.textContent = '下一关';
    cardAction = () => { game.nextScene(); enterScene('next'); };
  }
  els.overlay.hidden = false;
}

function showFailCard(ev) {
  els.cardBadge.textContent = '◷';
  els.cardTitle.textContent = '时间到！';
  els.cardLine.textContent = '没找到的已经用灰圈标出来了——再试一次？';
  statRows([
    ['已找到', `${ev.found} / ${ev.total}`],
    ['点错', `${game.mistakes} 次`],
    ['总分', game.score.toLocaleString('en-US')],
  ]);
  els.cardBtn.textContent = '重试本关';
  cardAction = () => { game.retryScene(); enterScene('restart'); };
  els.overlay.hidden = false;
}

function enterScene(soundKind) {
  els.overlay.hidden = true;
  els.veil.hidden = true;
  foundAt = new Map();
  particles = []; floaters = []; wrongMark = null; hintMark = null;
  paintSceneCache();
  setMessage(`第 ${game.sceneIdx + 1} 关「${game.scene.name}」：找出 ${game.scene.diffs.length} 处不同`);
  syncHud();
  if (soundKind) sound.ui(soundKind);
}

// ---------- wiring ----------
const input = new Input(els.canvases[0], els.canvases[1], {
  onAnyGesture: () => sound.unlock(),
  onPick: (x, y, side) => { if (!frozen) handleEvents(game.judgeClick(x, y, performance.now() / 1000), side); },
  onHint: () => { if (!frozen) handleEvents(game.useHint()); },
  onPause: () => togglePause(),
  onRestart: () => restart(),
  onMute: () => toggleMute(),
});

function togglePause() {
  if (frozen) return;
  const phase = game.togglePause();
  els.veil.hidden = phase !== 'paused';
  sound.ui(phase === 'paused' ? 'pause' : 'resume');
  syncHud();
}
function restart() {
  if (frozen) return;
  if (game.phase === 'done') game.resetRun();
  else game.retryScene();
  enterScene('restart');
}
function toggleMute() {
  sound.unlock();
  sound.setMuted(!sound.muted);
  els.muteBtn.classList.toggle('off', sound.muted);
  els.muteBtn.textContent = sound.muted ? '✕' : '♪';
}

els.hintBtn.addEventListener('click', () => { sound.unlock(); if (!frozen) handleEvents(game.useHint()); });
els.pauseBtn.addEventListener('click', () => { sound.unlock(); togglePause(); });
els.resumeBtn.addEventListener('click', () => { sound.unlock(); togglePause(); });
els.muteBtn.addEventListener('click', toggleMute);
els.restartBtn.addEventListener('click', () => { sound.unlock(); restart(); });
els.cardBtn.addEventListener('click', () => { sound.unlock(); if (cardAction) cardAction(); });

// ---------- screenshot states (?shot=cover|market|snow|moon) ----------
function applyShotState(name) {
  const shot = SHOT_STATES[name];
  if (!shot) return false;
  frozen = true;
  game.startScene(shot.scene);
  game.score = shot.score;
  game.hintsLeft = shot.hintsLeft;
  game.timeLeft = shot.timeLeft;
  game.combo = shot.combo;
  game.comboTimer = 5.2;
  for (const id of shot.found) {
    game.found.add(id);
    foundAt.set(id, -1e9);                                  // rings at rest, no pop
  }
  if (shot.hintOn) {
    hintMark = { diff: game.scene.diffs.find((d) => d.id === shot.hintOn), phase: 0.32 };
    setMessage('提示：右图青圈附近藏着一处');
  } else {
    setMessage('点击任意一幅图里不同的地方');
  }
  paintSceneCache();
  syncHud();
  return true;
}

// ---------- boot + loop ----------
const shotName = new URLSearchParams(window.location.search).get('shot');
if (!applyShotState(shotName)) {
  paintSceneCache();
  setMessage('点击任意一幅图里不同的地方，点错 −5 秒');
  syncHud();
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!frozen) {
    handleEvents(game.tick(dt));
    input.update(dt);
    if (hintMark && now - hintMark.at > 2700) hintMark = null;
    particles = particles.filter((p) => now - p.at < 700);
    floaters = floaters.filter((f) => now - f.at < 1150);
    syncClockHud();
  }
  drawPanel(0, now);
  drawPanel(1, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
