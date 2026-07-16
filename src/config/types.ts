export type WeaponId = 'knife' | 'handgun' | 'shotgun' | 'rifle';

export interface WeaponCfg {
  id: WeaponId;
  name: string;
  /** shop price; 0 = starting weapon */
  price: number;
  /** damage per hit (per pellet for shotgun) */
  damage: number;
  /** attacks per second */
  fireRate: number;
  /** true = hold to fire */
  auto: boolean;
  /** projectiles per shot (shotgun pellets) */
  pellets: number;
  /** total spread cone in degrees */
  spreadDeg: number;
  /** px/s; 0 = melee */
  bulletSpeed: number;
  /** bullet lifetime ms (limits range) */
  bulletLifeMs: number;
  /** magazine size; 0 = no ammo (melee) */
  magSize: number;
  /** reload seconds */
  reloadSec: number;
  /** melee only: reach px and swing arc degrees */
  meleeRange: number;
  meleeArcDeg: number;
  /** knockback applied to victims */
  knockback: number;
  /** camera shake intensity per shot */
  shake: number;
  /**
   * Muzzle position measured directly from the sprite art: the gun barrel's
   * angle (degrees) and distance (texture px, pre-scale) from the sprite's
   * center in its unrotated pose. Bullets/flash spawn at this exact point
   * as the sprite rotates, instead of a guessed fixed offset.
   */
  muzzleAngleDeg: number;
  muzzleDist: number;
}

export interface AnimSpec {
  /** texture key */
  tex: string;
  start: number;
  end: number;
  rate: number;
  repeat?: number;
}

export interface MonsterCfg {
  tier: number;
  name: string;
  hp: number;
  damage: number;
  speed: number;
  /** display scale applied to the sprite */
  scale: number;
  /** physics circle radius in world px */
  radius: number;
  xp: number;
  money: number;
  score: number;
  /** special movement behavior */
  behavior: 'walker' | 'lunger' | 'flyer' | 'brute';
  /** degrees the art faces in the sheet (0=east, 90=south, -90=north) */
  artAngle: number;
  anims: { idle: AnimSpec; move: AnimSpec; attack: AnimSpec };
}

export interface BossCfg {
  id: number;
  name: string;
  hp: number;
  contactDamage: number;
  projectileDamage: number;
  speed: number;
  scale: number;
  radius: number;
  xp: number;
  money: number;
  score: number;
  /** degrees the art faces in the sheet (0=east, 90=south, -90=north) */
  artAngle: number;
  /**
   * True for art drawn as a 3/4-perspective side view (like a platformer/
   * JRPG sprite) rather than true top-down — rotating that kind of art to
   * face arbitrary angles looks warped/deformed. Instead of rotating, the
   * sprite stays upright and just flips horizontally to face the player.
   */
  noRotate?: boolean;
  anims: {
    idle: AnimSpec;
    move: AnimSpec;
    attack: AnimSpec;
    /** optional secondary attack animation (e.g. an AoE-flavored move) */
    attack2?: AnimSpec;
    /** optional distinct hurt-reaction animation, played on big hits */
    hurt?: AnimSpec;
  };
  /** seconds between attack pattern executions */
  attackCooldown: number;
  /** minion tier summoned on hp thresholds */
  minionTier: number;
}

export interface WaveCfg {
  /** total monsters to spawn (excluding boss) */
  quota: number;
  /** relative weights per tier, e.g. {1: 0.7, 2: 0.3} */
  mix: Record<number, number>;
  /** number of portals opened */
  portals: number;
  /** seconds between spawns per portal */
  spawnInterval: number;
  /** max simultaneously alive monsters */
  maxAlive: number;
  /** boss id (1..3) if this is a boss wave */
  boss?: number;
  /** multiplier applied to monster hp this wave */
  hpMult: number;
}

export type AbilityId =
  | 'damage'
  | 'fireRate'
  | 'moveSpeed'
  | 'maxHp'
  | 'regen'
  | 'lifesteal'
  | 'magnet'
  | 'greed'
  | 'pierce'
  | 'multishot'
  | 'reload'
  | 'dash'
  | 'thorns'
  | 'crit';

export interface AbilityCfg {
  id: AbilityId;
  name: string;
  icon: string;
  maxLevel: number;
  /** description per level (index 0 = level 1) */
  describe: (level: number) => string;
}

/** Mutable, recomputed from ability levels each time one is picked. */
export interface PlayerStats {
  damageMult: number;
  fireRateMult: number;
  moveSpeedMult: number;
  maxHp: number;
  regenPerSec: number;
  lifesteal: number;
  pickupRadius: number;
  moneyMult: number;
  pierce: number;
  extraProjectiles: number;
  reloadMult: number;
  dashLevel: number;
  thorns: number;
  critChance: number;
}

export interface RunStats {
  kills: number;
  bossKills: number;
  moneyEarned: number;
  damageDealt: number;
  damageTaken: number;
  timeMs: number;
  wave: number;
  level: number;
  score: number;
}
