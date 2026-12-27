import { normalizeAngle } from '../../core/math';
import { PLAYER_TIMINGS, type WorldState } from '../../core/worldState';
import {
  damageArea,
  damageEnemy,
  hitBraziersInRadius,
  spawnParticles,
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

  world.slashes.push({ x: p.x, y: p.y, angle, radius, arc, life: 0.26, maxLife: 0.26, evolved });
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playSlash(evolved);
  spawnParticles(
    world,
    p.x + Math.cos(angle) * (radius * 0.72),
    p.y + Math.sin(angle) * (radius * 0.72),
    evolved ? '#F0C878' : '#C89B54',
    5
  );

  let hits = 0;
  for (const e of world.enemies) {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      if (evolved) {
        const bossBonus = e.kind === 'boss' || e.kind === 'miniboss' ? 1.25 : 1;
        damageEnemy(world, combat, e, dmg * bossBonus, dx, dy, 170, 'scythe');
        hits++;
      } else {
        const ea = Math.atan2(dy, dx);
        const diff = Math.abs(normalizeAngle(ea - angle));
        if (diff <= arc * 0.55) {
          const bossBonus = e.kind === 'boss' || e.kind === 'miniboss' ? 1.25 : 1;
          damageEnemy(world, combat, e, dmg * bossBonus, dx, dy, 150, 'scythe');
          hits++;
        }
      }
    }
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
  combat.sound.playSlash(true);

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
  world.slashes.push({ x: p.x, y: p.y, angle: 0, radius, arc: Math.PI * 2, life: 0.42, maxLife: 0.42, evolved: true });
  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 18,
    maxRadius: radius,
    life: 0.36,
    maxLife: 0.36,
    color: evolved ? '#F6D38B' : '#CFD6E3',
  });
  combat.sound.playSlash(true);
  damageArea(world, combat, p.x, p.y, radius, dmg, 210, 'whirlwind');
  return timer;
};
