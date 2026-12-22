/* Studio F: songs view. Save and load named songs, start a new song, export WAV. */

import { packSong, sanitizeSong, createBlankSong } from '../state.js';
import { saveSong, listSongs, deleteSong } from '../storage.js';
import { renderWav } from '../audio/render.js';
import { $, $$, el, armButton, toast } from './dom.js';

const pad2 = (n) => String(n).padStart(2, '0');

function formatDate(ts) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function slug(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function initSongs(app) {
  const state = app.state;
  const songName = $('#songName');
  const saveBtn = $('#saveBtn');
  const newBtn = $('#newBtn');
  const songList = $('#songList');
  const exportBtns = $$('#exportSeg .seg-btn');
  const exportBtn = $('#exportBtn');
  const exportNote = $('#exportNote');

  let songs = [];
  let exporting = false;
  let exportTarget = state.patternId === 'B' ? 'B' : 'A';
  let armedDelete = null;
  let armedDeleteTimer = null;

  /* ---------- Song name and save ---------- */

  songName.addEventListener('input', () => {
    state.name = songName.value.slice(0, 40);
    app.touch();
  });

  async function handleSave() {
    const name = songName.value.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!name) {
      toast('Type a song name first.');
      songName.focus();
      return;
    }
    state.name = name;
    songName.value = name;
    const record = { name, savedAt: Date.now(), song: packSong({ ...state, name }) };
    try {
      await saveSong(record);
      toast(`Saved “${name}”`);
    } catch (error) {
      toast('Could not save this song. Storage may be full.');
    }
    await refreshList();
    app.touch();
  }

  saveBtn.addEventListener('click', () => { handleSave(); });
  songName.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      songName.blur();
      handleSave();
    }
  });

  armButton(newBtn, 'Tap again to start new', () => {
    app.replaceSong(createBlankSong());
    app.changed();
    app.showView('sequencer');
    toast('New song ready');
  });

  /* ---------- Saved song list ---------- */

  function resetArmedDelete() {
    clearTimeout(armedDeleteTimer);
    if (armedDelete) {
      armedDelete.dataset.armed = '';
      armedDelete.textContent = 'Delete';
      armedDelete.classList.remove('is-armed');
    }
    armedDelete = null;
  }

  async function refreshList() {
    try {
      songs = await listSongs();
    } catch (error) {
      songs = [];
    }
    renderList();
  }

  function renderList() {
    songList.textContent = '';
    if (!songs.length) {
      songList.append(el('p', { class: 'song-empty', text: 'No saved songs yet. Save your first beat above.' }));
      return;
    }
    for (const record of songs) {
      const meta = `${record.song?.bpm ?? '—'} BPM · swing ${record.song?.swing ?? 0}% · ${formatDate(record.savedAt)}`;
      const loadBtn = el('button', { type: 'button', class: 'song-load', 'aria-label': `Load ${record.name}`, text: 'Load' });
      const delBtn = el('button', { type: 'button', class: 'song-del', 'aria-label': `Delete ${record.name}`, text: 'Delete' });

      loadBtn.addEventListener('click', () => loadRecord(record));
      delBtn.addEventListener('click', async () => {
        if (delBtn.dataset.armed === '1') {
          clearTimeout(armedDeleteTimer);
          delBtn.disabled = true;
          await deleteRecord(record.name);
          return;
        }
        if (armedDelete && armedDelete !== delBtn) resetArmedDelete();
        armedDelete = delBtn;
        delBtn.dataset.armed = '1';
        delBtn.textContent = 'Sure?';
        delBtn.classList.add('is-armed');
        armedDeleteTimer = setTimeout(resetArmedDelete, 3000);
      });

      songList.append(el('div', { class: 'song-item' },
        el('div', { class: 'song-info' },
          el('div', { class: 'song-title', text: record.name }),
          el('div', { class: 'song-meta', text: meta })
        ),
        loadBtn,
        delBtn
      ));
    }
  }

  async function deleteRecord(name) {
    try {
      await deleteSong(name);
      toast(`Deleted “${name}”`);
    } catch (error) {
      toast('Could not delete this song.');
    }
    resetArmedDelete();
    await refreshList();
  }

  function loadRecord(record) {
    const song = sanitizeSong(record.song);
    song.name = record.name;
    app.replaceSong(song);
    exportTarget = 'A';
    app.changed();
    app.showView('sequencer');
    toast(`Loaded “${record.name}”`);
  }

  /* ---------- Export WAV ---------- */

  function paintExportButtons() {
    for (const btn of exportBtns) {
      const on = btn.dataset.export === exportTarget;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  for (const btn of exportBtns) {
    btn.addEventListener('click', () => {
      if (exporting) return;
      exportTarget = btn.dataset.export;
      paintExportButtons();
      exportNote.textContent = exportTarget === 'song'
        ? 'The song is 2 bars: pattern A, then pattern B.'
        : `One loop of pattern ${exportTarget} (1 bar, 16 steps).`;
    });
  }

  exportBtn.addEventListener('click', async () => {
    if (exporting) return;
    exporting = true;
    exportBtn.disabled = true;
    exportBtn.textContent = 'Working…';

    const song = packSong(state);
    const patternIds = exportTarget === 'song' ? ['A', 'B'] : [exportTarget];
    const label = exportTarget === 'song' ? 'song' : `loop-${exportTarget.toLowerCase()}`;
    const safeName = slug(state.name) || 'studio-f';

    try {
      const blob = await renderWav({
        song,
        patternIds,
        onProgress: (progress, message) => {
          const pct = Math.round(progress * 100);
          exportNote.textContent = `${message} ${pct}%`;
          exportBtn.textContent = `${pct}%`;
        }
      });
      const filename = `studio-f-${safeName}-${label}.wav`;
      downloadBlob(blob, filename);
      const bars = patternIds.length === 1 ? '1 bar' : `${patternIds.length} bars`;
      exportNote.textContent = `Export ready: ${filename} (${bars}). Look in your Downloads folder.`;
      toast('WAV exported');
    } catch (error) {
      console.error('Export failed', error);
      exportNote.textContent = `Export failed: ${error && error.message ? error.message : 'unknown error'}`;
    } finally {
      exporting = false;
      exportBtn.disabled = false;
      exportBtn.textContent = 'Export WAV';
    }
  });

  /* ---------- Sync ---------- */

  function sync() {
    if (document.activeElement !== songName) songName.value = state.name || '';
    paintExportButtons();
  }

  refreshList();

  return { sync, refreshList };
}
