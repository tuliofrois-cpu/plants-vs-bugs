let _ctx: AudioContext | null = null;

function ctx(): AudioContext {
  if (!_ctx) _ctx = new AudioContext();
  if (_ctx.state === "suspended") _ctx.resume();
  return _ctx;
}

// C4 = 261.63 Hz; semitones offset from C4
function hz(semitones: number): number {
  return 261.63 * Math.pow(2, semitones / 12);
}

function tone(
  freq: number,
  start: number,
  dur: number,
  vol = 0.25,
  type: OscillatorType = "sine",
  endFreq?: number,
) {
  const c = ctx();
  const osc  = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.connect(gain);
  gain.connect(c.destination);
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  }
  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.start(start);
  osc.stop(start + dur + 0.01);
}

function noise(start: number, dur: number, vol = 0.3) {
  const c   = ctx();
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const ch  = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1);
  const src  = c.createBufferSource();
  const gain = c.createGain();
  src.buffer = buf;
  src.connect(gain);
  gain.connect(c.destination);
  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.start(start);
}

// ── Public sounds ──────────────────────────────────────────────────────────

export function playBugDeath() {
  const now = ctx().currentTime;
  tone(600, now, 0.08, 0.18, "sine", 150);
}

export function playTowerDamage() {
  const now = ctx().currentTime;
  tone(70, now, 0.28, 0.35, "sawtooth", 35);
  noise(now, 0.12, 0.25);
}

export function playPlantPlaced() {
  const now = ctx().currentTime;
  tone(400, now,        0.07, 0.2, "sine");
  tone(640, now + 0.07, 0.09, 0.2, "sine");
}

export function playWaveStart(wave: number) {
  const now = ctx().currentTime;
  // Simple ascending arpeggio; pitch rises slightly each wave
  const base = hz(wave - 1);
  tone(base,          now,        0.10, 0.22, "square");
  tone(base * 1.26,   now + 0.10, 0.10, 0.22, "square");
  tone(base * 1.498,  now + 0.20, 0.14, 0.22, "square");
}

export function playWin() {
  const now = ctx().currentTime;
  tone(hz(0),  now,        0.12, 0.28, "sine");
  tone(hz(4),  now + 0.12, 0.12, 0.28, "sine");
  tone(hz(7),  now + 0.24, 0.12, 0.28, "sine");
  tone(hz(12), now + 0.36, 0.35, 0.30, "sine");
}

export function playWeatherStart(type: "sol" | "tempestade" | "geada") {
  const now = ctx().currentTime;
  if (type === "sol") {
    tone(hz(7),  now,        0.10, 0.20, "sine");
    tone(hz(12), now + 0.10, 0.15, 0.22, "sine");
  } else if (type === "tempestade") {
    noise(now, 0.25, 0.22);
    tone(60, now, 0.25, 0.18, "sawtooth", 90);
  } else {
    tone(hz(12), now,        0.12, 0.18, "sine", hz(0));
    tone(hz(7),  now + 0.12, 0.12, 0.16, "sine", hz(-3));
  }
}

export function playGameOver() {
  const now = ctx().currentTime;
  tone(hz(12), now,        0.18, 0.28, "sine");
  tone(hz(6),  now + 0.18, 0.18, 0.28, "sine");
  tone(hz(0),  now + 0.36, 0.45, 0.28, "sine", hz(-4));
}
