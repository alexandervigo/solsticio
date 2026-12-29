import type { WorldState } from '../core/worldState';
import type { WeaponId } from '../types';
import { damageArea, spawnDirectionalSparks, triggerShake, type CombatContext } from './combatSystem';
import { getAreaMult, getCooldownMult, getDamageMult } from './stats';
import {
  fireAlchemicalBlast,
  fireFlask,
  fireGravityWell,
  fireLightning,
  fireMiasma,
  fireNova,
} from './weapons/areaWeapons';
import {
  fireGoldenWave,
  fireScythe,
  fireWhirlwind,
  type WeaponStrategy,
} from './weapons/meleeWeapons';
import {
  fireAcidVials,
  fireArcaneBeam,
  fireArcaneOrbs,
  fireEmberSpears,
  fireKnives,
} from './weapons/rangedWeapons';
import {
  fireColdMoonThrust,
  fireKatana,
  fireOniPresence,
  fireShadowClone,
  fireSoulLantern,
  updateTsukiSystems,
} from './weapons/tsukiWeapons';
import {
  fireSpear,
  fireSupremacyField,
  fireThunderJavelin,
  fireVoltFlurry,
  updateJayceSystems,
} from './weapons/jayceWeapons';

/**
 * Registro abierto/cerrado (OCP) de estrategias de armas con enfriamiento.
 * 15 armas 100% exclusivas (5 por arquetipo), todas con evolución.
 */
const COOLDOWN_WEAPONS: Partial<Record<WeaponId, WeaponStrategy>> = {
  // Vaelen
  scythe: fireScythe,
  golden_wave: fireGoldenWave,
  whirlwind: fireWhirlwind,
  nova: fireNova,
  ember_spears: fireEmberSpears,
  // Lyra (orbs es continua arriba)
  arcane_beam: fireArcaneBeam,
  gravity_well: fireGravityWell,
  lightning: fireLightning,
  arcane_orbs: fireArcaneOrbs,
  // Kael
  flask: fireFlask,
  alchemical_blast: fireAlchemicalBlast,
  knives: fireKnives,
  miasma: fireMiasma,
  acid_vials: fireAcidVials,
  // Tsuki
  katana: fireKatana,
  shadow_clone: fireShadowClone,
  cold_moon_thrust: fireColdMoonThrust,
  soul_lantern: fireSoulLantern,
  oni_presence: fireOniPresence,
  // Jayce (ego_aegis es continua en updateJayceSystems)
  spear: fireSpear,
  thunder_javelin: fireThunderJavelin,
  volt_flurry: fireVoltFlurry,
  supremacy_field: fireSupremacyField,
};

export function updateWeapons(world: WorldState, dt: number, combat: CombatContext): void {
  const cdMult = getCooldownMult(world);
  const dmgMult = getDamageMult(world);
  const areaMult = getAreaMult(world);

  updateTsukiSystems(world, dt, combat);
  updateJayceSystems(world, dt, combat);

  // Orbes orbitales (continuos)
  const orbLvl = world.weaponLevels.get('orbs') ?? 0;
  if (orbLvl > 0) {
    const evolved = world.evolvedWeapons.has('orbs');
    const speed = evolved ? 4.8 : 2.6 + orbLvl * 0.25;
    world.player.orbAngle += dt * speed;
    const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
    const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * areaMult;
    const orbHitR = evolved ? 18 : 13;
    const dmg = (evolved ? 46 : 15 + orbLvl * 5.5) * dmgMult;

    const t = (world.weaponTimers.get('orbs') ?? 0) - dt;
    if (t <= 0) {
      world.weaponTimers.set('orbs', evolved ? 0.14 : 0.24);
      let orbBurstSpawned = false;
      for (let i = 0; i < count; i++) {
        const a = world.player.orbAngle + (Math.PI * 2 * i) / count;
        const ox = world.player.x + Math.cos(a) * orbitR;
        const oy = world.player.y + Math.sin(a) * orbitR;
        const hitCount = damageArea(world, combat, ox, oy, orbHitR + 14, dmg, 130, 'orbs');
        if (hitCount > 0 && !orbBurstSpawned) {
          orbBurstSpawned = true;
          world.slashes.push({
            x: ox,
            y: oy,
            angle: a,
            radius: (evolved ? 68 : 50) * areaMult,
            arc: Math.PI * 2,
            life: 0.28,
            maxLife: 0.28,
            evolved,
            style: 'lyra_runic',
            outerColor: evolved ? '#F6C358' : '#56F0D2',
            innerColor: evolved ? '#FFF5D4' : '#E8FFF9',
          });
          spawnDirectionalSparks(world, ox, oy, Math.cos(a), Math.sin(a), evolved ? '#F6C358' : '#74DEC8', 4);
          combat.sound.playLyraArcaneBurst(evolved);
          triggerShake(world, 0.06, evolved ? 2.4 : 1.6);
        }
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
    world.weaponCooldownMax.set(wId, nextCooldown);
  }
}
