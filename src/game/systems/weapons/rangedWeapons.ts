import { PLAYER_TIMINGS } from '../../core/worldState';
import { damageEnemy, findNearestEnemies, isOnScreen } from '../combatSystem';
import type { WeaponStrategy } from './meleeWeapons';

export const fireKnives: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.24 : Math.max(0.45, 0.95 - level * 0.08)) * cdMult;
  const count = evolved ? 5 : Math.min(5, 2 + Math.floor(level / 2));
  const baseAng = Math.atan2(p.facingY, p.facingX);
  const dmg = (evolved ? 42 : 18 + level * 5.5) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playNeedle(evolved);

  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * 0.14;
    const ang = baseAng + spread;
    const speed = evolved ? 620 : 520;
    world.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: 6,
      damage: dmg,
      pierce: evolved ? 3 : 1 + Math.floor(level / 4),
      life: 1.15,
      maxLife: 1.15,
      color: '#CFD6E3',
      fromEnemy: false,
      visual: 'blade',
      sourceId: 'knives',
      hitIds: new Set(),
    });
  }
  return timer;
};

export const fireEmberSpears: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.36 : Math.max(0.6, 1.15 - level * 0.1)) * cdMult;
  const count = evolved ? 6 : Math.min(5, 2 + Math.floor(level / 2));
  const baseAng = Math.atan2(p.facingY, p.facingX);
  const dmg = (evolved ? 56 : 22 + level * 7.5) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playSlash(evolved);

  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * 0.16;
    const ang = baseAng + spread;
    const speed = evolved ? 640 : 540;
    world.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: evolved ? 8 : 6.5,
      damage: dmg,
      pierce: evolved ? 6 : 2 + Math.floor(level / 2),
      life: 1.25,
      maxLife: 1.25,
      color: evolved ? '#FDE68A' : '#E49B3E',
      fromEnemy: false,
      visual: 'spear',
      sourceId: 'ember_spears',
      hitIds: new Set(),
    });
  }
  return timer;
};

export const fireArcaneOrbs: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult }) => {
  const p = world.player;
  const count = evolved ? 4 : Math.min(4, 1 + Math.floor(level / 2));
  const targets = findNearestEnemies(world, count);
  if (targets.length === 0) return 0.25;

  const timer = (evolved ? 0.22 : Math.max(0.45, 0.95 - level * 0.08)) * cdMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playEnergyOrb(evolved);
  const dmg = (evolved ? 44 : 18 + level * 5.5) * dmgMult;

  for (let i = 0; i < count; i++) {
    const target = targets[i % targets.length];
    const ang = Math.atan2(target.y - p.y, target.x - p.x) + (i - (count - 1) / 2) * 0.09;
    const speed = evolved ? 560 : 440;
    world.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: evolved ? 9.5 : 7.5,
      damage: dmg,
      pierce: evolved ? 4 : 1 + Math.floor(level / 3),
      life: 1.4,
      maxLife: 1.4,
      color: evolved ? '#F6D38B' : '#56F0D2',
      fromEnemy: false,
      visual: 'energy_orb',
      sourceId: 'arcane_orbs',
      hitIds: new Set(),
    });
  }
  return timer;
};

export const fireAcidVials: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult }) => {
  const p = world.player;
  const count = evolved ? 4 : Math.min(4, 1 + Math.floor(level / 2));
  const targets = findNearestEnemies(world, count);
  if (targets.length === 0) return 0.25;

  const timer = (evolved ? 0.28 : Math.max(0.55, 1.05 - level * 0.08)) * cdMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playFlask();
  const dmg = (evolved ? 48 : 20 + level * 6.5) * dmgMult;

  for (let i = 0; i < count; i++) {
    const target = targets[i % targets.length];
    const ang = Math.atan2(target.y - p.y, target.x - p.x) + (i - (count - 1) / 2) * 0.1;
    const speed = evolved ? 540 : 430;
    world.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: evolved ? 8.5 : 7,
      damage: dmg,
      pierce: evolved ? 5 : 2 + Math.floor(level / 3),
      life: 1.4,
      maxLife: 1.4,
      color: evolved ? '#86EFAC' : '#34D399',
      fromEnemy: false,
      visual: 'acid',
      sourceId: 'acid_vials',
      hitIds: new Set(),
    });
  }
  return timer;
};

export const fireArcaneBeam: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 1.15 : Math.max(1.35, 2.35 - level * 0.18)) * cdMult;
  const angle = Math.atan2(p.facingY, p.facingX);
  const length = (evolved ? 680 : 480 + level * 32) * areaMult;
  const width = (evolved ? 48 : 28 + level * 4) * areaMult;
  const dmg = (evolved ? 102 : 34 + level * 12) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playEnergyOrb(true);
  world.beams.push({ x: p.x, y: p.y, angle, length, width, life: 0.34, maxLife: 0.34, evolved });

  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  for (const e of world.enemies) {
    if (!isOnScreen(world, e.x, e.y, 12)) continue;
    const rx = e.x - p.x;
    const ry = e.y - p.y;
    const proj = rx * dirX + ry * dirY;
    if (proj < 0 || proj > length) continue;
    const perp = Math.abs(rx * -dirY + ry * dirX);
    if (perp <= width * 0.55 + e.radius) {
      damageEnemy(world, combat, e, dmg, dirX, dirY, 130, 'arcane_beam');
    }
  }
  return timer;
};
