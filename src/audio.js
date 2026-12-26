// ─── audio.js ─────────────────────────────────────────────────────────────────
// Centralized audio module.
// Usage:
//   import { initAudio, playSound, resumeAudioContext,
//            startMusic, pauseMusic, resumeMusic, stopMusic } from './audio.js';

let ctx;
try { ctx = new AudioContext(); }
catch (err) { console.warn('Web Audio unavailable. Continuing without sound.', err); }
const sounds = {};
let masterVolume = 1;
export const getMasterVolume = () => masterVolume;
export function setMasterVolume(value) {
  masterVolume = Math.max(0, Math.min(1, value));
  if (musicEl) musicEl.volume = musicVolume * masterVolume;
}

// In the standalone build the WAVs are embedded. The source version uses
// normal relative URLs. Several cues share a file, so decode each only once.
const audioURL = path => window.capsuleAudio?.[path] ?? path;
const buffers = new Map();
function loadSound(path) {
  if (!buffers.has(path)) {
    buffers.set(path, fetch(audioURL(path)).then(async res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return ctx.decodeAudioData(await res.arrayBuffer());
    }));
  }
  return buffers.get(path);
}

let musicEl = null;
let _musicKey = 'game';
const MUSIC_URLS = {
  game: audioURL('./assets/music/theme.wav'),
  menu: audioURL('./assets/music/menu_theme.wav'),
};

function _setMusicKey(key) {
  const next = MUSIC_URLS[key] ? key : 'game';
  if (next === _musicKey) return;
  _musicKey = next;

  // If music element hasn't been created yet (initAudio not finished),
  // just remember the key — initAudio will create the correct element.
  if (!musicEl) return;

  const shouldPlay = _musicWanted && !muted && ctx.state === 'running';
  try { musicEl.pause(); } catch (_) {}
  musicEl.src = MUSIC_URLS[_musicKey] || MUSIC_URLS.game;
  musicEl.loop = true;
  musicEl.volume = musicVolume * masterVolume;
  musicEl.preload = 'auto';
  musicEl.currentTime = 0;
  if (shouldPlay) musicEl.play().catch(() => {});
}
let musicVolume  = 0.4;
let sfxVolume    = 1.0;
let muted        = false;
let _musicWanted = false; // true when music should be playing

// ── Resume AudioContext after user gesture (required by browsers) ─────────────
export function resumeAudioContext() {
  if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  if (_musicWanted && !muted && musicEl && musicEl.paused) {
    musicEl.play().catch(() => {});
  }
}

// ── Splash sound — plays as soon as AudioContext is running ───────────────────
export function playSplashSound() {
  let played = false;

  function tryPlay() {
    if (played) return;
    const buf = sounds['splash'];
    if (!buf) return; // not loaded yet — will retry via statechange
    if (ctx.state !== 'running') return; // still locked — will retry via statechange
    played = true;
    const src  = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = 1.0;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  // Try immediately (works if AudioContext already running, e.g. returning visitor)
  tryPlay();

  // Also retry the moment AudioContext unlocks (first user gesture)
  ctx?.addEventListener('statechange', function handler() {
    if (played) { ctx.removeEventListener('statechange', handler); return; }
    tryPlay();
    if (played) ctx.removeEventListener('statechange', handler);
  });
}

// Whenever the AudioContext transitions to 'running' (e.g. after any user gesture),
// automatically start music if it was requested but blocked
ctx?.addEventListener('statechange', () => {
  if (ctx.state === 'running' && _musicWanted && !muted && musicEl && musicEl.paused) {
    musicEl.play().catch(() => {});
  }
});

// ── Load all SFX up front ─────────────────────────────────────────────────────
let _audioInitialised = false;

export async function initAudio() {
  if (!ctx || _audioInitialised) return; // idempotent — never recreate musicEl or replay splash
  _audioInitialised = true;

  // ── Load splash first so it plays the instant PRESS START is clicked ─────
  // Fetching it alone before the bulk load means it's ready as soon as the
  // AudioContext unlocks — no waiting for every other SFX file.
  try {
    sounds.splash = await loadSound('./assets/sfx/splash.wav');
  } catch (e) {
    console.warn('[audio] Could not load "splash":', e.message);
  }
  playSound('splash', 0.9);

  // ── Load all remaining SFX in parallel ───────────────────────────────────
  const sfxFiles = {
    splash:       './assets/sfx/splash.wav', // already cached by browser; won't re-fetch
    menu:         './assets/sfx/menu.wav',
    menu_select:  './assets/sfx/menu_select.wav',
    countdown:    './assets/sfx/countdown.wav',
    shoot:        './assets/sfx/shoot.wav',
    player_hit:   './assets/sfx/player_hit.wav',
    elite_hit:    './assets/sfx/elite_hit.wav',
    elite_shoot:  './assets/sfx/elite_shoot.wav',
    standard_hit: './assets/sfx/standard_hit.wav',
    explode:      './assets/sfx/explode.wav',
    explodeElite: './assets/sfx/explode_elite.wav',
    coin:         './assets/sfx/coin.wav',
    coin_merge:   './assets/sfx/coin.wav',
    level_up_spike:'./assets/sfx/levelup.wav',
    heal:         './assets/sfx/heal.wav',
    levelup:      './assets/sfx/levelup.wav',
    dash:         './assets/sfx/dash.wav',
    gameover:     './assets/sfx/gameover.wav',
    victory:      './assets/sfx/victory.wav',
    laser_sword:  './assets/sfx/laser_sword.wav',

    // Design-doc pickup/chest/armor SFX (safe fallbacks if dedicated files aren't present)
    pickup_double_damage: './assets/sfx/coin.wav',
    pickup_invincibility: ['./assets/sfx/invincibility.wav', './assets/sfx/heal.wav'],
    pickup_coin_value:    './assets/sfx/coin.wav',
    pickup_extra_life:    './assets/sfx/levelup.wav',
    pickup_xp:            './assets/sfx/levelup.wav',
    pickup_armor:         './assets/sfx/heal.wav',
    pickup_clock:         './assets/sfx/levelup.wav',
    pickup_black_hole:    ['./assets/sfx/black_hole.wav', './assets/sfx/levelup.wav'],
    // NOTE: pickup_expire fires whenever any timed effect ends; mapping this to
    // menu_select.wav makes it feel like a random UI click during gameplay.
    // Use a subtle in-world cue instead.
    pickup_expire:        './assets/sfx/coin.wav',
    chest_open:           './assets/sfx/levelup.wav',
    chest_item_select:    './assets/sfx/menu_select.wav',
    armor_hit:            './assets/sfx/player_hit.wav',
    armor_break:          './assets/sfx/explode_elite.wav',
    extra_life_revive:    './assets/sfx/victory.wav',
    lightning:            ['./assets/sfx/lightning.wav', './assets/sfx/elite_shoot.wav'],
  };

  await Promise.allSettled(
    Object.entries(sfxFiles).map(async ([name, sourceSpec]) => {
      const urls = Array.isArray(sourceSpec) ? sourceSpec : [sourceSpec];
      let loaded = false;
      let lastErr = null;
      for (const url of urls) {
        try {
          sounds[name] = await loadSound(url);
          loaded = true;
          break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (!loaded) {
        console.warn(`[audio] Could not load "${name}" from ${urls.join(' or ')}:`, lastErr?.message || 'unknown error');
      }
    })
  );

  // Set up music element
  musicEl = new Audio(MUSIC_URLS[_musicKey] || MUSIC_URLS.game);
  musicEl.loop    = true;
  musicEl.volume  = musicVolume * masterVolume;
  musicEl.preload = 'auto';

  // If startMusic() was called before we finished loading, play now
  if (_musicWanted && !muted) {
    musicEl.play().catch(() => {});
  }
}

// ── Per-sound volume overrides ────────────────────────────────────────────────
const soundVolumes = {
  countdown:    1.0,
  shoot:        1.0,
  player_hit:   1.0,
  elite_hit:    1.0,
  elite_shoot:  1.0,
  standard_hit: 1.0,
  explode:      1.0,
  explodeElite: 1.0,
  coin:         1.0,
  pickup_expire: 0.22,
  heal:         1.0,
  levelup:      1.0,
  dash:         1.0,
  gameover:     1.0,
  victory:      1.0,
  lightning:    1.0,
};

export function getSoundVolume(name)    { return soundVolumes[name] ?? 1.0; }
export function setSoundVolume(name, v) { soundVolumes[name] = Math.max(0, Math.min(1, v)); }
export function getAllSoundVolumes()    { return { ...soundVolumes }; }
export function setAllSoundVolumes(map){ Object.keys(map).forEach(k => setSoundVolume(k, map[k])); }

// ── Play a named SFX ──────────────────────────────────────────────────────────
// name:   key from sfxFiles above
// volume: 0.0 – 1.0  (multiplied by global sfxVolume)
// pitch:  playback rate, 1.0 = normal, vary slightly for variety
export function playSound(name, volume = 1.0, pitch = 1.0) {
  const buf = sounds[name];
  if (!buf || ctx.state === 'suspended' || muted) return;

  const src  = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = pitch;
  gain.gain.value = Math.min(1, volume * masterVolume * sfxVolume * (soundVolumes[name] ?? 1.0));
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start();
}

// ── Music controls ────────────────────────────────────────────────────────────
export function startMusic(key = 'game') {
  _musicWanted = true;
  _setMusicKey(key);
  if (!musicEl) return;
  // If already playing this track, don't restart it.
  if (!muted && !musicEl.paused) return;
  musicEl.currentTime = 0;
  if (!muted) musicEl.play().catch(() => {});
}


export function pauseMusic() {
  _musicWanted = false;
  if (!musicEl) return;
  musicEl.pause();
  // don't clear _musicWanted — game is just paused, not stopped
}

export function resumeMusic() {
  _musicWanted = true;
  if (!musicEl) return;
  if (!muted) musicEl.play().catch(() => {});
}

export function stopMusic() {
  _musicWanted = false;
  if (!musicEl) return;
  musicEl.pause();
  musicEl.currentTime = 0;
}

// ── Mute toggle ───────────────────────────────────────────────────────────────
export function toggleMute() {
  muted = !muted;
  if (musicEl) {
    if (muted) musicEl.pause();
    else if (_musicWanted) musicEl.play().catch(() => {});
  }
  return muted;
}

export function setMuted(v) {
  muted = !!v;
  if (musicEl) {
    if (muted) musicEl.pause();
    else if (_musicWanted) musicEl.play().catch(() => {});
  }
}

// ── Volume helpers ────────────────────────────────────────────────────────────
export function setSfxVolume(v)   { sfxVolume   = Math.max(0, Math.min(1, v)); }
export function setMusicVolume(v) {
  musicVolume = Math.max(0, Math.min(1, v));
  if (musicEl) musicEl.volume = musicVolume * masterVolume;
}

export function getMuted()       { return muted; }
export function getSfxVolume()   { return sfxVolume; }
export function getMusicVolume() { return musicVolume; }


// ── Menu audio UI wiring (main menu) ───────────────────────────────────────────
// Safe to call even if the menu isn't present (e.g., during gameplay).
function clamp01(v){ return Math.max(0, Math.min(1, v)); }
function pct(v){ return Math.round(clamp01(v) * 100) + '%'; }

function bindMenuAudioUI(){
  const muteEl  = document.getElementById('menu-mute');
  const mRange  = document.getElementById('menu-music');
  const sRange  = document.getElementById('menu-sfx');
  const mValEl  = document.getElementById('menu-music-val');
  const sValEl  = document.getElementById('menu-sfx-val');
  const mNum    = document.getElementById('menu-music-num');
  const sNum    = document.getElementById('menu-sfx-num');

  if (!muteEl && !mRange && !sRange) return;

  const sync = () => {
    if (muteEl) muteEl.checked = getMuted();
    if (mRange) mRange.value = getMusicVolume();
    if (sRange) sRange.value = getSfxVolume();
    if (mValEl) mValEl.textContent = pct(getMusicVolume());
    if (sValEl) sValEl.textContent = pct(getSfxVolume());
    if (mNum) mNum.value = (+getMusicVolume()).toFixed(2);
    if (sNum) sNum.value = (+getSfxVolume()).toFixed(2);
  };

  muteEl?.addEventListener('change', () => {
    setMuted(!!muteEl.checked);
    sync();
  });

  mRange?.addEventListener('input', () => {
    const v = clamp01(parseFloat(mRange.value || '0'));
    setMusicVolume(v);
    if (mValEl) mValEl.textContent = pct(v);
    if (mNum) mNum.value = (+v).toFixed(2);
  });
  mNum?.addEventListener('change', () => {
    const v = clamp01(parseFloat(mNum.value || '0'));
    if (mRange) {
      mRange.value = v;
      mRange.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      setMusicVolume(v);
      if (mValEl) mValEl.textContent = pct(v);
    }
  });

  sRange?.addEventListener('input', () => {
    const v = clamp01(parseFloat(sRange.value || '0'));
    setSfxVolume(v);
    if (sValEl) sValEl.textContent = pct(v);
    if (sNum) sNum.value = (+v).toFixed(2);
  });
  sNum?.addEventListener('change', () => {
    const v = clamp01(parseFloat(sNum.value || '0'));
    if (sRange) {
      sRange.value = v;
      sRange.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      setSfxVolume(v);
      if (sValEl) sValEl.textContent = pct(v);
    }
  });

  sync();
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', bindMenuAudioUI, { once: true });
}
