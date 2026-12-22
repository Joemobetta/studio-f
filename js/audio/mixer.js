/* Studio F: mixer graph. Master chain, one gain bus per track, and step triggering.
   Later effects (reverb, delay, filter) can be added inside buildGraph, between the buses and the master. */

import { TRACKS } from '../config.js';
import { getStepHits, stepStartTime } from './events.js';
import { playDrum, playNote } from './instruments.js';

/* Build: track buses -> master gain -> compressor -> destination. */
export function buildGraph(ctx, trackSettings, destination) {
  const master = ctx.createGain();
  master.gain.value = 0.8;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 14;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.16;

  master.connect(comp);
  comp.connect(destination);

  const buses = {};
  for (const track of TRACKS) {
    const saved = trackSettings && trackSettings[track.id];
    const volume = saved && typeof saved.volume === 'number' ? saved.volume : track.volume;
    const muted = saved ? saved.mute === true : false;
    const bus = ctx.createGain();
    bus.gain.value = muted ? 0 : volume;
    bus.connect(master);
    buses[track.id] = bus;
  }

  return { master, comp, buses, destination: comp };
}

/* Live volume or mute change: move the bus gain smoothly. */
export function setBusGain(ctx, graph, trackId, volume, muted) {
  const bus = graph && graph.buses[trackId];
  if (!bus) return;
  const target = muted ? 0 : volume;
  bus.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
}

/* Play every sound of one pattern step. The same function is used live and in the WAV renderer,
   so the exported file uses the same timing (including swing) as what you hear. */
export function triggerStep(ctx, buses, pattern, step, baseTime, stepDur, swingPct) {
  const hits = getStepHits(pattern, step);
  const time = stepStartTime(baseTime, step, stepDur, swingPct);
  for (const instrument of hits.drums) {
    playDrum(ctx, buses[instrument], instrument, time, 1);
  }
  for (const note of hits.notes) {
    playNote(ctx, buses[note.instrument], note.instrument, note.midi, time, note.len * stepDur, 1);
  }
}
