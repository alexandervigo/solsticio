import type { RitualPillarColor } from '../core/entities';
import type { WorldState } from '../core/worldState';
import { spawnParticles, triggerShake, type CombatContext } from './combatSystem';
import { spawnEnemy } from './waveDirector';

export interface BossRitualHooks {
  onToast: (message: string) => void;
  onBossIntroStart?: (bossName: string, bossTitle: string) => void;
  onBossIntroEnd?: () => void;
}

const PILLAR_SPECS: Array<{
  id: RitualPillarColor;
  label: string;
  color: string;
  angle: number;
}> = [
  { id: 'green', label: 'Pilar Esmeralda', color: '#34D399', angle: -Math.PI * 0.5 },
  { id: 'purple', label: 'Pilar Amatista', color: '#A855F7', angle: Math.PI * 0.17 },
  { id: 'red', label: 'Pilar Carmesí', color: '#E11D48', angle: Math.PI * 0.83 },
];

/** Invoca los 3 pilares rituales (verde, morado, rojo) en triángulo sagrado alrededor de (cx, cy). */
export function spawnRitualPillars(
  world: WorldState,
  cx: number,
  cy: number,
  combat: CombatContext,
  hooks: BossRitualHooks
): void {
  if (world.director.bossSpawned || world.bossArena?.active) return;

  world.director.ritualSpawned = true;
  world.ritualPillars.length = 0;
  world.bossPortal = null;

  const triRadius = 250;
  for (const spec of PILLAR_SPECS) {
    const px = cx + Math.cos(spec.angle) * triRadius;
    const py = cy + Math.sin(spec.angle) * triRadius;
    world.ritualPillars.push({
      id: spec.id,
      label: spec.label,
      color: spec.color,
      x: px,
      y: py,
      radius: 82,
      progress: 0,
      duration: 2.0,
      ignited: false,
    });
    world.shockwaves.push({
      x: px,
      y: py,
      radius: 14,
      maxRadius: 150,
      life: 0.55,
      maxLife: 0.55,
      color: spec.color,
    });
    spawnParticles(world, px, py, spec.color, 14);
  }

  combat.sound.playBossHorn();
  triggerShake(world, 0.28, 6);
  hooks.onToast('✦ ENCIENDE LOS 3 PILARES (VERDE · MORADO · ROJO) PARA ABRIR EL PORTAL ✦');
}

/** Invoca el Portal Místico Prendido Fuego ya abierto (con los 3 pilares encendidos) para pruebas rápidas. */
export function spawnOpenBossPortal(
  world: WorldState,
  cx: number,
  cy: number,
  combat: CombatContext,
  hooks: BossRitualHooks
): void {
  world.director.ritualSpawned = true;
  world.director.bossSpawned = false;
  world.bossArena = null;
  world.bossIntro = null;
  world.ritualPillars.length = 0;

  const triRadius = 220;
  for (const spec of PILLAR_SPECS) {
    world.ritualPillars.push({
      id: spec.id,
      label: spec.label,
      color: spec.color,
      x: cx + Math.cos(spec.angle) * triRadius,
      y: cy + Math.sin(spec.angle) * triRadius,
      radius: 82,
      progress: 1,
      duration: 2.0,
      ignited: true,
    });
  }

  world.bossPortal = {
    x: cx,
    y: cy,
    radius: 78,
    openProgress: 0.2,
    entered: false,
  };

  combat.sound.playBossHorn();
  triggerShake(world, 0.4, 8);
  world.shockwaves.push({
    x: cx,
    y: cy,
    radius: 18,
    maxRadius: 300,
    life: 0.85,
    maxLife: 0.85,
    color: '#FF6B1A',
  });
  spawnParticles(world, cx, cy, '#FF6B1A', 26);
  hooks.onToast('✦ PORTAL EN LLAMAS ABIERTO — CRUZA PARA ENFRENTAR AL JEFE ✦');
}

/** Transiciona a la Zona del Jefe Final, inicia boss1.mp3 y lanza la intro cinemática multi-ángulo. */
export function enterBossZone(
  world: WorldState,
  combat: CombatContext,
  hooks: BossRitualHooks
): void {
  const p = world.player;
  const centerX = world.bossPortal ? world.bossPortal.x : p.x;
  const centerY = world.bossPortal ? world.bossPortal.y : p.y - 120;

  // Limpiar arena previa para un duelo puro contra el Jefe Final
  world.enemies.length = 0;
  world.projectiles.length = 0;
  world.telegraphs.length = 0;
  world.fireZones.length = 0;
  world.ritualPillars.length = 0;
  world.bossPortal = null;
  world.director.bossSpawned = true;

  world.bossArena = {
    active: true,
    centerX,
    centerY,
    radius: 560,
  };

  // Posicionar al héroe al sur mirando al norte hacia el Arconte
  p.x = centerX;
  p.y = centerY + 205;
  p.vx = 0;
  p.vy = 0;
  p.facingX = 0;
  p.facingY = -1;
  p.invulnTimer = Math.max(p.invulnTimer, 5.4);

  const bossX = centerX;
  const bossY = centerY - 105;
  const minutes = world.elapsed / 60;
  const boss = spawnEnemy(world, 'boss', minutes, { x: bossX, y: bossY });
  boss.bossPhase = 1;
  boss.bossPattern = 'idle';
  boss.bossPatternTimer = 1.4;
  boss.bossPatternStep = 0;
  boss.bossDashing = false;

  // Activar música nueva boss1.mp3 + cuerno + ondas de entrada
  combat.sound.playBossHorn();
  combat.sound.setBossMusic(true);
  triggerShake(world, 0.45, 9);

  world.shockwaves.push({
    x: bossX,
    y: bossY,
    radius: 20,
    maxRadius: 340,
    life: 0.9,
    maxLife: 0.9,
    color: '#F6D38B',
  });
  spawnParticles(world, bossX, bossY, '#F6D38B', 28);
  spawnParticles(world, bossX, bossY, '#F5F2EB', 22);

  // Cinemática multi-ángulo de 4.8 segundos
  world.bossIntro = {
    active: true,
    elapsed: 0,
    duration: 4.8,
    bossX,
    bossY,
    playerX: p.x,
    playerY: p.y,
  };

  hooks.onBossIntroStart?.('ARCONTE DEL SOLSTICIO', 'Soberano del Último Eclipse');
}

/** Avanza la cinemática de introducción del Jefe Final; devuelve true mientras está activa. */
export function stepBossIntro(world: WorldState, dt: number, hooks: BossRitualHooks): boolean {
  const intro = world.bossIntro;
  if (!intro || !intro.active) return false;

  intro.elapsed += dt;
  world.player.invulnTimer = Math.max(world.player.invulnTimer, 0.6);

  // Partículas épicas alrededor del jefe durante su presentación
  if (Math.random() < dt * 18) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 35 + Math.random() * 90;
    world.particles.push({
      x: intro.bossX + Math.cos(ang) * rad,
      y: intro.bossY + Math.sin(ang) * rad,
      vx: Math.cos(ang) * 28,
      vy: Math.sin(ang) * 28,
      size: 2.6 + Math.random() * 2.4,
      color: Math.random() < 0.55 ? '#F6D38B' : '#F5F2EB',
      life: 0.55,
      maxLife: 0.55,
    });
  }

  if (intro.elapsed >= intro.duration) {
    intro.active = false;
    hooks.onBossIntroEnd?.();
    hooks.onToast('✦ ¡EL COMBATE COMIENZA! ✦');
    return false;
  }
  return true;
}

/** Actualiza el encendido de los 3 pilares rituales, la apertura del portal en llamas y la entrada al jefe. */
export function updateBossRitual(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  hooks: BossRitualHooks
): void {
  const p = world.player;

  // 1) Mantener al héroe dentro del anillo sagrado durante la pelea contra el Jefe
  if (world.bossArena?.active) {
    const dx = p.x - world.bossArena.centerX;
    const dy = p.y - world.bossArena.centerY;
    const d = Math.hypot(dx, dy);
    const maxR = world.bossArena.radius - 22;
    if (d > maxR && d > 0.01) {
      p.x = world.bossArena.centerX + (dx / d) * maxR;
      p.y = world.bossArena.centerY + (dy / d) * maxR;
    }
    return;
  }

  // 2) Carga y encendido de los 3 pilares rituales
  if (world.ritualPillars.length > 0 && !world.bossPortal) {
    let ignitedCount = 0;
    for (const pillar of world.ritualPillars) {
      if (pillar.ignited) {
        ignitedCount++;
        if (Math.random() < dt * 4) {
          spawnParticles(world, pillar.x, pillar.y, pillar.color, 1);
        }
        continue;
      }

      const dist = Math.hypot(p.x - pillar.x, p.y - pillar.y);
      if (dist <= pillar.radius) {
        pillar.progress = Math.min(1, pillar.progress + dt / pillar.duration);
        if (Math.random() < dt * 10) {
          spawnParticles(
            world,
            pillar.x + (Math.random() - 0.5) * pillar.radius * 0.9,
            pillar.y + (Math.random() - 0.5) * pillar.radius * 0.9,
            pillar.color,
            1
          );
        }
        if (pillar.progress >= 1) {
          pillar.ignited = true;
          ignitedCount++;
          combat.sound.playPickupSpecial();
          triggerShake(world, 0.22, 5.5);
          world.shockwaves.push({
            x: pillar.x,
            y: pillar.y,
            radius: 14,
            maxRadius: 210,
            life: 0.55,
            maxLife: 0.55,
            color: pillar.color,
          });
          spawnParticles(world, pillar.x, pillar.y, pillar.color, 20);
          if (ignitedCount < world.ritualPillars.length) {
            hooks.onToast(`✦ ${pillar.label.toUpperCase()} ENCENDIDO (${ignitedCount}/3) ✦`);
          }
        }
      } else if (pillar.progress > 0) {
        pillar.progress = Math.max(0, pillar.progress - dt * 0.25);
      }
    }

    // Si los 3 pilares están encendidos -> abrir el Portal Místico Prendido Fuego en el centro
    if (ignitedCount === world.ritualPillars.length) {
      let cx = 0;
      let cy = 0;
      for (const rp of world.ritualPillars) {
        cx += rp.x;
        cy += rp.y;
      }
      cx /= world.ritualPillars.length;
      cy /= world.ritualPillars.length;

      world.bossPortal = {
        x: cx,
        y: cy,
        radius: 78,
        openProgress: 0,
        entered: false,
      };
      combat.sound.playBossHorn();
      triggerShake(world, 0.45, 8.5);
      world.shockwaves.push({
        x: cx,
        y: cy,
        radius: 18,
        maxRadius: 320,
        life: 0.85,
        maxLife: 0.85,
        color: '#FF6B1A',
      });
      spawnParticles(world, cx, cy, '#FF6B1A', 28);
      spawnParticles(world, cx, cy, '#A855F7', 16);
      hooks.onToast('✦ EL PORTAL EN LLAMAS SE HA ABIERTO — CRUZA PARA ENFRENTAR AL JEFE ✦');
    }
  }

  // 3) Animación del Portal Místico Prendido Fuego + detección de entrada
  if (world.bossPortal && !world.bossPortal.entered) {
    const portal = world.bossPortal;
    portal.openProgress = Math.min(1, portal.openProgress + dt * 0.85);

    // Chispas de fuego místico brotando del portal
    if (Math.random() < dt * 16) {
      const ang = Math.random() * Math.PI * 2;
      const r = 24 + Math.random() * portal.radius * 0.85;
      world.particles.push({
        x: portal.x + Math.cos(ang) * r,
        y: portal.y + Math.sin(ang) * r,
        vx: (Math.random() - 0.5) * 40,
        vy: -30 - Math.random() * 55,
        size: 2.5 + Math.random() * 2.8,
        color: Math.random() < 0.65 ? '#FF6B1A' : '#FDE68A',
        life: 0.65,
        maxLife: 0.65,
      });
    }

    const distToPortal = Math.hypot(p.x - portal.x, p.y - portal.y);
    if (portal.openProgress >= 0.72 && distToPortal <= portal.radius * 0.88) {
      portal.entered = true;
      enterBossZone(world, combat, hooks);
    }
  }
}
