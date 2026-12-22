/* Studio F: offline WAV export. Renders a pattern loop, or song (A then B), with the same
   buildGraph + triggerStep functions used for live play, then encodes 16-bit stereo PCM. */

import { buildGraph, triggerStep } from './mixer.js';
import { stepDuration } from './events.js';

const SAMPLE_RATE = 44100;
const LEAD_IN = 0.02;
const TAIL_SECONDS = 0.75;
const FADE_SECONDS = 0.25;

function nextPaint() {
  return new Promise((resolve) => setTimeout(resolve, 30));
}

export async function renderWav({ song, patternIds, onProgress }) {
  const totalSteps = patternIds.length * 16;
  const stepDur = stepDuration(song.bpm);
  const duration = LEAD_IN + totalSteps * stepDur + TAIL_SECONDS;
  const frames = Math.ceil(duration * SAMPLE_RATE);

  const OfflineCtor = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtor) throw new Error('This browser cannot render audio.');

  onProgress?.(0.05, 'Preparing sounds…');
  await nextPaint();

  const ctx = new OfflineCtor(2, frames, SAMPLE_RATE);
  const graph = buildGraph(ctx, song.tracks, ctx.destination);

  let index = 0;
  for (const patternId of patternIds) {
    const pattern = song.patterns[patternId];
    for (let step = 0; step < 16; step++) {
      const base = LEAD_IN + index * stepDur;
      triggerStep(ctx, graph.buses, pattern, step, base, stepDur, song.swing || 0);
      index++;
    }
  }

  onProgress?.(0.15, 'Rendering audio…');
  await nextPaint();

  // Progress checkpoints between bars (used for the song export).
  for (let bar = 1; bar < patternIds.length; bar++) {
    const mark = LEAD_IN + bar * 16 * stepDur;
    try {
      ctx.suspend(mark)
        .then(() => {
          onProgress?.(0.15 + (0.6 * bar) / patternIds.length, 'Rendering audio…');
          ctx.resume();
        })
        .catch(() => {});
    } catch (error) {
      // Checkpoints are only a progress hint; rendering still works without them.
    }
  }

  const buffer = await ctx.startRendering();

  onProgress?.(0.85, 'Writing WAV file…');
  await nextPaint();

  const blob = encodeWav(buffer, FADE_SECONDS);
  onProgress?.(1, 'Done');
  return blob;
}

/* Encode an AudioBuffer as a 16-bit PCM WAV file. */
export function encodeWav(buffer, fadeSeconds = FADE_SECONDS) {
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const frames = buffer.length;
  const data = [];
  for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c));

  let peak = 0;
  for (const channel of data) {
    for (let i = 0; i < frames; i++) {
      const value = Math.abs(channel[i]);
      if (value > peak) peak = value;
    }
  }
  const scale = peak > 0.985 ? 0.985 / peak : 1;
  const fadeFrames = Math.min(frames, Math.floor(fadeSeconds * sampleRate));

  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);
  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    let fade = 1;
    if (fadeFrames > 0 && i > frames - fadeFrames) fade = (frames - i) / fadeFrames;
    for (let c = 0; c < channels; c++) {
      let sample = data[c][i] * scale * fade;
      sample = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}
