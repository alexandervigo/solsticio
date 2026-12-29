import { PLAYER_TIMINGS, type WorldState } from '../../core/worldState';
import {
  damageEnemy,
  hitBraziersInRadius,
  isOnScreen,
  spawnCrowFeathers,
  spawnDirectionalSparks,
  spawnGroundScar,
  spawnParticles,
  triggerHitStop,
  triggerShake,
  type CombatContext,
} from '../combatSystem';
import { getDamageMult, getMoveSpeed } from '../stats';
import type { WeaponStrategy } from './meleeWeapons';

/**
 * 1. KATANA DE CENIZA (Arma inicial de Tsuki):
 * - Ataque básico: un único CORTE DESCENDENTE preciso frente al personaje,
 *   con hitbox rectangular estrecha exactamente alineada al efecto visual del tajo.
 * - Si dispara durante el Dash (`dodgeTimer > 0`), se transforma en un CORTE HORIZONTAL
 *   del mismo largo que el desplazamiento del esquive.
 */
export const fireKatana: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const isVoid = p.voidBladeTimer > 0;
  const isDashing = p.dodgeTimer > 0 || p.dashSlashReadyTimer > 0;
  if (isDashing) p.dashSlashReadyTimer = 0;

  const forceCrit = p.guaranteedCritTimer > 0;
  if (forceCrit) p.guaranteedCritTimer = 0;

  const voidCdMult = isVoid ? 0.71 : 1.0; // +40% velocidad de ataque durante Filo del Vacío (5s)
  const voidDmgMult = isVoid ? 1.25 : 1.0;
  const voidReachMult = isVoid ? 1.28 : 1.0;

  const timer = (evolved ? 0.56 : Math.max(0.62, 1.02 - level * 0.07)) * cdMult * voidCdMult;
  const baseDmg = (evolved ? 52 : 21 + level * 7) * dmgMult * voidDmgMult;
  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;

  if (isDashing) {
    // CORTE HORIZONTAL DE DASH: mismo largo que el esquive, dirigido hacia donde apunta el mouse/cámara
    p.attackAnimKind = 'dash_horizontal';
    const aimLen = Math.hypot(p.facingX, p.facingY) || 1;
    const dirX = p.facingX / aimLen;
    const dirY = p.facingY / aimLen;
    const slashAngle = Math.atan2(dirY, dirX);
    const dashLength =
      Math.max(150, getMoveSpeed(world) * 2.28 * PLAYER_TIMINGS.dodgeDuration * 1.12) * areaMult * voidReachMult;
    const halfWidth = (evolved ? 58 : 44 + level * 3) * areaMult;
    const dashDmg = baseDmg * (evolved ? 1.65 : 1.35);

    const midX = p.x + dirX * (dashLength * 0.5);
    const midY = p.y + dirY * (dashLength * 0.5);

    world.slashes.push({
      x: midX,
      y: midY,
      angle: slashAngle,
      radius: dashLength * 0.52,
      arc: Math.PI,
      life: 0.28,
      maxLife: 0.28,
      evolved,
      followPlayer: false,
      style: 'tsuki_dash',
      outerColor: isVoid ? '#4338CA' : '#14151E',
      innerColor: isVoid ? '#E0E7FF' : forceCrit ? '#FFD4D8' : '#F0F6FF',
    });

    // Cicatriz de tinta/plata en las losas de la catedral
    spawnGroundScar(world, midX, midY, slashAngle, dashLength, isVoid ? '#818CF8' : '#C9D4E8');

    const perpX = -dirY;
    const perpY = dirX;
    for (const off of [-14, 0, 14]) {
      world.dashStreaks.push({
        x: midX + perpX * off,
        y: midY + perpY * off,
        angle: slashAngle,
        length: dashLength * (off === 0 ? 1.04 : 0.88),
        color: off === 0 ? '#F0F6FF' : isVoid ? '#818CF8' : '#8F1F26',
        life: 0.26,
        maxLife: 0.26,
      });
    }

    combat.sound.playTsukiHeavySlash(evolved || isVoid, true);
    triggerShake(world, 0.1, 3.6);
    spawnDirectionalSparks(world, midX, midY, dirX, dirY, isVoid ? '#C7D2FE' : '#DCE4F2', 8);
    spawnParticles(world, midX, midY, '#14151C', 6);

    for (const e of world.enemies) {
      const rx = e.x - p.x;
      const ry = e.y - p.y;
      const along = rx * dirX + ry * dirY;
      const across = Math.abs(-rx * dirY + ry * dirX);
      if (along >= -20 && along <= dashLength + e.radius && across <= halfWidth + e.radius) {
        damageEnemy(world, combat, e, dashDmg, dirX, dirY, 165, 'katana', forceCrit);
        if (isVoid) {
          e.voidCutStacks = Math.min(5, (e.voidCutStacks ?? 0) + 1);
        }
      }
    }
    hitBraziersInRadius(world, midX, midY, dashLength * 0.52);

    if (evolved || isVoid) {
      world.shockwaves.push({
        x: p.x + dirX * dashLength * 0.85,
        y: p.y + dirY * dashLength * 0.85,
        radius: 12,
        maxRadius: 94 * areaMult,
        life: 0.24,
        maxLife: 0.24,
        color: isVoid ? '#A5B4FC' : '#DCE4F2',
      });
    }
    return timer * 0.85;
  }

  // ATAQUE BÁSICO ÚNICO: Corte Descendente preciso frente a Tsuki
  p.attackComboStep = 0;
  p.attackAnimKind = 'down';

  const angle = Math.atan2(p.facingY, p.facingX);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = (evolved ? 168 : 118 + level * 12) * areaMult * voidReachMult;
  const halfWidth = (evolved ? 48 : 34 + level * 2.5) * areaMult;
  const centerX = p.x + cos * (reach * 0.48);
  const centerY = p.y + sin * (reach * 0.48);

  world.slashes.push({
    x: p.x,
    y: p.y,
    angle,
    radius: reach,
    arc: Math.PI * 0.65,
    life: 0.25,
    maxLife: 0.25,
    evolved: evolved || isVoid,
    followPlayer: false,
    style: 'tsuki_down',
    outerColor: isVoid ? '#4338CA' : '#14151E',
    innerColor: isVoid ? '#C7D2FE' : forceCrit ? '#FFD4D8' : '#E8F0FF',
  });

  if (isVoid) {
    // Filo del Vacío (5s post-ulti): proyecta además una onda dimensional corta al frente
    world.beams.push({
      x: p.x,
      y: p.y,
      angle,
      length: reach * 1.45,
      width: 24 * areaMult,
      life: 0.18,
      maxLife: 0.18,
      evolved: true,
      colorOuter: '#6366F1',
      colorCore: '#F5F9FF',
    });
    spawnGroundScar(world, centerX, centerY, angle, reach, '#818CF8');
  } else if (evolved) {
    world.dashStreaks.push({
      x: centerX,
      y: centerY,
      angle,
      length: reach * 0.96,
      color: '#DCE4F2',
      life: 0.2,
      maxLife: 0.2,
    });
  }

  combat.sound.playTsukiHeavySlash(evolved || isVoid, false);
  spawnDirectionalSparks(
    world,
    p.x + cos * (reach * 0.65),
    p.y + sin * (reach * 0.65),
    cos,
    sin,
    isVoid ? '#C7D2FE' : '#E8F0FF',
    6
  );
  spawnParticles(world, p.x + cos * (reach * 0.65), p.y + sin * (reach * 0.65), '#14151C', 3);

  const hitReach = isVoid ? reach * 1.35 : reach;
  let tsukiHits = 0;
  for (const e of world.enemies) {
    const rx = e.x - p.x;
    const ry = e.y - p.y;
    const along = rx * cos + ry * sin;
    const across = Math.abs(-rx * sin + ry * cos);
    if (along >= -14 && along <= hitReach + e.radius && across <= halfWidth + e.radius) {
      damageEnemy(world, combat, e, baseDmg, cos, sin, 145, 'katana', forceCrit);
      if (tsukiHits < 4) {
        spawnDirectionalSparks(world, e.x, e.y, cos, sin, '#8F1F26', 3);
      }
      if (isVoid) {
        e.voidCutStacks = Math.min(5, (e.voidCutStacks ?? 0) + 1);
      }
      tsukiHits++;
    }
  }
  if (tsukiHits > 0) {
    triggerShake(world, 0.075, tsukiHits >= 2 ? 3.0 : 2.1);
  }
  hitBraziersInRadius(world, centerX, centerY, reach * 0.54);
  return timer;
};

/**
 * 2. SOMBRA DEL RONIN:
 * Cada 9 segundos (base) invoca una sombra espectral de ceniza que realiza
 * un ataque circular de 360° y luego desaparece estallando en partículas.
 */
export const fireShadowClone: WeaponStrategy = ({ world, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  // Base 9s en nivel 1, -1s exacto por cada mejora (9s -> 8s -> 7s -> 6s -> 5s; evolucionada 4s)
  const baseCd = evolved ? 4.0 : Math.max(5.0, 9.0 - (level - 1));
  const radius = (evolved ? 168 : 118 + level * 12) * areaMult;
  const dmg = (evolved ? 72 : 30 + level * 10) * dmgMult;
  const baseAngle = Math.atan2(p.facingY, p.facingX);

  const offsets = evolved ? [-0.65, 0.65] : [0];
  for (const off of offsets) {
    const spawnAng = baseAngle + off;
    const spawnDist = evolved ? 72 : 44;
    const sx = p.x + Math.cos(spawnAng) * spawnDist;
    const sy = p.y + Math.sin(spawnAng) * spawnDist;

    world.shadowClones.push({
      x: sx,
      y: sy,
      angle: baseAngle,
      life: 0.72,
      maxLife: 0.72,
      attackDelay: 0.22,
      radius,
      damage: dmg,
      evolved,
      slashed: false,
      spinTimer: 0,
    });
    spawnParticles(world, sx, sy, '#14151C', 10);
    spawnParticles(world, sx, sy, '#DCE4F2', 5);
  }

  return baseCd * cdMult;
};

/**
 * 3. ESTOCADA DE LUNA FRÍA:
 * Corte lineal rapidísimo de largo alcance que atraviesa filas
 * y deja chispas plateadas en el suelo.
 */
export const fireColdMoonThrust: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 0.92 : Math.max(1.25, 2.35 - level * 0.18)) * cdMult;
  const baseAngle = Math.atan2(p.facingY, p.facingX);
  const length = (evolved ? 560 : 380 + level * 32) * areaMult;
  const width = (evolved ? 34 : 22 + level * 2) * areaMult;
  const dmg = (evolved ? 66 : 26 + level * 9) * dmgMult;
  const thrusts = evolved ? [-0.2, 0, 0.2] : [0];

  p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
  p.attackAnimKind = 'dash_horizontal';
  combat.sound.playNeedle(evolved);

  for (const offset of thrusts) {
    const angle = baseAngle + offset;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    world.beams.push({
      x: p.x,
      y: p.y,
      angle,
      length,
      width,
      life: 0.26,
      maxLife: 0.26,
      evolved,
      colorOuter: '#8FA2C4',
      colorCore: '#F5F9FF',
    });

    // Cicatriz helada en el suelo a lo largo de la estocada
    spawnGroundScar(
      world,
      p.x + cos * (length * 0.5),
      p.y + sin * (length * 0.5),
      angle,
      length,
      '#B8D4F5'
    );

    for (let k = 1; k <= 6; k++) {
      const dist = (length / 6) * k;
      spawnParticles(world, p.x + cos * dist, p.y + sin * dist, k % 2 === 0 ? '#E8F0FF' : '#9BA8C2', 2);
    }

    for (const e of world.enemies) {
      const rx = e.x - p.x;
      const ry = e.y - p.y;
      const along = rx * cos + ry * sin;
      const across = Math.abs(-rx * sin + ry * cos);
      if (along >= 0 && along <= length + e.radius && across <= width * 0.72 + e.radius) {
        // Sinergia Presencia del Oni -> Estocada de Luna Fría: +45% daño y crítico garantizado a enemigos expuestos!
        const exposed = Boolean(e.oniExposedTimer && e.oniExposedTimer > 0);
        const finalHitDmg = exposed ? dmg * 1.45 : dmg;
        damageEnemy(world, combat, e, finalHitDmg, cos, sin, 110, 'cold_moon_thrust', exposed);
        if (exposed) {
          spawnDirectionalSparks(world, e.x, e.y, cos, sin, '#E04856', 5);
        }
        if (evolved) {
          e.slowTimer = Math.max(e.slowTimer ?? 0, 2.0);
        }
      }
    }
  }
  return timer;
};

/**
 * 4. FAROL DE ÁNIMAS:
 * Marca a un enemigo al azar en pantalla con una llama espiritual sobre su cabeza.
 * Al atacarlo con cualquier golpe, la llama explota infligiendo daño en AoE.
 */
export const fireSoulLantern: WeaponStrategy = ({ world, combat, level, evolved, cdMult }) => {
  const visible = world.enemies.filter((e) => isOnScreen(world, e.x, e.y, 16));
  if (visible.length === 0) return 0.35;

  const timer = (evolved ? 2.2 : Math.max(2.4, 3.8 - level * 0.25)) * cdMult;
  const marksToApply = evolved ? 2 : 1;

  // Preferir enemigos sin llama activa para maximizar detonaciones
  const pool = visible.filter((e) => !e.ashMarkTimer || e.ashMarkTimer <= 0);
  const candidates = pool.length > 0 ? pool : visible;

  combat.sound.playGem();
  spawnParticles(world, world.player.x, world.player.y, '#FF9130', 4);

  const chosenIds = new Set<number>();
  for (let i = 0; i < marksToApply && candidates.length > 0; i++) {
    const remaining = candidates.filter((e) => !chosenIds.has(e.id));
    if (remaining.length === 0) break;
    const target = remaining[Math.floor(Math.random() * remaining.length)];
    chosenIds.add(target.id);
    target.ashMarkTimer = evolved ? 10.5 : 8.5;
    target.ashMarkEvolved = evolved;

    world.shockwaves.push({
      x: target.x,
      y: target.y,
      radius: 6,
      maxRadius: 32,
      life: 0.24,
      maxLife: 0.24,
      color: '#FFB84D',
    });
    spawnParticles(world, target.x, target.y, '#FFB84D', 5);
  }
  return timer;
};

/**
 * 5. PRESENCIA DEL ONI:
 * Pulso defensivo corto de tinta negra y carmesí desde la máscara del sombrero
 * que frena y empuja hordas cuando te rodean.
 */
export const fireOniPresence: WeaponStrategy = ({ world, combat, level, evolved, cdMult, dmgMult, areaMult }) => {
  const p = world.player;
  const timer = (evolved ? 1.55 : Math.max(1.9, 3.1 - level * 0.22)) * cdMult;
  const radius = (evolved ? 215 : 142 + level * 14) * areaMult;
  const dmg = (evolved ? 52 : 18 + level * 7) * dmgMult;

  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 14,
    maxRadius: radius,
    life: 0.34,
    maxLife: 0.34,
    color: '#A8242C',
  });
  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 8,
    maxRadius: radius * 0.76,
    life: 0.26,
    maxLife: 0.26,
    color: '#2A2C3B',
  });
  if (evolved) {
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 20,
      maxRadius: radius * 1.15,
      life: 0.42,
      maxLife: 0.42,
      color: '#E03E48',
    });
  }

  combat.sound.playNova();
  triggerShake(world, 0.12, 4.2);
  spawnParticles(world, p.x, p.y, '#8F1F26', 10);
  spawnParticles(world, p.x, p.y, '#181922', 10);

  let repelled = 0;
  for (const e of world.enemies) {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    if (Math.hypot(dx, dy) <= radius + e.radius) {
      damageEnemy(world, combat, e, dmg, dx, dy, evolved ? 560 : 420, 'oni_presence');
      e.slowTimer = Math.max(e.slowTimer ?? 0, evolved ? 2.4 : 1.5);
      e.oniExposedTimer = Math.max(e.oniExposedTimer ?? 0, evolved ? 4.2 : 3.0);
      repelled++;
    }
  }
  if (evolved && repelled > 0) {
    p.hp = Math.min(p.maxHp, p.hp + Math.min(6, repelled * 0.75));
  }
  hitBraziersInRadius(world, p.x, p.y, radius);
  return timer;
};

/** Actualiza las sombras del ronin, Filo del Vacío (envaine + detonación de Cortes Latentes) y estados de enemigos */
export function updateTsukiSystems(world: WorldState, dt: number, combat: CombatContext): void {
  const p = world.player;
  // Decrementar Filo del Vacío aquí para disparar el envaine final estilo Vergil / Sekiro justo al expirar
  if (p.voidBladeTimer > 0) {
    p.voidBladeTimer = Math.max(0, p.voidBladeTimer - dt);
    if (p.voidBladeTimer === 0) {
      detonateAllVoidCuts(world, combat);
    }
  }

  for (let i = world.shadowClones.length - 1; i >= 0; i--) {
    const c = world.shadowClones[i];
    c.life -= dt;

    if (!c.slashed) {
      c.attackDelay -= dt;
      if (c.attackDelay <= 0) {
        c.slashed = true;
        c.spinTimer = 0.34;
        combat.sound.playKatanaSlash(c.evolved, true);
        triggerShake(world, 0.08, 3.0);

        // Corte circular completo de 360° con hitbox idéntica al anillo visual
        world.slashes.push({
          x: c.x,
          y: c.y,
          angle: c.angle,
          radius: c.radius,
          arc: Math.PI * 2,
          life: 0.32,
          maxLife: 0.32,
          evolved: true,
          followPlayer: false,
          style: 'tsuki_spin',
          outerColor: c.evolved ? '#8F1F26' : '#1E2233',
          innerColor: '#EEF5FF',
        });
        world.shockwaves.push({
          x: c.x,
          y: c.y,
          radius: 12,
          maxRadius: c.radius,
          life: 0.28,
          maxLife: 0.28,
          color: c.evolved ? '#D9434B' : '#DCE4F2',
        });

        for (const e of world.enemies) {
          const dx = e.x - c.x;
          const dy = e.y - c.y;
          if (Math.hypot(dx, dy) <= c.radius + e.radius) {
            damageEnemy(world, combat, e, c.damage, dx, dy, 180, 'shadow_clone');
          }
        }
        hitBraziersInRadius(world, c.x, c.y, c.radius);
      }
    } else if (c.spinTimer > 0) {
      c.spinTimer = Math.max(0, c.spinTimer - dt);
      c.angle += dt * 19;
    }

    if (c.life <= 0) {
      // Desaparece estallando en partículas de tinta negra, plata lunar y plumas de cuervo
      spawnParticles(world, c.x, c.y, '#14151C', 14);
      spawnParticles(world, c.x, c.y, '#DCE4F2', 8);
      spawnCrowFeathers(world, c.x, c.y, 4);
      if (c.evolved) {
        spawnParticles(world, c.x, c.y, '#A8242C', 6);
      }
      world.shadowClones.splice(i, 1);
    }
  }

  for (const e of world.enemies) {
    if (e.slowTimer && e.slowTimer > 0) {
      e.slowTimer = Math.max(0, e.slowTimer - dt);
    }
    if (e.oniExposedTimer && e.oniExposedTimer > 0) {
      e.oniExposedTimer = Math.max(0, e.oniExposedTimer - dt);
    }
    if (e.ashMarkTimer && e.ashMarkTimer > 0) {
      e.ashMarkTimer = Math.max(0, e.ashMarkTimer - dt);
      if (Math.random() < dt * 3.5) {
        spawnParticles(world, e.x, e.y, '#FF9130', 1);
      }
    }
  }
}

/**
 * Envaine final ("Chiburi / Saya Click") al terminar Filo del Vacío:
 * detona simultáneamente todos los Cortes Latentes acumulados sobre los enemigos en pantalla!
 */
function detonateAllVoidCuts(world: WorldState, combat: CombatContext): void {
  const p = world.player;
  const dmgMult = getDamageMult(world);
  let detonatedAny = false;

  for (const e of world.enemies) {
    const stacks = e.voidCutStacks ?? 0;
    if (stacks <= 0) continue;
    e.voidCutStacks = 0;
    detonatedAny = true;

    const dmg = stacks * 42 * dmgMult;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    damageEnemy(world, combat, e, dmg, dx, dy, 180, 'ult_tsuki', stacks >= 3);

    // Doble tajo cruzado en X sobre cada enemigo al cerrar la vaina
    const baseAng = Math.atan2(dy, dx);
    for (const off of [-0.68, 0.68]) {
      world.slashes.push({
        x: e.x,
        y: e.y,
        angle: baseAng + off,
        radius: 76 + stacks * 12,
        arc: Math.PI * 0.85,
        life: 0.24,
        maxLife: 0.24,
        evolved: true,
        followPlayer: false,
        style: 'tsuki_up',
        outerColor: '#4338CA',
        innerColor: '#F4F9FF',
      });
    }
    world.shockwaves.push({
      x: e.x,
      y: e.y,
      radius: 10,
      maxRadius: 68 + stacks * 14,
      life: 0.26,
      maxLife: 0.26,
      color: '#A5B4FC',
    });
    spawnParticles(world, e.x, e.y, '#E0E7FF', 7);
    spawnParticles(world, e.x, e.y, '#6366F1', 6);
  }

  // Sonido de envaine metálico seco siempre al cerrar Filo del Vacío
  combat.sound.playKatanaSheathe();
  world.shockwaves.push({
    x: p.x,
    y: p.y,
    radius: 12,
    maxRadius: 115,
    life: 0.26,
    maxLife: 0.26,
    color: '#C7D2FE',
  });
  if (detonatedAny) {
    triggerHitStop(world, 0.06, true);
    triggerShake(world, 0.16, 5.2);
    spawnCrowFeathers(world, p.x, p.y, 5);
  }
}
