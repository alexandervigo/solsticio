import { ULTIMATE_NAMES } from '../catalog';
import { resolveCathedralCollisions } from '../core/cathedralLayout';
import type { BossAttackPattern, Enemy, Gem } from '../core/entities';
import type { WorldState } from '../core/worldState';
import { spawnRitualPillars, type BossRitualHooks } from './bossRitualSystem';
import {
  damagePlayer,
  spawnParticles,
  triggerShake,
  type CombatContext,
} from './combatSystem';

function handleEnemyDeath(
  world: WorldState,
  combat: CombatContext,
  e: Enemy,
  ritualHooks?: BossRitualHooks
): void {
  world.kills++;
  const p = world.player;
  if (p.ultTimer <= 0) {
    const prevUlt = p.ultCharge;
    const gain = e.kind === 'boss' ? 35 : e.kind === 'miniboss' ? 14 : 2;
    p.ultCharge = Math.min(100, p.ultCharge + gain);
    if (prevUlt < 100 && p.ultCharge >= 100) {
      combat.onToast?.(`✦ ULTIMATE LISTA: ${ULTIMATE_NAMES[p.characterId].name.toUpperCase()} [Q] ✦`);
    }
  }
  const greedMult = 1 + world.saveSnapshot.metaLevels.greed * 0.2;
  world.runGold += Math.round(e.goldValue * greedMult);

  spawnParticles(
    world,
    e.x,
    e.y,
    e.kind === 'boss' ? '#F59E0B' : '#E11D48',
    e.kind === 'boss' ? 24 : 6
  );
  combat.sound.playEnemyDeath(e.kind === 'boss' || e.kind === 'miniboss');

  const gemTier: Gem['tier'] = e.xpValue >= 15 ? 'large' : e.xpValue >= 5 ? 'med' : 'small';
  if (world.gems.length < 260) {
    world.gems.push({ x: e.x, y: e.y, value: e.xpValue, tier: gemTier, magnetized: false });
  } else {
    world.gems[world.gems.length - 1].value += e.xpValue;
  }

  if (e.kind === 'miniboss') {
    world.pickups.push({ x: e.x, y: e.y, kind: 'chest', value: 1, bob: 0 });
    triggerShake(world, 0.22, 6.5);
    // Al vencer al minijefe, habilitar los 3 pilares rituales (verde, morado y rojo)
    if (!world.director.ritualSpawned && !world.director.bossSpawned && ritualHooks) {
      spawnRitualPillars(world, e.x, e.y, combat, ritualHooks);
    }
  } else if (e.kind !== 'boss') {
    // Tasa constante de corazones al abatir enemigos durante toda la partida
    let activeHeals = 0;
    for (let i = 0; i < world.pickups.length; i++) {
      if (world.pickups[i].kind === 'heal') activeHeals++;
    }
    if (activeHeals < 6) {
      const hpRatio = p.hp / Math.max(1, p.maxHp);
      const isTough = e.kind === 'golem' || e.kind === 'cultist';
      const baseChance = isTough ? 0.045 : 0.015;
      const lowHpBonus = hpRatio < 0.55 ? 0.018 : 0;
      if (Math.random() < baseChance + lowHpBonus) {
        world.pickups.push({ x: e.x, y: e.y, kind: 'heal', value: 25, bob: 0 });
      }
    }
  }

  if (e.kind === 'boss') {
    combat.sound.setBossMusic(false);
    if (world.bossArena) world.bossArena.active = false;
    if (!world.endlessMode) {
      triggerShake(world, 0.35, 10);
      combat.onRunEnd(true);
    }
  }
}

const BOSS_PATTERNS: BossAttackPattern[] = [
  'spiral_barrage',
  'ash_slams',
  'eclipse_dash',
  'solar_cross',
];

function updateBossAI(
  world: WorldState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  dist: number,
  combat: CombatContext
): void {
  const px = world.player.x;
  const py = world.player.y;

  // Transición a Fase 2 por debajo del 50% de vida
  const prevPhase = e.bossPhase ?? 1;
  if (prevPhase === 1 && e.hp <= e.maxHp * 0.5) {
    e.bossPhase = 2;
    e.speed *= 1.18;
    e.bossAnimKind = 'solar_cross';
    e.bossAnimDuration = 0.85;
    e.bossAnimTimer = 0.85;
    combat.sound.playBossHorn();
    triggerShake(world, 0.4, 9);
    world.shockwaves.push({
      x: e.x,
      y: e.y,
      radius: 20,
      maxRadius: 340,
      life: 0.75,
      maxLife: 0.75,
      color: '#F5F2EB',
    });
    spawnParticles(world, e.x, e.y, '#F6D38B', 28);
    combat.onToast?.('✦ FASE II — ECLIPSE DEL SOLSTICIO ✦');
  }

  if (e.bossAnimTimer && e.bossAnimTimer > 0) {
    e.bossAnimTimer = Math.max(0, e.bossAnimTimer - dt);
    if (e.bossAnimTimer <= 0) e.bossAnimKind = 'none';
  }

  const phase2 = (e.bossPhase ?? 1) === 2;
  const pattern = e.bossPattern ?? 'idle';
  e.bossPatternTimer = (e.bossPatternTimer ?? 1.5) - dt;

  // Movimiento durante embestida vs persecución majestuosa
  if (e.bossDashing) {
    const dashSpeed = phase2 ? 490 : 420;
    e.x += (e.bossDashDirX ?? 1) * dashSpeed * dt;
    e.y += (e.bossDashDirY ?? 0) * dashSpeed * dt;
    // Dejar estela solar dorada al embestir
    if (Math.random() < dt * 16) {
      world.fireZones.push({
        x: e.x,
        y: e.y,
        radius: 42,
        damagePerTick: 8,
        life: 2.2,
        maxLife: 2.2,
        tickTimer: 0.35,
        color: '#F6D38B',
      });
    }
  } else {
    const speedFactor = pattern === 'idle' ? 1.0 : 0.34;
    e.x += ((dx / dist) * e.speed * speedFactor + e.vx) * dt;
    e.y += ((dy / dist) * e.speed * speedFactor + e.vy) * dt;
  }

  // Contener al Jefe dentro del anillo sagrado si está en Boss Arena
  if (world.bossArena?.active) {
    const adx = e.x - world.bossArena.centerX;
    const ady = e.y - world.bossArena.centerY;
    const ad = Math.hypot(adx, ady);
    const maxR = world.bossArena.radius - e.radius;
    if (ad > maxR && ad > 0.01) {
      e.x = world.bossArena.centerX + (adx / ad) * maxR;
      e.y = world.bossArena.centerY + (ady / ad) * maxR;
    }
  }

  if (e.bossPatternTimer > 0) return;

  const step = e.bossPatternStep ?? 0;

  if (pattern === 'idle') {
    // Elegir el siguiente patrón de ataque cíclicamente (evita repetir el mismo)
    const nextIdx = step % BOSS_PATTERNS.length;
    const nextPattern = BOSS_PATTERNS[nextIdx];
    e.bossPattern = nextPattern;
    e.bossPatternStep = 0;
    e.bossDashing = false;
    e.bossPatternTimer = 0.25;
    return;
  }

  if (pattern === 'spiral_barrage') {
    // Patrón 1: Salva Bélica del Solsticio (proyectiles oscuros forjados en hierro de obsidiana y brasa)
    const waves = phase2 ? 4 : 3;
    const count = phase2 ? 12 : 9;
    const baseAng = Math.atan2(dy, dx) + step * 0.34;
    const animDur = phase2 ? 0.42 : 0.54;
    e.bossAnimKind = 'spiral_cast';
    e.bossAnimDuration = animDur;
    e.bossAnimTimer = animDur;

    for (let k = 0; k < count; k++) {
      const a = baseAng + (Math.PI * 2 * k) / count;
      world.projectiles.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * (phase2 ? 215 : 185),
        vy: Math.sin(a) * (phase2 ? 215 : 185),
        radius: 10,
        damage: 16,
        pierce: 1,
        life: 3.6,
        maxLife: 3.6,
        color: step % 2 === 0 ? '#B91C1C' : '#C87D28',
        fromEnemy: true,
        visual: 'boss_ordnance',
        hitIds: new Set(),
      });
    }
    combat.sound.playNova();
    e.bossPatternStep = step + 1;
    if (e.bossPatternStep >= waves) {
      e.bossPattern = 'idle';
      e.bossPatternStep = 1;
      e.bossPatternTimer = phase2 ? 1.25 : 1.7;
    } else {
      e.bossPatternTimer = animDur;
    }
    return;
  }

  if (pattern === 'ash_slams') {
    // Patrón 2: Juicio del Solsticio (golpe vertical del Hacha de Batalla invocando pilares de luz)
    const slams = phase2 ? 5 : 3;
    const animDur = phase2 ? 0.34 : 0.46;
    e.bossAnimKind = 'axe_slam';
    e.bossAnimDuration = animDur;
    e.bossAnimTimer = animDur;

    world.telegraphs.push({
      x: px + world.player.vx * 0.28 + (Math.random() - 0.5) * 38,
      y: py + world.player.vy * 0.28 + (Math.random() - 0.5) * 38,
      radius: phase2 ? 114 : 102,
      timer: phase2 ? 0.78 : 0.92,
      maxTimer: phase2 ? 0.78 : 0.92,
      damage: 28,
    });
    combat.sound.playSlash(false);
    e.bossPatternStep = step + 1;
    if (e.bossPatternStep >= slams) {
      e.bossPattern = 'idle';
      e.bossPatternStep = 2;
      e.bossPatternTimer = phase2 ? 1.35 : 1.8;
    } else {
      e.bossPatternTimer = animDur;
    }
    return;
  }

  if (pattern === 'eclipse_dash') {
    // Patrón 3: Embestida del Eclipse (carga agachada -> dash veloz con hacha -> tajo circular 360°)
    if (step === 0) {
      const ang = Math.atan2(dy, dx);
      e.bossDashDirX = Math.cos(ang);
      e.bossDashDirY = Math.sin(ang);
      e.bossDashing = false;
      const chargeDur = phase2 ? 0.48 : 0.62;
      e.bossAnimKind = 'dash_charge';
      e.bossAnimDuration = chargeDur;
      e.bossAnimTimer = chargeDur;

      world.shockwaves.push({
        x: e.x,
        y: e.y,
        radius: 16,
        maxRadius: 150,
        life: 0.45,
        maxLife: 0.45,
        color: '#F5F2EB',
      });
      combat.sound.playSlash(true);
      e.bossPatternStep = 1;
      e.bossPatternTimer = chargeDur;
    } else if (step === 1) {
      e.bossDashing = true;
      e.bossAnimKind = 'dash_run';
      e.bossAnimDuration = 0.54;
      e.bossAnimTimer = 0.54;
      triggerShake(world, 0.2, 5.5);
      e.bossPatternStep = 2;
      e.bossPatternTimer = 0.54;
    } else {
      e.bossDashing = false;
      e.bossAnimKind = 'dash_cleave';
      e.bossAnimDuration = 0.55;
      e.bossAnimTimer = 0.55;
      world.shockwaves.push({
        x: e.x,
        y: e.y,
        radius: 18,
        maxRadius: 185,
        life: 0.48,
        maxLife: 0.48,
        color: '#F6D38B',
      });
      world.telegraphs.push({
        x: e.x,
        y: e.y,
        radius: 135,
        timer: 0.42,
        maxTimer: 0.42,
        damage: 26,
      });
      combat.sound.playNova();
      e.bossPattern = 'idle';
      e.bossPatternStep = 3;
      e.bossPatternTimer = phase2 ? 1.3 : 1.75;
    }
    return;
  }

  if (pattern === 'solar_cross') {
    // Patrón 4: Cruz del Solsticio (ascensión con brazos en cruz y hacha al cielo detonando la cruz solar)
    const arms = phase2 ? 8 : 4;
    const baseRot = step * (Math.PI / 4);
    e.bossAnimKind = 'solar_cross';
    e.bossAnimDuration = 0.92;
    e.bossAnimTimer = 0.92;

    for (let k = 0; k < arms; k++) {
      const ang = baseRot + (Math.PI * 2 * k) / arms;
      for (let ring = 1; ring <= 2; ring++) {
        const d = ring * 135;
        world.telegraphs.push({
          x: e.x + Math.cos(ang) * d,
          y: e.y + Math.sin(ang) * d,
          radius: 76,
          timer: 0.72 + ring * 0.14,
          maxTimer: 0.72 + ring * 0.14,
          damage: 24,
        });
      }
    }
    combat.sound.playBossHorn();
    e.bossPatternStep = step + 1;
    if (e.bossPatternStep >= (phase2 ? 2 : 1)) {
      e.bossPattern = 'idle';
      e.bossPatternStep = 0;
      e.bossPatternTimer = phase2 ? 1.55 : 2.0;
    } else {
      e.bossPatternTimer = 1.05;
    }
  }
}

export function updateEnemies(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  ritualHooks?: BossRitualHooks
): void {
  const px = world.player.x;
  const py = world.player.y;

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    if (i >= world.enemies.length) break;
    const e = world.enemies[i];
    if (e.hitFlash > 0) e.hitFlash -= dt;

    if (e.hp <= 0) {
      handleEnemyDeath(world, combat, e, ritualHooks);
      if (world.paused || world.victoryCinematic?.active) return;
      if (i < world.enemies.length && world.enemies[i] === e) {
        world.enemies.splice(i, 1);
      }
      continue;
    }

    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy) || 1;

    // Reposicionar enemigos comunes lejanos para mantener la densidad alrededor del jugador
    if (dist > 1450 && e.kind !== 'boss' && e.kind !== 'miniboss') {
      const ang = Math.random() * Math.PI * 2;
      e.x = px + Math.cos(ang) * 780;
      e.y = py + Math.sin(ang) * 780;
      continue;
    }

    if (e.kind === 'boss') {
      updateBossAI(world, e, dt, dx, dy, dist, combat);
      const drag = Math.pow(0.04, dt);
      e.vx *= drag;
      e.vy *= drag;
    } else {
      const slowFactor = e.slowTimer && e.slowTimer > 0 ? 0.55 : 1;
      const moveFactor = (e.kind === 'cultist' && dist < 240 ? 0.35 : 1) * slowFactor;
      const nx = e.x + ((dx / dist) * e.speed * moveFactor + e.vx) * dt;
      const ny = e.y + ((dy / dist) * e.speed * moveFactor + e.vy) * dt;
      const isFloating = e.kind === 'wisp' || e.kind === 'wraith';
      const resolved = resolveCathedralCollisions(nx, ny, e.radius * 0.72, !isFloating);
      e.x = resolved.x;
      e.y = resolved.y;
      const drag = Math.pow(0.04, dt);
      e.vx *= drag;
      e.vy *= drag;

      // Ataques a distancia de Monje Esqueleto (bolas lentas de energía) y Minijefe Esqueleto Incendiado (grandes bolas incendiadas)
      if (e.kind === 'cultist' || e.kind === 'miniboss') {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && dist < 560) {
          if (e.kind === 'cultist') {
            e.shootTimer = 3.1;
            const ang = Math.atan2(dy, dx);
            world.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(ang) * 135,
              vy: Math.sin(ang) * 135,
              radius: 8,
              damage: 12,
              pierce: 1,
              life: 4.2,
              maxLife: 4.2,
              color: '#8B2CF5',
              fromEnemy: true,
              hitIds: new Set(),
            });
          } else if (e.kind === 'miniboss') {
            e.shootTimer = 3.2;
            const ang = Math.atan2(dy, dx);
            const castStep = (e.bossPatternStep ?? 0) + 1;
            e.bossPatternStep = castStep;
            // Dispara 3 grandes bolas de energía incendiadas en abanico; cada 3er ciclo suma golpe telegrafiado
            for (const spread of [-0.26, 0, 0.26]) {
              const a = ang + spread;
              world.projectiles.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 148,
                vy: Math.sin(a) * 148,
                radius: 15,
                damage: 20,
                pierce: 1,
                life: 4.5,
                maxLife: 4.5,
                color: '#7E22CE',
                fromEnemy: true,
                hitIds: new Set(),
              });
            }
            if (castStep % 3 === 0) {
              world.telegraphs.push({
                x: px + world.player.vx * 0.25,
                y: py + world.player.vy * 0.25,
                radius: 92,
                timer: 0.85,
                maxTimer: 0.85,
                damage: 24,
              });
            }
          }
        }
      }
    }

    // Separación suave con vecino
    if (i > 0) {
      const other = world.enemies[i - 1];
      const sx = e.x - other.x;
      const sy = e.y - other.y;
      const minSep = e.radius + other.radius;
      const sd = Math.hypot(sx, sy);
      if (sd > 0.01 && sd < minSep) {
        const push = (minSep - sd) * 0.4;
        e.x += (sx / sd) * push;
        e.y += (sy / sd) * push;
      }
    }

    // Daño por contacto
    if (dist < e.radius + 14) {
      damagePlayer(world, combat, e.damage);
      if (world.paused) return;
    }
  }
}
