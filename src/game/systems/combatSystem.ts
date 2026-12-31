import type { SoundEngine } from '../audio';
import { ULTIMATE_NAMES } from '../catalog';
import type { Enemy } from '../core/entities';
import type { WorldState } from '../core/worldState';
import { getAreaMult, getCritStats, getDamageMult } from './stats';

export interface CombatContext {
  sound: SoundEngine;
  onRunEnd: (victory: boolean) => void;
  onToast?: (message: string) => void;
}

export function spawnParticles(
  world: WorldState,
  x: number,
  y: number,
  color: string,
  baseCount: number
): void {
  const tier = world.tier;
  const mult = tier === 0 ? 0.25 : tier === 1 ? 0.6 : 1;
  const count = Math.max(1, Math.round(baseCount * mult));
  const cap = tier === 0 ? 50 : 180;
  for (let i = 0; i < count && world.particles.length < cap; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 40 + Math.random() * 140;
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2 + Math.random() * 3.5,
      color,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
    });
  }
}

/** Chispas direccionales proyectadas a lo largo del filo del corte (sensación afilada estilo Hades/Sekiro) */
export function spawnDirectionalSparks(
  world: WorldState,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  color: string,
  baseCount: number
): void {
  if (world.tier === 0) return;
  const baseAng = Math.atan2(dirY, dirX);
  const cap = 180;
  for (let i = 0; i < baseCount && world.particles.length < cap; i++) {
    const spread = (Math.random() - 0.5) * 0.58;
    const a = baseAng + spread;
    const spd = 140 + Math.random() * 210;
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 1.8 + Math.random() * 2.4,
      color,
      life: 0.16 + Math.random() * 0.16,
      maxLife: 0.32,
    });
  }
}

/** Plumas negras de cuervo flotando y cayendo lento en 3D */
export function spawnCrowFeathers(world: WorldState, x: number, y: number, count: number): void {
  if (world.tier === 0) return;
  for (let i = 0; i < count; i++) {
    if (world.crowFeathers.length >= 24) world.crowFeathers.shift();
    const a = Math.random() * Math.PI * 2;
    const spd = 25 + Math.random() * 65;
    const maxLife = 0.95 + Math.random() * 0.65;
    world.crowFeathers.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 20,
      height: 0.95 + Math.random() * 0.75,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 3.5),
      life: maxLife,
      maxLife,
    });
  }
}

/** Cicatriz fina de tinta/escarcha sobre las losas de la catedral */
export function spawnGroundScar(
  world: WorldState,
  x: number,
  y: number,
  angle: number,
  length: number,
  color: string
): void {
  if (world.tier === 0) return;
  if (world.groundScars.length >= 12) world.groundScars.shift();
  world.groundScars.push({
    x,
    y,
    angle,
    length,
    color,
    life: 1.35,
    maxLife: 1.35,
  });
}

export function triggerHitStop(world: WorldState, duration: number, bypassCooldown = false): void {
  if (world.reducedMotion || world.player.ultTimer > 0) return;
  if (!bypassCooldown && world.hitStopCooldown > 0) return;
  world.hitStopTimer = Math.max(world.hitStopTimer, duration);
  world.hitStopCooldown = 0.24;
}

export function triggerShake(world: WorldState, duration: number, magnitude: number): void {
  if (world.reducedMotion || world.tier === 0) return;
  world.shakeTime = Math.max(world.shakeTime, duration);
  world.shakeMag = Math.max(world.shakeMag, magnitude);
}

/**
 * Determina si una coordenada de mundo (x, y) está dentro del área visible en pantalla
 * alrededor del jugador, evitando que rayos o habilidades maten enemigos fuera de cámara.
 */
export function isOnScreen(world: WorldState, x: number, y: number, marginPx = 0): boolean {
  const halfW = Math.min(world.viewportWidth * 0.44, 420) + marginPx;
  const halfH = Math.min(world.viewportHeight * 0.4, 275) + marginPx;
  return (
    Math.abs(x - world.player.x) <= halfW &&
    Math.abs(y - world.player.y) <= halfH
  );
}

export function findNearestEnemies(world: WorldState, count: number): Enemy[] {
  if (world.enemies.length === 0) return [];
  const px = world.player.x;
  const py = world.player.y;
  return world.enemies
    .filter((e) => isOnScreen(world, e.x, e.y, 10))
    .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))
    .slice(0, count);
}

export function damageEnemy(
  world: WorldState,
  ctx: CombatContext,
  e: Enemy,
  baseDamage: number,
  dx: number,
  dy: number,
  knockback: number,
  sourceId?: string,
  forceCrit = false
): void {
  const crit = getCritStats(world);
  const isCrit = forceCrit || Math.random() < crit.chance;
  const finalDmg = Math.max(1, Math.round(baseDamage * (isCrit ? crit.mult : 1)));
  e.hp -= finalDmg;
  e.hitFlash = 0.1;

  if (sourceId) {
    world.weaponDamage.set(sourceId, (world.weaponDamage.get(sourceId) ?? 0) + finalDmg);
  }

  // En el duelo contra el Jefe Final no hay hordas que matar: cada golpe (no-ultimate) carga lentamente la Ultimate
  if (e.kind === 'boss' && world.player.ultTimer <= 0 && !sourceId?.startsWith('ult_')) {
    const p = world.player;
    if (p.ultCharge < 100) {
      const prevUlt = p.ultCharge;
      const hitGain = Math.min(2.6, Math.max(0.8, (finalDmg / Math.max(1, e.maxHp)) * 165));
      p.ultCharge = Math.min(100, p.ultCharge + hitGain);
      if (prevUlt < 100 && p.ultCharge >= 100) {
        ctx.onToast?.(`✦ ULTIMATE LISTA: ${ULTIMATE_NAMES[p.characterId].name.toUpperCase()} [Q] ✦`);
      }
    }
  }

  const kbResist =
    e.kind === 'boss' ? 0.05 : e.kind === 'miniboss' ? 0.2 : e.kind === 'golem' ? 0.35 : 1;
  const dist = Math.hypot(dx, dy) || 1;
  e.vx += (dx / dist) * knockback * kbResist;
  e.vy += (dy / dist) * knockback * kbResist;

  if (world.floatingTexts.length < 48) {
    world.floatingTexts.push({
      x: e.x + (Math.random() - 0.5) * 14,
      y: e.y - e.radius,
      text: isCrit ? `${finalDmg}!` : `${finalDmg}`,
      color: isCrit ? '#FBBF24' : '#F4EFE6',
      life: 0.55,
      maxLife: 0.55,
      crit: isCrit,
    });
  }

  const isMagicHit =
    world.player.characterId === 'lyra' ||
    sourceId === 'orbs' ||
    sourceId === 'arcane_beam' ||
    sourceId === 'gravity_well' ||
    sourceId === 'lightning' ||
    sourceId === 'arcane_orbs' ||
    sourceId === 'ult_lyra';
  ctx.sound.playHit(isCrit, isMagicHit ? 'magic' : 'physical');
  if (isCrit && world.player.characterId === 'tsuki' && (sourceId === 'katana' || sourceId === 'cold_moon_thrust')) {
    triggerHitStop(world, 0.032);
    spawnDirectionalSparks(world, e.x, e.y, dx, dy, '#F4F9FF', 4);
  }
  if (isCrit && (e.kind === 'boss' || e.kind === 'miniboss')) {
    triggerShake(world, 0.08, 4);
  }

  // Farol de Ánimas (Tsuki): si el enemigo tenía la llama espiritual sobre su cabeza, explota en AoE al recibir cualquier golpe
  if (e.ashMarkTimer && e.ashMarkTimer > 0 && sourceId !== 'soul_lantern') {
    const evolved = Boolean(e.ashMarkEvolved);
    e.ashMarkTimer = 0;
    e.ashMarkEvolved = false;

    const lanternLvl = Math.max(1, world.weaponLevels.get('soul_lantern') ?? 1);
    const areaMult = getAreaMult(world);
    const dmgMult = getDamageMult(world);
    const blastR = (evolved ? 136 : 96 + lanternLvl * 8) * areaMult;
    const blastDmg = (evolved ? 64 : 24 + lanternLvl * 9) * dmgMult;

    world.shockwaves.push({
      x: e.x,
      y: e.y,
      radius: 10,
      maxRadius: blastR,
      life: 0.3,
      maxLife: 0.3,
      color: evolved ? '#FFB84D' : '#FF9130',
    });
    spawnParticles(world, e.x, e.y, '#FF9130', 10);
    spawnParticles(world, e.x, e.y, '#FFB84D', 6);
    spawnParticles(world, e.x, e.y, '#181922', 6);
    ctx.sound.playFlask();
    triggerShake(world, 0.08, 3.2);
    triggerHitStop(world, 0.035);

    // Sinergia Farol ↔ Sombra del Ronin: cada detonación reduce -1s la recarga de Sombra del Ronin
    if (world.weaponLevels.has('shadow_clone')) {
      const rem = world.weaponTimers.get('shadow_clone') ?? 0;
      if (rem > 0.05) {
        world.weaponTimers.set('shadow_clone', Math.max(0.05, rem - 1.0));
      }
    }

    for (const other of world.enemies) {
      if (other.id === e.id) continue;
      const odx = other.x - e.x;
      const ody = other.y - e.y;
      if (Math.hypot(odx, ody) <= blastR + other.radius) {
        damageEnemy(world, ctx, other, blastDmg, odx, ody, 135, 'soul_lantern');
        if (evolved && (!other.ashMarkTimer || other.ashMarkTimer <= 0)) {
          other.ashMarkTimer = 7.5;
          other.ashMarkEvolved = true;
        }
      }
    }
    if (evolved) {
      world.player.hp = Math.min(world.player.maxHp, world.player.hp + 2);
    }
  }
}

export function hitBraziersInRadius(
  world: WorldState,
  x: number,
  y: number,
  radius: number
): void {
  for (let i = world.braziers.length - 1; i >= 0; i--) {
    const b = world.braziers[i];
    if (Math.hypot(b.x - x, b.y - y) <= radius + 18) {
      b.hp -= 20;
      b.hitFlash = 0.12;
      if (b.hp <= 0) {
        const roll = Math.random();
        if (roll < 0.38) {
          world.pickups.push({ x: b.x, y: b.y, kind: 'heal', value: 30, bob: 0 });
        } else if (roll < 0.62) {
          world.pickups.push({ x: b.x, y: b.y, kind: 'magnet', value: 1, bob: 0 });
        } else {
          world.pickups.push({ x: b.x, y: b.y, kind: 'gold', value: 14, bob: 0 });
        }
        spawnParticles(world, b.x, b.y, '#F59E0B', 8);
        world.braziers.splice(i, 1);
      }
    }
  }
}

export function damageArea(
  world: WorldState,
  ctx: CombatContext,
  x: number,
  y: number,
  radius: number,
  damage: number,
  knockback: number,
  sourceId?: string
): number {
  let hits = 0;
  for (const e of world.enemies) {
    if (!isOnScreen(world, e.x, e.y, 24)) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    if (Math.hypot(dx, dy) <= radius + e.radius) {
      damageEnemy(world, ctx, e, damage, dx, dy, knockback, sourceId);
      hits++;
    }
  }
  hitBraziersInRadius(world, x, y, radius);
  return hits;
}

export function damagePlayer(world: WorldState, ctx: CombatContext, amount: number): void {
  const p = world.player;
  if (p.invulnTimer > 0 || world.godMode || world.paused) return;
  p.hp = Math.max(0, p.hp - amount);
  p.invulnTimer = 0.48;
  p.hurtFlashTimer = 0.42;
  ctx.sound.playPlayerHurt();
  triggerShake(world, 0.14, 5);
  spawnParticles(world, p.x, p.y, '#FB7185', 8);

  if (p.hp <= 0) {
    ctx.onRunEnd(false);
  }
}
