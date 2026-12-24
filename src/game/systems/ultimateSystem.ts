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
    // Lyra: implosión de partículas esmeralda succionadas hacia su núcleo antes del estallido
    if (p.characterId === 'lyra' && Math.random() < dt * 26) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 140;
      const spd = 240 + Math.random() * 160;
      world.particles.push({
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        vx: -Math.cos(ang) * spd,
        vy: -Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 2.4,
        color: Math.random() < 0.5 ? '#34D399' : '#A7F3D0',
        life: 0.45,
        maxLife: 0.45,
      });
    }
    return dt * 0.08;
  }
  if (!p.ultDetonated && prevTimer > 0) {
    p.ultDetonated = true;
    onImpact?.(p.characterId);
    detonateUltimate(world, combat);
  }
  // Impact frame hit-stop (130ms congelado) + Speed Ramp (0.22x -> 1.0x en 230ms)
  const postElapsed = ultElapsed - timings.detonateAt;
  if (postElapsed < 0.13) {
    return dt * 0.01;
  }
  if (postElapsed < 0.36) {
    const ramp = (postElapsed - 0.13) / 0.23;
    return dt * (0.22 + 0.78 * ramp * ramp);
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
    // En el 34% de su animación el filo de la guadaña impacta hacia abajo sobre los enemigos
    if (!hs.struck && hs.elapsed >= hs.duration * 0.34) {
      hs.struck = true;
      const cleaveRadius = 275;
      combat.sound.playSlash(true);
      triggerShake(world, 0.12, 4.8);
      world.slashes.push({
        x: hs.x,
        y: hs.y,
        angle: hs.angle,
        radius: cleaveRadius,
        arc: Math.PI * 0.85,
        life: 0.45,
        maxLife: 0.45,
        evolved: true,
      });
      world.shockwaves.push({
        x: hs.x,
        y: hs.y,
        radius: 16,
        maxRadius: cleaveRadius * 0.92,
        life: 0.52,
        maxLife: 0.52,
        color: '#FDE68A',
      });
      damageArea(world, combat, hs.x, hs.y, cleaveRadius, 215 * dmgMult, 390, 'ult_vaelen');
      spawnParticles(world, hs.x, hs.y, '#FEF08A', 14);
      spawnParticles(world, hs.x, hs.y, '#F59E0B', 10);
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
    // Juicio Solar: onda inicial amplia + lluvia de 12 guadañas doradas cayendo con el filo hacia abajo
    const initialRadius = 480;
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 26,
      maxRadius: initialRadius,
      life: 1.05,
      maxLife: 1.05,
      color: '#FDE68A',
    });
    damageArea(world, combat, p.x, p.y, initialRadius, 240 * dmgMult, 440, ultSource);
    spawnParticles(world, p.x, p.y, '#FEF08A', 32);

    // Seleccionar hasta 12 enemigos reales en un radio amplio (780px) para maximizar cobertura
    const nearby = world.enemies
      .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
      .filter((item) => item.d < 780)
      .sort((a, b) => a.d - b.d);

    const strikeCount = 12;
    for (let i = 0; i < strikeCount; i++) {
      let tx: number;
      let ty: number;
      if (i < nearby.length) {
        tx = nearby[i].e.x;
        ty = nearby[i].e.y;
      } else {
        const ringAngle = (i / strikeCount) * Math.PI * 2 + 0.28;
        const dist = 160 + (i % 3) * 145;
        tx = p.x + Math.cos(ringAngle) * dist;
        ty = p.y + Math.sin(ringAngle) * dist;
      }
      const cleaveAngle = Math.atan2(ty - p.y, tx - p.x);
      world.heavenlyScythes.push({
        x: tx,
        y: ty,
        angle: cleaveAngle,
        delay: 0.04 + i * 0.145,
        elapsed: 0,
        duration: 0.86,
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
    // Ondas concéntricas alquímicas en cadena + columnas elementales en los 6 vértices del sello
    for (let v = 0; v < 6; v++) {
      const a = (v / 6) * Math.PI * 2;
      const vx = p.x + Math.cos(a) * (radius * 0.52);
      const vy = p.y + Math.sin(a) * (radius * 0.52);
      world.shockwaves.push({
        x: vx,
        y: vy,
        radius: 10,
        maxRadius: 150,
        life: 0.72 + v * 0.08,
        maxLife: 0.72 + v * 0.08,
        color: v % 2 === 0 ? '#FF5A36' : '#FBBF24',
      });
      spawnParticles(world, vx, vy, v % 2 === 0 ? '#FF4D2E' : '#FDE68A', 10);
    }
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
