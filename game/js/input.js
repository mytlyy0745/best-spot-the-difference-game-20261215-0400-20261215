// input.js — mouse, touch and keyboard, normalised to panel coordinates.
// A click on either picture means the same thing, so both canvases report
// positions in the shared 600x560 logical space and the rules never care
// which side was touched. The keyboard crosshair lives on the right panel
// and only appears once the player first presses an arrow key.

import { PANEL_W, PANEL_H } from './scenes-data.js';

export function panelPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * PANEL_W,
    y: ((clientY - rect.top) / rect.height) * PANEL_H,
  };
}

export class Input {
  // handlers: onPick(x, y), onHint(), onPause(), onRestart(), onMute(), onAnyGesture()
  constructor(leftCanvas, rightCanvas, handlers) {
    this.handlers = handlers;
    this.crosshair = null;            // {x, y} once keyboard play begins
    this.keysDown = new Set();

    [leftCanvas, rightCanvas].forEach((canvas, side) => {
      canvas.addEventListener('pointerdown', (event) => {
        handlers.onAnyGesture();
        const p = panelPoint(canvas, event.clientX, event.clientY);
        if (p.x >= 0 && p.x <= PANEL_W && p.y >= 0 && p.y <= PANEL_H) handlers.onPick(p.x, p.y, side);
      });
    });

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      handlers.onAnyGesture();
      if (key === 'h') return handlers.onHint();
      if (key === 'p' || key === 'escape') return handlers.onPause();
      if (key === 'r') return handlers.onRestart();
      if (key === 'm') return handlers.onMute();
      if ((key === 'enter' || key === ' ') && this.crosshair) {
        return handlers.onPick(this.crosshair.x, this.crosshair.y, 1);
      }
      if (this.isMoveKey(key)) {
        if (!this.crosshair) this.crosshair = { x: PANEL_W / 2, y: PANEL_H / 2 };
        this.keysDown.add(key);
        this.stepCrosshair(1);        // immediate step; held keys glide in update()
      }
    });
    window.addEventListener('keyup', (event) => this.keysDown.delete(event.key.toLowerCase()));
  }

  isMoveKey(key) {
    return ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key);
  }

  stepCrosshair(scale) {
    if (!this.crosshair) return;
    const step = 13 * scale;
    const k = this.keysDown;
    if (k.has('arrowleft') || k.has('a')) this.crosshair.x -= step;
    if (k.has('arrowright') || k.has('d')) this.crosshair.x += step;
    if (k.has('arrowup') || k.has('w')) this.crosshair.y -= step;
    if (k.has('arrowdown') || k.has('s')) this.crosshair.y += step;
    this.crosshair.x = Math.min(PANEL_W - 8, Math.max(8, this.crosshair.x));
    this.crosshair.y = Math.min(PANEL_H - 8, Math.max(8, this.crosshair.y));
  }

  // Held keys glide the crosshair; called once per animation frame.
  update(dt) {
    if (this.crosshair && this.keysDown.size > 0) this.stepCrosshair(dt * 22);
  }
}
