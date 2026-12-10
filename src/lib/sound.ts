// Cinematic Web Audio API sound engine inspired by League of Legends (Hextech / Orchestral Brass / Arena Reverb)

let audioCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let reverbInput: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function createArenaImpulseResponse(ctx: AudioContext, duration = 2.4, decay = 2.8): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      // Warm hall tail: exponentially decaying smoothed noise with subtle early reflection bloom
      const white = Math.random() * 2 - 1;
      lastOut = lastOut * 0.72 + white * 0.28;
      const env = Math.pow(1 - t, decay);
      const preDelay = i < sampleRate * 0.018 ? i / (sampleRate * 0.018) : 1;
      data[i] = lastOut * env * preDelay * 0.9;
    }
  }
  return impulse;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 2.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

interface SoundEngine {
  ctx: AudioContext;
  dry: GainNode;
  wet: GainNode;
}

function getSoundEngine(): SoundEngine | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;

    if (!audioCtx) {
      audioCtx = new AudioContextClass();

      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, audioCtx.currentTime);
      compressor.knee.setValueAtTime(18, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(6, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.005, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.22, audioCtx.currentTime);

      const masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.92, audioCtx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(audioCtx.destination);

      // Dry bus
      masterBus = audioCtx.createGain();
      masterBus.gain.setValueAtTime(0.85, audioCtx.currentTime);
      masterBus.connect(compressor);

      // Arena Hall Reverb bus
      reverbInput = audioCtx.createGain();
      reverbInput.gain.setValueAtTime(0.6, audioCtx.currentTime);

      const convolver = audioCtx.createConvolver();
      convolver.buffer = createArenaImpulseResponse(audioCtx, 2.5, 2.7);

      const reverbTone = audioCtx.createBiquadFilter();
      reverbTone.type = 'lowpass';
      reverbTone.frequency.setValueAtTime(3400, audioCtx.currentTime);

      reverbInput.connect(convolver);
      convolver.connect(reverbTone);
      reverbTone.connect(compressor);
    }

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }

    if (!masterBus || !reverbInput) return null;
    return { ctx: audioCtx, dry: masterBus, wet: reverbInput };
  } catch {
    return null;
  }
}

/** Connect a node to both dry bus and arena reverb send */
function routeToArena(node: AudioNode, engine: SoundEngine, wetAmount = 0.45): void {
  node.connect(engine.dry);
  if (wetAmount > 0) {
    const send = engine.ctx.createGain();
    send.gain.setValueAtTime(wetAmount, engine.ctx.currentTime);
    node.connect(send);
    send.connect(engine.wet);
  }
}

/** Synthesize a lush detuned orchestral horn / brass voice */
function playBrassVoice(
  engine: SoundEngine,
  freq: number,
  start: number,
  duration: number,
  options: {
    volume?: number;
    attack?: number;
    peakCutoff?: number;
    endCutoff?: number;
    wet?: number;
    detuneSpread?: number;
  } = {}
): void {
  const { ctx } = engine;
  const volume = options.volume ?? 0.12;
  const attack = options.attack ?? 0.06;
  const peakCutoff = options.peakCutoff ?? 1900;
  const endCutoff = options.endCutoff ?? 420;
  const wet = options.wet ?? 0.55;
  const spread = options.detuneSpread ?? 8;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.4, start);
  filter.frequency.setValueAtTime(Math.max(180, endCutoff * 0.6), start);
  filter.frequency.exponentialRampToValueAtTime(peakCutoff, start + attack * 1.4);
  filter.frequency.exponentialRampToValueAtTime(endCutoff, start + duration);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(volume, start + attack);
  amp.gain.setValueAtTime(volume * 0.88, start + Math.max(attack + 0.02, duration * 0.52));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  filter.connect(amp);
  routeToArena(amp, engine, wet);

  const detunes = [-spread, 0, spread];
  detunes.forEach((cents) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);
    osc.detune.setValueAtTime(cents, start);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  });
}

/** Filtered noise burst for timpani skin, steel slam, cymbal swell, or crystal shatter */
function playNoiseLayer(
  engine: SoundEngine,
  start: number,
  duration: number,
  options: {
    filterType: BiquadFilterType;
    startFreq: number;
    endFreq: number;
    q?: number;
    volume: number;
    attack?: number;
    wet?: number;
  }
): void {
  const { ctx } = engine;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.Q.setValueAtTime(options.q ?? 1.2, start);
  filter.frequency.setValueAtTime(options.startFreq, start);
  filter.frequency.exponentialRampToValueAtTime(options.endFreq, start + duration);

  const gain = ctx.createGain();
  const attack = options.attack ?? 0.008;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(options.volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  src.connect(filter);
  filter.connect(gain);
  routeToArena(gain, engine, options.wet ?? 0.5);

  src.start(start);
  src.stop(start + duration + 0.04);
}

/** Deep cinematic war-drum / timpani hit */
function playWarDrum(
  engine: SoundEngine,
  start: number,
  options: {
    startFreq?: number;
    endFreq?: number;
    volume?: number;
    duration?: number;
    wet?: number;
  } = {}
): void {
  const { ctx } = engine;
  const startFreq = options.startFreq ?? 112;
  const endFreq = options.endFreq ?? 34;
  const volume = options.volume ?? 0.42;
  const duration = options.duration ?? 0.95;

  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(startFreq, start);
  sub.frequency.exponentialRampToValueAtTime(endFreq, start + 0.24);
  sub.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq * 0.85), start + duration);

  subGain.gain.setValueAtTime(0.0001, start);
  subGain.gain.linearRampToValueAtTime(volume, start + 0.008);
  subGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  sub.connect(subGain);
  routeToArena(subGain, engine, options.wet ?? 0.45);
  sub.start(start);
  sub.stop(start + duration + 0.05);

  // Drumhead punch
  playNoiseLayer(engine, start, 0.22, {
    filterType: 'bandpass',
    startFreq: 260,
    endFreq: 85,
    q: 1.5,
    volume: volume * 0.45,
    attack: 0.004,
    wet: 0.55,
  });
}

/**
 * Heavy LoL-style BAN slam:
 * Deep war-drum impact + dark orchestral BRAAAM horn + iron gate resonance
 */
export function playBanSound(muted = false): void {
  if (muted) return;
  const engine = getSoundEngine();
  if (!engine) return;

  const { ctx } = engine;
  const now = ctx.currentTime;

  // 1. Massive war-drum & sub-drop slam
  playWarDrum(engine, now, {
    startFreq: 118,
    endFreq: 32,
    volume: 0.48,
    duration: 1.15,
    wet: 0.5,
  });

  // 2. Dark cinematic Low Brass "BRAAAM" (D2 + A2 power fifth)
  playBrassVoice(engine, 73.42, now + 0.015, 1.05, {
    volume: 0.18,
    attack: 0.035,
    peakCutoff: 1350,
    endCutoff: 220,
    wet: 0.65,
    detuneSpread: 11,
  });
  playBrassVoice(engine, 110.0, now + 0.025, 0.95, {
    volume: 0.12,
    attack: 0.04,
    peakCutoff: 1100,
    endCutoff: 240,
    wet: 0.65,
    detuneSpread: 9,
  });

  // 3. Heavy iron gate / metallic seal slam
  playNoiseLayer(engine, now, 0.38, {
    filterType: 'bandpass',
    startFreq: 1450,
    endFreq: 320,
    q: 2.2,
    volume: 0.16,
    attack: 0.004,
    wet: 0.7,
  });

  [293.66, 415.3, 587.33].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.45);

    gain.gain.setValueAtTime(0.055 / (idx + 1), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(gain);
    routeToArena(gain, engine, 0.75);
    osc.start(now);
    osc.stop(now + 0.5);
  });
}

/**
 * Hextech Energy Barrier shatter:
 * Sub impact + collapsing arcane resonance + cascading crystalline glass shimmer
 */
export function playShieldBreakSound(muted = false): void {
  if (muted) return;
  const engine = getSoundEngine();
  if (!engine) return;

  const { ctx } = engine;
  const now = ctx.currentTime;

  // 1. Barrier impact thump
  playWarDrum(engine, now, {
    startFreq: 135,
    endFreq: 48,
    volume: 0.34,
    duration: 0.65,
    wet: 0.5,
  });

  // 2. Arcane shield collapse sweep
  const sweep = ctx.createOscillator();
  const sweepFilter = ctx.createBiquadFilter();
  const sweepGain = ctx.createGain();
  sweep.type = 'sawtooth';
  sweep.frequency.setValueAtTime(440, now);
  sweep.frequency.exponentialRampToValueAtTime(110, now + 0.42);

  sweepFilter.type = 'bandpass';
  sweepFilter.Q.setValueAtTime(3.2, now);
  sweepFilter.frequency.setValueAtTime(2200, now);
  sweepFilter.frequency.exponentialRampToValueAtTime(340, now + 0.45);

  sweepGain.gain.setValueAtTime(0.14, now);
  sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

  sweep.connect(sweepFilter);
  sweepFilter.connect(sweepGain);
  routeToArena(sweepGain, engine, 0.7);
  sweep.start(now);
  sweep.stop(now + 0.5);

  // 3. Crystalline glass shatter burst
  playNoiseLayer(engine, now + 0.01, 0.55, {
    filterType: 'highpass',
    startFreq: 3800,
    endFreq: 1900,
    q: 1.0,
    volume: 0.14,
    attack: 0.004,
    wet: 0.8,
  });

  // 4. Sparkling crystal shard chimes
  const shards = [2349.32, 1760.0, 2959.96, 1479.98, 3520.0];
  shards.forEach((freq, i) => {
    const start = now + 0.015 + i * 0.042;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.88, start + 0.28);

    gain.gain.setValueAtTime(0.065, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

    osc.connect(gain);
    routeToArena(gain, engine, 0.85);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

/**
 * Noble Hextech Champion Select resonance:
 * Warm low chime + crystalline fifth shimmer + subtle stone/metal lock
 */
export function playPickSound(muted = false): void {
  if (muted) return;
  const engine = getSoundEngine();
  if (!engine) return;

  const { ctx } = engine;
  const now = ctx.currentTime;

  // 1. Subtle deep Hextech body thump
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'sine';
  body.frequency.setValueAtTime(146.83, now); // D3
  body.frequency.exponentialRampToValueAtTime(98.0, now + 0.18);
  bodyGain.gain.setValueAtTime(0.18, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
  body.connect(bodyGain);
  routeToArena(bodyGain, engine, 0.45);
  body.start(now);
  body.stop(now + 0.28);

  // 2. Soft metallic rune click
  playNoiseLayer(engine, now, 0.07, {
    filterType: 'bandpass',
    startFreq: 2400,
    endFreq: 1200,
    q: 3.0,
    volume: 0.06,
    attack: 0.002,
    wet: 0.5,
  });

  // 3. Resonant Hextech crystal chord (D4 + A4 + F#5)
  const notes = [293.66, 440.0, 739.99];
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.028;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const vol = idx === 0 ? 0.085 : idx === 1 ? 0.07 : 0.045;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

    osc.connect(gain);
    routeToArena(gain, engine, 0.72);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

/**
 * Epic LoL VICTORY / Final Lock-In Orchestral Fanfare:
 * Timpani double-strike + rising French Horn motif + massive 6-voice D-Major brass chord + cymbal swell
 */
export function playWinnerFanfare(muted = false): void {
  if (muted) return;
  const engine = getSoundEngine();
  if (!engine) return;

  const { ctx } = engine;
  const now = ctx.currentTime;

  // 1. Orchestral Timpani prelude (boom - BOOM!)
  playWarDrum(engine, now, {
    startFreq: 96,
    endFreq: 42,
    volume: 0.34,
    duration: 0.55,
    wet: 0.55,
  });
  playWarDrum(engine, now + 0.24, {
    startFreq: 124,
    endFreq: 36,
    volume: 0.5,
    duration: 1.5,
    wet: 0.65,
  });

  // 2. Cymbal swell leading into the victory chord
  playNoiseLayer(engine, now + 0.05, 1.35, {
    filterType: 'highpass',
    startFreq: 2400,
    endFreq: 5200,
    q: 0.7,
    volume: 0.09,
    attack: 0.22,
    wet: 0.85,
  });

  // 3. Heroic Horn lead motif (A3 -> D4)
  playBrassVoice(engine, 220.0, now, 0.26, {
    volume: 0.11,
    attack: 0.03,
    peakCutoff: 1700,
    endCutoff: 650,
    wet: 0.65,
    detuneSpread: 6,
  });

  // 4. Grand Victory Brass & Pad Chord (D2 + A2 + D3 + F#3 + A3 + D4)
  const grandChord = [
    { freq: 73.42, vol: 0.15, cutoff: 950, delay: 0.23 }, // D2 bass horn
    { freq: 110.0, vol: 0.12, cutoff: 1200, delay: 0.24 }, // A2
    { freq: 146.83, vol: 0.12, cutoff: 1600, delay: 0.24 }, // D3
    { freq: 185.0, vol: 0.1, cutoff: 1900, delay: 0.26 }, // F#3
    { freq: 220.0, vol: 0.1, cutoff: 2100, delay: 0.27 }, // A3
    { freq: 293.66, vol: 0.11, cutoff: 2400, delay: 0.28 }, // D4 heroic top
  ];

  grandChord.forEach(({ freq, vol, cutoff, delay }) => {
    playBrassVoice(engine, freq, now + delay, 2.35, {
      volume: vol,
      attack: 0.11,
      peakCutoff: cutoff,
      endCutoff: 420,
      wet: 0.78,
      detuneSpread: 8,
    });
  });

  // 5. Golden Hextech victory bell shimmer (D5 -> F#5 -> A5 -> D6)
  const shimmer = [587.33, 739.99, 880.0, 1174.66];
  shimmer.forEach((freq, idx) => {
    const start = now + 0.34 + idx * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.055, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.45);

    osc.connect(gain);
    routeToArena(gain, engine, 0.9);
    osc.start(start);
    osc.stop(start + 1.5);
  });
}

/**
 * LoL Champion Select final 10-second countdown tick:
 * Deep heartbeat sub-pulse + metallic Hextech chronometer tick, intensifying in the last 3 seconds
 */
export function playCountdownTickSound(secondsLeft: number, muted = false): void {
  if (muted) return;
  const engine = getSoundEngine();
  if (!engine) return;

  const { ctx } = engine;
  const now = ctx.currentTime;
  const isFinalThree = secondsLeft <= 3;
  const urgency = Math.max(0, Math.min(1, (11 - secondsLeft) / 10));

  // 1. Deep LoL heartbeat / low timpani thump
  const pulse = ctx.createOscillator();
  const pulseGain = ctx.createGain();
  pulse.type = 'sine';
  pulse.frequency.setValueAtTime(isFinalThree ? 84 : 70, now);
  pulse.frequency.exponentialRampToValueAtTime(34, now + 0.16);

  const pulseVol = 0.18 + urgency * 0.14;
  pulseGain.gain.setValueAtTime(0.0001, now);
  pulseGain.gain.linearRampToValueAtTime(pulseVol, now + 0.006);
  pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

  pulse.connect(pulseGain);
  routeToArena(pulseGain, engine, 0.38);
  pulse.start(now);
  pulse.stop(now + 0.26);

  // 2. Crisp Hextech metallic clockwork tick
  playNoiseLayer(engine, now, 0.055, {
    filterType: 'bandpass',
    startFreq: isFinalThree ? 3200 : 2400,
    endFreq: isFinalThree ? 1900 : 1400,
    q: 4.0,
    volume: 0.075 + urgency * 0.045,
    attack: 0.002,
    wet: 0.42,
  });

  // 3. Tense harmonic ping (pitches up on 3, 2, 1 for dramatic urgency)
  const pingFreq =
    secondsLeft === 1
      ? 880.0 // A5
      : secondsLeft === 2
        ? 739.99 // F#5
        : secondsLeft === 3
          ? 659.25 // E5
          : 587.33; // D5

  const ping = ctx.createOscillator();
  const pingGain = ctx.createGain();
  ping.type = 'triangle';
  ping.frequency.setValueAtTime(pingFreq, now);

  const pingVol = isFinalThree ? 0.085 : 0.048;
  pingGain.gain.setValueAtTime(0.0001, now);
  pingGain.gain.linearRampToValueAtTime(pingVol, now + 0.004);
  pingGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinalThree ? 0.24 : 0.15));

  ping.connect(pingGain);
  routeToArena(pingGain, engine, 0.52);
  ping.start(now);
  ping.stop(now + 0.26);
}
