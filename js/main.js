/* Studio F: app entry. Creates the state, the engine, the views and the tab bar. */

import { TRACK_BY_ID, NOTE_LENGTHS, MIN_BPM, MAX_BPM } from './config.js';
import { createDefaultSong, sanitizeSong, createBlankSong, packSong, clamp } from './state.js';
import { Engine } from './audio/engine.js';
import { saveSession, loadSession } from './storage.js';
import { $, $$, toast } from './ui/dom.js';
import { initTransport } from './ui/transport.js';
import { initSequencer } from './ui/sequencer.js';
import { initPads } from './ui/pads.js';
import { initMelody } from './ui/melody.js';
import { initMix } from './ui/mix.js';
import { initSongs } from './ui/songs.js';

const VIEWS = ['sequencer', 'pads', 'melody', 'mix', 'songs'];
const MODULES = ['transport', 'sequencer', 'pads', 'melody', 'mix', 'songs'];

/* ---------- State (restore the last session, or load the demo groove) ---------- */

const savedSession = loadSession();

function createState() {
  const saved = savedSession && savedSession.state ? savedSession.state : null;
  const song = saved ? sanitizeSong(saved) : createDefaultSong();
  const savedTrack = savedSession?.melody?.track;
  const melodyTrack = savedTrack && TRACK_BY_ID[savedTrack] && TRACK_BY_ID[savedTrack].synthName ? savedTrack : 'bass';
  const melodyLen = NOTE_LENGTHS.includes(savedSession?.melody?.len) ? savedSession.melody.len : 1;
  return {
    name: song.name,
    bpm: song.bpm,
    swing: song.swing,
    tracks: song.tracks,
    patterns: song.patterns,
    patternId: savedSession?.patternId === 'B' ? 'B' : 'A',
    pendingPattern: null,
    view: VIEWS.includes(savedSession?.view) ? savedSession.view : 'sequencer',
    melody: { track: melodyTrack, len: melodyLen }
  };
}

const state = createState();

let playheadDirty = true;
let lastStep = -1;
let rafId = 0;
let autosaveTimer = null;

const app = {
  state,
  engine: null,
  toast,
  modules: {}
};

/* ---------- Engine ---------- */

app.engine = new Engine(state, {
  onPlayChange(playing) {
    app.modules.transport.setPlaying(playing);
    if (playing) {
      playheadDirty = true;
      ensureFrameLoop();
    } else {
      lastStep = -1;
      app.modules.sequencer.showPlayhead(-1);
      app.modules.melody.showPlayhead(-1);
    }
    app.modules.transport.sync();
    autosaveSoon();
  },
  onPatternSwitch(patternId) {
    playheadDirty = true;
    app.modules.transport.sync();
    app.modules.sequencer.sync();
    app.modules.melody.sync();
    autosaveSoon();
    const status = document.getElementById('liveStatus');
    if (status) status.textContent = `Pattern ${patternId} started`;
  }
});

/* ---------- Playhead loop (requestAnimationFrame reads the engine's audio clock) ---------- */

function frame() {
  rafId = 0;
  if (!app.engine.playing) return;
  const head = app.engine.currentPlayhead();
  const step = head ? head.step : -1;
  if (step !== lastStep || playheadDirty) {
    lastStep = step;
    playheadDirty = false;
    app.modules.sequencer.showPlayhead(step);
    app.modules.melody.showPlayhead(step);
  }
  rafId = requestAnimationFrame(frame);
}

function ensureFrameLoop() {
  if (!rafId) rafId = requestAnimationFrame(frame);
}

/* ---------- Shared actions used by the view modules ---------- */

function updateHeader() {
  const label = state.name && state.name.trim() ? state.name.trim() : 'Untitled beat';
  $('#songLabel').textContent = label;
}

function autosaveSoon() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveNow, 250);
}

function saveNow() {
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  saveSession({
    state: packSong(state),
    patternId: state.patternId,
    view: state.view,
    melody: state.melody
  });
}

app.changed = () => {
  for (const name of MODULES) app.modules[name].sync();
  updateHeader();
  playheadDirty = true;
  autosaveSoon();
};

app.touch = () => {
  updateHeader();
  autosaveSoon();
};

app.setPattern = (patternId) => {
  if (patternId !== 'A' && patternId !== 'B') return;
  app.engine.requestPattern(patternId);
  // Stopped: the new pattern is shown at once. Playing: the switch waits for the loop end,
  // so only the transport buttons change (queued marker).
  app.changed();
};

app.openMelody = (trackId) => {
  if (!TRACK_BY_ID[trackId] || !TRACK_BY_ID[trackId].synthName) return;
  state.melody.track = trackId;
  app.showView('melody');
  app.changed();
};

app.replaceSong = (song) => {
  app.engine.stop();
  state.name = song.name || '';
  state.bpm = clamp(Math.round(song.bpm), MIN_BPM, MAX_BPM);
  state.swing = clamp(Math.round(song.swing), 0, 100);
  state.tracks = song.tracks;
  state.patterns = song.patterns;
  state.patternId = 'A';
  state.pendingPattern = null;
  lastStep = -1;
  playheadDirty = true;
  app.modules.sequencer.showPlayhead(-1);
  app.modules.melody.showPlayhead(-1);
  app.engine.syncTrackGains();
};

app.showView = (view) => {
  if (!VIEWS.includes(view)) return;
  state.view = view;
  for (const section of $$('#views .view')) section.hidden = section.dataset.view !== view;
  for (const tab of $$('.tabbar .tab')) {
    const on = tab.dataset.view === view;
    tab.classList.toggle('is-on', on);
    if (on) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  playheadDirty = true;
  if (app.engine.playing) ensureFrameLoop();
  window.scrollTo(0, 0);
  autosaveSoon();
};

/* ---------- Build the views ---------- */

app.modules.transport = initTransport(app);
app.modules.sequencer = initSequencer(app);
app.modules.pads = initPads(app);
app.modules.melody = initMelody(app);
app.modules.mix = initMix(app);
app.modules.songs = initSongs(app);

for (const tab of $$('.tabbar .tab')) {
  tab.addEventListener('click', () => app.showView(tab.dataset.view));
}

for (const name of MODULES) app.modules[name].sync();
updateHeader();
app.showView(state.view);

/* ---------- Save on the way out ---------- */

window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});

/* ---------- Service worker (offline) ---------- */

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const showPill = () => {
    const pill = $('#offlinePill');
    if (pill) pill.hidden = false;
  };
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      if (navigator.serviceWorker.controller) showPill();
      else navigator.serviceWorker.addEventListener('controllerchange', showPill, { once: true });
    })
    .catch(() => {
      // No service worker: the app still works, just not offline.
    });
}

if (document.readyState === 'complete') registerServiceWorker();
else window.addEventListener('load', registerServiceWorker);

/* Expose a small hook for debugging and the browser tests (read-only use). */
window.__studioF = { app };
