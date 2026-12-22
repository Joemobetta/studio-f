/* Studio F: track list, defaults and demo patterns.
   To add a new drum or synth later, add an entry here and a voice in audio/instruments.js. */

export const STEPS = 16;
export const MIN_BPM = 60;
export const MAX_BPM = 200;
export const NOTE_LENGTHS = [1, 2, 4];
export const DEFAULT_BPM = 100;

/* ---------- Tracks ---------- */

export const DRUM_TRACKS = [
  { id: 'kick', name: 'Kick', instrument: 'kick', volume: 0.92, color: '#ff5a1f' },
  { id: 'snare', name: 'Snare', instrument: 'snare', volume: 0.72, color: '#ff8a3d' },
  { id: 'clap', name: 'Clap', instrument: 'clap', volume: 0.6, color: '#ffb347' },
  { id: 'hatClosed', name: 'Closed Hat', instrument: 'hatClosed', volume: 0.5, color: '#ffd166' },
  { id: 'hatOpen', name: 'Open Hat', instrument: 'hatOpen', volume: 0.42, color: '#e9c46a' },
  { id: 'tom', name: 'Tom', instrument: 'tom', volume: 0.68, color: '#f4978e' },
  { id: 'cowbell', name: 'Cowbell', instrument: 'cowbell', volume: 0.5, color: '#c77dff' },
  { id: 'rim', name: 'Rim', instrument: 'rim', volume: 0.55, color: '#8ecae6' }
];

export const MELODIC_TRACKS = [
  { id: 'bass', name: 'Bass', synthName: 'Bass', instrument: 'bass', volume: 0.8, color: '#3ddc97', baseNote: 36, range: 13 },
  { id: 'pluck', name: 'Pluck', synthName: 'Pluck', instrument: 'pluck', volume: 0.6, color: '#4cc9f0', baseNote: 60, range: 13 },
  { id: 'lead', name: 'Whistle', synthName: 'Whistle', instrument: 'lead', volume: 0.5, color: '#ff8a3d', baseNote: 72, range: 13 }
];

export const TRACKS = [...DRUM_TRACKS, ...MELODIC_TRACKS];

export const TRACK_BY_ID = Object.fromEntries(TRACKS.map((track) => [track.id, track]));

/* ---------- Note helpers ---------- */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToName(midi) {
  const octave = Math.floor(midi / 12) - 1;
  return NOTE_NAMES[((midi % 12) + 12) % 12] + octave;
}

export function midiToPitchClass(midi) {
  return ((midi % 12) + 12) % 12;
}

/* ---------- Demo song (the groove you hear on first open) ---------- */

export const DEFAULT_SONG = {
  bpm: 100,
  swing: 20,
  patterns: {
    A: {
      drums: {
        kick: 'x......x..x.....',
        snare: '....x.......x...',
        clap: '............x...',
        hatClosed: 'x.x.x.xxx.x.x.x.',
        hatOpen: '..............x.',
        tom: '...........x...x',
        cowbell: '................',
        rim: '...x.......x....'
      },
      melodic: {
        // [step, MIDI note, length in steps]. Bass: C2 = 36, Pluck: C4 = 60.
        bass: [[0, 36, 2], [7, 36, 1], [10, 43, 2], [14, 46, 1]],
        pluck: [[2, 60, 1], [6, 63, 1], [10, 67, 1], [14, 72, 1]],
        lead: []
      }
    },
    B: {
      drums: {
        kick: 'x..x......x...x.',
        snare: '....x.......x...',
        clap: '....x.......x...',
        hatClosed: 'x.xxx.x.x.xxx.x.',
        hatOpen: '......x.........',
        tom: '...............x',
        cowbell: '...x.......x....',
        rim: '..x.......x.....'
      },
      melodic: {
        // Bass: C2 = 36, Pluck: C4 = 60, Whistle: C5 = 72.
        bass: [[0, 36, 2], [3, 36, 1], [10, 43, 2], [14, 46, 1]],
        pluck: [[2, 60, 1], [5, 63, 1], [8, 67, 1], [11, 72, 1], [13, 67, 1]],
        lead: [[0, 79, 1], [3, 75, 2], [6, 72, 1], [8, 79, 2], [12, 77, 1], [14, 75, 1]]
      }
    }
  }
};
