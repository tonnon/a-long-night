import { ABILITIES, PLAYER } from '../config/balance';
import type { AbilityCfg, AbilityId, PlayerStats } from '../config/types';

export function baseStats(): PlayerStats {
  return {
    damageMult: 1,
    fireRateMult: 1,
    moveSpeedMult: 1,
    maxHp: PLAYER.baseHp,
    regenPerSec: 0,
    lifesteal: 0,
    pickupRadius: PLAYER.basePickupRadius,
    moneyMult: 1,
    pierce: 0,
    extraProjectiles: 0,
    reloadMult: 1,
    dashLevel: 0,
    thorns: 0,
    critChance: 0,
  };
}

/** Recompute full stat block from ability levels. */
export function computeStats(levels: Map<AbilityId, number>): PlayerStats {
  const s = baseStats();
  const l = (id: AbilityId) => levels.get(id) ?? 0;
  s.damageMult = 1 + 0.15 * l('damage');
  s.fireRateMult = 1 + 0.12 * l('fireRate');
  s.moveSpeedMult = 1 + 0.08 * l('moveSpeed');
  s.maxHp = PLAYER.baseHp + 25 * l('maxHp');
  s.regenPerSec = 0.8 * l('regen');
  s.lifesteal = 0.03 * l('lifesteal');
  s.pickupRadius = PLAYER.basePickupRadius * (1 + 0.4 * l('magnet'));
  s.moneyMult = 1 + 0.2 * l('greed');
  s.pierce = l('pierce');
  s.extraProjectiles = l('multishot');
  s.reloadMult = 1 - 0.2 * l('reload');
  s.dashLevel = l('dash');
  s.thorns = 8 * l('thorns');
  s.critChance = 0.08 * l('crit');
  return s;
}

/** Pick up to 3 distinct abilities that can still level up. */
export function rollChoices(levels: Map<AbilityId, number>): AbilityCfg[] {
  const available = ABILITIES.filter((a) => (levels.get(a.id) ?? 0) < a.maxLevel);
  const shuffled = [...available].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
}
