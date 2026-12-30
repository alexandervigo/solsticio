import type { WorldState } from '../core/worldState';
import {
  damageArea,
  damageEnemy,
  damagePlayer,
  hitBraziersInRadius,
  isOnScreen,
  spawnDirectionalSparks,
  spawnParticles,
  triggerShake,
  type CombatContext,
} from './combatSystem';

export function updateProjectiles(world: WorldState, dt: number, combat: CombatContext): void {
  const p = world.player;
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const proj = world.projectiles[i];
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;

    if (proj.life <= 0) {
      world.projectiles.splice(i, 1);
      continue;
    }

    if (proj.fromEnemy) {
      const pdx = proj.x - p.x;
      const pdy = proj.y - p.y;
      const hitR = proj.radius + 13;
      if (pdx * pdx + pdy * pdy < hitR * hitR) {
        damagePlayer(world, combat, proj.damage);
        world.projectiles.splice(i, 1);
        if (world.paused) return;
      }
      continue;
    }

    // Los proyectiles del jugador no dañan enemigos fuera de la pantalla visible
    if (!isOnScreen(world, proj.x, proj.y, 24)) {
      world.projectiles.splice(i, 1);
      continue;
    }

    let removed = false;
    for (let j = 0; j < world.enemies.length; j++) {
      const e = world.enemies[j];
      if (proj.hitIds.has(e.id)) continue;
      const edx = proj.x - e.x;
      const edy = proj.y - e.y;
      const hitR = proj.radius + e.radius;
      if (edx * edx + edy * edy <= hitR * hitR) {
        proj.hitIds.add(e.id);
        damageEnemy(world, combat, e, proj.damage, proj.vx, proj.vy, 90, proj.sourceId);
        proj.pierce -= 1;
        if (proj.pierce <= 0) {
          world.projectiles.splice(i, 1);
          removed = true;
          break;
        }
      }
    }
    if (!removed) {
      hitBraziersInRadius(world, proj.x, proj.y, proj.radius);
    }
  }
}

export function updateThrownFlasks(world: WorldState, dt: number, combat: CombatContext): void {
  for (let i = world.thrownFlasks.length - 1; i >= 0; i--) {
    const fl = world.thrownFlasks[i];
    fl.progress += dt / fl.duration;
    const t = Math.min(1, fl.progress);
    fl.x = fl.startX + (fl.targetX - fl.startX) * t;
    fl.y = fl.startY + (fl.targetY - fl.startY) * t;
    fl.height = 0.8 * (1 - t) + 4 * t * (1 - t) * 2.6;

    if (fl.progress >= 1) {
      combat.sound.playKaelAlchemicalBurst(fl.radius > 75);
      damageArea(world, combat, fl.targetX, fl.targetY, fl.radius * 0.85, fl.damage * 1.4, 95, 'flask');
      world.shockwaves.push({
        x: fl.targetX,
        y: fl.targetY,
        radius: 10,
        maxRadius: fl.radius,
        life: 0.28,
        maxLife: 0.28,
        color: '#E63C3E',
      });
      if (world.fireZones.length >= 32) {
        world.fireZones.shift();
      }
      world.fireZones.push({
        x: fl.targetX,
        y: fl.targetY,
        radius: fl.radius,
        damagePerTick: fl.damage,
        life: fl.zoneLife,
        maxLife: fl.zoneLife,
        tickTimer: 0.15,
        color: '#FF4518',
        sourceId: 'flask',
      });
      spawnParticles(world, fl.targetX, fl.targetY, '#E63C3E', 8);
      spawnDirectionalSparks(world, fl.targetX, fl.targetY, fl.targetX - fl.startX, fl.targetY - fl.startY, '#FFD066', 5);
      triggerShake(world, 0.08, 2.6);
      world.thrownFlasks.splice(i, 1);
    }
  }
}

export function updateVortices(world: WorldState, dt: number, combat: CombatContext): void {
  for (let i = world.vortices.length - 1; i >= 0; i--) {
    const v = world.vortices[i];
    v.life -= dt;
    v.tickTimer -= dt;

    for (const e of world.enemies) {
      const dx = v.x - e.x;
      const dy = v.y - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 10 && dist <= v.radius + e.radius) {
        const resist = e.kind === 'boss' ? 0.12 : e.kind === 'miniboss' ? 0.35 : 1;
        const pull = v.pullStrength * resist * dt;
        e.x += (dx / dist) * pull;
        e.y += (dy / dist) * pull;
      }
    }

    if (v.tickTimer <= 0) {
      v.tickTimer = 0.32;
      damageArea(world, combat, v.x, v.y, v.radius * 0.72, v.damagePerTick, 0, 'gravity_well');
    }

    if (v.life <= 0) {
      world.shockwaves.push({
        x: v.x,
        y: v.y,
        radius: 12,
        maxRadius: v.radius * 0.85,
        life: 0.28,
        maxLife: 0.28,
        color: v.evolved ? '#F6D38B' : '#56F0D2',
      });
      damageArea(world, combat, v.x, v.y, v.radius * 0.85, v.damagePerTick * 2.2, 60, 'gravity_well');
      spawnParticles(world, v.x, v.y, '#56F0D2', 12);
      world.vortices.splice(i, 1);
    }
  }
}

export function updateFireZones(world: WorldState, dt: number, combat: CombatContext): void {
  for (let i = world.fireZones.length - 1; i >= 0; i--) {
    const f = world.fireZones[i];
    f.life -= dt;
    f.tickTimer -= dt;
    if (f.tickTimer <= 0) {
      f.tickTimer = 0.35;
      damageArea(world, combat, f.x, f.y, f.radius, f.damagePerTick, 20, f.sourceId ?? 'flask');
    }
    if (f.life <= 0) {
      world.fireZones.splice(i, 1);
    }
  }
}

export function updateEffects(world: WorldState, dt: number): void {
  const px = world.player.x;
  const py = world.player.y;

  if (world.shockwaves.length > 36) {
    world.shockwaves.splice(0, world.shockwaves.length - 36);
  }
  if (world.fireZones.length > 36) {
    world.fireZones.splice(0, world.fireZones.length - 36);
  }
  if (world.particles.length > 96) {
    world.particles.splice(0, world.particles.length - 96);
  }
  if (world.floatingTexts.length > 48) {
    world.floatingTexts.splice(0, world.floatingTexts.length - 48);
  }
  if (world.groundScars.length > 40) {
    world.groundScars.splice(0, world.groundScars.length - 40);
  }
  if (world.crowFeathers.length > 48) {
    world.crowFeathers.splice(0, world.crowFeathers.length - 48);
  }

  for (let i = world.slashes.length - 1; i >= 0; i--) {
    const s = world.slashes[i];
    s.life -= dt;
    if (s.followPlayer !== false) {
      s.x = px;
      s.y = py;
    }
    if (s.life <= 0) world.slashes.splice(i, 1);
  }
  for (let i = world.shockwaves.length - 1; i >= 0; i--) {
    const s = world.shockwaves[i];
    s.life -= dt;
    const p = 1 - s.life / s.maxLife;
    s.radius = s.maxRadius * p;
    if (s.life <= 0) world.shockwaves.splice(i, 1);
  }
  for (let i = world.bolts.length - 1; i >= 0; i--) {
    world.bolts[i].life -= dt;
    if (world.bolts[i].life <= 0) world.bolts.splice(i, 1);
  }
  for (let i = world.beams.length - 1; i >= 0; i--) {
    world.beams[i].life -= dt;
    if (world.beams[i].life <= 0) world.beams.splice(i, 1);
  }
  for (let i = world.alchemySeals.length - 1; i >= 0; i--) {
    world.alchemySeals[i].life -= dt;
    if (world.alchemySeals[i].life <= 0) world.alchemySeals.splice(i, 1);
  }
  for (let i = world.dashStreaks.length - 1; i >= 0; i--) {
    world.dashStreaks[i].life -= dt;
    if (world.dashStreaks[i].life <= 0) world.dashStreaks.splice(i, 1);
  }
  for (let i = world.groundScars.length - 1; i >= 0; i--) {
    world.groundScars[i].life -= dt;
    if (world.groundScars[i].life <= 0) world.groundScars.splice(i, 1);
  }
  for (let i = world.crowFeathers.length - 1; i >= 0; i--) {
    const f = world.crowFeathers[i];
    f.life -= dt;
    f.x += f.vx * dt + Math.sin(world.elapsed * 5 + i) * 14 * dt;
    f.y += f.vy * dt;
    f.vx *= Math.pow(0.25, dt);
    f.vy *= Math.pow(0.25, dt);
    f.height = Math.max(0.06, f.height - 0.65 * dt);
    f.rot += f.spin * dt;
    if (f.life <= 0) world.crowFeathers.splice(i, 1);
  }
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
    const ft = world.floatingTexts[i];
    ft.y -= 34 * dt;
    ft.life -= dt;
    if (ft.life <= 0) world.floatingTexts.splice(i, 1);
  }
  for (const b of world.braziers) {
    if (b.hitFlash > 0) b.hitFlash -= dt;
  }
}
