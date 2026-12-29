import { normalizeAngle } from '../../core/math';
import { PLAYER_TIMINGS, type WorldState } from '../../core/worldState';
import {
  damageArea,
  damageEnemy,
  hitBraziersInRadius,
  spawnDirectionalSparks,
  spawnParticles,
  triggerHitStop,
  triggerShake,
  type CombatContext,
} from '../combatSystem';

export interface WeaponFireContext {
  world: WorldState;
  combat: CombatContext;
  level: number;
  evolved: boolean;
  cdMult: number;
  dmgMult: number;
  areaMult: number;
}

export type WeaponStrategy = (ctx: WeaponFireContext) => number;

export const fireScythe: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.72 : Math.max(0.75, 1.32 - level * 0.09)) * cdMult;
  const radius = (evolved ? 148 : 96 + level * 12) * areaMult;
  const angle = Math.atan2(p.facingY, p.facingX);
  const arc = evolved ? Math.PI * 2 : Math.PI * 0.85;
  const dmg = (evolved ? 76 : 22 + level * 9) * dmgMult;

  const slashLife = evolved ? 0.36 : 0.3;
  world.slashes.push({
    x: p.x,
    y: p.y,
    angle,
    radius,
    arc,
    life: slashLife,
    maxLife: slashLife,
    evolved,
    style: 'vaelen_scythe',
    outerColor: evolved ? '#FFC358' : '#F6B84C',
    innerColor: '#FFF4D6',
  });
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  // Chispas de brasa proyectadas a lo largo del frente del tajo
  spawnDirectionalSparks(
    world,
    p.x + Math.cos(angle) * (radius * 0.65),
    p.y + Math.sin(angle) * (radius * 0.65),
    Math.cos(angle),
    Math.sin(angle),
    evolved ? '#FFF4D6' : '#F6B84C',
    evolved ? 8 : 5
  );

  let hits = 0;
  let heavyHit = false;
  for (const e of world.enemies) {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      let inArc = evolved;
      if (!inArc) {
        const ea = Math.atan2(dy, dx);
        const diff = Math.abs(normalizeAngle(ea - angle));
        inArc = diff <= arc * 0.55;
      }
      if (inArc) {
        const isLarge = e.kind === 'boss' || e.kind === 'miniboss' || e.kind === 'golem';
        const bossBonus = e.kind === 'boss' || e.kind === 'miniboss' ? 1.25 : 1;
        // + hit reaction: knockback contundente y hitFlash más marcado
        damageEnemy(world, combat, e, dmg * bossBonus, dx, dy, evolved ? 210 : 175, 'scythe');
        e.hitFlash = Math.max(e.hitFlash, 0.14);
        if (isLarge) heavyHit = true;
        // + blood & embers direccionales en el punto de impacto (topeado a 4 enemigos para 60 FPS)
        if (hits < 4) {
          spawnDirectionalSparks(world, e.x, e.y, dx, dy, '#8F2426', 4);
          spawnDirectionalSparks(world, e.x, e.y, dx, dy, '#F6D38B', 3);
        }
        hits++;
      }
    }
  }

  // Arquitectura cinematográfica de 6 capas ("Six: the hit") + screen shake + hitstop
  combat.sound.playVaelenHeavySlash(evolved, hits > 0);
  if (hits > 0) {
    const shakeMag = evolved ? 4.8 : heavyHit || hits >= 3 ? 3.8 : 2.8;
    triggerShake(world, evolved ? 0.13 : 0.085, shakeMag);
    if (heavyHit || hits >= 2 || evolved) {
      triggerHitStop(world, evolved ? 0.044 : 0.032);
    }
  } else {
    triggerShake(world, 0.045, 1.2);
  }

  if (evolved && hits > 0) {
    p.hp = Math.min(p.maxHp, p.hp + Math.min(4, hits * 0.8));
  }
  hitBraziersInRadius(world, p.x, p.y, radius);
  return timer;
};

export const fireGoldenWave: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.72 : Math.max(0.85, 1.45 - level * 0.1)) * cdMult;
  const baseAng = Math.atan2(p.facingY, p.facingX);
  const count = evolved ? 2 : 1;
  const dmg = (evolved ? 68 : 26 + level * 9) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playVaelenHeavySlash(evolved, false);
  triggerShake(world, 0.06, 1.8);

  for (let i = 0; i < count; i++) {
    const ang = baseAng + (count === 2 ? (i === 0 ? -0.18 : 0.18) : 0);
    const spd = evolved ? 520 : 440;
    world.projectiles.push({
      x: p.x + Math.cos(ang) * 28,
      y: p.y + Math.sin(ang) * 28,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      radius: (evolved ? 38 : 26 + level * 3) * areaMult,
      damage: dmg,
      pierce: 99,
      life: 1.05,
      maxLife: 1.05,
      color: '#F6D38B',
      fromEnemy: false,
      isWave: true,
      sourceId: 'golden_wave',
      hitIds: new Set(),
    });
  }
  return timer;
};

export const fireWhirlwind: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.95 : Math.max(1.35, 2.5 - level * 0.2)) * cdMult;
  const radius = (evolved ? 165 : 118 + level * 14) * areaMult;
  const dmg = (evolved ? 70 : 24 + level * 9) * dmgMult;
  p.spinAnimTimer = PLAYER_TIMINGS.spinAnimDuration;
  world.slashes.push({
    x: p.x,
    y: p.y,
    angle: Math.atan2(p.facingY, p.facingX),
    radius,
    arc: Math.PI * 2,
    life: 0.44,
    maxLife: 0.44,
    evolved: true,
    style: 'vaelen_whirlwind',
    outerColor: evolved ? '#FFC358' : '#E6B86E',
    innerColor: '#FFF6DD',
  });
  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 18,
    maxRadius: radius,
    life: 0.36,
    maxLife: 0.36,
    color: evolved ? '#F6D38B' : '#CFD6E3',
  });
  spawnParticles(world, p.x, p.y, '#F6B84C', 8);
  spawnParticles(world, p.x, p.y, '#8F2426', 5);
  combat.sound.playVaelenHeavySlash(true, true);
  triggerShake(world, evolved ? 0.15 : 0.1, evolved ? 5.2 : 3.4);
  triggerHitStop(world, evolved ? 0.045 : 0.032);
  damageArea(world, combat, p.x, p.y, radius, dmg, 225, 'whirlwind');
  return timer;
};
