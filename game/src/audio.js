// ASHEN BANNER — audio: every sound is synthesised with WebAudio, no files.
// A low war-drum under the battle, steel on hits, a horn for victory.

let ctx = null;
let muted = false;
let drumTimer = null;

export function setMuted(value) { muted = value; if (muted) stopDrum(); }
export function isMuted() { return muted; }

function ensureCtx() {
  if (muted) return null;
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensureCtx(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator(); const g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, freq = 1200, delay = 0) {
  const ac = ensureCtx(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ac.createGain(); g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { noise(0.12, 0.05, 500); tone(180, 0.1, 'sine', 0.05, 120); },
  hit: () => { noise(0.16, 0.16, 2400); tone(220, 0.14, 'square', 0.05, 90); },
  crit: () => { noise(0.25, 0.2, 3200); tone(880, 0.22, 'sawtooth', 0.07, 220); },
  miss: () => noise(0.18, 0.07, 900),
  heal: () => { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.1); },
  special: () => { tone(392, 0.2, 'triangle', 0.1); tone(587, 0.26, 'triangle', 0.1, null, 0.09); noise(0.3, 0.06, 1800, 0.05); },
  fall: () => tone(160, 0.5, 'sawtooth', 0.09, 45),
  round: () => { tone(98, 0.35, 'sine', 0.16, 60); noise(0.2, 0.08, 300); },
  victory: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, null, i * 0.16)),
  defeat: () => [330, 262, 196, 131].forEach((f, i) => tone(f, 0.45, 'triangle', 0.11, null, i * 0.2)),
};

// A quiet heartbeat drum while a battle runs; stops on mute or game over.
export function startDrum() {
  if (muted || drumTimer) return;
  let beat = 0;
  drumTimer = setInterval(() => {
    if (muted) return;
    tone(beat % 4 === 0 ? 82 : 65, 0.22, 'sine', beat % 4 === 0 ? 0.1 : 0.055, 45);
    beat++;
  }, 950);
}
export function stopDrum() { if (drumTimer) { clearInterval(drumTimer); drumTimer = null; } }
