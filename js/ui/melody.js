/* Studio F: melody view. Piano roll (13 pitches x 16 steps) for the three synth tracks,
   plus a small keyboard to audition notes. */

import { MELODIC_TRACKS, TRACK_BY_ID, STEPS, midiToName, midiToPitchClass } from '../config.js';
import { $, el } from './dom.js';
import { findNoteCovering } from '../state.js';

const PITCH_RANGE = 13;
const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12];
const BLACK_OFFSETS = [
  { offset: 1, afterWhite: 0 },
  { offset: 3, afterWhite: 1 },
  { offset: 6, afterWhite: 3 },
  { offset: 8, afterWhite: 4 },
  { offset: 10, afterWhite: 5 }
];
const BLACK_PITCH_CLASSES = [1, 3, 6, 8, 10];

function pitchClassLabel(name) {
  return name.replace(/-?\d+$/, '');
}

export function initMelody(app) {
  const state = app.state;
  const roll = $('#roll');
  const keyboard = $('#keyboard');
  const rollRange = $('#rollRange');
  const synthSeg = $('#synthSeg');
  const lenSeg = $('#lenSeg');

  const cells = [];   // cells[pitchIndex][step]
  const rows = [];    // rows[pitchIndex] = { row, key }
  let keyboardTrack = null;

  /* Synth selector */
  for (const track of MELODIC_TRACKS) {
    const btn = el('button', {
      type: 'button',
      class: 'seg-btn',
      'data-track': track.id,
      text: track.synthName
    });
    btn.addEventListener('click', () => {
      state.melody.track = track.id;
      app.changed();
    });
    synthSeg.append(btn);
  }

  /* Note length selector (buttons exist in the HTML) */
  document.querySelectorAll('#lenSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.melody.len = Number(btn.dataset.len) || 1;
      app.changed();
    });
  });

  function tapCell(pitchIndex, step) {
    const trackId = state.melody.track;
    const track = TRACK_BY_ID[trackId];
    const notes = state.patterns[state.patternId].melodic[trackId];
    const covering = findNoteCovering(notes, step);

    if (covering >= 0) {
      notes[covering] = null;
    } else {
      const len = Math.min(state.melody.len, STEPS - step);
      const pitch = track.baseNote + pitchIndex;
      notes[step] = { pitch, len };
      app.engine.previewNote(trackId, pitch, 0.24);
    }
    app.changed();
  }

  /* Build the roll once; rows go from the highest pitch at the top to the lowest at the bottom. */
  for (let pitchIndex = PITCH_RANGE - 1; pitchIndex >= 0; pitchIndex--) {
    const key = el('span', { class: 'roll-key', 'data-pitch': pitchIndex });
    const stepsEl = el('div', { class: 'roll-steps' });
    const buttons = [];
    for (let step = 0; step < STEPS; step++) {
      const btn = el('button', {
        type: 'button',
        class: `roll-cell${step % 4 === 0 ? ' beat' : ''}`,
        'data-step': step,
        'data-pitch': pitchIndex,
        'aria-pressed': 'false'
      });
      btn.addEventListener('click', () => tapCell(pitchIndex, step));
      stepsEl.append(btn);
      buttons.push(btn);
    }
    const row = el('div', { class: 'roll-row' }, key, stepsEl);
    roll.append(row);
    cells[pitchIndex] = buttons;
    rows[pitchIndex] = { row, key };
  }

  function bindKey(key, trackId, midi) {
    key.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      key.classList.add('is-down');
      app.engine.previewNote(trackId, midi, trackId === 'lead' ? 0.6 : 0.45);
    });
    const release = () => key.classList.remove('is-down');
    key.addEventListener('pointerup', release);
    key.addEventListener('pointercancel', release);
    key.addEventListener('pointerleave', release);
    key.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      key.classList.add('is-down');
      app.engine.previewNote(trackId, midi, 0.45);
      setTimeout(release, 170);
    });
  }

  function buildKeyboard(baseNote, trackId) {
    keyboard.textContent = '';
    for (const offset of WHITE_OFFSETS) {
      const midi = baseNote + offset;
      const name = midiToName(midi);
      const label = offset === 0 || offset === 12 ? name : pitchClassLabel(name);
      const key = el('button', {
        type: 'button',
        class: 'key-white',
        'data-midi': midi,
        'aria-label': `${name} key`,
        text: label
      });
      bindKey(key, trackId, midi);
      keyboard.append(key);
    }
    for (const { offset, afterWhite } of BLACK_OFFSETS) {
      const midi = baseNote + offset;
      const key = el('button', {
        type: 'button',
        class: 'key-black',
        'data-midi': midi,
        'aria-label': `${midiToName(midi)} key`,
        style: `left:calc(${(afterWhite + 1) * 12.5}% - 4.5%)`
      });
      bindKey(key, trackId, midi);
      keyboard.append(key);
    }
  }

  function sync() {
    const trackId = TRACK_BY_ID[state.melody.track] ? state.melody.track : 'bass';
    const track = TRACK_BY_ID[trackId];
    const notes = state.patterns[state.patternId].melodic[trackId];

    roll.style.setProperty('--mel-c', track.color);
    rollRange.textContent = `${track.synthName} · ${midiToName(track.baseNote)}–${midiToName(track.baseNote + PITCH_RANGE - 1)}`;

    synthSeg.querySelectorAll('.seg-btn').forEach((btn) => {
      const on = btn.dataset.track === trackId;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    lenSeg.querySelectorAll('.seg-btn').forEach((btn) => {
      const on = Number(btn.dataset.len) === Number(state.melody.len);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    for (let pitchIndex = 0; pitchIndex < PITCH_RANGE; pitchIndex++) {
      const midi = track.baseNote + pitchIndex;
      const name = midiToName(midi);
      const pitchClass = midiToPitchClass(midi);
      rows[pitchIndex].key.textContent = name;
      rows[pitchIndex].row.classList.toggle('is-black', BLACK_PITCH_CLASSES.includes(pitchClass));
      rows[pitchIndex].row.classList.toggle('is-root', pitchClass === 0);
      const rowCells = cells[pitchIndex];
      for (let step = 0; step < STEPS; step++) {
        const btn = rowCells[step];
        btn.classList.remove('is-note', 'is-tail');
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', `${name}, step ${step + 1}`);
      }
    }

    for (let start = 0; start < STEPS; start++) {
      const note = notes[start];
      if (!note) continue;
      const pitchIndex = note.pitch - track.baseNote;
      if (pitchIndex < 0 || pitchIndex >= PITCH_RANGE) continue;
      for (let k = 0; k < note.len && start + k < STEPS; k++) {
        const btn = cells[pitchIndex][start + k];
        btn.classList.add(k === 0 ? 'is-note' : 'is-tail');
        btn.setAttribute('aria-pressed', 'true');
        btn.setAttribute('aria-label', `${midiToName(note.pitch)}, step ${start + k + 1}, on`);
      }
    }

    if (keyboardTrack !== trackId) {
      keyboardTrack = trackId;
      buildKeyboard(track.baseNote, trackId);
    }
  }

  function showPlayhead(step) {
    for (let pitchIndex = 0; pitchIndex < PITCH_RANGE; pitchIndex++) {
      const rowCells = cells[pitchIndex];
      for (let s = 0; s < STEPS; s++) {
        rowCells[s].classList.toggle('is-playing', step >= 0 && s === step);
      }
    }
  }

  return { sync, showPlayhead };
}
