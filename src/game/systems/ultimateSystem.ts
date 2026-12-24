import { ULTIMATE_NAMES } from '../catalog';
import { PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import type { CharacterId } from '../types';
import {
  damageArea,
  damageEnemy,
  damagePlayer,
  spawnParticles,
  triggerShake,
  type CombatContext,
} from './combatSystem';
import { getDamageMult } from './stats';

export interface UltimateHooks {
  onUltimate?: (charId: CharacterId, callout: string, subtitle: string) => void;
  onToast: (message: string) => void;
  onTriggerChest: () => void;
}

export function triggerPlayerUltimate(
  world: WorldState,
  combat: CombatContext,
  hooks: UltimateHooks
): boolean {
  const p = world.player;
  if (!world.running || world.paused || p.ultTimer > 0 || p.ultCharge < 100) return false;
  p.ultCharge = 0;
  p.ultTimer = PLAYER_TIMINGS.ultDuration;
  p.ultDetonated = false;
  p.invulnTimer = Math.max(p.invulnTimer, PLAYER_TIMINGS.ultDuration + 0.6);
  combat.sound.playBossHorn();
  const meta = ULTIMATE_NAMES[p.characterId];
  hooks.onUltimate?.(p.characterId, meta.callout, meta.subtitle);
  return true;
}

export function stepUltimateTimeScale(
  world: WorldState,
  dt: number,
  combat: CombatContext
): number {
  const p = world.player;
  if (p.ultTimer <= 0) return dt;

  const prevTimer = p.ultTimer;
  p.ultTimer = Math.max(0, p.ultTimer - dt);
  const ultElapsed = PLAYER_TIMINGS.ultDuration - p.ultTimer;
  if (ultElapsed < 1.15) {
    return dt * 0.08;
  }
  if (!p.ultDetonated && prevTimer > 0) {
    p.ultDetonated = true;
    detonateUltimate(world, combat);
  }
  return dt;
}

function detonateUltimate(world: WorldState, combat: CombatContext): void {
  const p = world.player;
  const dmgMult = getDamageMult(world);
  const ultSource = `ult_${p.characterId}`;
  triggerShake(world, 0.45, 11);

  if (p.characterId === 'vaelen') {
    const radius = 580;
    p.spinAnimTimer = 0.85;
    combat.sound.playSlash(true);
    combat.sound.playNova();
    world.slashes.push({
      x: p.x,
      y: p.y,
      angle: 0,
      radius,
      arc: Math.PI * 2,
      life: 0.95,
      maxLife: 0.95,
      evolved: true,
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 24,
      maxRadius: radius,
      life: 0.65,
      maxLife: 0.65,
      color: '#F6D38B',
    });
    damageArea(world, combat, p.x, p.y, radius, 420 * dmgMult, 520, ultSource);
    spawnParticles(world, p.x, p.y, '#F6D38B', 32);
  } else if (p.characterId === 'lyra') {
    const radius = 720;
    combat.sound.playLightning();
    combat.sound.playNova();
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 18,
      maxRadius: radius,
      life: 0.85,
      maxLife: 0.85,
      color: '#A855F7',
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 10,
      maxRadius: radius * 0.82,
      life: 0.68,
      maxLife: 0.68,
      color: '#56F0D2',
    });
    damageArea(world, combat, p.x, p.y, radius, 520 * dmgMult, 640, ultSource);
    spawnParticles(world, p.x, p.y, '#C084FC', 36);
    spawnParticles(world, p.x, p.y, '#56F0D2', 24);
  } else {
    const radius = 640;
    combat.sound.playFlask();
    combat.sound.playNova();
    world.alchemySeals.push({
      x: p.x,
      y: p.y,
      radius,
      life: 2.2,
      maxLife: 2.2,
      evolved: true,
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 20,
      maxRadius: radius,
      life: 0.65,
      maxLife: 0.65,
      color: '#FF5A36',
    });
    const elements = ['#FF4D2E', '#38BDF8', '#A855F7', '#34D399', '#FBBF24'];
    const dmg = 450 * dmgMult;
    for (const e of world.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (Math.hypot(dx, dy) <= radius + e.radius) {
        const elemColor = elements[e.id % elements.length];
        damageEnemy(world, combat, e, dmg, dx, dy, 460, ultSource);
        spawnParticles(world, e.x, e.y, elemColor, 8);
        if (world.shockwaves.length < 28) {
          world.shockwaves.push({
            x: e.x,
            y: e.y,
            radius: 8,
            maxRadius: 72,
            life: 0.34,
            maxLife: 0.34,
            color: elemColor,
          });
        }
      }
    }
  }
}

export function updateTelegraphs(world: WorldState, dt: number, combat: CombatContext): void {
  const p = world.player;
  for (let i = world.telegraphs.length - 1; i >= 0; i--) {
    const tg = world.telegraphs[i];
    tg.timer -= dt;
    if (tg.timer <= 0) {
      combat.sound.playNova();
      triggerShake(world, 0.16, 6);
      world.shockwaves.push({
        x: tg.x,
        y: tg.y,
        radius: 12,
        maxRadius: tg.radius,
        life: 0.34,
        maxLife: 0.34,
        color: '#E11D48',
      });
      spawnParticles(world, tg.x, tg.y, '#FB7185', 14);
      if (Math.hypot(p.x - tg.x, p.y - tg.y) <= tg.radius + 10) {
        damagePlayer(world, combat, tg.damage);
      }
      world.telegraphs.splice(i, 1);
      if (world.paused) return;
    }
  }
}

export function updateAltars(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  hooks: UltimateHooks
): void {
  const p = world.player;
  for (let i = world.altars.length - 1; i >= 0; i--) {
    const a = world.altars[i];
    const dist = Math.hypot(p.x - a.x, p.y - a.y);
    if (dist <= a.radius) {
      a.progress = Math.min(1, a.progress + dt / a.duration);
      if (Math.random() < dt * 8) {
        spawnParticles(
          world,
          a.x + (Math.random() - 0.5) * a.radius,
          a.y + (Math.random() - 0.5) * a.radius,
          '#F6D38B',
          1
        );
      }
      if (a.progress >= 1) {
        world.altars.splice(i, 1);
        p.hp = Math.min(p.maxHp, p.hp + 40);
        combat.sound.playPickupSpecial();
        world.shockwaves.push({
          x: a.x,
          y: a.y,
          radius: 14,
          maxRadius: 220,
          life: 0.45,
          maxLife: 0.45,
          color: '#F6D38B',
        });
        hooks.onToast('✦ BENDICIÓN DEL ALTAR CONCEDIDA ✦');
        hooks.onTriggerChest();
        return;
      }
    } else if (a.progress > 0) {
      a.progress = Math.max(0, a.progress - dt * 0.22);
    }
  }
}
