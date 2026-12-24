import { PLAYER_TIMINGS } from '../../core/worldState';
import { damageArea, spawnParticles, triggerShake } from '../combatSystem';
import type { WeaponStrategy } from './meleeWeapons';

export const fireGravityWell: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 2.4 : Math.max(2.8, 4.2 - level * 0.25)) * cdMult;
  const angle = Math.atan2(p.facingY, p.facingX);
  const dist = 175;
  const vx = p.x + Math.cos(angle) * dist;
  const vy = p.y + Math.sin(angle) * dist;
  const radius = (evolved ? 220 : 145 + level * 18) * areaMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playNova();

  world.vortices.push({
    x: vx,
    y: vy,
    radius,
    pullStrength: evolved ? 420 : 280 + level * 30,
    damagePerTick: (evolved ? 24 : 9 + level * 3.5) * dmgMult,
    life: evolved ? 3.2 : 2.6,
    maxLife: evolved ? 3.2 : 2.6,
    tickTimer: 0.2,
    evolved,
  });
  return timer;
};

export const fireAlchemicalBlast: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 1.5 : Math.max(1.85, 3.1 - level * 0.22)) * cdMult;
  const radius = (evolved ? 240 : 165 + level * 18) * areaMult;
  const dmg = (evolved ? 54 : 20 + level * 8) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playNova();
  triggerShake(world, 0.14, 5);

  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 16,
    maxRadius: radius,
    life: 0.34,
    maxLife: 0.34,
    color: '#FF5A36',
  });
  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 8,
    maxRadius: radius * 0.72,
    life: 0.26,
    maxLife: 0.26,
    color: '#FFD066',
  });
  world.alchemySeals.push({
    x: p.x,
    y: p.y,
    radius,
    life: 2.8,
    maxLife: 2.8,
    evolved,
  });
  damageArea(world, combat, p.x, p.y, radius, dmg, evolved ? 620 : 480);
  spawnParticles(world, p.x, p.y, '#FF5A36', 14);
  return timer;
};

export const fireLightning: WeaponStrategy = ({ world, combat, level, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const candidates = world.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 420);
  if (candidates.length === 0) return 0.35;

  const timer = Math.max(0.75, 1.9 - level * 0.18) * cdMult;
  const count = 1 + level;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playLightning();
  const dmg = (28 + level * 10) * dmgMult;
  const splash = 62 * areaMult;

  for (let i = 0; i < count; i++) {
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    world.bolts.push({ x: target.x, y: target.y, life: 0.22, maxLife: 0.22 });
    world.shockwaves.push({
      x: target.x,
      y: target.y,
      radius: 8,
      maxRadius: splash,
      life: 0.24,
      maxLife: 0.24,
      color: '#FDE68A',
    });
    damageArea(world, combat, target.x, target.y, splash, dmg, 90);
  }
  return timer;
};

export const fireFlask: WeaponStrategy = ({ world, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.72 : Math.max(1.15, 2.15 - level * 0.18)) * cdMult;
  const count = evolved ? 5 : level >= 3 ? 3 : level;
  const radius = (evolved ? 84 : 58 + level * 8) * areaMult;
  const dmg = (evolved ? 18 : 11 + level * 4) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  const baseAng = Math.atan2(p.facingY, p.facingX);

  for (let i = 0; i < count; i++) {
    const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.38;
    const ang = baseAng + spread;
    const dist = 145 + (i % 2) * 38 + Math.random() * 24;
    const tx = p.x + Math.cos(ang) * dist;
    const ty = p.y + Math.sin(ang) * dist;
    world.thrownFlasks.push({
      startX: p.x,
      startY: p.y,
      targetX: tx,
      targetY: ty,
      x: p.x,
      y: p.y,
      height: 0.85,
      progress: 0,
      duration: 0.4 + i * 0.04,
      radius,
      damage: dmg,
      zoneLife: 3.4 + level * 0.3,
    });
  }
  return timer;
};

export const fireNova: WeaponStrategy = ({ world, combat, level, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = Math.max(1.4, 3.0 - level * 0.25) * cdMult;
  const maxR = (135 + level * 22) * areaMult;
  const dmg = (22 + level * 9) * dmgMult;

  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 16,
    maxRadius: maxR,
    life: 0.35,
    maxLife: 0.35,
    color: '#FB7185',
  });
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playNova();
  damageArea(world, combat, p.x, p.y, maxR, dmg, 260);
  return timer;
};
