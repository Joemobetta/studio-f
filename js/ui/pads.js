/* Studio F: big live drum pads. */

import { DRUM_TRACKS } from '../config.js';
import { $, el, onTap } from './dom.js';

export function initPads(app) {
  const root = $('#pads');
  const pads = [];

  for (const track of DRUM_TRACKS) {
    const label = el('span', { text: track.name });
    const pad = el('button', {
      type: 'button',
      class: 'pad',
      'data-track': track.id,
      style: `--c:${track.color}`,
      'aria-label': `${track.name} pad`
    }, label);

    let timer = null;
    onTap(pad, () => {
      app.engine.previewDrum(track.id);
      pad.classList.add('is-hit');
      clearTimeout(timer);
      timer = setTimeout(() => pad.classList.remove('is-hit'), 140);
    });

    root.append(pad);
    pads.push({ pad, track });
  }

  /* Reflect mute in the pad look so a silent pad is not a surprise. */
  function sync() {
    for (const entry of pads) {
      const muted = app.state.tracks[entry.track.id].mute;
      entry.pad.classList.toggle('is-muted', muted);
      entry.pad.setAttribute('aria-label', `${entry.track.name} pad${muted ? ', muted' : ''}`);
    }
  }

  return { sync };
}
