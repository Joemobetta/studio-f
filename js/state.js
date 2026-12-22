/* Studio F: song and pattern state helpers. All functions here are pure (no DOM, no audio). */

import {
  STEPS, TRACKS, DRUM_TRACKS, MELODIC_TRACKS, TRACK_BY_ID,
  MIN_BPM, MAX_BPM, DEFAULT_BPM, NOTE_LENGTHS, DEFAULT_SONG
} from './config.js';

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function emptyPattern() {
  const pattern = { drums: {}, melodic: {} };
  for (const track of DRUM_TRACKS) pattern.drums[track.id] = new Array(STEPS).fill(false);
  for (const track of MELODIC_TRACKS) pattern.melodic[track.id] = new Array(STEPS).fill(null);
  return pattern;
}

export function defaultTrackSettings() {
  const settings = {};
  for (const track of TRACKS) settings[track.id] = { volume: track.volume, mute: false };
  return settings;
}

export function createBlankSong() {
  return {
    name: '',
    bpm: DEFAULT_BPM,
    swing: 0,
    tracks: defaultTrackSettings(),
    patterns: { A: emptyPattern(), B: emptyPattern() }
  };
}

/* The demo groove from config.js, as a full editable song. */
export function createDefaultSong() {
  const song = createBlankSong();
  song.bpm = DEFAULT_SONG.bpm;
  song.swing = DEFAULT_SONG.swing;
  song.patterns.A = patternFromSpec(DEFAULT_SONG.patterns.A);
  song.patterns.B = patternFromSpec(DEFAULT_SONG.patterns.B);
  return song;
}

/* Build a pattern from a short spec: drum strings with "x" and "." plus note lists [step, midi, len]. */
export function patternFromSpec(spec) {
  const pattern = emptyPattern();
  const drums = spec?.drums || {};
  for (const track of DRUM_TRACKS) {
    const line = drums[track.id];
    if (typeof line !== 'string') continue;
    for (let i = 0; i < STEPS && i < line.length; i++) {
      pattern.drums[track.id][i] = line[i] === 'x' || line[i] === 'X';
    }
  }
  const melodic = spec?.melodic || {};
  for (const track of MELODIC_TRACKS) {
    const notes = Array.isArray(melodic[track.id]) ? melodic[track.id] : [];
    for (const entry of notes) {
      if (!Array.isArray(entry)) continue;
      const [step, pitch, len] = entry;
      if (!Number.isInteger(step) || step < 0 || step >= STEPS) continue;
      if (!Number.isInteger(pitch) || pitch < track.baseNote || pitch >= track.baseNote + track.range) continue;
      const length = Math.max(1, Math.min(STEPS - step, Number.isInteger(len) ? len : 1));
      pattern.melodic[track.id][step] = { pitch, len: length };
    }
  }
  return pattern;
}

/* Make a full song from an untrusted object (IndexedDB, localStorage, a saved file). */
export function sanitizeSong(raw) {
  const song = createBlankSong();
  if (!raw || typeof raw !== 'object') return song;

  if (typeof raw.name === 'string') song.name = raw.name.slice(0, 40);
  const bpm = Number(raw.bpm);
  if (Number.isFinite(bpm)) song.bpm = Math.round(clamp(bpm, MIN_BPM, MAX_BPM));
  const swing = Number(raw.swing);
  if (Number.isFinite(swing)) song.swing = Math.round(clamp(swing, 0, 100));

  const tracks = raw.tracks && typeof raw.tracks === 'object' ? raw.tracks : {};
  for (const track of TRACKS) {
    const saved = tracks[track.id];
    if (!saved || typeof saved !== 'object') continue;
    const volume = Number(saved.volume);
    if (Number.isFinite(volume)) song.tracks[track.id].volume = clamp(volume, 0, 1);
    song.tracks[track.id].mute = saved.mute === true;
  }

  const patterns = raw.patterns && typeof raw.patterns === 'object' ? raw.patterns : {};
  for (const patternId of ['A', 'B']) {
    const saved = patterns[patternId];
    if (!saved || typeof saved !== 'object') continue;
    const pattern = emptyPattern();
    const savedDrums = saved.drums && typeof saved.drums === 'object' ? saved.drums : {};
    for (const track of DRUM_TRACKS) {
      const steps = savedDrums[track.id];
      if (!Array.isArray(steps)) continue;
      for (let i = 0; i < STEPS; i++) pattern.drums[track.id][i] = steps[i] === true;
    }
    const savedMelodic = saved.melodic && typeof saved.melodic === 'object' ? saved.melodic : {};
    for (const track of MELODIC_TRACKS) {
      const steps = savedMelodic[track.id];
      if (!Array.isArray(steps)) continue;
      for (let i = 0; i < STEPS; i++) {
        const note = steps[i];
        if (!note || typeof note !== 'object') continue;
        const pitch = Number(note.pitch);
        const len = Number(note.len);
        if (!Number.isInteger(pitch) || pitch < track.baseNote || pitch >= track.baseNote + track.range) continue;
        const length = clamp(Number.isInteger(len) ? len : 1, 1, STEPS - i);
        pattern.melodic[track.id][i] = { pitch, len: length };
      }
    }
    song.patterns[patternId] = pattern;
  }
  return song;
}

/* Copy the saveable parts of a live state (or song) into a plain record. */
export function packSong(state) {
  return {
    v: 1,
    name: typeof state.name === 'string' ? state.name.slice(0, 40) : '',
    bpm: state.bpm,
    swing: state.swing,
    tracks: JSON.parse(JSON.stringify(state.tracks)),
    patterns: JSON.parse(JSON.stringify(state.patterns))
  };
}

/* Find the note that covers a step on a melodic track. Returns the start step, or -1. */
export function findNoteCovering(notes, step) {
  for (let i = 0; i < STEPS; i++) {
    const note = notes[i];
    if (note && i <= step && step < i + note.len) return i;
  }
  return -1;
}

export function isMelodicTrack(trackId) {
  return !!TRACK_BY_ID[trackId] && TRACK_BY_ID[trackId].baseNote !== undefined;
}

export function noteLengths() {
  return NOTE_LENGTHS;
}
