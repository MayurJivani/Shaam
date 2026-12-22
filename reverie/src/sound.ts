import { useSyncExternalStore } from 'react';

// Synthesised with Web Audio: no sound files to license, nothing autoplays; sounds follow game events only.
let ctx: AudioContext | null = null;
let on = localStorage.getItem('reverie:sound') !== 'off';
const subs = new Set<() => void>();

export const useSound = () => useSyncExternalStore(cb => (subs.add(cb), () => subs.delete(cb)), () => on);
export function toggleSound() {
  on = !on;
  localStorage.setItem('reverie:sound', on ? 'on' : 'off');
  subs.forEach(f => f());
  if (on) play('select');
}

function tone(freq: number, at: number, dur: number, type: OscillatorType, gain: number, bend = 1) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * bend, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function noise(at: number, dur: number, gain: number) {
  const c = ctx!, len = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1800;
  s.buffer = b; g.gain.value = gain;
  s.connect(f).connect(g).connect(c.destination);
  s.start(c.currentTime + at);
}

export type Sfx = 'join' | 'select' | 'submit' | 'vote' | 'tick' | 'reveal' | 'correct' | 'wrong' | 'score' | 'victory';
export function play(s: Sfx) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    if (s === 'join') { tone(523, 0, .12, 'square', .05); tone(784, .09, .18, 'square', .05); }
    if (s === 'select') tone(880, 0, .07, 'triangle', .08, 1.3);
    if (s === 'submit') { noise(0, .18, .25); tone(220, 0, .2, 'triangle', .12, .5); }
    if (s === 'vote') { tone(660, 0, .08, 'square', .04); tone(990, .06, .1, 'square', .04); }
    if (s === 'tick') tone(1200, 0, .05, 'sine', .05);
    if (s === 'reveal') { noise(0, .35, .3); [392, 523, 659, 784].forEach((f, i) => tone(f, .05 + i * .08, .35, 'sawtooth', .03)); }
    if (s === 'correct') [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .07, .25, 'triangle', .07));
    if (s === 'wrong') { tone(220, 0, .25, 'sawtooth', .05, .7); tone(165, .2, .35, 'sawtooth', .05, .7); }
    if (s === 'score') tone(988, 0, .12, 'square', .04, 1.5);
    if (s === 'victory') [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, i * .12, .4, 'square', .045));
  } catch { /* audio is a nicety; never break the game for it */ }
}
