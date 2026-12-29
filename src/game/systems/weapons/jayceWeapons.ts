import { PLAYER_TIMINGS, type WorldState } from '../../core/worldState';
import {
  damageArea,
  damageEnemy,
  hitBraziersInRadius,
  isOnScreen,
  spawnDirectionalSparks,
  spawnGroundScar,
  triggerHitStop,
  triggerShake,
  type CombatContext,
} from '../combatSystem';
import { getAreaMult, getDamageMult, getMoveSpeed } from '../stats';
import type { WeaponStrategy } from './meleeWeapons';

/**
 * 1. LANZA DEL HUBRIS (Arma inicial de Jayce):
 * - Estocada eléctrica lineal penetrante de largo alcance hacia el cursor.
 * - Si dispara durante/tras el Dash (`dodgeTimer > 0 || dashSlashReadyTimer > 0`),
 *   se convierte en una EMBESTIDA VOLTAICA ensanchada que deja cicatriz eléctrica.
 * - Evolución (+ Lente de Obsidiana): Lanza del Solsticio Eléctrico (encadena rayos al crítico).
 */
export const fireSpear: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const isOverload = p.stormOverloadTimer > 0;
  const isDashEmpower = p.dodgeTimer > 0 || p.dashSlashReadyTimer > 0;
  if (isDashEmpower) p.dashSlashReadyTimer = 0;

  const overloadCdMult = isOverload ? 0.74 : 1.0;
  const timer = (evolved ? 0.56 : Math.max(0.64, 1.04 - level * 0.07)) * cdMult * overloadCdMult;
  const baseDmg = (evolved ? 54 : 23 + level * 7.5) * dmgMult * (isOverload ? 1.2 : 1.0);

  p.attackAnimTimer = 0.74;
  p.attackAnimKind = isDashEmpower ? 'dash_horizontal' : 'normal';
  p.attackComboStep = ((p.attackComboStep + 1) % 3) as 0 | 1 | 2;

  const aimLen = Math.hypot(p.facingX, p.facingY) || 1;
  const dirX = p.facingX / aimLen;
  const dirY = p.facingY / aimLen;
  const angle = Math.atan2(dirY, dirX);

  const reach = (isDashEmpower ? 255 : evolved ? 240 : 182 + level * 14) * areaMult * (isOverload ? 1.15 : 1);
  const halfWidth = (isDashEmpower ? 44 : evolved ? 34 : 24 + level * 2.2) * areaMult;
  const dmg = baseDmg * (isDashEmpower ? 1.45 : 1.0);

  const combo = isDashEmpower ? 0 : p.attackComboStep;

  if (combo === 2) {
    // SWING HORIZONTAL AMPLIO DE 180° (arco eléctrico 3D creciente)
    const sweepR = (evolved ? 175 : 132 + level * 10) * areaMult;
    world.slashes.push({
      x: p.x,
      y: p.y,
      angle,
      radius: sweepR,
      arc: Math.PI * 0.92,
      life: 0.34,
      maxLife: 0.34,
      evolved: evolved || isOverload,
      followPlayer: true,
      style: 'jayce_sweep',
      outerColor: '#1D6FE8',
      innerColor: '#66CCFF',
    });
    combat.sound.playJayceVoltStrike(evolved || isOverload, false);
    spawnDirectionalSparks(world, p.x + dirX * 48, p.y + dirY * 48, dirX, dirY, '#9BD4FF', 7);
    let sweepHits = 0;
    for (const e of world.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= sweepR + e.radius) {
        const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle)));
        if (angDiff <= Math.PI * 0.52) {
          damageEnemy(world, combat, e, dmg * 1.12, dx / (dist || 1), dy / (dist || 1), 165, 'spear', isOverload);
          if (sweepHits < 4) {
            spawnDirectionalSparks(world, e.x, e.y, dx, dy, '#8F2426', 3);
            spawnDirectionalSparks(world, e.x, e.y, dx, dy, '#BFE8FF', 3);
          }
          sweepHits++;
        }
      }
    }
    if (sweepHits > 0) triggerShake(world, 0.085, 3.0);
    hitBraziersInRadius(world, p.x + dirX * (sweepR * 0.5), p.y + dirY * (sweepR * 0.5), sweepR * 0.7);
    return timer;
  }

  if (combo === 1) {
    // GIRO DE LANZA 720° ("Athenian Tempest" 360° cohesivo, 1:1 con spinR)
    const spinR = (evolved ? 148 : 108 + level * 8) * areaMult;
    const cx = p.x + dirX * 36;
    const cy = p.y + dirY * 36;
    world.slashes.push({
      x: cx,
      y: cy,
      angle,
      radius: spinR,
      arc: Math.PI * 1.98,
      life: 0.3,
      maxLife: 0.3,
      evolved: evolved || isOverload,
      style: 'jayce_spin',
      outerColor: '#1D6FE8',
      innerColor: '#66CCFF',
    });
    combat.sound.playJayceVoltStrike(evolved || isOverload, true);
    const spinHits = damageArea(world, combat, cx, cy, spinR, dmg * 1.05, 140, 'spear');
    if (spinHits > 0) triggerShake(world, 0.09, 3.2);
    hitBraziersInRadius(world, cx, cy, spinR);
    return timer;
  }

  world.beams.push({
    x: p.x + dirX * 16,
    y: p.y + dirY * 16,
    angle,
    length: reach,
    width: halfWidth * 1.15,
    life: isDashEmpower ? 0.26 : 0.2,
    maxLife: isDashEmpower ? 0.26 : 0.2,
    evolved: evolved || isDashEmpower || isOverload,
    style: 'jayce_thrust',
    colorOuter: '#1D6FE8',
    colorCore: '#66CCFF',
  });

  if (isDashEmpower || evolved) {
    spawnGroundScar(world, p.x + dirX * (reach * 0.52), p.y + dirY * (reach * 0.52), angle, reach * 0.92, '#7DD3FC');
  }

  combat.sound.playSpearThrust(evolved || isOverload, isDashEmpower);
  if (isDashEmpower) {
    triggerShake(world, 0.09, 3.2);
  }
  spawnDirectionalSparks(world, p.x + dirX * 52, p.y + dirY * 52, dirX, dirY, '#9BD4FF', isDashEmpower ? 9 : 5);

  let chained = 0;
  for (const e of world.enemies) {
    const rx = e.x - p.x;
    const ry = e.y - p.y;
    const along = rx * dirX + ry * dirY;
    const across = Math.abs(-rx * dirY + ry * dirX);
    if (along >= -16 && along <= reach + e.radius && across <= halfWidth + e.radius) {
      damageEnemy(world, combat, e, dmg, dirX, dirY, isDashEmpower ? 190 : 125, 'spear', isOverload);
      if ((evolved || isOverload) && chained < 3) {
        chained++;
        triggerVoltChain(world, combat, e.x, e.y, dmg * 0.55, 130 * areaMult, 'spear');
      }
    }
  }
  hitBraziersInRadius(world, p.x + dirX * (reach * 0.5), p.y + dirY * (reach * 0.5), reach * 0.5);

  return isDashEmpower ? timer * 0.84 : timer;
};

/**
 * 3. SAETAS DE RELÁMPAGO (Prioriza élites, jefes y enemigos de mayor vida):
 * Dispara mini rayos eléctricos de alta velocidad que iluminan y descargan arcos voltaicos al impactar.
 */
export const fireThunderJavelin: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 1.1 : Math.max(1.3, 2.15 - level * 0.16)) * cdMult;
  const count = evolved ? 3 : level >= 4 ? 2 : 1;
  const dmg = (evolved ? 68 : 30 + level * 8.5) * dmgMult;

  const candidates = world.enemies
    .filter((e) => isOnScreen(world, e.x, e.y, 120))
    .sort((a, b) => b.maxHp - a.maxHp);

  let fired = 0;
  for (let i = 0; i < count; i++) {
    const target = candidates[i % Math.max(1, candidates.length)];
    let angle = Math.atan2(p.facingY, p.facingX) + (i - (count - 1) / 2) * 0.2;
    if (target) {
      angle = Math.atan2(target.y - p.y, target.x - p.x);
    }
    const speed = evolved ? 820 : 690;
    world.projectiles.push({
      x: p.x + Math.cos(angle) * 20,
      y: p.y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: evolved ? 12 : 9,
      damage: dmg,
      pierce: evolved ? 5 : 2 + Math.floor(level / 2),
      life: 1.05,
      maxLife: 1.05,
      color: '#7DD3FC',
      fromEnemy: false,
      visual: 'lightning_bolt',
      sourceId: 'thunder_javelin',
      hitIds: new Set<number>(),
    });
    spawnDirectionalSparks(world, p.x + Math.cos(angle) * 28, p.y + Math.sin(angle) * 28, Math.cos(angle), Math.sin(angle), '#BCE8FF', 5);
    fired++;
    if (target && (evolved || i === 0)) {
      world.bolts.push({
        x: target.x,
        y: target.y,
        life: 0.24,
        maxLife: 0.24,
        seed: Math.random() * 1000,
      });
      damageArea(world, combat, target.x, target.y, (evolved ? 96 : 66) * areaMult, dmg * 0.55, 95, 'thunder_javelin');
    }
  }
  if (fired > 0) {
    combat.sound.playLightning();
  }
  return timer;
};

/**
 * 4. ESTOCADA EN CADENA (Arco voltaico encadenado a partir del golpe, SIN rayos del cielo):
 * Lanza una estocada eléctrica; al impactar en un objetivo, el arco voltaico se extiende
 * saltando de enemigo en enemigo en cadena.
 */
export const fireVoltFlurry: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 1.0 : Math.max(1.2, 1.95 - level * 0.14)) * cdMult;
  const dmg = (evolved ? 46 : 20 + level * 6) * dmgMult;
  const reach = (evolved ? 235 : 175 + level * 12) * areaMult;
  const maxHops = evolved ? 6 : 2 + level;
  const hopRange = (evolved ? 255 : 195 + level * 12) * areaMult;

  const baseAngle = Math.atan2(p.facingY, p.facingX);
  const dx = Math.cos(baseAngle);
  const dy = Math.sin(baseAngle);
  combat.sound.playSpearThrust(evolved, false);

  // Estocada inicial frontal supersónica 3D
  world.beams.push({
    x: p.x + dx * 18,
    y: p.y + dy * 18,
    angle: baseAngle,
    length: reach,
    width: evolved ? 24 : 18,
    life: 0.22,
    maxLife: 0.22,
    evolved,
    style: 'jayce_thrust',
    colorOuter: '#2563EB',
    colorCore: '#EFFAFF',
  });

  // Buscar el primer enemigo impactado por la estocada para originar la cadena voltaica
  let firstHit = null as (typeof world.enemies)[number] | null;
  let bestAlong = Infinity;
  for (const e of world.enemies) {
    const rx = e.x - p.x;
    const ry = e.y - p.y;
    const along = rx * dx + ry * dy;
    const across = Math.abs(-rx * dy + ry * dx);
    if (along >= -10 && along <= reach + e.radius && across <= 34 * areaMult + e.radius) {
      damageEnemy(world, combat, e, dmg, dx, dy, 95, 'volt_flurry');
      if (along < bestAlong) {
        bestAlong = along;
        firstHit = e;
      }
    }
  }

  // Propagar el arco voltaico desde el golpe hacia enemigos cercanos en cadena (sin rayos del cielo)
  if (firstHit) {
    const visited = new Set<number>([firstHit.id]);
    let curX = firstHit.x;
    let curY = firstHit.y;
    let chainDmg = dmg * (evolved ? 0.95 : 0.85);
    combat.sound.playLightning();

    for (let hop = 0; hop < maxHops; hop++) {
      let nextEnemy = null as (typeof world.enemies)[number] | null;
      let bestDist = hopRange;
      for (const cand of world.enemies) {
        if (visited.has(cand.id) || cand.hp <= 0) continue;
        const dist = Math.hypot(cand.x - curX, cand.y - curY);
        if (dist <= bestDist) {
          bestDist = dist;
          nextEnemy = cand;
        }
      }
      if (!nextEnemy) break;
      visited.add(nextEnemy.id);

      const ax = nextEnemy.x - curX;
      const ay = nextEnemy.y - curY;
      const len = Math.hypot(ax, ay) || 1;
      const arcAng = Math.atan2(ay, ax);

      // Arco voltaico 3D quebrado extendiéndose entre el enemigo golpeado y el siguiente objetivo
      world.beams.push({
        x: curX,
        y: curY,
        angle: arcAng,
        length: len,
        width: evolved ? 20 : 15,
        life: 0.26,
        maxLife: 0.26,
        evolved,
        style: 'jayce_chain',
        colorOuter: '#3B82F6',
        colorCore: '#F0FAFF',
      });
      world.dashStreaks.push({
        x: (curX + nextEnemy.x) * 0.5,
        y: (curY + nextEnemy.y) * 0.5,
        angle: arcAng + (hop % 2 === 0 ? 0.08 : -0.08),
        length: len * 1.05,
        color: '#A5E3FF',
        life: 0.22,
        maxLife: 0.22,
      });
      spawnDirectionalSparks(world, nextEnemy.x, nextEnemy.y, ax / len, ay / len, '#BCE8FF', 5);
      damageEnemy(world, combat, nextEnemy, chainDmg, ax / len, ay / len, 85, 'volt_flurry', evolved);

      curX = nextEnemy.x;
      curY = nextEnemy.y;
      chainDmg *= evolved ? 0.94 : 0.88;
    }
  }
  return timer;
};

/**
 * 5. ASCENSIÓN VOLTAICA (Rework):
 * Energiza las extremidades y la lanza de Jayce en un aura eléctrica viva (+22%..+55% daño),
 * descargando arcos de relámpago hacia los enemigos cercanos sin dejar charcos en el suelo.
 */
export const fireSupremacyField: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 3.4 : Math.max(4.0, 5.8 - level * 0.3)) * cdMult;
  const duration = evolved ? 5.6 : 3.6 + level * 0.35;
  p.voltBodyTimer = Math.max(p.voltBodyTimer, duration);

  const pulseR = (evolved ? 170 : 120 + level * 10) * areaMult;
  const surgeDmg = (evolved ? 48 : 18 + level * 6) * dmgMult;

  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 12,
    maxRadius: pulseR * 0.85,
    life: 0.3,
    maxLife: 0.3,
    color: '#8AD0FF',
    style: 'jayce_pulse',
  });
  combat.sound.playLightning();

  // Descarga inmediata de arcos 3D desde el cuerpo energizado hacia enemigos cercanos
  const targets = world.enemies
    .filter((e) => Math.hypot(e.x - p.x, e.y - p.y) <= pulseR + e.radius)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
    .slice(0, evolved ? 5 : 2 + Math.floor(level / 2));

  for (const e of targets) {
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    const dist = Math.hypot(e.x - p.x, e.y - p.y);
    world.beams.push({
      x: p.x,
      y: p.y,
      angle: ang,
      length: dist,
      width: evolved ? 20 : 15,
      life: 0.22,
      maxLife: 0.22,
      evolved,
      style: 'jayce_chain',
      colorOuter: '#3B82F6',
      colorCore: '#F0F9FF',
    });
    damageEnemy(world, combat, e, surgeDmg, Math.cos(ang), Math.sin(ang), 110, 'supremacy_field', evolved);
  }

  return timer;
};

function triggerVoltChain(
  world: WorldState,
  combat: CombatContext,
  cx: number,
  cy: number,
  dmg: number,
  radius: number,
  sourceId: string
): void {
  world.shockwaves.push({
    x: cx,
    y: cy,
    radius: 8,
    maxRadius: radius * 0.7,
    life: 0.24,
    maxLife: 0.24,
    color: '#9BD4FF',
    style: 'jayce_pulse',
  });
  damageArea(world, combat, cx, cy, radius * 0.72, dmg, 75, sourceId);
}

/**
 * Sistemas continuos de Jayce por frame:
 * 1) Acometida Fulminante: durante el Dash, Jayce embiste con su lanza envuelto en electricidad,
 *    perforando y electrocutando a cada enemigo en su trayectoria y recargando su estocada al impactar.
 * 2) Égida del Ego (arma orbital continua exclusiva de Jayce).
 * 3) Sobrecarga Soberana (buff de 5.5s tras Juicio del Único).
 */
export function updateJayceSystems(world: WorldState, dt: number, combat: CombatContext): void {
  const p = world.player;
  const dmgMult = getDamageMult(world);
  const areaMult = getAreaMult(world);

  if (p.voltBodyTimer > 0) {
    p.voltBodyTimer = Math.max(0, p.voltBodyTimer - dt);
    // Partículas eléctricas rápidas e irregulares saltando desde las extremidades
    if (Math.random() < dt * 36) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 8 + Math.random() * 20;
      world.particles.push({
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        vx: Math.cos(ang) * (65 + Math.random() * 90),
        vy: Math.sin(ang) * (65 + Math.random() * 90) - 20,
        size: 1.6 + Math.random() * 2.2,
        color: Math.random() < 0.55 ? '#F0FAFF' : '#58B8FF',
        life: 0.16,
        maxLife: 0.16,
      });
    }
    // Micro-rayos irregulares crepitando en ángulos aleatorios alrededor del cuerpo
    if (Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2;
      const r = 10 + Math.random() * 14;
      world.dashStreaks.push({
        x: p.x + Math.cos(a) * r,
        y: p.y + Math.sin(a) * r,
        angle: Math.random() * Math.PI * 2,
        length: 28 + Math.random() * 30,
        color: Math.random() < 0.5 ? '#E8F7FF' : '#4FA8FF',
        life: 0.09,
        maxLife: 0.09,
      });
    }
  }

  if (p.stormOverloadTimer > 0) {
    p.stormOverloadTimer = Math.max(0, p.stormOverloadTimer - dt);
    if (Math.random() < dt * 16) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 22;
      world.particles.push({
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        vx: Math.cos(ang) * 45,
        vy: Math.sin(ang) * 45 - 30,
        size: 2.0 + Math.random() * 1.8,
        color: Math.random() < 0.5 ? '#E0F4FF' : '#5FA8E8',
        life: 0.22,
        maxLife: 0.22,
      });
    }
  }

  // 1) Acometida Fulminante (Dash ofensivo eléctrico de Jayce)
  if (p.characterId === 'jayce' && p.dodgeTimer > 0) {
    const spearLvl = world.weaponLevels.get('spear') ?? 1;
    const isOverload = p.stormOverloadTimer > 0;
    const dashDmg = (24 + spearLvl * 8) * dmgMult * (isOverload ? 1.45 : 1.0);
    const hitRadius = (46 + spearLvl * 3) * areaMult;
    const tipX = p.x + p.dodgeDirX * 34;
    const tipY = p.y + p.dodgeDirY * 34;

    // Estelas eléctricas vivas envolviendo a Jayce mientras se abalanza
    if (Math.random() < dt * 38) {
      const perpX = -p.dodgeDirY;
      const perpY = p.dodgeDirX;
      const side = (Math.random() - 0.5) * 30;
      world.particles.push({
        x: p.x + perpX * side,
        y: p.y + perpY * side,
        vx: -p.dodgeDirX * (140 + Math.random() * 120) + perpX * (Math.random() - 0.5) * 90,
        vy: -p.dodgeDirY * (140 + Math.random() * 120) + perpY * (Math.random() - 0.5) * 90,
        size: 2.2 + Math.random() * 2.2,
        color: Math.random() < 0.45 ? '#FFFFFF' : '#6CC2FF',
        life: 0.18,
        maxLife: 0.18,
      });
    }

    let hitAny = false;
    for (const e of world.enemies) {
      if (p.dashHitIds.has(e.id)) continue;
      if (Math.hypot(e.x - tipX, e.y - tipY) <= hitRadius + e.radius) {
        p.dashHitIds.add(e.id);
        hitAny = true;
        damageEnemy(world, combat, e, dashDmg, p.dodgeDirX, p.dodgeDirY, 210, 'spear', isOverload);
        spawnDirectionalSparks(world, e.x, e.y, p.dodgeDirX, p.dodgeDirY, '#9BD4FF', 6);
        if (isOverload) {
          world.bolts.push({
            x: e.x,
            y: e.y,
            life: 0.22,
            maxLife: 0.22,
            seed: Math.random() * 1000,
          });
          triggerVoltChain(world, combat, e.x, e.y, dashDmg * 0.65, 110 * areaMult, 'spear');
        }
      }
    }

    if (hitAny) {
      hitBraziersInRadius(world, tipX, tipY, hitRadius);
      // Determinación: atravesar enemigos reinicia la recarga de la lanza para rematar al instante
      if (world.weaponLevels.has('spear')) {
        world.weaponTimers.set('spear', 0.02);
      }
      triggerHitStop(world, 0.032);
      world.shockwaves.push({
        x: tipX,
        y: tipY,
        radius: 10,
        maxRadius: 72 * areaMult,
        life: 0.24,
        maxLife: 0.24,
        color: '#8AD0FF',
        style: 'jayce_pulse',
      });
      combat.sound.playLightning();
    }
  }

  // 2) Égida del Ego (orbital eléctrico continuo)
  const aegisLvl = world.weaponLevels.get('ego_aegis') ?? 0;
  if (aegisLvl > 0) {
    const evolved = world.evolvedWeapons.has('ego_aegis');
    const prideBoost = p.hurtFlashTimer <= 0 ? 1.25 : 0.9;
    const speed = (evolved ? 5.2 : 3.0 + aegisLvl * 0.28) * prideBoost;
    p.orbAngle += dt * speed;
    const count = evolved ? 5 : Math.min(4, 1 + aegisLvl);
    const orbitR = (evolved ? 114 : 78 + aegisLvl * 6) * areaMult;
    const hitR = evolved ? 20 : 15;
    const dmg = (evolved ? 48 : 16 + aegisLvl * 5.5) * dmgMult;

    const t = (world.weaponTimers.get('ego_aegis') ?? 0) - dt;
    if (t <= 0) {
      world.weaponTimers.set('ego_aegis', evolved ? 0.14 : 0.22);
      for (let i = 0; i < count; i++) {
        const a = p.orbAngle + (Math.PI * 2 * i) / count;
        const ox = p.x + Math.cos(a) * orbitR;
        const oy = p.y + Math.sin(a) * orbitR;
        damageArea(world, combat, ox, oy, hitR + 14, dmg, 145, 'ego_aegis');
      }
    } else {
      world.weaponTimers.set('ego_aegis', t);
    }
  }
}

export function getJayceDashLength(world: WorldState): number {
  return Math.max(150, getMoveSpeed(world) * 2.28 * PLAYER_TIMINGS.dodgeDuration);
}
