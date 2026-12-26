import { state } from '../state.js';
import { restartGame, pauseMusic, resumeMusic } from '../gameFlow.js';
import * as audio from '../audio.js';
import { applySavedVisualSettings, applyVisualSettings, getVisualSettings } from '../visuals.js';
import { saveJSON } from '../ui/storage.js';

const el = id => document.getElementById(id);
const overlay = el('pause-overlay');
const panel = el('cp');
const visuals = { shadows: 'shadows', bloom: 'bloom', reflections: 'reflections', accent: 'accentLights' };
const volumes = {
  master: [audio.getMasterVolume, audio.setMasterVolume],
  music: [audio.getMusicVolume, audio.setMusicVolume],
  sfx: [audio.getSfxVolume, audio.setSfxVolume],
};
for (const range of overlay.querySelectorAll('[data-sfx]')) {
  const key = range.dataset.sfx;
  volumes['sfx-' + key] = [() => audio.getSoundVolume(key), v => audio.setSoundVolume(key, v)];
}

function settings() {
  return {
    muted: audio.getMuted(), music: audio.getMusicVolume(), sfx: audio.getSfxVolume(),
    master: audio.getMasterVolume(), sounds: audio.getAllSoundVolumes(),
  };
}
export function saveAudio() { saveJSON('capsuleHavoc.audio.v1', settings()); }

function syncVolume(id) {
  const prefix = 'pm-' + id;
  const v = volumes[id][0]();
  el(prefix).value = v;
  el(prefix + '-num').value = v.toFixed(2);
  el(prefix + '-val').textContent = Math.round(v * 100) + '%';
}
for (const [id, [, set]] of Object.entries(volumes)) {
  for (const suffix of ['', '-num']) {
    const control = el('pm-' + id + suffix);
    control.addEventListener(suffix ? 'change' : 'input', () => {
      if (Number.isFinite(control.valueAsNumber)) set(control.valueAsNumber);
      syncVolume(id);
      saveAudio();
    });
  }
}
for (const [id, key] of Object.entries(visuals)) {
  const control = el('pm-visual-' + id);
  control.onchange = () => applyVisualSettings({
    [key]: key === 'shadows' ? control.value : control.value === 'on'
  });
}
applySavedVisualSettings();

function showPage(name) {
  for (const page of overlay.querySelectorAll('.pause-page')) {
    page.classList.toggle('active', page.id === 'pause-page-' + name);
  }
  el('pause-menu-title').textContent = name === 'main' ? 'PAUSED' :
    name === 'sfxmixer' ? 'SFX MIXER' : name.toUpperCase();
  Object.keys(volumes).forEach(syncVolume);
  const prefs = getVisualSettings();
  for (const [id, key] of Object.entries(visuals)) {
    el('pm-visual-' + id).value = key === 'shadows' ? prefs[key] : prefs[key] ? 'on' : 'off';
  }
}

function canToggle() {
  return state.uiMode === 'playing' && !state.gameOver && !state.upgradeOpen &&
    !el('countdown').classList.contains('show');
}

export function togglePause() {
  if (!canToggle()) return;
  const open = overlay.classList.toggle('show');
  state.paused = open;
  if (open) {
    showPage('main');
    pauseMusic();
  } else resumeMusic();
}

export function togglePanel() {
  if (!canToggle() || overlay.classList.contains('show')) return;
  state.panelOpen = panel.classList.toggle('open');
  state.paused = state.panelOpen;
  if (state.panelOpen) {
    pauseMusic();
    panel.dispatchEvent(new Event('refresh'));
  } else resumeMusic();
}

el('cp-close').onclick = togglePanel;
el('pause-btn').onclick = () => { togglePanel(); togglePause(); };
el('pause-resume-btn').onclick = togglePause;
el('pause-restart-btn').onclick = () => {
  overlay.classList.remove('show');
  audio.stopMusic();
  restartGame();
};
el('pause-quit-btn').onclick = () => {
  overlay.classList.remove('show');
  window.showMainMenu();
};
for (const [button, page] of Object.entries({
  settings: 'settings', audio: 'audio', visuals: 'visuals', sfxmixer: 'sfxmixer',
  back: 'main', 'audio-back': 'settings', 'visuals-back': 'settings', 'sfxmixer-back': 'audio',
})) el('pause-' + button + '-btn').onclick = () => showPage(page);

export function downloadSettings(name, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = name + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
el('pm-export-btn').onclick = el('pm-export-btn-2').onclick =
  () => downloadSettings('capsule-audio', settings());
