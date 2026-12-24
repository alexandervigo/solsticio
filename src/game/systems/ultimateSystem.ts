import { ULTIMATE_NAMES } from '../catalog';
import { getUltimateTimings, type WorldState } from '../core/worldState';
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
  onUltimateImpact?: (charId: CharacterId) => void;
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
  const timings = getUltimateTimings(p.characterId);
  p.ultTimer = timings.duration;
  p.ultDetonated = false;
  p.invulnTimer = Math.max(p.invulnTimer, timings.duration + 0.6);
  combat.sound.playUltimateCharge(p.characterId);
  const meta = ULTIMATE_NAMES[p.characterId];
  hooks.onUltimate?.(p.characterId, meta.callout, meta.subtitle);
  return true;
}

export function stepUltimateTimeScale(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  onImpact?: (charId: CharacterId) => void
): number {
  updateHeavenlyScythes(world, dt, combat);

  const p = world.player;
  if (p.ultTimer <= 0) return dt;

  const prevTimer = p.ultTimer;
  const timings = getUltimateTimings(p.characterId);
  p.ultTimer = Math.max(0, p.ultTimer - dt);
  const ultElapsed = timings.duration - p.ultTimer;
  if (ultElapsed < timings.detonateAt) {
    return dt * 0.08;
  }
  if (!p.ultDetonated && prevTimer > 0) {
    p.ultDetonated = true;
    onImpact?.(p.characterId);
    detonateUltimate(world, combat);
  }
  // Impact frame hit-stop (130ms de congelamiento dramático justo al detonar)
  if (ultElapsed < timings.detonateAt + 0.13) {
    return dt * 0.01;
  }
  return dt;
}

function updateHeavenlyScythes(world: WorldState, dt: number, combat: CombatContext): void {
  if (world.heavenlyScythes.length === 0) return;
  const dmgMult = getDamageMult(world);
  for (let i = world.heavenlyScythes.length - 1; i >= 0; i--) {
    const hs = world.heavenlyScythes[i];
    if (hs.delay > 0) {
      hs.delay -= dt;
      continue;
    }
    hs.elapsed += dt;
    // En el 36% de su animación la guadaña celeste toca el suelo y ejecuta su swipe sagrado
    if (!hs.struck && hs.elapsed >= hs.duration * 0.36) {
      hs.struck = true;
      const swipeRadius = 210;
      combat.sound.playSlash();
      triggerShake(world, 0.11, 4.2);
      world.slashes.push({
        x: hs.x,
        y: hs.y,
        angle: hs.angle,
        radius: swipeRadius,
        arc: Math.PI * 0.96,
        life: 0.42,
        maxLife: 0.42,
        evolved: true,
      });
      world.shockwaves.push({
        x: hs.x,
        y: hs.y,
        radius: 14,
        maxRadius: swipeRadius * 0.9,
        life: 0.48,
        maxLife: 0.48,
        color: '#FDE68A',
      });
      damageArea(world, combat, hs.x, hs.y, swipeRadius, 195 * dmgMult, 360, 'ult_vaelen');
      spawnParticles(world, hs.x, hs.y, '#FEF08A', 12);
      spawnParticles(world, hs.x, hs.y, '#F59E0B', 8);
    }
    if (hs.elapsed >= hs.duration) {
      world.heavenlyScythes.splice(i, 1);
    }
  }
}

function detonateUltimate(world: WorldState, combat: CombatContext): void {
  const p = world.player;
  const dmgMult = getDamageMult(world);
  const ultSource = `ult_${p.characterId}`;
  combat.sound.playUltimateRelease(p.characterId);
  triggerShake(world, 0.52, 11);

  if (p.characterId === 'vaelen') {
    // Juicio Solar: onda inicial consagrada + lluvia de 8 guadañas doradas desde el cielo haciendo swipes
    const initialRadius = 360;
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 24,
      maxRadius: initialRadius,
      life: 0.95,
      maxLife: 0.95,
      color: '#FDE68A',
    });
    damageArea(world, combat, p.x, p.y, initialRadius, 220 * dmgMult, 420, ultSource);
    spawnParticles(world, p.x, p.y, '#FEF08A', 28);

    // Seleccionar objetivos enemigos cercanos para que las guadañas del cielo los cacen con swipes
    const nearby = world.enemies
      .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
      .filter((item) => item.d < 620)
      .sort((a, b) => a.d - b.d);

    const strikeCount = 8;
    for (let i = 0; i < strikeCount; i++) {
      let tx: number;
      let ty: number;
      if (i < nearby.length) {
        tx = nearby[i].e.x;
        ty = nearby[i].e.y;
      } else {
        const ringAngle = (i / strikeCount) * Math.PI * 2 + 0.35;
        const dist = 150 + (i % 3) * 105;
        tx = p.x + Math.cos(ringAngle) * dist;
        ty = p.y + Math.sin(ringAngle) * dist;
      }
      const swipeAngle = Math.atan2(ty - p.y, tx - p.x) + (i % 2 === 0 ? 0.5 : -0.5);
      world.heavenlyScythes.push({
        x: tx,
        y: ty,
        angle: swipeAngle,
        delay: 0.06 + i * 0.21,
        elapsed: 0,
        duration: 0.88,
        struck: false,
      });
    }
  } else if (p.characterId === 'lyra') {
    const radius = 740;
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 18,
      maxRadius: radius,
      life: 1.85,
      maxLife: 1.85,
      color: '#34D399',
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 10,
      maxRadius: radius * 0.84,
      life: 1.45,
      maxLife: 1.45,
      color: '#86EFAC',
    });
    damageArea(world, combat, p.x, p.y, radius, 520 * dmgMult, 640, ultSource);
    spawnParticles(world, p.x, p.y, '#34D399', 36);
    spawnParticles(world, p.x, p.y, '#A7F3D0', 24);
  } else {
    const radius = 640;
    combat.sound.playFlask();
    world.alchemySeals.push({
      x: p.x,
      y: p.y,
      radius,
      life: 3.1,
      maxLife: 3.1,
      evolved: true,
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 20,
      maxRadius: radius,
      life: 1.45,
      maxLife: 1.45,
      color: '#E63C3E',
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
