/* Studio F: step timing and hit lookup. Pure functions, used by live play and WAV export. */

import { DRUM_TRACKS, MELODIC_TRACKS, STEPS } from '../config.js';

/* Length of one 16th-note step in seconds at a given tempo. */
export function stepDuration(bpm) {
  return 60 / bpm / 4;
}

/* Swing delays every second 16th (steps 1, 3, 5 ... on a 0-based index).
   swingPct 0 = straight, 100 = odd steps move half a step late (heavy shuffle). */
export function swingOffset(step, stepDur, swingPct) {
  if (step % 2 === 0) return 0;
  const amount = Math.min(1, Math.max(0, (Number(swingPct) || 0) / 100));
  return stepDur * amount * 0.5;
}

export function stepStartTime(baseTime, step, stepDur, swingPct) {
  return baseTime + swingOffset(step, stepDur, swingPct);
}

/* What sounds on one step of a pattern. Track ids and instruments use the same names. */
export function getStepHits(pattern, step) {
  const drums = [];
  const notes = [];
  if (!pattern || step < 0 || step >= STEPS) return { drums, notes };
  for (const track of DRUM_TRACKS) {
    const steps = pattern.drums[track.id];
    if (steps && steps[step]) drums.push(track.instrument);
  }
  for (const track of MELODIC_TRACKS) {
    const steps = pattern.melodic[track.id];
    const note = steps ? steps[step] : null;
    if (note) notes.push({ instrument: track.instrument, midi: note.pitch, len: note.len });
  }
  return { drums, notes };
}

/* Build a schedule for n loops of a pattern (used by tests and the offline renderer). */
export function buildLoopSchedule(patternIds, bpm, swingPct, leadIn = 0) {
  const stepDur = stepDuration(bpm);
  const events = [];
  let index = 0;
  for (const patternId of patternIds) {
    for (let step = 0; step < STEPS; step++) {
      const base = leadIn + index * stepDur;
      events.push({
        patternId,
        step,
        base,
        time: stepStartTime(base, step, stepDur, swingPct)
      });
      index++;
    }
  }
  return { stepDur, events, totalDur: index * stepDur };
}
