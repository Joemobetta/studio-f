/* Studio F: mix view. Volume slider and mute button for every track. */

import { DRUM_TRACKS, MELODIC_TRACKS } from '../config.js';
import { $, el, paintRange } from './dom.js';

export function initMix(app) {
  const state = app.state;
  const root = $('#mix');
  const rows = [];

  function addGroup(title, tracks) {
    root.append(el('div', { class: 'mix-group', text: title }));
    for (const track of tracks) {
      const range = el('input', {
        type: 'range',
        min: '0',
        max: '100',
        step: '1',
        value: String(Math.round(state.tracks[track.id].volume * 100)),
        'aria-label': `${track.name} volume`
      });
      const muteBtn = el('button', {
        type: 'button',
        class: 'mute-btn',
        'aria-pressed': 'false',
        'aria-label': `Mute ${track.name}`,
        text: 'Mute'
      });

      range.addEventListener('input', () => {
        state.tracks[track.id].volume = Number(range.value) / 100;
        paintRange(range);
        app.engine.applyTrackMix(track.id);
        app.modules.sequencer.sync?.();
        app.touch();
      });

      muteBtn.addEventListener('click', () => {
        state.tracks[track.id].mute = !state.tracks[track.id].mute;
        app.engine.applyTrackMix(track.id);
        app.changed();
      });

      const row = el('div', { class: 'mix-row', 'data-track': track.id },
        el('div', { class: 'mix-name' },
          el('span', { class: 'track-dot', style: `--c:${track.color}` }),
          el('span', { text: track.name })
        ),
        range,
        muteBtn
      );
      root.append(row);
      rows.push({ track, row, range, muteBtn });
    }
  }

  addGroup('Drums', DRUM_TRACKS);
  addGroup('Synths', MELODIC_TRACKS);

  function sync() {
    for (const entry of rows) {
      const setting = state.tracks[entry.track.id];
      entry.range.value = String(Math.round(setting.volume * 100));
      paintRange(entry.range);
      entry.muteBtn.setAttribute('aria-pressed', setting.mute ? 'true' : 'false');
      entry.muteBtn.setAttribute('aria-label', `${setting.mute ? 'Unmute' : 'Mute'} ${entry.track.name}`);
      entry.row.classList.toggle('is-muted', setting.mute);
    }
  }

  return { sync };
}
