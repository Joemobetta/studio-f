/* Studio F: sequencer timing and data model checks. Run: npm test (no browser needed). */

import assert from 'node:assert/strict';
import { STEPS, TRACKS, DRUM_TRACKS, MELODIC_TRACKS, DEFAULT_SONG, MIN_BPM, MAX_BPM, midiToName } from '../js/config.js';
import { stepDuration, swingOffset, stepStartTime, getStepHits, buildLoopSchedule } from '../js/audio/events.js';
import {
  createBlankSong, createDefaultSong, emptyPattern, patternFromSpec, sanitizeSong, packSong, findNoteCovering, clamp
} from '../js/state.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

console.log('Studio F timing tests');

check('16 steps at 120 BPM = 2.0 s (one bar of 4/4)', () => {
  const stepDur = stepDuration(120);
  assert.equal(stepDur, 0.125);
  assert.ok(Math.abs(stepDur * STEPS - 2.0) < 1e-12);
});

check('tempo range 60-200 BPM gives 4.0 s to 1.2 s per bar', () => {
  assert.equal(MIN_BPM, 60);
  assert.equal(MAX_BPM, 200);
  assert.ok(Math.abs(stepDuration(60) * STEPS - 4.0) < 1e-12);
  assert.ok(Math.abs(stepDuration(200) * STEPS - 1.2) < 1e-12);
});

check('swing delays only odd steps and stays within half a step', () => {
  const stepDur = stepDuration(100);
  assert.equal(swingOffset(0, stepDur, 80), 0);
  assert.equal(swingOffset(2, stepDur, 80), 0);
  assert.ok(Math.abs(swingOffset(1, stepDur, 0)) < 1e-12);
  assert.ok(Math.abs(swingOffset(1, stepDur, 50) - stepDur * 0.25) < 1e-12);
  assert.ok(Math.abs(swingOffset(3, stepDur, 100) - stepDur * 0.5) < 1e-12);
  assert.equal(swingOffset(1, stepDur, 500), stepDur * 0.5); // clamped
  assert.equal(swingOffset(1, stepDur, -40), 0);             // clamped
});

check('loop schedule wraps with no gap and strictly increasing hit times', () => {
  const { stepDur, events, totalDur } = buildLoopSchedule(['A', 'A', 'A'], 100, 20, 0.08);
  assert.equal(events.length, 48);
  assert.ok(Math.abs(stepDur - 0.15) < 1e-12);
  assert.ok(Math.abs(totalDur - 48 * 0.15) < 1e-12);
  assert.ok(Math.abs(events[0].time - 0.08) < 1e-12);
  for (let i = 1; i < events.length; i++) {
    assert.ok(events[i].time > events[i - 1].time, `event ${i} must be later than ${i - 1}`);
  }
  // Straight steps are exactly one step apart; odd steps arrive later by the swing offset.
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const expected = e.base + (e.step % 2 === 1 ? stepDur * 0.2 * 0.5 : 0);
    assert.ok(Math.abs(e.time - expected) < 1e-12);
  }
  // Loop boundary: last step of loop 1 to first step of loop 2 is exactly one step.
  const lastOfFirstLoop = events[15];
  const firstOfSecondLoop = events[16];
  assert.ok(Math.abs(firstOfSecondLoop.base - (lastOfFirstLoop.base + stepDur)) < 1e-12);
});

check('song schedule is A then B, 32 steps, 2 bars', () => {
  const { events, totalDur } = buildLoopSchedule(['A', 'B'], 120, 0);
  assert.equal(events.length, 32);
  assert.equal(events[0].patternId, 'A');
  assert.equal(events[15].patternId, 'A');
  assert.equal(events[16].patternId, 'B');
  assert.ok(Math.abs(totalDur - 4.0) < 1e-12);
});

check('step hits match the demo pattern', () => {
  const song = createDefaultSong();
  const a = song.patterns.A;
  // Step 0: kick + closed hat + bass (C2, held for 2 steps).
  const hits0 = getStepHits(a, 0);
  assert.deepEqual(hits0.drums.sort(), ['hatClosed', 'kick']);
  assert.deepEqual(hits0.notes, [{ instrument: 'bass', midi: 36, len: 2 }]);
  // Step 2: closed hat + pluck (C4).
  const hits2 = getStepHits(a, 2);
  assert.deepEqual(hits2.drums, ['hatClosed']);
  assert.deepEqual(hits2.notes, [{ instrument: 'pluck', midi: 60, len: 1 }]);
  // Step 1: the bass note is held, not retriggered.
  assert.deepEqual(getStepHits(a, 1).notes, []);
  // Step 4: snare + closed hat.
  assert.deepEqual(getStepHits(a, 4).drums.sort(), ['hatClosed', 'snare']);
  // Pattern B starts with kick + closed hat + bass + pluck + whistle.
  const hitsB0 = getStepHits(song.patterns.B, 0);
  assert.ok(hitsB0.drums.includes('kick'));
  assert.ok(hitsB0.notes.some((n) => n.instrument === 'lead' && n.midi === 79));
  // Out-of-range steps return nothing.
  assert.deepEqual(getStepHits(a, -1), { drums: [], notes: [] });
  assert.deepEqual(getStepHits(a, 16), { drums: [], notes: [] });
});

check('every track has a full pattern in A and B', () => {
  const song = createDefaultSong();
  for (const id of ['A', 'B']) {
    for (const track of DRUM_TRACKS) assert.equal(song.patterns[id].drums[track.id].length, STEPS);
    for (const track of MELODIC_TRACKS) assert.equal(song.patterns[id].melodic[track.id].length, STEPS);
  }
  assert.equal(TRACKS.length, DRUM_TRACKS.length + MELODIC_TRACKS.length);
  for (const track of DRUM_TRACKS) assert.equal(track.id, track.instrument);
  for (const track of MELODIC_TRACKS) assert.equal(track.id, track.instrument);
});

check('default patterns only use notes inside each synth range', () => {
  for (const id of ['A', 'B']) {
    for (const track of MELODIC_TRACKS) {
      const notes = DEFAULT_SONG.patterns[id].melodic[track.id] || [];
      for (const [step, pitch, len] of notes) {
        assert.ok(step >= 0 && step < STEPS);
        assert.ok(pitch >= track.baseNote && pitch < track.baseNote + track.range, `${id} ${track.id} pitch ${pitch}`);
        assert.ok(len >= 1 && step + len <= STEPS, `${id} ${track.id} len at step ${step}`);
      }
    }
  }
});

check('findNoteCovering finds heads and tails of sustained notes', () => {
  const notes = emptyPattern().melodic.bass;
  notes[0] = { pitch: 36, len: 2 };
  notes[5] = { pitch: 43, len: 4 };
  assert.equal(findNoteCovering(notes, 0), 0);
  assert.equal(findNoteCovering(notes, 1), 0);
  assert.equal(findNoteCovering(notes, 2), -1);
  assert.equal(findNoteCovering(notes, 5), 5);
  assert.equal(findNoteCovering(notes, 8), 5);
  assert.equal(findNoteCovering(notes, 9), -1);
});

check('patternFromSpec clamps note lengths at the loop end', () => {
  const pattern = patternFromSpec({ melodic: { bass: [[15, 36, 4], [0, 99, 1], [20, 36, 1]] } });
  assert.deepEqual(pattern.melodic.bass[15], { pitch: 36, len: 1 });
  assert.equal(pattern.melodic.bass[0], null); // pitch 99 is outside the range
  assert.equal(pattern.melodic.bass[3], null);
});

check('packSong -> sanitizeSong round-trips a saved song', () => {
  const original = createDefaultSong();
  original.name = 'Test groove';
  original.bpm = 143;
  original.swing = 37;
  original.tracks.kick.volume = 0.33;
  original.tracks.cowbell.mute = true;
  original.patterns.B.melodic.lead[7] = { pitch: 77, len: 2 };
  const packed = packSong(original);
  const restored = sanitizeSong(JSON.parse(JSON.stringify(packed)));
  assert.deepEqual(packSong(restored), packed);
});

check('sanitizeSong rejects bad data and clamps numbers', () => {
  for (const bad of [null, undefined, 'nope', 42, [], { patterns: 'x' }, { tracks: 5 }]) {
    const song = sanitizeSong(bad);
    assert.equal(song.bpm, 100);
    assert.equal(song.patterns.A.drums.kick.length, STEPS);
  }
  const song = sanitizeSong({
    name: 'x'.repeat(200),
    bpm: 9999,
    swing: -50,
    tracks: { kick: { volume: 9, mute: 'yes' }, snare: { volume: -3 } },
    patterns: {
      A: {
        drums: { kick: [true, 'true', 1, true] },
        melodic: { bass: [{ pitch: 36, len: 2 }, { pitch: 500, len: 1 }, { pitch: 40, len: 99 }] }
      }
    }
  });
  assert.equal(song.name.length, 40);
  assert.equal(song.bpm, MAX_BPM);
  assert.equal(song.swing, 0);
  assert.equal(song.tracks.kick.volume, 1);
  assert.equal(song.tracks.kick.mute, false);
  assert.equal(song.tracks.snare.volume, 0);
  assert.equal(song.patterns.A.drums.kick[0], true);
  assert.equal(song.patterns.A.drums.kick[1], false); // only real booleans count
  assert.equal(song.patterns.A.drums.kick[3], true);
  assert.deepEqual(song.patterns.A.melodic.bass[0], { pitch: 36, len: 2 });
  assert.equal(song.patterns.A.melodic.bass[1], null); // pitch 500 dropped
  assert.deepEqual(song.patterns.A.melodic.bass[2], { pitch: 40, len: 14 }); // length clamped to fit in 16 steps
});

check('clamp and note names behave', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(midiToName(36), 'C2');
  assert.equal(midiToName(60), 'C4');
  assert.equal(midiToName(79), 'G5');
  assert.equal(midiToName(12), 'C0');
});

check('blank song is empty and silent', () => {
  const blank = createBlankSong();
  for (let step = 0; step < STEPS; step++) {
    for (const id of ['A', 'B']) {
      const hits = getStepHits(blank.patterns[id], step);
      assert.equal(hits.drums.length, 0);
      assert.equal(hits.notes.length, 0);
    }
  }
});

console.log(`\n${passed} checks passed.`);
