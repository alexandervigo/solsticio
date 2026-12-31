import { CHARACTER_MAP } from '../catalog';
import type { CharacterId } from '../types';
import type { WorldState } from './worldState';

/**
 * Fórmulas puras de atributos derivadas del estado de simulación (`WorldState`).
 * Vive en `core/` para que tanto `systems/` como `render/` puedan consultarlas sin violar capas.
 */
export function getDamageMult(world: WorldState): number {
  const char = CHARACTER_MAP[world.player.characterId];
  const passive = (world.passiveLevels.get('ember_heart') ?? 0) * 0.18;
  const meta = world.saveSnapshot.metaLevels.might * 0.08;
  let voltBonus = 0;
  if (world.player.voltBodyTimer > 0) {
    const lvl = world.weaponLevels.get('supremacy_field') ?? 1;
    voltBonus = world.evolvedWeapons.has('supremacy_field') ? 0.55 : 0.18 + lvl * 0.055;
  }
  return char.stats.damageMult + passive + meta + voltBonus;
}

export function getCooldownMult(world: WorldState): number {
  const char = CHARACTER_MAP[world.player.characterId];
  const passive = (world.passiveLevels.get('hourglass') ?? 0) * 0.1;
  return Math.max(0.38, char.stats.cooldownMult - passive);
}

export function getAreaMult(world: WorldState): number {
  return 1 + (world.passiveLevels.get('gravity_tome') ?? 0) * 0.12;
}

export function getMoveSpeed(world: WorldState): number {
  const char = CHARACTER_MAP[world.player.characterId];
  const passive = (world.passiveLevels.get('ash_boots') ?? 0) * 0.12;
  const meta = world.saveSnapshot.metaLevels.swiftness * 0.06;
  const voltSpeed =
    world.player.voltBodyTimer > 0 ? (world.evolvedWeapons.has('supremacy_field') ? 0.15 : 0.09) : 0;
  return char.stats.speed * (1 + passive + meta + voltSpeed);
}

export function getPickupRadius(world: WorldState): number {
  const char = CHARACTER_MAP[world.player.characterId];
  const passive = (world.passiveLevels.get('gravity_tome') ?? 0) * 0.28;
  return char.stats.pickupRadius * (1 + passive);
}

export function getCritStats(world: WorldState): { chance: number; mult: number } {
  const char = CHARACTER_MAP[world.player.characterId];
  const lvl = world.passiveLevels.get('obsidian_lens') ?? 0;
  return {
    chance: Math.min(0.75, char.stats.critChance + lvl * 0.09),
    mult: 1.75 + lvl * 0.25,
  };
}

export function computeMaxHpForCharacter(world: WorldState, characterId: CharacterId): number {
  const char = CHARACTER_MAP[characterId];
  const metaBonus = world.saveSnapshot.metaLevels.vitality * 15;
  const chaliceBonus = (world.passiveLevels.get('crimson_chalice') ?? 0) * 25;
  return char.stats.maxHp + metaBonus + chaliceBonus;
}
