import { PLAYER_MAX_HP, getPlayerBaseDamageForLevel } from './constants.js';

// Shared by the title screen and each run. restartGame clears the live
// collections in place, so they must exist even before the first run.
export const state = {
  uiMode: 'menu', paused: true, panelOpen: false, upgradeOpen: false,
  gameOver: false, loopStarted: false, gameSession: 0,
  elapsed: 0, kills: 0, coins: 0, pendingShop: 0,
  playerHP: PLAYER_MAX_HP, playerMaxHP: PLAYER_MAX_HP,
  playerBaseDMG: getPlayerBaseDamageForLevel(1), playerXP: 0, playerLevel: 1,
  selectedCharacter: 'blue', characterPrimaryWeapon: 'laser',
  cosmetic: { playerColor: 'default' },
  keys: { w: false, a: false, s: false, d: false },
  lastMoveX: 0, lastMoveZ: 1, playerVel: { x: 0, z: 0 },
  hasDash: false, dashTimer: 0, dashCooldown: 0, dashVX: 0, dashVZ: 0,
  invincible: false, dashInvincible: false,
  worldScale: 1, enemyTimeScale: 1, slowScale: 0.35,
  upg: {}, effects: {}, effectsDur: {},
  enemies: [], bullets: [], enemyBullets: [], particles: [], damageNums: [],
  coinPickups: [], healthPickups: [], arenaPickups: [], chests: [],
  dashStreaks: [], orbitRings: [], orbitHitActive: new Set(),
  targetedShots: [], lightningFx: [], slashEffects: [],
};
