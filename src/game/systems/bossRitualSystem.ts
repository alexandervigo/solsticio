import type { RitualPillarColor } from '../core/entities';
import type { WorldState } from '../core/worldState';
import { BOSS_INTRO_TEXTS_EN, isEn, t } from '../i18n';
import { spawnParticles, triggerShake, type CombatContext } from './combatSystem';
import { spawnEnemy } from './waveDirector';

export interface BossDialogueCue {
  start: number;
  end: number;
  text: string;
}

export const BOSS_INTRO_DURATION = 27.6;

export const BOSS_INTRO_CUES: BossDialogueCue[] = [
  {
    start: 0.05,
    end: 2.95,
    text: '«Has llegado hasta aquí, pecador.»',
  },
  {
    start: 3.3,
    end: 12.15,
    text: '«Crees que el Eclipse es una plaga que debes extinguir... pero cada ceniza en esta catedral sostiene un pacto anterior a tu sangre.»',
  },
  {
    start: 12.4,
    end: 20.0,
    text: '«Si quiebras el Solsticio, no traerás el alba: despertarás aquello que la sombra mantenía dormido.»',
  },
  {
    start: 20.3,
    end: 26.6,
    text: '«Aún puedes dar media vuelta... o cargar con el peso de interferir en un orden que te supera.»',
  },
];

export interface BossRitualHooks {
  onToast: (message: string) => void;
  onBossIntroStart?: (bossName: string, bossTitle: string) => void;
  onBossIntroDialogue?: (text: string | null) => void;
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
  hooks.onToast(t('toast_ritual'));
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

  combat.sound.playPortalOpen();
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
  hooks.onToast(t('toast_portal'));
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

  // Limpiar arena previa (incluyendo gemas de XP, pickups y altares) para un duelo puro contra el Jefe Final
  world.enemies.length = 0;
  world.projectiles.length = 0;
  world.telegraphs.length = 0;
  world.fireZones.length = 0;
  world.gems.length = 0;
  world.pickups.length = 0;
  world.altars.length = 0;
  world.particles.length = 0;
  world.floatingTexts.length = 0;
  world.shockwaves.length = 0;
  world.ritualPillars.length = 0;
  world.bossPortal = null;
  world.director.bossSpawned = true;

  world.bossArena = {
    active: true,
    centerX,
    centerY,
    radius: 560,
  };

  // Posicionar al héroe estático al sur mirando al norte hacia el trono del Arconte
  p.x = centerX;
  p.y = centerY + 195;
  p.vx = 0;
  p.vy = 0;
  p.facingX = 0;
  p.facingY = -1;
  p.attackAnimTimer = 0;
  p.spinAnimTimer = 0;
  p.dodgeTimer = 0;
  p.invulnTimer = Math.max(p.invulnTimer, 5.4);

  // El Arconte comienza sentado en el Trono de Obsidiana (norte de la arena)
  const throneBossX = centerX;
  const throneBossY = centerY - 160;
  const minutes = world.elapsed / 60;
  const boss = spawnEnemy(world, 'boss', minutes, { x: throneBossX, y: throneBossY });
  boss.bossPhase = 1;
  boss.bossPattern = 'idle';
  boss.bossPatternTimer = 1.4;
  boss.bossPatternStep = 0;
  boss.bossDashing = false;
  boss.bossAnimKind = 'intro_throne_rise';
  boss.bossAnimDuration = 1;
  boss.bossAnimTimer = 0.9999;

  // Limpiar cualquier shake previo para que la cámara empiece 100% estable
  world.shakeTime = 0;
  world.shakeMag = 0;

  // Síntesis procedural inmediata al cruzar el portal + música boss1.mp3 y monólogo del Arconte
  combat.sound.playPortalEnter();
  combat.sound.playBossIntroVoice();
  combat.sound.setBossMusic(true);

  // Cinemática en 4 actos sincronizada con el monólogo completo (omisible con Espacio/botón)
  world.bossIntro = {
    active: true,
    elapsed: 0,
    duration: BOSS_INTRO_DURATION,
    bossX: throneBossX,
    bossY: throneBossY,
    playerX: p.x,
    playerY: p.y,
  };

  hooks.onBossIntroStart?.(t('boss_name'), t('boss_title'));
  hooks.onBossIntroDialogue?.(null);
}

/** Permite omitir la cinemática del Jefe Final inmediatamente. */
export function skipBossIntro(
  world: WorldState,
  combat: CombatContext,
  hooks: BossRitualHooks
): boolean {
  const intro = world.bossIntro;
  if (!intro || !intro.active) return false;
  intro.active = false;
  intro.elapsed = intro.duration;
  const boss = world.enemies.find((e) => e.kind === 'boss');
  if (boss && world.bossArena) {
    boss.x = world.bossArena.centerX;
    boss.y = world.bossArena.centerY - 45;
    boss.bossAnimKind = 'none';
    boss.bossAnimTimer = 0;
    boss.bossAnimDuration = 0;
  }
  world.shakeTime = 0;
  combat.sound.stopBossIntroVoice();
  hooks.onBossIntroDialogue?.(null);
  hooks.onBossIntroEnd?.();
  hooks.onToast('✦ ¡EL COMBATE COMIENZA! ✦');
  return true;
}

/** Avanza la cinemática de introducción del Jefe Final; devuelve true mientras está activa. */
export function stepBossIntro(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  hooks: BossRitualHooks
): boolean {
  const intro = world.bossIntro;
  if (!intro || !intro.active) return false;

  const prevElapsed = intro.elapsed;
  intro.elapsed += dt;
  const el = intro.elapsed;

  // Decrementar camera shake durante la cinemática para que NUNCA quede temblando permanentemente
  if (world.shakeTime > 0) {
    world.shakeTime = Math.max(0, world.shakeTime - dt);
  }

  // Mantener al héroe completamente estático durante la cinemática
  world.player.vx = 0;
  world.player.vy = 0;
  world.player.invulnTimer = Math.max(world.player.invulnTimer, 0.6);

  // Coreografía en 4 actos del Arconte del Solsticio
  const boss = world.enemies.find((e) => e.kind === 'boss');
  if (boss && world.bossArena) {
    const startY = world.bossArena.centerY - 160;
    const endY = world.bossArena.centerY - 45;

    if (el < 7.2) {
      // Acto 1: Sentado en el trono y levantándose lentamente
      boss.x = world.bossArena.centerX;
      boss.y = startY;
      const p = Math.min(1, el / 7.2);
      boss.bossAnimKind = 'intro_throne_rise';
      boss.bossAnimDuration = 1;
      boss.bossAnimTimer = Math.max(0.0001, 1 - p);
    } else if (el < 12.5) {
      // Acto 2: Erguido frente al trono mirando hacia nuestro héroe (cámara por encima del hombro)
      boss.x = world.bossArena.centerX;
      boss.y = startY;
      const p = Math.min(1, (el - 7.2) / 5.3);
      boss.bossAnimKind = 'intro_shoulder_gaze';
      boss.bossAnimDuration = 1;
      boss.bossAnimTimer = Math.max(0.0001, 1 - p);
    } else if (el < 20.4) {
      // Acto 3: Avanza lentamente caminando y arrastrando el hacha por el piso (con chispas)
      const p = Math.min(1, (el - 12.5) / 7.9);
      const smooth = p * p * (3 - 2 * p);
      boss.x = world.bossArena.centerX;
      boss.y = startY + (endY - startY) * smooth;
      boss.bossAnimKind = 'intro_walk_drag';
      boss.bossAnimDuration = 1;
      boss.bossAnimTimer = Math.max(0.0001, 1 - p);

      // Lluvia intensa de chispas doradas/naranjas en el punto exacto donde el filo del hacha (+X, leve -Y) raspa la obsidiana
      if (world.particles.length < 180 && Math.random() < dt * 95) {
        const sparkX = boss.x + 148 + (Math.random() - 0.5) * 24;
        const sparkY = boss.y - 34 + (Math.random() - 0.5) * 20;
        world.particles.push({
          x: sparkX,
          y: sparkY,
          vx: 55 + Math.random() * 145,
          vy: -45 - Math.random() * 115,
          size: 3.0 + Math.random() * 3.8,
          color: Math.random() < 0.35 ? '#FFF8DC' : Math.random() < 0.72 ? '#FDE047' : '#F97316',
          life: 0.38 + Math.random() * 0.38,
          maxLife: 0.76,
        });
      }
    } else {
      // Acto 4: Se detiene, empuña el hacha y desata explosión de poder + leve camera shake
      boss.x = world.bossArena.centerX;
      boss.y = endY;
      const p = Math.min(1, (el - 20.4) / (intro.duration - 20.4));
      boss.bossAnimKind = 'intro_axe_empower';
      boss.bossAnimDuration = 1;
      boss.bossAnimTimer = Math.max(0.0001, 1 - p);

      // Momento épico al empuñar el hacha (t = 23.6s): ondas solares, chispas y leve camera shake
      if (prevElapsed < 23.6 && el >= 23.6) {
        combat.sound.playBossHorn();
        triggerShake(world, 0.55, 3.2);
        world.shockwaves.push({
          x: boss.x,
          y: boss.y,
          radius: 18,
          maxRadius: 360,
          life: 1.05,
          maxLife: 1.05,
          color: '#FDE68A',
        });
        world.shockwaves.push({
          x: boss.x,
          y: boss.y,
          radius: 10,
          maxRadius: 240,
          life: 0.85,
          maxLife: 0.85,
          color: '#F5F2EB',
        });
        spawnParticles(world, boss.x, boss.y, '#FDE68A', 36);
        spawnParticles(world, boss.x, boss.y, '#F5F2EB', 24);
      }
    }

    intro.bossX = boss.x;
    intro.bossY = boss.y;
  }

  // Subtítulo activo sincronizado con la voz
  const cueIdx = BOSS_INTRO_CUES.findIndex((c) => el >= c.start && el <= c.end);
  const cueText =
    cueIdx >= 0 ? (isEn() ? (BOSS_INTRO_TEXTS_EN[cueIdx] ?? BOSS_INTRO_CUES[cueIdx].text) : BOSS_INTRO_CUES[cueIdx].text) : null;
  hooks.onBossIntroDialogue?.(cueText);

  // Brasas atmosféricas sutiles alrededor del Arconte
  if (Math.random() < dt * 10) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 35 + Math.random() * 85;
    world.particles.push({
      x: intro.bossX + Math.cos(ang) * rad,
      y: intro.bossY + Math.sin(ang) * rad,
      vx: Math.cos(ang) * 18,
      vy: Math.sin(ang) * 18,
      size: 2.2 + Math.random() * 2.0,
      color: Math.random() < 0.55 ? '#F6D38B' : '#F5F2EB',
      life: 0.55,
      maxLife: 0.55,
    });
  }

  if (el >= intro.duration) {
    intro.active = false;
    if (boss) {
      boss.bossAnimKind = 'none';
      boss.bossAnimTimer = 0;
      boss.bossAnimDuration = 0;
    }
    world.shakeTime = 0;
    combat.sound.stopBossIntroVoice();
    hooks.onBossIntroDialogue?.(null);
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
      combat.sound.playPortalOpen();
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
