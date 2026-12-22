/* Studio F: every sound is synthesized here with the Web Audio API.
   No sample files, no network. Voices work with AudioContext and OfflineAudioContext.

   Voice shapes:
     drum(ctx, dest, time, velocity)
     synth(ctx, dest, time, freq, durSeconds, velocity)

   To add a sound: write a voice function below and add it to DRUMS or SYNTHS. */

/* ---------- Shared helpers ---------- */

const noiseCache = new WeakMap();

/* One second of deterministic white noise per audio context (shared by all voices). */
export function noiseBuffer(ctx) {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    const length = Math.floor(ctx.sampleRate * 1.5);
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x51f15eed;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

function noiseSource(ctx, time, stopAfter) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.start(time, 0);
  source.stop(time + stopAfter);
  return source;
}

function makeGain(ctx, value) {
  const gain = ctx.createGain();
  gain.gain.value = value;
  return gain;
}

function makeFilter(ctx, type, frequency, q = 0.7) {
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  return filter;
}

/* Percussive envelope: fast attack, exponential decay to silence. */
function decayEnvelope(ctx, dest, time, peak, attack, decay) {
  const gain = ctx.createGain();
  const p = Math.max(0.0002, peak);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(p, time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  gain.gain.setValueAtTime(0, time + attack + decay + 0.01);
  gain.connect(dest);
  return gain;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function startOsc(ctx, type, frequency, time, stopTime, gainValue, dest, detune = 0) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, time);
  if (detune) osc.detune.setValueAtTime(detune, time);
  let node = osc;
  if (gainValue !== 1) {
    const gain = makeGain(ctx, gainValue);
    osc.connect(gain);
    node = gain;
  }
  node.connect(dest);
  osc.start(time);
  osc.stop(stopTime);
  return osc;
}

/* ---------- Drum voices ---------- */

function kick(ctx, dest, time, velocity) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(168, time);
  osc.frequency.exponentialRampToValueAtTime(54, time + 0.08);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.3);
  const gain = makeGain(ctx, 0);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(1.05 * velocity, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.4);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.44);

  // Soft click on the attack so the kick reads on phone speakers.
  const click = noiseSource(ctx, time, 0.03);
  const highpass = makeFilter(ctx, 'highpass', 1800);
  const clickGain = decayEnvelope(ctx, dest, time, 0.22 * velocity, 0.001, 0.016);
  click.connect(highpass);
  highpass.connect(clickGain);
}

function snare(ctx, dest, time, velocity) {
  const noise = noiseSource(ctx, time, 0.24);
  const highpass = makeFilter(ctx, 'highpass', 650);
  const bandpass = makeFilter(ctx, 'bandpass', 1900, 0.7);
  const noiseGain = decayEnvelope(ctx, dest, time, 0.72 * velocity, 0.001, 0.16);
  noise.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(noiseGain);

  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(225, time);
  body.frequency.exponentialRampToValueAtTime(150, time + 0.08);
  const bodyGain = decayEnvelope(ctx, dest, time, 0.5 * velocity, 0.001, 0.1);
  body.connect(bodyGain);
  body.start(time);
  body.stop(time + 0.16);
}

function clap(ctx, dest, time, velocity) {
  const noise = noiseSource(ctx, time, 0.36);
  const highpass = makeFilter(ctx, 'highpass', 520);
  const bandpass = makeFilter(ctx, 'bandpass', 1150, 1.1);
  const gain = ctx.createGain();
  const peak = 0.9 * velocity;
  gain.gain.setValueAtTime(0.0001, time);
  for (const delay of [0, 0.011, 0.022]) {
    gain.gain.setValueAtTime(peak, time + delay);
    gain.gain.exponentialRampToValueAtTime(0.07, time + delay + 0.009);
  }
  gain.gain.setValueAtTime(peak * 0.85, time + 0.033);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.033 + 0.22);
  gain.gain.setValueAtTime(0, time + 0.3);
  noise.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(gain);
  gain.connect(dest);
}

const METAL_RATIOS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

function metalHat(ctx, dest, time, peak, decay, velocity) {
  const highpass = makeFilter(ctx, 'highpass', 7200, 0.8);
  const gain = decayEnvelope(ctx, dest, time, peak * velocity, 0.001, decay);
  highpass.connect(gain);
  for (const frequency of METAL_RATIOS) {
    startOsc(ctx, 'square', frequency, time, time + decay + 0.04, 0.16, highpass);
  }
}

function hatClosed(ctx, dest, time, velocity) {
  metalHat(ctx, dest, time, 1.0, 0.045, velocity);
}

function hatOpen(ctx, dest, time, velocity) {
  metalHat(ctx, dest, time, 0.85, 0.34, velocity);
}

function tom(ctx, dest, time, velocity) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(175, time);
  osc.frequency.exponentialRampToValueAtTime(98, time + 0.16);
  const gain = decayEnvelope(ctx, dest, time, 1.0 * velocity, 0.002, 0.3);
  osc.connect(gain);
  osc.start(time);
  osc.stop(time + 0.36);

  const noise = noiseSource(ctx, time, 0.08);
  const lowpass = makeFilter(ctx, 'lowpass', 500);
  const noiseGain = decayEnvelope(ctx, dest, time, 0.25 * velocity, 0.001, 0.05);
  noise.connect(lowpass);
  lowpass.connect(noiseGain);
}

function cowbell(ctx, dest, time, velocity) {
  const bandpass = makeFilter(ctx, 'bandpass', 820, 1.6);
  const gain = ctx.createGain();
  const peak = 0.5 * velocity;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(peak, time + 0.001);
  gain.gain.exponentialRampToValueAtTime(peak * 0.42, time + 0.016);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
  gain.gain.setValueAtTime(0, time + 0.27);
  bandpass.connect(gain);
  gain.connect(dest);
  startOsc(ctx, 'square', 587, time, time + 0.28, 0.5, bandpass);
  startOsc(ctx, 'square', 845, time, time + 0.28, 0.5, bandpass);
}

function rim(ctx, dest, time, velocity) {
  const noise = noiseSource(ctx, time, 0.07);
  const bandpass = makeFilter(ctx, 'bandpass', 1700, 4);
  const highpass = makeFilter(ctx, 'highpass', 900);
  const noiseGain = decayEnvelope(ctx, dest, time, 1.0 * velocity, 0.001, 0.026);
  noise.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(noiseGain);

  startOsc(ctx, 'triangle', 460, time, time + 0.06, 0.5 * velocity, decayEnvelope(ctx, dest, time, 0.6, 0.001, 0.028));
}

/* ---------- Synth voices ---------- */

function bass(ctx, dest, time, freq, dur, velocity) {
  const length = Math.max(0.1, dur);
  const end = time + length;

  const filter = makeFilter(ctx, 'lowpass', 240, 5);
  filter.frequency.setValueAtTime(260, time);
  filter.frequency.linearRampToValueAtTime(1700, time + 0.025);
  filter.frequency.exponentialRampToValueAtTime(330, time + Math.min(0.3, Math.max(0.12, length)));

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(0.55 * velocity, time + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.36 * velocity, time + 0.08);
  amp.gain.setValueAtTime(0.36 * velocity, end);
  amp.gain.exponentialRampToValueAtTime(0.0001, end + 0.07);
  amp.gain.setValueAtTime(0, end + 0.09);
  amp.connect(dest);

  filter.connect(amp);
  const stopAt = end + 0.12;
  startOsc(ctx, 'sawtooth', freq, time, stopAt, 0.5, filter, -5);
  startOsc(ctx, 'square', freq, time, stopAt, 0.26, filter, 5);
  startOsc(ctx, 'sine', freq, time, stopAt, 0.5, amp);
}

function pluck(ctx, dest, time, freq, dur, velocity) {
  const decay = Math.min(1.3, Math.max(0.26, dur * 1.02));
  const filter = makeFilter(ctx, 'lowpass', 3600, 3);
  filter.frequency.setValueAtTime(3600, time);
  filter.frequency.exponentialRampToValueAtTime(460, time + Math.max(0.12, decay * 0.7));

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(0.5 * velocity, time + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  amp.gain.setValueAtTime(0, time + decay + 0.02);
  filter.connect(amp);
  amp.connect(dest);

  const stopAt = time + decay + 0.05;
  startOsc(ctx, 'sawtooth', freq, time, stopAt, 0.4, filter, -7);
  startOsc(ctx, 'sawtooth', freq * 1.003, time, stopAt, 0.34, filter, 7);
}

function lead(ctx, dest, time, freq, dur, velocity) {
  const length = Math.max(0.1, dur);
  const end = time + length;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(0.4 * velocity, time + 0.035);
  amp.gain.setValueAtTime(0.4 * velocity, end);
  amp.gain.exponentialRampToValueAtTime(0.0001, end + 0.09);
  amp.gain.setValueAtTime(0, end + 0.11);
  amp.connect(dest);

  const stopAt = end + 0.14;

  // Vibrato: a slow sine wave pushes the detune (pitch) of each oscillator.
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 5.6;
  const lfoDepth = makeGain(ctx, 7);
  lfo.connect(lfoDepth);
  lfo.start(time);
  lfo.stop(stopAt);

  const main = startOsc(ctx, 'sine', freq, time, stopAt, 1, amp);
  lfoDepth.connect(main.detune);
  const warm = startOsc(ctx, 'sine', freq, time, stopAt, 0.35, amp, 8);
  lfoDepth.connect(warm.detune);
  startOsc(ctx, 'triangle', freq * 2, time, stopAt, 0.1, amp);
}

/* ---------- Lookup tables ---------- */

export const DRUMS = { kick, snare, clap, hatClosed, hatOpen, tom, cowbell, rim };
export const SYNTHS = { bass, pluck, lead };

export function playDrum(ctx, dest, id, time, velocity = 1) {
  const voice = DRUMS[id];
  if (voice) voice(ctx, dest, time, velocity);
}

export function playNote(ctx, dest, id, midi, time, dur, velocity = 1) {
  const voice = SYNTHS[id];
  if (voice) voice(ctx, dest, time, midiToFreq(midi), dur, velocity);
}
