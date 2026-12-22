/* Studio F: sticky transport bar (Play/Stop, patterns A/B, Clear, BPM, Swing). */

import { MIN_BPM, MAX_BPM } from '../config.js';
import { $, $$, armButton, paintRange } from './dom.js';
import { emptyPattern, clamp } from '../state.js';

export function initTransport(app) {
  const state = app.state;
  const playBtn = $('#playBtn');
  const playLabel = $('#playLabel');
  const bpmSlider = $('#bpmSlider');
  const bpmOut = $('#bpmOut');
  const swingSlider = $('#swingSlider');
  const swingOut = $('#swingOut');
  const patternBtns = $$('.pattern-seg .seg-btn');
  const clearBtn = $('#clearBtn');

  playBtn.addEventListener('click', () => {
    if (app.engine.playing) app.engine.stop();
    else app.engine.play();
  });

  bpmSlider.addEventListener('input', () => {
    state.bpm = clamp(Math.round(Number(bpmSlider.value) || 100), MIN_BPM, MAX_BPM);
    bpmOut.textContent = String(state.bpm);
    paintRange(bpmSlider);
    app.touch();
  });

  swingSlider.addEventListener('input', () => {
    state.swing = clamp(Math.round(Number(swingSlider.value) || 0), 0, 100);
    swingOut.textContent = `${state.swing}%`;
    paintRange(swingSlider);
    app.touch();
  });

  for (const btn of patternBtns) {
    btn.addEventListener('click', () => app.setPattern(btn.dataset.pattern));
  }

  armButton(clearBtn, 'Tap again', () => {
    state.patterns[state.patternId] = emptyPattern();
    app.changed();
    app.toast(`Pattern ${state.patternId} cleared`);
  });

  function sync() {
    bpmSlider.value = String(state.bpm);
    bpmOut.textContent = String(state.bpm);
    paintRange(bpmSlider);
    swingSlider.value = String(state.swing);
    swingOut.textContent = `${state.swing}%`;
    paintRange(swingSlider);

    for (const btn of patternBtns) {
      const id = btn.dataset.pattern;
      const isCurrent = state.patternId === id;
      const isQueued = state.pendingPattern === id;
      btn.classList.toggle('is-on', isCurrent);
      btn.classList.toggle('is-queued', isQueued);
      btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
      if (isQueued) btn.setAttribute('aria-label', `Pattern ${id}, starts at the end of this bar`);
      else btn.setAttribute('aria-label', `Pattern ${id}`);
    }
  }

  function setPlaying(playing) {
    playBtn.classList.toggle('is-playing', playing);
    playLabel.textContent = playing ? 'Stop' : 'Play';
    playBtn.setAttribute('aria-label', playing ? 'Stop' : 'Play');
  }

  return { sync, setPlaying };
}
