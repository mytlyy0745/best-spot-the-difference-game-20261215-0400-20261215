// game-state.js — the rules of Twin Town Spotter, with no DOM in sight.
// main.js feeds it clicks and clock ticks; it answers with events
// ({type:'found'|'wrong'|'clear'|'fail'|'hint'|'tick', ...}) that the
// presentation layer turns into rings, particles, sounds and HUD updates.

import { SCENES } from './scenes-data.js';

export const COMBO_WINDOW = 8;        // seconds to keep a streak alive
export const COMBO_STEPS = [1, 1.5, 2, 2.5, 3];
export const WRONG_TIME_PENALTY = 5;
export const WRONG_SCORE_PENALTY = 30;
export const HINT_SCORE_COST = 50;
export const TOTAL_HINTS = 3;

export class SpotGame {
  constructor() {
    this.resetRun();
  }

  resetRun() {
    this.sceneIdx = 0;
    this.score = 0;
    this.hintsLeft = TOTAL_HINTS;
    this.totalMistakes = 0;
    this.totalHintsUsed = 0;
    this.totalTimeUsed = 0;
    this.startScene(0);
  }

  startScene(idx) {
    this.sceneIdx = idx;
    this.scene = SCENES[idx];
    this.found = new Set();
    this.timeLeft = this.scene.timeLimit;
    this.phase = 'playing';           // playing | paused | clear | fail | done
    this.combo = 1;
    this.comboTimer = 0;
    this.mistakes = 0;
    this.hintUsedHere = false;
    this.scoreAtSceneStart = this.score;
    this.lockout = 0;                 // seconds of input lock after spam-clicking
    this.recentWrongs = [];           // timestamps for the anti-spam rule
    this.lastWholeSecond = Math.ceil(this.timeLeft);
  }

  get remaining() { return this.scene.diffs.length - this.found.size; }
  get foundCount() { return this.found.size; }

  // Judge one click in panel-logical coordinates. Either panel may be
  // clicked; the coordinates mean the same thing on both.
  judgeClick(x, y, nowSec) {
    if (this.phase !== 'playing' || this.lockout > 0) return [];
    let nearest = null, nearestDist = Infinity;
    for (const diff of this.scene.diffs) {
      const d = Math.hypot(x - diff.x, y - diff.y);
      if (d < nearestDist) { nearestDist = d; nearest = diff; }
    }
    if (nearest && nearestDist <= nearest.r + 18) {
      if (this.found.has(nearest.id)) return [];            // re-tapping a ring is free
      return this.registerFind(nearest);
    }
    return this.registerWrong(x, y, nowSec);
  }

  registerFind(diff) {
    this.found.add(diff.id);
    const gained = Math.round(100 * this.combo);
    this.score += gained;
    const events = [{ type: 'found', diff, gained, combo: this.combo }];
    const step = COMBO_STEPS.indexOf(this.combo);
    this.combo = COMBO_STEPS[Math.min(step + 1, COMBO_STEPS.length - 1)];
    this.comboTimer = COMBO_WINDOW;
    if (this.remaining === 0) events.push(this.clearScene());
    return events;
  }

  registerWrong(x, y, nowSec) {
    this.mistakes += 1;
    this.totalMistakes += 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.score = Math.max(0, this.score - WRONG_SCORE_PENALTY);
    this.timeLeft = Math.max(0, this.timeLeft - WRONG_TIME_PENALTY);
    this.recentWrongs = this.recentWrongs.filter((t) => nowSec - t < 5);
    this.recentWrongs.push(nowSec);
    const events = [{ type: 'wrong', x, y }];
    if (this.recentWrongs.length >= 3) {
      this.lockout = 1.5;
      this.recentWrongs = [];
      events.push({ type: 'lockout' });
    }
    if (this.timeLeft <= 0) events.push(this.failScene());
    return events;
  }

  // Spend one of the three run-wide hints on a random unfound difference.
  // The pulse shows the neighbourhood; the player still has to click it.
  useHint(random = Math.random) {
    if (this.phase !== 'playing' || this.hintsLeft <= 0 || this.remaining === 0) return [];
    const unfound = this.scene.diffs.filter((d) => !this.found.has(d.id));
    const diff = unfound[Math.floor(random() * unfound.length)];
    this.hintsLeft -= 1;
    this.totalHintsUsed += 1;
    this.hintUsedHere = true;
    this.score = Math.max(0, this.score - HINT_SCORE_COST);
    return [{ type: 'hint', diff }];
  }

  clearScene() {
    this.phase = this.sceneIdx === SCENES.length - 1 ? 'done' : 'clear';
    const timeBonus = Math.round(this.timeLeft) * 5;
    const flawlessBonus = this.hintUsedHere ? 0 : 200;
    this.score += timeBonus + flawlessBonus;
    this.totalTimeUsed += this.scene.timeLimit - this.timeLeft;
    return {
      type: 'clear', timeBonus, flawlessBonus,
      timeUsed: this.scene.timeLimit - this.timeLeft,
      mistakes: this.mistakes, hintUsed: this.hintUsedHere,
      final: this.phase === 'done',
    };
  }

  failScene() {
    this.phase = 'fail';
    this.totalTimeUsed += this.scene.timeLimit;
    return { type: 'fail', found: this.foundCount, total: this.scene.diffs.length };
  }

  retryScene() {
    this.score = this.scoreAtSceneStart;                    // no farming a failed scene
    this.startScene(this.sceneIdx);
  }

  nextScene() {
    if (this.sceneIdx < SCENES.length - 1) this.startScene(this.sceneIdx + 1);
  }

  togglePause() {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
    return this.phase;
  }

  // Advance the clock; returns tick/fail events for the presentation layer.
  tick(dt) {
    if (this.phase !== 'playing') return [];
    const events = [];
    if (this.lockout > 0) this.lockout = Math.max(0, this.lockout - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.combo = 1; this.comboTimer = 0; }
    }
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const whole = Math.ceil(this.timeLeft);
    if (whole !== this.lastWholeSecond) {
      this.lastWholeSecond = whole;
      if (whole <= 10 && whole > 0) events.push({ type: 'tick', seconds: whole });
    }
    if (this.timeLeft <= 0 && this.remaining > 0) events.push(this.failScene());
    return events;
  }

  // S/A/B/C for the final card: score first, zero hints for the S.
  rating() {
    if (this.score >= 7500 && this.totalHintsUsed === 0) return 'S';
    if (this.score >= 6000) return 'A';
    if (this.score >= 4500) return 'B';
    return 'C';
  }

  verdictLine(clearEvent) {
    if (clearEvent.mistakes === 0 && !clearEvent.hintUsed) return '火眼金睛，这一关没难住你。';
    if (this.timeLeft < 10) return '压哨通关，心跳拉满。';
    if (clearEvent.mistakes >= 3) return '手比眼快，下次慢一点点。';
    if (clearEvent.hintUsed) return '提示用得正是时候。';
    return '稳稳拿下，下一幅图在等你。';
  }
}
