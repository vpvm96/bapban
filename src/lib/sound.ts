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

/** Victory fanfare chord progression */
export function playWinnerFanfare(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const now = ctx.currentTime + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.56);
  });
}
