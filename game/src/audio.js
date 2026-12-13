// Lumen Labyrinth — sound, synthesized live with WebAudio.
// No audio files, no network: every blip is an oscillator shaped here.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function audio() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, when = 0, slideTo = null) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() {
    tone(190, 0.05, 'sine', 0.05);
  },
  crystal() {
    tone(880, 0.12, 'sine', 0.09);
    tone(1318, 0.16, 'sine', 0.07, 0.06);
  },
  key() {
    tone(523, 0.1, 'triangle', 0.1);
    tone(784, 0.14, 'triangle', 0.1, 0.08);
  },
  door() {
    tone(220, 0.25, 'sawtooth', 0.05, 0, 110);
    tone(440, 0.2, 'triangle', 0.07, 0.1);
  },
  locked() {
    tone(140, 0.09, 'square', 0.06);
    tone(120, 0.09, 'square', 0.06, 0.1);
  },
  trap() {
    tone(320, 0.3, 'sawtooth', 0.08, 0, 70);
  },
  echo() {
    tone(660, 0.5, 'sine', 0.06, 0, 1320);
    tone(330, 0.5, 'sine', 0.05, 0.05, 660);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.11));
  },
  click() {
    tone(700, 0.05, 'sine', 0.06);
  },
};
