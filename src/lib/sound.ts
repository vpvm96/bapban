// Web Audio API based game-grade sound effects (LoL ban/lock-in inspired, zero external assets)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

/** Heavy LoL-style BAN slam: sub-bass thud + metallic slash */
export function playBanSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Layer 1: Deep sub-bass impact slam
  const subOsc = ctx.createOscillator();
  const subGain = ctx.createGain();
  subOsc.type = 'sawtooth';
  subOsc.frequency.setValueAtTime(145, now);
  subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

  subGain.gain.setValueAtTime(0.32, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(420, now);
  lowpass.frequency.exponentialRampToValueAtTime(90, now + 0.3);

  subOsc.connect(lowpass);
  lowpass.connect(subGain);
  subGain.connect(ctx.destination);
  subOsc.start(now);
  subOsc.stop(now + 0.36);

  // Layer 2: Metallic blade / lock clang
  const clangOsc = ctx.createOscillator();
  const clangGain = ctx.createGain();
  clangOsc.type = 'triangle';
  clangOsc.frequency.setValueAtTime(620, now);
  clangOsc.frequency.exponentialRampToValueAtTime(180, now + 0.12);

  clangGain.gain.setValueAtTime(0.18, now);
  clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  clangOsc.connect(clangGain);
  clangGain.connect(ctx.destination);
  clangOsc.start(now);
  clangOsc.stop(now + 0.15);
}

/** Energy barrier shatter sound when a duplicate-pick shield absorbs a BAN */
export function playShieldBreakSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const freqs = [980, 740, 520];
  freqs.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + i * 0.035;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    osc.frequency.exponentialRampToValueAtTime(f * 0.45, start + 0.16);

    gain.gain.setValueAtTime(0.16, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.19);
  });
}

/** Crisp Hextech champion select / lock-in click */
export function playPickSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [523.25, 783.99].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.03;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(idx === 0 ? 0.11 : 0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.13);
  });
}

/** Heavy game-style Champion Lock-In confirmation: sub-bass slam + metallic lock + resonant fifth chord */
export function playWinnerFanfare(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // 1. Sub-bass Lock-In slam
  const subOsc = ctx.createOscillator();
  const subGain = ctx.createGain();
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(120, now);
  subOsc.frequency.exponentialRampToValueAtTime(42, now + 0.32);
  subGain.gain.setValueAtTime(0.32, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
  subOsc.connect(subGain);
  subGain.connect(ctx.destination);
  subOsc.start(now);
  subOsc.stop(now + 0.44);

  // 2. Crisp Hextech metallic lock click
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = 'triangle';
  clickOsc.frequency.setValueAtTime(880, now + 0.04);
  clickOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.12);
  clickGain.gain.setValueAtTime(0.14, now + 0.04);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.start(now + 0.04);
  clickOsc.stop(now + 0.17);

  // 3. Resonant Hextech power chord (D3 + A3 + D4 + F#4)
  const chord = [146.83, 220.0, 293.66, 369.99];
  chord.forEach((freq, idx) => {
    const start = now + 0.12 + idx * 0.025;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = idx < 2 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, start);
    filter.frequency.exponentialRampToValueAtTime(420, start + 0.85);

    gain.gain.setValueAtTime(idx < 2 ? 0.09 : 0.11, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.92);
  });
}
