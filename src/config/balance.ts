/**
 * ALL game balance lives here. Tune numbers, not entity code.
 *
 * Target: a full run lasts ~15-20 min. Waves 1-4 teach, 5 is the first
 * test (boss), 6-9 raise pressure, 10 is a spike, 11-14 demand a solid
 * build, 15 is the climax.
 */
import type { AbilityCfg, BossCfg, MonsterCfg, WaveCfg, WeaponCfg } from './types';

// ------------------------------------------------------------------ player

export const PLAYER = {
  baseHp: 100,
  baseSpeed: 230, // px/s — slightly faster than most monsters so kiting works
  basePickupRadius: 70, // XP orb magnet radius
  /** i-frames after taking a hit (ms) — prevents instant shredding in a mob */
  hurtGraceMs: 350,
  /** dash (unlocked via ability): burst speed & duration */
  dashSpeed: 640,
  dashMs: 220,
  dashCooldownMs: [0, 2600, 2000, 1400], // per dash ability level
  scale: 0.34,
  radius: 15,
};

// ------------------------------------------------------------------ weapons

/**
 * Knife must carry waves 1-2 but push the player to buy guns.
 * Handgun affordable by wave 2-3, shotgun ~6-8, rifle before ~12.
 */
export const WEAPONS: Record<string, WeaponCfg> = {
  knife: {
    id: 'knife',
    name: 'Knife',
    price: 0,
    damage: 22, // high per-hit so w1 skeletons die in 2 swings
    fireRate: 2.4,
    auto: true,
    pellets: 1,
    spreadDeg: 0,
    bulletSpeed: 0,
    bulletLifeMs: 0,
    magSize: 0,
    reloadSec: 0,
    meleeRange: 85,
    meleeArcDeg: 100,
    knockback: 180,
    shake: 0,
    muzzleAngleDeg: 0,
    muzzleDist: 0,
  },
  handgun: {
    id: 'handgun',
    name: 'Handgun',
    price: 60,
    damage: 17,
    fireRate: 3.2,
    auto: false, // click per shot rewards accuracy early
    pellets: 1,
    spreadDeg: 3,
    bulletSpeed: 900,
    bulletLifeMs: 2000, // ~1800px range: comfortably beyond any real engagement/kiting distance
    magSize: 12,
    reloadSec: 1.0,
    meleeRange: 0,
    meleeArcDeg: 0,
    knockback: 90,
    shake: 0.002,
    muzzleAngleDeg: 29, // measured from survivor-shoot_handgun sprite: barrel points ~29° below forward
    muzzleDist: 118,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    price: 240,
    damage: 10, // x6 pellets = 60 point-blank burst
    fireRate: 1.15,
    auto: false,
    pellets: 6,
    spreadDeg: 22,
    bulletSpeed: 820,
    bulletLifeMs: 1100, // ~900px range — was shorter than the portal spawn distance (420-640px),
    // meaning most shots at a freshly-spawned monster fizzled before arrival; still shorter-range
    // than handgun/rifle by design, but no longer self-defeating
    magSize: 6,
    reloadSec: 1.7,
    meleeRange: 0,
    meleeArcDeg: 0,
    knockback: 260,
    shake: 0.008,
    muzzleAngleDeg: 23, // measured from survivor-shoot_shotgun sprite
    muzzleDist: 138,
  },
  rifle: {
    id: 'rifle',
    name: 'Rifle',
    price: 520,
    damage: 12,
    fireRate: 7.5,
    auto: true, // horde mower
    pellets: 1,
    spreadDeg: 6,
    bulletSpeed: 1000,
    bulletLifeMs: 2000, // ~2000px range: comfortably beyond any real engagement/kiting distance
    magSize: 30,
    reloadSec: 1.8,
    meleeRange: 0,
    meleeArcDeg: 0,
    knockback: 60,
    shake: 0.003,
    muzzleAngleDeg: 23, // measured from survivor-shoot_rifle sprite
    muzzleDist: 138,
  },
};

// ----------------------------------------------------------------- monsters

/**
 * Tier ladder: hp roughly x1.6 per tier, damage +30-40%. Speeds stay below
 * player base speed except the lunger's burst, so positioning always matters.
 * radius/scale tuned to the actual sprite art.
 */
export const MONSTERS: Record<number, MonsterCfg> = {
  1: {
    tier: 1,
    name: 'Skeleton',
    hp: 30,
    damage: 8,
    speed: 78,
    scale: 0.3,
    radius: 28, // ~65% of rendered half-width (43px) — was 14, too small vs the sprite, let monsters stack visually
    xp: 3,
    money: 2,
    score: 10,
    behavior: 'walker',
    artAngle: 0,
    anims: {
      idle: { tex: 'monster1-idle', start: 0, end: 16, rate: 12 },
      move: { tex: 'monster1-move', start: 0, end: 16, rate: 14 },
      attack: { tex: 'monster1-attack', start: 0, end: 8, rate: 14 },
    },
  },
  2: {
    tier: 2,
    name: 'Gnasher',
    hp: 50,
    damage: 11,
    speed: 92,
    scale: 0.42,
    radius: 23, // ~65% of rendered half-width (36px)
    xp: 4,
    money: 3,
    score: 20,
    behavior: 'walker',
    artAngle: 90,
    anims: {
      idle: { tex: 'monster2', start: 0, end: 5, rate: 8 },
      move: { tex: 'monster2', start: 6, end: 11, rate: 10 },
      attack: { tex: 'monster2', start: 12, end: 17, rate: 10 },
    },
  },
  3: {
    tier: 3,
    name: 'Cyclops',
    hp: 85,
    damage: 14,
    speed: 82,
    scale: 0.42,
    radius: 33, // ~65% of rendered half-width (51px)
    xp: 6,
    money: 4,
    score: 35,
    behavior: 'walker',
    artAngle: 90,
    anims: {
      idle: { tex: 'monster3', start: 0, end: 5, rate: 8 },
      move: { tex: 'monster3', start: 6, end: 11, rate: 10 },
      attack: { tex: 'monster3', start: 12, end: 17, rate: 10 },
    },
  },
  4: {
    tier: 4,
    name: 'Crawler',
    hp: 120,
    damage: 17,
    speed: 100,
    scale: 0.4,
    radius: 26, // ~65% of rendered half-width (40px)
    xp: 8,
    money: 6,
    score: 50,
    behavior: 'lunger', // bursts at the player when close — punishes standing still
    artAngle: -90,
    anims: {
      idle: { tex: 'monster4', start: 0, end: 5, rate: 8 },
      move: { tex: 'monster4', start: 6, end: 11, rate: 12 },
      attack: { tex: 'monster4', start: 12, end: 17, rate: 12 },
    },
  },
  5: {
    tier: 5,
    name: 'Winged Horror',
    hp: 190,
    damage: 22,
    speed: 88,
    scale: 0.42,
    radius: 30, // ~65% of rendered half-width (46px)
    xp: 11,
    money: 8,
    score: 75,
    behavior: 'flyer', // weaves sideways while approaching — harder to hit
    artAngle: -90,
    anims: {
      idle: { tex: 'monster5', start: 0, end: 5, rate: 8 },
      move: { tex: 'monster5', start: 6, end: 11, rate: 12 },
      attack: { tex: 'monster5', start: 12, end: 17, rate: 12 },
    },
  },
  6: {
    tier: 6,
    name: 'Abomination',
    hp: 310,
    damage: 30,
    speed: 66,
    scale: 0.85,
    radius: 31, // ~65% of rendered half-width (48px)
    xp: 15,
    money: 11,
    score: 110,
    behavior: 'brute', // slow tank; telegraphed charge
    artAngle: 90,
    anims: {
      idle: { tex: 'monster6-idle', start: 0, end: 7, rate: 8 },
      move: { tex: 'monster6-move', start: 0, end: 7, rate: 10 },
      attack: { tex: 'monster6-attack', start: 0, end: 7, rate: 10 },
    },
  },
};

// ------------------------------------------------------------------- bosses

export const BOSSES: Record<number, BossCfg> = {
  1: {
    id: 1,
    name: 'GLUTTON, THE DEVOURER',
    hp: 900,
    contactDamage: 25,
    projectileDamage: 14,
    speed: 90,
    scale: 2.4,
    radius: 86, // ~45% of rendered half-width (192px) — bigger footprint so minions can't clip through the boss
    xp: 60,
    money: 90,
    score: 500,
    attackCooldown: 3.2,
    minionTier: 1,
    artAngle: -90,
    anims: {
      idle: { tex: 'boss1', start: 0, end: 5, rate: 8 },
      move: { tex: 'boss1', start: 6, end: 11, rate: 10 },
      attack: { tex: 'boss1', start: 12, end: 17, rate: 10 },
    },
  },
  2: {
    id: 2,
    name: 'HYDRA OF THE VOID',
    hp: 2100,
    contactDamage: 32,
    projectileDamage: 18,
    speed: 70,
    scale: 2.2,
    radius: 114, // ~45% of rendered half-width (253px)
    xp: 90,
    money: 140,
    score: 1200,
    attackCooldown: 2.6,
    minionTier: 3,
    artAngle: -90,
    anims: {
      idle: { tex: 'boss2', start: 0, end: 5, rate: 8 },
      move: { tex: 'boss2', start: 6, end: 11, rate: 10 },
      attack: { tex: 'boss2', start: 12, end: 17, rate: 10 },
    },
  },
  3: {
    id: 3,
    name: 'THE LONG NIGHT ITSELF',
    hp: 4200,
    contactDamage: 40,
    projectileDamage: 22,
    speed: 85,
    scale: 3.4,
    radius: 78, // ~45% of rendered half-width (~184px, v2 sprite)
    xp: 150,
    money: 250,
    score: 3000,
    attackCooldown: 2.2,
    minionTier: 5,
    artAngle: 0, // noRotate below means this is unused for rotation, only kept for symmetry with other bosses
    noRotate: true, // front-facing art — flip L/R to face the player, don't rotate it
    anims: {
      idle: { tex: 'boss3-idle', start: 0, end: 7, rate: 6 },
      move: { tex: 'boss3-move', start: 0, end: 7, rate: 8 },
      attack: { tex: 'boss3-attack', start: 0, end: 7, rate: 12 },
      attack2: { tex: 'boss3-attack2', start: 0, end: 7, rate: 10 },
      hurt: { tex: 'boss3-hurt', start: 0, end: 7, rate: 12 },
    },
  },
};

// -------------------------------------------------------------------- waves

/**
 * hpMult keeps early tiers relevant later without new art.
 * quota/spawnInterval shape the pressure curve; maxAlive caps chaos so
 * builds (pierce/multishot) feel powerful instead of mandatory.
 */
export const WAVES: WaveCfg[] = [
  /* w1 */ { quota: 8, mix: { 1: 1 }, portals: 2, spawnInterval: 1.7, maxAlive: 8, hpMult: 1.0 },
  /* w2 */ { quota: 12, mix: { 1: 0.8, 2: 0.2 }, portals: 2, spawnInterval: 1.5, maxAlive: 10, hpMult: 1.0 },
  /* w3 */ { quota: 16, mix: { 1: 0.6, 2: 0.4 }, portals: 3, spawnInterval: 1.4, maxAlive: 12, hpMult: 1.05 },
  /* w4 */ { quota: 20, mix: { 1: 0.45, 2: 0.4, 3: 0.15 }, portals: 3, spawnInterval: 1.3, maxAlive: 14, hpMult: 1.1 },
  /* w5 */ { quota: 10, mix: { 1: 0.7, 2: 0.3 }, portals: 2, spawnInterval: 2.6, maxAlive: 6, hpMult: 1.1, boss: 1 },
  /* w6 */ { quota: 24, mix: { 1: 0.15, 2: 0.5, 3: 0.35 }, portals: 3, spawnInterval: 1.2, maxAlive: 16, hpMult: 1.15 },
  /* w7 */ { quota: 28, mix: { 2: 0.35, 3: 0.4, 4: 0.25 }, portals: 4, spawnInterval: 1.15, maxAlive: 18, hpMult: 1.2 },
  /* w8 */ { quota: 30, mix: { 2: 0.25, 3: 0.4, 4: 0.35 }, portals: 4, spawnInterval: 1.1, maxAlive: 18, hpMult: 1.25 },
  /* w9 */ { quota: 34, mix: { 3: 0.3, 4: 0.4, 5: 0.3 }, portals: 4, spawnInterval: 1.05, maxAlive: 20, hpMult: 1.3 },
  /* w10 */ { quota: 16, mix: { 3: 0.5, 4: 0.5 }, portals: 3, spawnInterval: 2.4, maxAlive: 8, hpMult: 1.3, boss: 2 },
  /* w11 */ { quota: 36, mix: { 3: 0.25, 4: 0.4, 5: 0.35 }, portals: 5, spawnInterval: 1.0, maxAlive: 22, hpMult: 1.35 },
  /* w12 */ { quota: 40, mix: { 4: 0.3, 5: 0.4, 6: 0.3 }, portals: 5, spawnInterval: 0.95, maxAlive: 22, hpMult: 1.4 },
  /* w13 */ { quota: 44, mix: { 4: 0.25, 5: 0.4, 6: 0.35 }, portals: 5, spawnInterval: 0.9, maxAlive: 24, hpMult: 1.45 },
  /* w14 */ { quota: 48, mix: { 1: 0.2, 5: 0.35, 6: 0.45 }, portals: 6, spawnInterval: 0.85, maxAlive: 26, hpMult: 1.5 },
  /* w15 */ { quota: 20, mix: { 5: 0.5, 6: 0.5 }, portals: 4, spawnInterval: 2.2, maxAlive: 10, hpMult: 1.5, boss: 3 },
];

/** seconds of breathing room between waves (shop/upgrade window) */
export const INTERMISSION_SEC = 7;
/** wave-clear score bonus = wave * this */
export const WAVE_CLEAR_SCORE = 100;

// ------------------------------------------------------------------ economy

export const SHOP = {
  medkitPrice: 40,
  medkitHeal: 50,
};

// ------------------------------------------------------------ XP / leveling

export const MAX_LEVEL = 15;

/**
 * XP required to go from level N to N+1 (index 0 = level 1 -> 2).
 * Matched against total XP dropped per wave so a player who collects
 * ~85% of orbs levels roughly once per wave.
 */
export const XP_CURVE = [22, 36, 52, 72, 96, 124, 156, 194, 238, 288, 346, 413, 488, 573];

export function xpToNext(level: number): number {
  return XP_CURVE[Math.min(level - 1, XP_CURVE.length - 1)];
}

// ---------------------------------------------------------------- abilities

/**
 * Every ability must be desirable in SOME build:
 * - glass cannon: damage/fireRate/crit/multishot
 * - tank: maxHp/regen/thorns/lifesteal
 * - economy rush: greed/magnet -> buy rifle early
 * - mobility: moveSpeed/dash
 */
export const ABILITIES: AbilityCfg[] = [
  { id: 'damage', name: 'Sharpened Fury', icon: '⚔', maxLevel: 3, describe: (l) => `+${15 * l}% damage (all weapons)` },
  { id: 'fireRate', name: 'Adrenaline', icon: '⚡', maxLevel: 3, describe: (l) => `+${12 * l}% attack speed` },
  { id: 'moveSpeed', name: 'Night Runner', icon: '👟', maxLevel: 3, describe: (l) => `+${8 * l}% movement speed` },
  { id: 'maxHp', name: 'Thick Skin', icon: '❤', maxLevel: 3, describe: (l) => `+${25 * l} max HP (heals the bonus)` },
  { id: 'regen', name: 'Second Wind', icon: '✚', maxLevel: 3, describe: (l) => `Regenerate ${(0.8 * l).toFixed(1)} HP/s` },
  { id: 'lifesteal', name: 'Vampiric Edge', icon: '🩸', maxLevel: 3, describe: (l) => `Heal ${3 * l}% of damage dealt` },
  { id: 'magnet', name: 'Soul Magnet', icon: '🧲', maxLevel: 3, describe: (l) => `+${40 * l}% XP pickup radius` },
  { id: 'greed', name: 'Scavenger', icon: '💰', maxLevel: 3, describe: (l) => `+${20 * l}% money dropped` },
  { id: 'pierce', name: 'Piercing Rounds', icon: '➹', maxLevel: 3, describe: (l) => `Bullets pierce ${l} extra ${l === 1 ? 'enemy' : 'enemies'}` },
  { id: 'multishot', name: 'Split Fire', icon: '🔱', maxLevel: 3, describe: (l) => `+${l} projectile${l > 1 ? 's' : ''} per shot` },
  { id: 'reload', name: 'Quick Hands', icon: '🔄', maxLevel: 3, describe: (l) => `${20 * l}% faster reload` },
  { id: 'dash', name: 'Shadow Step', icon: '💨', maxLevel: 3, describe: (l) => (l === 1 ? 'Unlock DASH (Space): brief invulnerable burst' : `Dash cooldown ${['', '', '2.0s', '1.4s'][l]}`) },
  { id: 'thorns', name: 'Barbed Aura', icon: '🌵', maxLevel: 3, describe: (l) => `Attackers take ${8 * l} damage on contact` },
  { id: 'crit', name: 'Deadeye', icon: '🎯', maxLevel: 3, describe: (l) => `+${8 * l}% crit chance (crits deal x2)` },
];

// ------------------------------------------------------------------ portals

export const PORTAL = {
  /** monsters emerge at least this far from the player */
  minDistFromPlayer: 420,
  maxDistFromPlayer: 640,
  /** portals never sit closer than this to each other */
  minDistBetween: 260,
  openMs: 900,
  collapseMs: 700,
};

// -------------------------------------------------------------------- world

export const WORLD = {
  width: 1280,
  height: 720,
  /** decal chunk size for the infinite ground variation */
  chunkSize: 320,
  decalsPerChunk: 3,
  decalCullRadius: 1400,
};

/**
 * Depth (z-order) layering. Background layers use small fixed values;
 * world actors sort by Y for a top-down "further down = in front" look.
 * ACTOR_BASE must be large enough that ACTOR_BASE + y never dips below
 * the background layers even when the player has wandered far from
 * spawn on this infinite map (y can go deeply negative walking "up").
 */
export const DEPTH = {
  ground: -1000,
  decals: -900,
  portal: -800,
  telegraph: -400,
  pickup: -100,
  actorBase: 200000,
  /** screen-space vignette overlay: above every world actor, below UI text */
  vignette: 500000,
  damageNumbers: 900000,
};
