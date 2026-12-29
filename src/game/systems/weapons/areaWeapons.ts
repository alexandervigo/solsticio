import { PLAYER_TIMINGS } from '../../core/worldState';
import { damageArea, findNearestEnemies, isOnScreen, spawnParticles, triggerShake } from '../combatSystem';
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
    damagePerTick: (evolved ? 34 : 11 + level * 4) * dmgMult,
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
  const dmg = (evolved ? 78 : 24 + level * 9) * dmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playKaelAlchemicalBurst(true);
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
  damageArea(world, combat, p.x, p.y, radius, dmg, evolved ? 620 : 480, 'alchemical_blast');
  spawnParticles(world, p.x, p.y, '#FF5A36', 14);
  return timer;
};

export const fireLightning: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const candidates = world.enemies.filter((e) => isOnScreen(world, e.x, e.y, -12));
  if (candidates.length === 0) return 0.35;

  const timer = (evolved ? 0.55 : Math.max(0.75, 1.9 - level * 0.18)) * cdMult;
  const count = evolved ? 8 : 1 + level;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playLightning();
  triggerShake(world, 0.11, evolved ? 4.5 : 3.2);
  const dmg = (evolved ? 84 : 30 + level * 11) * dmgMult;
  const splash = (evolved ? 84 : 62) * areaMult;

  for (let i = 0; i < count; i++) {
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    world.bolts.push({
      x: target.x,
      y: target.y,
      life: 0.34,
      maxLife: 0.34,
      seed: Math.random() * 1000,
    });
    world.shockwaves.push({
      x: target.x,
      y: target.y,
      radius: 8,
      maxRadius: splash,
      life: 0.28,
      maxLife: 0.28,
      color: evolved ? '#C084FC' : '#93C5FD',
    });
    spawnParticles(world, target.x, target.y, '#DBEAFE', 10);
    damageArea(world, combat, target.x, target.y, splash, dmg, 90, 'lightning');
  }
  return timer;
};

export const fireMiasma: WeaponStrategy = ({ world, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.85 : Math.max(1.2, 2.0 - level * 0.15)) * cdMult;
  const radius = (evolved ? 112 : 66 + level * 9) * areaMult;
  const dmg = (evolved ? 38 : 14 + level * 5) * dmgMult;
  world.fireZones.push({
    x: p.x + (Math.random() - 0.5) * 28,
    y: p.y + (Math.random() - 0.5) * 28,
    radius,
    damagePerTick: dmg,
    life: evolved ? 4.8 : 3.6 + level * 0.3,
    maxLife: evolved ? 4.8 : 3.6 + level * 0.3,
    tickTimer: 0.12,
    color: '#34D399',
    sourceId: 'miasma',
  });
  spawnParticles(world, p.x, p.y, '#34D399', 8);
  return timer;
};

export const fireFlask: WeaponStrategy = ({ world, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.72 : Math.max(1.15, 2.15 - level * 0.18)) * cdMult;
  const count = evolved ? 5 : level >= 3 ? 3 : level;
  const radius = (evolved ? 84 : 58 + level * 8) * areaMult;
  const dmg = (evolved ? 34 : 13 + level * 4.5) * dmgMult;

  // Frasco Carmesí teledirigido: busca automáticamente a los enemigos más cercanos en rango corto/medio
  const targets = findNearestEnemies(world, count).filter(
    (e) => Math.hypot(e.x - p.x, e.y - p.y) <= 360
  );
  if (targets.length === 0) return 0.28;

  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  for (let i = 0; i < count; i++) {
    const target = targets[i % targets.length];
    const jitterX = i >= targets.length ? (Math.random() - 0.5) * 64 : (Math.random() - 0.5) * 18;
    const jitterY = i >= targets.length ? (Math.random() - 0.5) * 64 : (Math.random() - 0.5) * 18;
    const tx = target.x + jitterX;
    const ty = target.y + jitterY;
    world.thrownFlasks.push({
      startX: p.x,
      startY: p.y,
      targetX: tx,
      targetY: ty,
      x: p.x,
      y: p.y,
      height: 0.85,
      progress: 0,
      duration: 0.36 + i * 0.04,
      radius,
      damage: dmg,
      zoneLife: 3.4 + level * 0.3,
    });
  }
  return timer;
};

export const fireNova: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 1.15 : Math.max(1.4, 3.0 - level * 0.25)) * cdMult;
  const maxR = (evolved ? 235 : 135 + level * 22) * areaMult;
  const dmg = (evolved ? 86 : 26 + level * 10) * dmgMult;

  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 16,
    maxRadius: maxR,
    life: 0.35,
    maxLife: 0.35,
    color: evolved ? '#F6D38B' : '#FB7185',
  });
  if (evolved) {
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 6,
      maxRadius: maxR * 0.72,
      life: 0.44,
      maxLife: 0.44,
      color: '#E11D48',
    });
    p.hp = Math.min(p.maxHp, p.hp + 4);
  }
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  combat.sound.playNova();
  damageArea(world, combat, p.x, p.y, maxR, dmg, evolved ? 340 : 260, 'nova');
  return timer;
};
