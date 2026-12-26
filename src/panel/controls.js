import { CapsuleGeometry } from 'three';
import { state } from '../state.js';
import { scene, renderer } from '../renderer.js';
import { grid, ground } from '../terrain.js';
import { playerMesh, updateHealthBar } from '../player.js';
import { getPlayerBaseDamageForLevel, getPlayerMaxHPForLevel, getEnemyCapForLevel } from '../constants.js';
import { updateXP } from '../xp.js';
import * as materials from '../materials.js';
import { _playerLaserGlowMat } from '../weapons.js';
import { ambientLight, sunLight, fillLight, rimLight } from '../lighting.js';
import { globalBloom, bulletBloom, explBloom } from '../bloom.js';
import { explConfig } from '../particles.js';
import * as audio from '../audio.js';
import { downloadSettings, saveAudio } from './index.js';

const el = id => document.getElementById(id);
const cp = el('cp');
const all = selector => cp.querySelectorAll(selector);
const controls = new Map();
let tab = 'scene';

function bind(id, read, write, scope = '') {
  const input = el(id);
  const number = el(id + '-v');
  const key = scope ? scope + '.' + id : id;
  const active = () => !scope || tab === scope;
  function sync() {
    if (!active()) return;
    const value = read();
    if (input.type === 'checkbox') input.checked = value;
    else input.value = value;
    if (number) number.value = value;
  }
  function apply(value) {
    if (input.type === 'range') {
      if (!Number.isFinite(value)) return;
      value = Math.max(+input.min, Math.min(+input.max, value));
      if (input.step === '1') value = Math.round(value);
    } else if (input.type === 'color') {
      if (!/^#[a-f0-9]{6}$/i.test(value)) return;
    } else if (typeof value !== 'boolean') return;
    write(value);
    sync();
  }
  input.addEventListener('input', () => {
    if (active()) apply(input.type === 'checkbox' ? input.checked :
      input.type === 'color' ? input.value : input.valueAsNumber);
  });
  number?.addEventListener('change', () => { if (active()) apply(number.valueAsNumber); });
  controls.set(key, { read, apply, sync, initial: read(), input, active });
}

const prop = (id, obj, key) => bind(id, () => obj[key], v => { obj[key] = v; });
prop('s-fnear', scene.fog, 'near');
prop('s-ffar', scene.fog, 'far');
prop('s-grid', grid, 'visible');
prop('s-floor', ground, 'visible');
bind('s-fps', () => el('fpsOverlay').style.display !== 'none',
  on => { el('fpsOverlay').style.display = on ? '' : 'none'; });
for (const [name, light] of Object.entries({amb: ambientLight, sun: sunLight, fill: fillLight, rim: rimLight}))
  prop('l-' + name, light, 'intensity');
bind('l-ospd', () => state.orbitSpeedFactor ?? 1, v => { state.orbitSpeedFactor = v; });
bind('l-oint', () => (state.orbitIntensityFactor ?? 1) * 8.2, v => { state.orbitIntensityFactor = v / 8.2; });
prop('b-exp', renderer, 'toneMappingExposure');
prop('bb-en', bulletBloom, 'enabled');
for (const [id, config] of [['b', globalBloom], ['bb', bulletBloom]]) {
  prop(id + '-thresh', config, 'threshold');
  prop(id + '-str', config, 'strength');
}
for (const [prefix, type] of [['dx-', 'std'], ['ex-', 'elite']]) {
  for (const name of ['count', 'size', 'speed', 'glow']) prop(prefix + name, explConfig[type], name);
  prop(prefix + 'bthresh', explBloom, type + 'Threshold');
  prop(prefix + 'bstr', explBloom, type + 'Strength');
}
bind('e-maxcount', () => state.enemyCapOverride ?? getEnemyCapForLevel(state.playerLevel),
  v => { state.enemyCapOverride = v; });
bind('invincible', () => state.invincible, v => {
  state.invincible = v;
  el('inv-row').classList.toggle('on', v);
});
bind('aud-mute', audio.getMuted, v => { audio.setMuted(v); saveAudio(); });
bind('aud-sfx', audio.getSfxVolume, v => { audio.setSfxVolume(v); saveAudio(); });
bind('aud-music', audio.getMusicVolume, v => { audio.setMusicVolume(v); saveAudio(); });

const targets = {
  player: [materials.playerMat, materials.playerGeoParams, materials.setPlayerGeo],
  enemy: [materials.enemyMat, materials.enemyGeoParams, materials.setEnemyGeo],
  bullet: [_playerLaserGlowMat, materials.bulletGeoParams, materials.setBulletGeo],
};
for (const [name, [mat, geometry, setGeometry]] of Object.entries(targets)) {
  for (const key of Object.keys(geometry)) {
    bind('g-' + key, () => geometry[key], v => {
      if (geometry[key] === v) return;
      geometry[key] = v;
      const previous = materials[name + 'Geo'];
      const make = (scale = 1) => new CapsuleGeometry(geometry.radius * scale,
        geometry.length * scale, geometry.capSegs, geometry.radial);
      const next = make();
      setGeometry(next);
      scene.traverse(obj => { if (obj.geometry === previous) obj.geometry = next; });
      previous.dispose();
      if (name === 'player') playerMesh.position.y = materials.floorY(geometry);
      if (name === 'enemy') for (const e of state.enemies) {
        e.mesh.geometry.dispose();
        e.mesh.geometry = make(e.scaleMult);
      }
    }, name);
  }
  for (const [id, key] of Object.entries({
    'm-color': 'color', 'm-metal': 'metalness', 'm-rough': 'roughness',
    'm-cc': 'clearcoat', 'm-ccr': 'clearcoatRoughness', 'm-env': 'envMapIntensity',
    'e-color': 'emissive', 'e-int': 'emissiveIntensity',
  })) {
    if (!(key in mat)) continue;
    const color = mat[key]?.isColor;
    bind(id, () => color ? '#' + mat[key].getHexString() : mat[key], v => {
      if (color) mat[key].set(v);
      else mat[key] = v;
      mat.needsUpdate = true;
      if (name === 'player') materials.playerBaseColor.copy(mat.color);
      if (name === 'enemy') materials.syncEnemyMats(state.enemies);
    }, name);
  }
}

function refresh() {
  all('.cap-tab').forEach(node => node.classList.toggle('active', node.dataset.t === tab));
  all('.sec').forEach(section => {
    const visible = section.id === 'bullet-bloom-sec' ? tab === 'bullet' :
      section.dataset.scope === (targets[tab] ? 'capsule' : tab);
    section.style.display = visible ? '' : 'none';
  });
  for (const id of ['m-cc', 'm-ccr']) el(id).closest('.cr').style.display = tab === 'player' ? '' : 'none';
  el('g-radius').min = el('g-radius-v').min = tab === 'bullet' ? 0.005 : 0.1;
  el('g-radius').step = el('g-radius-v').step = tab === 'bullet' ? 0.005 : 0.01;
  for (const control of controls.values()) control.sync();
}
cp.addEventListener('refresh', refresh);
all('.cap-tab').forEach(node => node.onclick = () => {
  tab = node.dataset.t;
  el('cp-scroll').scrollTop = 0;
  refresh();
});
all('.sec-hdr').forEach(header => header.onclick = event => {
  const section = header.closest('.sec');
  if (!event.target.closest('.sec-rst')) return section.classList.toggle('collapsed');
  for (const control of controls.values()) {
    if (control.active() && section.contains(control.input)) control.apply(control.initial);
  }
});
all('.lvl-cb').forEach(button => button.onclick = () => {
  const level = Math.max(1, +button.dataset.lv);
  state.playerXP = 0;
  state.playerLevel = level;
  state.playerBaseDMG = getPlayerBaseDamageForLevel(level);
  state.playerMaxHP = state.playerHP = Math.round(getPlayerMaxHPForLevel(level) * (1 + .1 * state.upg.maxHealth));
  updateHealthBar();
  updateXP(0);
  all('.lvl-cb').forEach(node => node.classList.toggle('active', node === button));
  refresh();
});
el('reset-all-btn').onclick = () => {
  for (const control of controls.values()) control.apply(control.initial);
  state.enemyCapOverride = null;
  refresh();
};
el('export-btn').onclick = () => {
  const data = {};
  for (const [key, control] of controls) data[key] = control.read();
  downloadSettings('capsule-settings', data);
};
el('import-btn').onclick = () => {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.json';
  picker.onchange = async () => {
    if (!picker.files.length) return;
    try {
      const data = JSON.parse(await picker.files[0].text());
      const entries = Object.entries(data).filter(([key]) => controls.has(key));
      if (!entries.length) throw new Error('No settings');
      for (const [key, value] of entries) controls.get(key).apply(value);
      refresh();
    } catch { alert('Choose a Capsule Havoc settings export.'); }
  };
  picker.click();
};
refresh();
