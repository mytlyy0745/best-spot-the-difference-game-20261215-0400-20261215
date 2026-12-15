// audio-synth.js — every sound is synthesised with WebAudio; no audio files.
// The context is created on the first user gesture, so the game is silent
// (and warning-free) until the player actually touches it. M or the speaker
// button mutes through a short gain ramp so nothing ever clicks or booms.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.lastWrongAt = 0;
    this.comboSteps = 0;      // pitch ladder for consecutive finds
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; /* no audio: the game plays on silently */ }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.8, t + 0.05);
    }
  }

  // one enveloped oscillator note; freq may glide to freqEnd
  note({ freq, freqEnd = null, type = 'triangle', at = 0, dur = 0.3, gain = 0.15, attack = 0.005 }) {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env); env.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  // bright rising arpeggio; consecutive finds climb the ladder (+2 semitones,
  // capped at +8) so a hot streak literally sounds hotter
  found() {
    const lift = Math.pow(2, Math.min(this.comboSteps, 4) * 2 / 12);
    this.comboSteps += 1;
    const notes = [[523.25, 0, 0.28], [659.25, 0.07, 0.28], [783.99, 0.14, 0.32], [1046.5, 0.21, 0.45]];
    for (const [f, at, dur] of notes) {
      this.note({ freq: f * lift, at, dur, gain: 0.16, type: at > 0.2 ? 'sine' : 'triangle' });
      this.note({ freq: f * lift * 2, at, dur: dur / 2, gain: 0.04, type: 'sine' });  // glassy overtone
    }
  }

  wrong() {
    const now = performance.now();
    if (now - this.lastWrongAt < 120) return;               // no machine-gun buzz
    this.lastWrongAt = now;
    this.comboSteps = 0;
    if (!this.ctx) return;
    for (const detune of [-6, 6]) {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      osc.type = 'sawtooth'; osc.detune.value = detune;
      osc.frequency.setValueAtTime(150, t0);
      osc.frequency.exponentialRampToValueAtTime(92, t0 + 0.22);
      filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 0.8;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(0.055, t0 + 0.008);
      env.gain.setValueAtTime(0.055, t0 + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      osc.connect(filter); filter.connect(env); env.connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.3);
    }
  }

  hint() {
    for (const [f, at, dur, g] of [[880, 0, 0.5, 0.12], [1318.51, 0.12, 0.6, 0.1], [1760, 0.24, 0.7, 0.07]]) {
      this.note({ freq: f, at, dur, gain: g, type: 'sine', attack: 0.01 });
    }
    this.note({ freq: 600, freqEnd: 1400, dur: 0.35, gain: 0.04, type: 'sine', attack: 0.02 });
  }

  tick(urgent) {
    this.note({ freq: urgent ? 1318.51 : 987.77, dur: urgent ? 0.09 : 0.06, gain: urgent ? 0.1 : 0.06, type: 'sine', attack: 0.003 });
    if (urgent) this.note({ freq: 659.25, dur: 0.09, gain: 0.04, type: 'sine', attack: 0.003 });
  }

  win() {
    this.comboSteps = 0;
    const notes = [[523.25, 0], [659.25, 0.13], [783.99, 0.26], [1046.5, 0.39], [1318.51, 0.55], [1567.98, 0.71]];
    for (const [f, at] of notes) {
      this.note({ freq: f, at, dur: at > 0.5 ? 0.8 : 0.32, gain: 0.15, type: at > 0.5 ? 'sine' : 'triangle' });
    }
    for (const f of [523.25, 659.25, 783.99]) {             // closing chord pad
      this.note({ freq: f, at: 0.71, dur: 1.0, gain: 0.05, type: 'sine', attack: 0.05 });
    }
  }

  timeUp() {
    this.comboSteps = 0;
    for (const [f, at] of [[392, 0], [329.63, 0.16], [261.63, 0.32]]) {
      this.note({ freq: f, at, dur: 0.35, gain: 0.13 });
    }
  }

  ui(kind) {
    const two = { next: [523.25, 783.99], restart: [783.99, 523.25] }[kind];
    if (two) {
      this.note({ freq: two[0], dur: 0.22, gain: 0.08 });
      this.note({ freq: two[1], at: 0.08, dur: 0.22, gain: 0.08 });
    } else {
      this.note({ freq: kind === 'resume' ? 587.33 : 440, dur: 0.08, gain: 0.05, type: 'sine' });
    }
  }
}
