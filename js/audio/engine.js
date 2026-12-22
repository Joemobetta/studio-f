/* Studio F: live audio engine. Lookahead scheduler:
   a timer wakes every 25 ms and books any step that falls inside the next 140 ms.
   The audio clock (ctx.currentTime) drives all sound times, so timing stays tight even when the UI is busy. */

import { STEPS, TRACKS } from '../config.js';
import { stepDuration, stepStartTime } from './events.js';
import { buildGraph, setBusGain, triggerStep } from './mixer.js';
import { playDrum, playNote } from './instruments.js';

const LOOKAHEAD_SECONDS = 0.14;
const TIMER_MS = 25;
const START_DELAY = 0.08;

export class Engine {
  constructor(state, handlers = {}) {
    this.state = state;
    this.handlers = handlers;
    this.ctx = null;
    this.graph = null;

    this.playing = false;
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
    this.loopPattern = 'A';
    this.pending = null;
    this.queue = [];
    this.last = null;
  }

  /* Create the AudioContext and graph on the first user gesture (mobile browsers need that). */
  ensureContext() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.graph) {
      this.graph = buildGraph(this.ctx, this.state.tracks, this.ctx.destination);
    }
    return this.ctx;
  }

  syncTrackGains() {
    if (!this.ctx || !this.graph) return;
    for (const track of TRACKS) {
      const setting = this.state.tracks[track.id];
      setBusGain(this.ctx, this.graph, track.id, setting.volume, setting.mute);
    }
  }

  applyTrackMix(trackId) {
    if (!this.ctx || !this.graph) return;
    const setting = this.state.tracks[trackId];
    if (setting) setBusGain(this.ctx, this.graph, trackId, setting.volume, setting.mute);
  }

  play() {
    if (this.playing) return;
    const ctx = this.ensureContext();
    this.syncTrackGains();

    this.playing = true;
    this.step = 0;
    this.pending = null;
    this.last = null;
    this.queue = [];
    this.loopPattern = this.state.patternId === 'B' ? 'B' : 'A';
    this.state.pendingPattern = null;
    this.nextTime = ctx.currentTime + START_DELAY;

    this.timer = setInterval(() => this.tick(), TIMER_MS);
    this.tick();
    this.handlers.onPlayChange?.(true);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.queue = [];
    this.last = null;
    this.pending = null;
    this.state.pendingPattern = null;
    this.handlers.onPlayChange?.(false);
  }

  tick() {
    if (!this.playing) return;
    const ctx = this.ctx;
    const state = this.state;
    let guard = 0;

    while (this.nextTime < ctx.currentTime + LOOKAHEAD_SECONDS && guard++ < 64) {
      const step = this.step;

      // A queued pattern switch happens at the loop boundary, so the bar never breaks.
      if (step === 0 && this.pending && this.pending !== this.loopPattern) {
        this.loopPattern = this.pending;
        this.pending = null;
        state.patternId = this.loopPattern;
        state.pendingPattern = null;
        this.handlers.onPatternSwitch?.(this.loopPattern);
      }

      const stepDur = stepDuration(state.bpm);
      const pattern = state.patterns[this.loopPattern] || state.patterns.A;
      const base = this.nextTime;

      triggerStep(ctx, this.graph.buses, pattern, step, base, stepDur, state.swing);

      this.queue.push({ step, time: stepStartTime(base, step, stepDur, state.swing) });
      this.nextTime = base + stepDur;
      this.step = (step + 1) % STEPS;
    }
  }

  /* Pattern buttons: immediate when stopped, queued to the loop boundary while playing. */
  requestPattern(patternId) {
    const state = this.state;
    if (!this.playing) {
      state.patternId = patternId;
      state.pendingPattern = null;
      return;
    }
    if (this.pending === patternId || patternId === this.loopPattern) {
      this.pending = null;
      state.pendingPattern = null;
      return;
    }
    this.pending = patternId;
    state.pendingPattern = patternId;
  }

  /* Latest step whose sound time has passed. Called from requestAnimationFrame. */
  currentPlayhead() {
    if (!this.playing || !this.ctx) return null;
    const now = this.ctx.currentTime;
    while (this.queue.length && this.queue[0].time <= now + 0.004) {
      this.last = this.queue.shift();
    }
    return this.last;
  }

  /* Live audition sounds. */
  previewDrum(trackId) {
    const ctx = this.ensureContext();
    this.syncTrackGains();
    const bus = this.graph.buses[trackId];
    if (bus) playDrum(ctx, bus, trackId, ctx.currentTime + 0.005, 1);
  }

  previewNote(trackId, midi, dur = 0.4) {
    const ctx = this.ensureContext();
    this.syncTrackGains();
    const bus = this.graph.buses[trackId];
    if (bus) playNote(ctx, bus, trackId, midi, ctx.currentTime + 0.005, dur, 1);
  }
}
