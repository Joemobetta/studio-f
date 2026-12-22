# Studio F

A small, phone-first beat maker. It runs in the browser, needs no account, and works offline.
Every sound is made live with the Web Audio API. There are no sample files, no ads, no tracking, and no network calls after the page loads.

**Live app:** https://joemobetta.github.io/studio-f/
**Code:** https://github.com/Joemobetta/studio-f

The live app is served by GitHub Pages from the `main` branch of this repository.

## What it does

- **Step sequencer**: 16 steps per track. 8 drum tracks (Kick, Snare, Clap, Closed Hat, Open Hat, Tom, Cowbell, Rim) and 3 synth tracks (Bass, Pluck, Whistle).
- **Patterns A and B**: 2 patterns per song. Switch them at any time. During play, the switch happens at the end of the bar so the groove never breaks. **Clear** clears the current pattern (tap twice).
- **Tempo and swing**: BPM slider from 60 to 200, and a swing control that pushes every second 16th note later.
- **Playhead**: a soft outline follows the steps that are playing.
- **Drum pads**: 8 big pads to play drums live. Pad hits use the Mix volume and mute of that track.
- **Melody**: a piano roll (13 pitches x 16 steps) for Bass, Pluck and Whistle. Pick a note length of 1, 2 or 4 steps, then tap a cell to place a note. Tap a lit cell to erase its note. A small keyboard plays the selected synth.
- **Mix**: volume slider and Mute button for each of the 11 tracks.
- **Songs**: save a named song in the phone browser (IndexedDB, with a localStorage fallback) and load it later. **New song** starts a blank song. The current song is also autosaved, so it comes back when you reopen the app.
- **Export WAV**: render Loop A, Loop B, or the Song (A then B) to a 16-bit stereo WAV file and download it. A progress note shows each step of the render.
- **Offline PWA**: install it to the home screen. A service worker keeps the app files on the phone.

The app opens with a demo groove in pattern A and a busier fill in pattern B. Edit it freely, or press **Clear** and start your own.

## Install it on a Samsung Android phone

1. Open the live link (https://joemobetta.github.io/studio-f/) in **Chrome** (not the in-app browser of a chat app).
2. Tap the **three-dot menu** and tap **Install app** (or **Add to Home screen**).
3. Tap **Install**. The Studio F icon (orange tile with a dark F) appears on the home screen.
4. Open Studio F from the home screen. It starts in full screen, like a normal app.
5. Turn on airplane mode and open it again. It still works. The **Offline ready** badge shows when the files are stored on the phone.

To remove it: long-press the icon and choose **Uninstall**.

## How to add new sounds

All sounds live in `js/audio/instruments.js`. Each voice is a plain function that makes sound with Web Audio nodes. Nothing else in the app needs to know how a voice works.

**Add a drum** (for example a crash):

1. In `js/audio/instruments.js`, write a voice:
   ```js
   function crash(ctx, dest, time, velocity) {
     const noise = noiseSource(ctx, time, 1.2);
     const highpass = makeFilter(ctx, 'highpass', 5000);
     const gain = decayEnvelope(ctx, dest, time, 0.6 * velocity, 0.002, 1.1);
     noise.connect(highpass); highpass.connect(gain);
   }
   ```
2. Add it to `DRUMS`: `export const DRUMS = { kick, ..., crash };`
3. In `js/config.js`, add a track to `DRUM_TRACKS`:
   ```js
   { id: 'crash', name: 'Crash', instrument: 'crash', volume: 0.5, color: '#9be564' }
   ```
   The sequencer, pads, mix and WAV export pick it up automatically. Older saved songs get an empty row for the new track.

**Add a synth**: write `function keys(ctx, dest, time, freq, dur, velocity)`, add it to `SYNTHS`, then add a track to `MELODIC_TRACKS` with `id`, `synthName`, `instrument`, `baseNote` (lowest MIDI note) and `range` (number of pitch rows). The piano roll uses the same 13-row range.

**Add effects** (reverb, delay, filter): open `js/audio/mixer.js`. `buildGraph()` builds one gain bus per track, then the master gain and compressor. Put effect nodes between a bus and `master`, or replace the master section. Live play and WAV export both call `buildGraph()`, so an effect added there is heard live and written to the export.

**Add more patterns** (C, D ...): the pattern list is the `['A', 'B']` spots in `js/state.js`, `js/audio/engine.js` and `js/ui/transport.js`. Add the new pattern button to `.pattern-seg` in `index.html`.

## Files

```
index.html              page structure (views, transport, tab bar)
styles.css              dark studio theme, accent colour, phone-first layout
manifest.webmanifest    PWA manifest
sw.js                   service worker (offline cache)
js/main.js              boot: state, engine, tabs, autosave, service worker
js/config.js            tracks, colours, demo patterns, note names
js/state.js             pattern and song data, save/sanitize helpers
js/storage.js           IndexedDB + localStorage helpers
js/audio/events.js      step timing, swing, hit lookup (pure functions)
js/audio/instruments.js every drum and synth voice
js/audio/mixer.js       master chain, track buses, triggerStep
js/audio/engine.js      live playback, lookahead scheduler, live previews
js/audio/render.js      offline render and WAV encoder
js/ui/*.js              transport, sequencer, pads, melody, mix, songs views
icons/                  app icons (generated by scripts/make-icons.mjs)
scripts/make-icons.mjs  draws the PNG icons with no dependencies
tests/timing.test.mjs   timing and data checks (node only)
```

## Development

No build step and no dependencies. It is a static site.

```bash
npm start          # serve on http://localhost:3000 (python3 http.server)
npm test           # sequencer timing and data model checks
npm run icons      # redraw the PNG icons from scripts/make-icons.mjs
```

Install the app on the phone only from an HTTPS link (such as the live link above); service workers do not run on plain HTTP.

### Change checklist

1. Edit `CACHE_NAME` in `sw.js` (for example `studio-f-v2`) and add any new file to `PRECACHE`.
2. Run `npm test`.
3. Commit and push to `main`. GitHub Pages publishes the new version.
