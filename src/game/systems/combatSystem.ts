import type { SoundEngine } from '../audio';
import type { Enemy } from '../core/entities';
import type { WorldState } from '../core/worldState';
import { getCritStats } from './stats';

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
  sourceId?: string
): void {
  const crit = getCritStats(world);
  const isCrit = Math.random() < crit.chance;
  const finalDmg = Math.max(1, Math.round(baseDamage * (isCrit ? crit.mult : 1)));
  e.hp -= finalDmg;
  e.hitFlash = 0.1;

  if (sourceId) {
    world.weaponDamage.set(sourceId, (world.weaponDamage.get(sourceId) ?? 0) + finalDmg);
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
  if (isCrit && (e.kind === 'boss' || e.kind === 'miniboss')) {
    triggerShake(world, 0.08, 4);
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
): void {
  for (const e of world.enemies) {
    if (!isOnScreen(world, e.x, e.y, 24)) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    if (Math.hypot(dx, dy) <= radius + e.radius) {
      damageEnemy(world, ctx, e, damage, dx, dy, knockback, sourceId);
    }
  }
  hitBraziersInRadius(world, x, y, radius);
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
