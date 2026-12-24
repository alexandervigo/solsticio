import type { WorldState } from '../core/worldState';
import type { WeaponId } from '../types';
import { damageArea, type CombatContext } from './combatSystem';
import { getAreaMult, getCooldownMult, getDamageMult } from './stats';
import {
  fireAlchemicalBlast,
  fireFlask,
  fireGravityWell,
  fireLightning,
  fireNova,
} from './weapons/areaWeapons';
import {
  fireGoldenWave,
  fireScythe,
  fireWhirlwind,
  type WeaponStrategy,
} from './weapons/meleeWeapons';
import { fireArcaneBeam, fireKnives, fireNeedles } from './weapons/rangedWeapons';

/**
 * Registro abierto/cerrado (OCP) de estrategias de armas con enfriamiento.
 * Agregar un arma nueva solo requiere registrar su handler aquí.
 */
const COOLDOWN_WEAPONS: Partial<Record<WeaponId, WeaponStrategy>> = {
  scythe: fireScythe,
  golden_wave: fireGoldenWave,
  whirlwind: fireWhirlwind,
  knives: fireKnives,
  needles: fireNeedles,
  arcane_beam: fireArcaneBeam,
  gravity_well: fireGravityWell,
  alchemical_blast: fireAlchemicalBlast,
  lightning: fireLightning,
  flask: fireFlask,
  nova: fireNova,
};

export function updateWeapons(world: WorldState, dt: number, combat: CombatContext): void {
  const cdMult = getCooldownMult(world);
  const dmgMult = getDamageMult(world);
  const areaMult = getAreaMult(world);

  // Orbes orbitales (continuos)
  const orbLvl = world.weaponLevels.get('orbs') ?? 0;
  if (orbLvl > 0) {
    const evolved = world.evolvedWeapons.has('orbs');
    const speed = evolved ? 4.8 : 2.6 + orbLvl * 0.25;
    world.player.orbAngle += dt * speed;
    const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
    const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * areaMult;
    const orbHitR = evolved ? 18 : 13;
    const dmg = (evolved ? 34 : 13 + orbLvl * 5) * dmgMult;

    const t = (world.weaponTimers.get('orbs') ?? 0) - dt;
    if (t <= 0) {
      world.weaponTimers.set('orbs', evolved ? 0.14 : 0.24);
      for (let i = 0; i < count; i++) {
        const a = world.player.orbAngle + (Math.PI * 2 * i) / count;
        const ox = world.player.x + Math.cos(a) * orbitR;
        const oy = world.player.y + Math.sin(a) * orbitR;
        damageArea(world, combat, ox, oy, orbHitR + 14, dmg, 130);
      }
    } else {
      world.weaponTimers.set('orbs', t);
    }
  }

  // Armas basadas en enfriamiento (despacho vía Strategy Registry)
  for (const [wId, level] of world.weaponLevels.entries()) {
    const strategy = COOLDOWN_WEAPONS[wId];
    if (!strategy) continue;

    const remaining = (world.weaponTimers.get(wId) ?? 0) - dt;
    if (remaining > 0) {
      world.weaponTimers.set(wId, remaining);
      continue;
    }

    const nextCooldown = strategy({
      world,
      combat,
      level,
      evolved: world.evolvedWeapons.has(wId),
      cdMult,
      dmgMult,
      areaMult,
    });
    world.weaponTimers.set(wId, nextCooldown);
  }
}
