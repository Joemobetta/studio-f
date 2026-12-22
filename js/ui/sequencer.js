/* Studio F: step sequencer view. Drum tracks are editable; melodic rows are a read-only
   summary that opens the Melody tab. */

import { DRUM_TRACKS, MELODIC_TRACKS, STEPS } from '../config.js';
import { $, el } from './dom.js';
import { findNoteCovering } from '../state.js';

function hexToRgba(hex, alpha) {
  const value = String(hex).replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(255, 90, 31, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function initSequencer(app) {
  const state = app.state;
  const root = $('#sequencer');
  const patternName = $('#seqPatternName');
  const cards = [];
  const allButtons = [];

  function toggleDrum(trackId, step) {
    const steps = state.patterns[state.patternId].drums[trackId];
    const next = !steps[step];
    steps[step] = next;
    app.changed();
    if (next) app.engine.previewDrum(trackId);
  }

  for (const track of DRUM_TRACKS) {
    const buttons = [];
    const stepsEl = el('div', { class: 'steps', role: 'group', 'aria-label': `${track.name} steps` });
    for (let step = 0; step < STEPS; step++) {
      const btn = el('button', {
        type: 'button',
        class: `step-btn${step % 4 === 0 ? ' beat' : ''}`,
        'data-step': step,
        'aria-pressed': 'false',
        'aria-label': `${track.name} step ${step + 1}`
      });
      btn.addEventListener('click', () => toggleDrum(track.id, step));
      stepsEl.append(btn);
      buttons.push(btn);
      allButtons.push(btn);
    }
    const tag = el('span', { class: 'track-tag muted-tag', text: 'Muted', hidden: true });
    const head = el('div', { class: 'track-head' },
      el('span', { class: 'track-dot' }),
      el('span', { class: 'track-name', text: track.name }),
      tag
    );
    const card = el('div', {
      class: 'track-card',
      'data-track': track.id,
      style: `--c:${track.color};--glow:${hexToRgba(track.color, 0.32)}`
    }, head, stepsEl);
    root.append(card);
    cards.push({ kind: 'drum', track, card, buttons, tag });
  }

  for (const track of MELODIC_TRACKS) {
    const buttons = [];
    const stepsEl = el('div', { class: 'steps', role: 'group', 'aria-label': `${track.name} melody notes` });
    for (let step = 0; step < STEPS; step++) {
      const btn = el('button', {
        type: 'button',
        class: `step-btn${step % 4 === 0 ? ' beat' : ''}`,
        'data-step': step,
        'aria-pressed': 'false',
        'aria-label': `${track.name} melody, step ${step + 1}. Opens the Melody tab`
      });
      btn.addEventListener('click', () => app.openMelody(track.id));
      stepsEl.append(btn);
      buttons.push(btn);
      allButtons.push(btn);
    }
    const tag = el('span', { class: 'track-tag', text: 'Melody ›' });
    const head = el('div', { class: 'track-head' },
      el('span', { class: 'track-dot' }),
      el('span', { class: 'track-name', text: track.name }),
      tag
    );
    const card = el('div', {
      class: 'track-card is-summary',
      'data-track': track.id,
      style: `--c:${track.color};--glow:${hexToRgba(track.color, 0.32)}`
    }, head, stepsEl);
    root.append(card);
    cards.push({ kind: 'melodic', track, card, buttons, tag: null });
  }

  function sync() {
    const patternId = state.patternId;
    patternName.textContent = patternId;
    const pattern = state.patterns[patternId];

    for (const entry of cards) {
      const muted = state.tracks[entry.track.id].mute;
      entry.card.classList.toggle('is-muted', muted);

      if (entry.kind === 'drum') {
        const steps = pattern.drums[entry.track.id];
        entry.buttons.forEach((btn, step) => {
          const on = !!steps[step];
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          btn.setAttribute('aria-label', `${entry.track.name} step ${step + 1}${on ? ', on' : ', off'}`);
        });
        entry.tag.hidden = !muted;
      } else {
        const notes = pattern.melodic[entry.track.id];
        entry.buttons.forEach((btn, step) => {
          const cover = findNoteCovering(notes, step);
          const on = cover >= 0;
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          btn.classList.toggle('is-head', on && cover === step);
          btn.classList.toggle('is-tail', on && cover !== step);
        });
      }
    }
  }

  function showPlayhead(step) {
    for (const btn of allButtons) {
      btn.classList.toggle('is-playing', step >= 0 && Number(btn.dataset.step) === step);
    }
  }

  return { sync, showPlayhead };
}
