// Hiệu ứng âm thanh (mặc định tắt): tiếng gió theo v và tiếng bung dù. Không có nhạc nền.
import { S } from './main.js';

let AC = null, wG = null, wF = null, NB = null;

export function sfxInit() {
  if (AC) { AC.resume?.(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = AC.createBufferSource(); s.buffer = NB; s.loop = true;
    wF = AC.createBiquadFilter(); wF.type = 'bandpass'; wF.Q.value = 0.7;
    wG = AC.createGain(); wG.gain.value = 0;
    s.connect(wF).connect(wG).connect(AC.destination); s.start();
  } catch (e) { AC = null; }
}

export function sfxWind(v) {
  if (!AC || !wG) return;
  const on = S.sfx && S.running, t = AC.currentTime;
  wG.gain.setTargetAtTime(on ? Math.min(0.22, v / 50 * 0.22) : 0, t, 0.15);
  wF.frequency.setTargetAtTime(250 + v * 18, t, 0.2);
}

export function sfxPop() {
  if (!S.sfx || !AC) return;
  const t = AC.currentTime;
  const s = AC.createBufferSource(); s.buffer = NB;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  s.connect(f).connect(g).connect(AC.destination); s.start(t); s.stop(t + 0.5);
  const o = AC.createOscillator(), og = AC.createGain();
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.3);
  og.gain.setValueAtTime(0.4, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(og).connect(AC.destination); o.start(t); o.stop(t + 0.4);
}
