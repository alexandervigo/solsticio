import type { SoundEngine } from '../audio';
import { getSkinDef } from '../catalog';
import { resolveCathedralCollisions } from '../core/cathedralLayout';
import { PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import { spawnCrowFeathers, triggerHitStop } from './combatSystem';
import { getMoveSpeed } from './stats';

function getDodgeColor(world: WorldState): string {
  return getSkinDef(world.player.characterId, world.player.skinId).dodgeColor;
}

export function triggerPlayerDodge(
  world: WorldState,
  sound: SoundEngine,
  dx: number,
  dy: number
): void {
  const p = world.player;
  if (p.dodgeCooldown > 0 || p.dodgeTimer > 0) return;

  const d = Math.hypot(dx, dy);
  p.dodgeDirX = d > 0 ? dx / d : p.facingX;
  p.dodgeDirY = d > 0 ? dy / d : p.facingY;
  p.dodgeTimer = PLAYER_TIMINGS.dodgeDuration;
  p.dodgeCooldown =
    p.characterId === 'jayce' && p.stormOverloadTimer > 0
      ? PLAYER_TIMINGS.dodgeCooldownMax * 0.52
      : PLAYER_TIMINGS.dodgeCooldownMax;
  p.dodgeTrailTick = 0;
  p.invulnTimer = Math.max(p.invulnTimer, 0.34);
  if (p.characterId === 'tsuki') {
    sound.playKatanaSlash(false, true);
  } else if (p.characterId === 'jayce') {
    sound.playSpearThrust(p.stormOverloadTimer > 0, true);
  } else {
    sound.playSlash(false);
  }

  // Mecánica exclusiva de Dash de Jayce ("Acometida Fulminante"):
  // Se abalanza con la lanza al frente envuelto en electricidad perforando enemigos en su trayectoria.
  if (p.characterId === 'jayce') {
    p.dashHitIds.clear();
    p.dashSlashReadyTimer = 0.55;
    p.facingX = p.dodgeDirX;
    p.facingY = p.dodgeDirY;
    const dashAngle = Math.atan2(p.dodgeDirY, p.dodgeDirX);
    world.beams.push({
      x: p.x,
      y: p.y,
      angle: dashAngle,
      length: 148,
      width: 26,
      life: 0.22,
      maxLife: 0.22,
      evolved: p.stormOverloadTimer > 0,
      colorOuter: '#3B82F6',
      colorCore: '#E8F6FF',
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 10,
      maxRadius: 64,
      life: 0.2,
      maxLife: 0.2,
      color: '#7DD3FC',
    });
  }

  // Mecánicas exclusivas de Dash de Tsuki:
  // 1) Carga "Desenvaine" (0.52s) garantizando el Corte Horizontal hacia el mouse.
  // 2) Esquive Perfecto ("Paso del Cuervo"): esquivar al límite un proyectil/ataque/enemigo otorga crítico garantizado + hit-stop!
  if (p.characterId === 'tsuki') {
    p.dashSlashReadyTimer = 0.52;
    spawnCrowFeathers(world, p.x, p.y, 4);

    if (world.weaponLevels.has('katana')) {
      const rem = world.weaponTimers.get('katana') ?? 0;
      if (rem <= 0.58) {
        world.weaponTimers.set('katana', 0);
      }
    }

    if (p.perfectDodgeCooldown <= 0) {
      let nearDanger = false;
      for (const proj of world.projectiles) {
        if (proj.fromEnemy && Math.hypot(proj.x - p.x, proj.y - p.y) <= proj.radius + 58) {
          nearDanger = true;
          break;
        }
      }
      if (!nearDanger) {
        for (const tg of world.telegraphs) {
          if (tg.timer <= 0.45 && Math.hypot(tg.x - p.x, tg.y - p.y) <= tg.radius + 16) {
            nearDanger = true;
            break;
          }
        }
      }
      if (!nearDanger) {
        for (const e of world.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + 46) {
            nearDanger = true;
            break;
          }
        }
      }

      if (nearDanger) {
        p.perfectDodgeCooldown = 1.4;
        p.guaranteedCritTimer = 2.5;
        world.weaponTimers.set('katana', 0);
        if (world.weaponLevels.has('shadow_clone')) {
          const rem = world.weaponTimers.get('shadow_clone') ?? 0;
          world.weaponTimers.set('shadow_clone', Math.max(0.05, rem - 2.0));
        }
        triggerHitStop(world, 0.075);
        sound.playKatanaParry();
        spawnCrowFeathers(world, p.x, p.y, 6);
        world.shockwaves.push({
          x: p.x,
          y: p.y,
          radius: 10,
          maxRadius: 112,
          life: 0.28,
          maxLife: 0.28,
          color: '#E03E48',
        });
        if (world.floatingTexts.length < 48) {
          world.floatingTexts.push({
            x: p.x,
            y: p.y - 26,
            text: '✦ PASO DEL CUERVO ✦',
            color: '#FF8590',
            life: 0.78,
            maxLife: 0.78,
            crit: true,
          });
        }
      }
    }
  }

  const dashAngle = Math.atan2(p.dodgeDirY, p.dodgeDirX);
  const dodgeColor = getDodgeColor(world);
  const perpX = -p.dodgeDirY;
  const perpY = p.dodgeDirX;

  for (const off of [-16, 0, 16]) {
    world.dashStreaks.push({
      x: p.x + perpX * off,
      y: p.y + perpY * off,
      angle: dashAngle,
      length: off === 0 ? 135 : 95,
      color: dodgeColor,
      life: 0.18,
      maxLife: 0.18,
    });
  }

  for (let i = 0; i < 8; i++) {
    const spread = (Math.random() - 0.5) * 0.45;
    const backAng = dashAngle + Math.PI + spread;
    const spd = 240 + Math.random() * 220;
    world.particles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(backAng) * spd,
      vy: Math.sin(backAng) * spd,
      size: 2.2 + Math.random() * 2.2,
      color: p.characterId === 'tsuki' && i % 2 === 0 ? '#14151C' : dodgeColor,
      life: 0.18,
      maxLife: 0.18,
    });
  }
}

export function updatePlayerTimersAndRegen(world: WorldState, dt: number): void {
  const p = world.player;
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - dt);
  if (world.shakeTime > 0) world.shakeTime = Math.max(0, world.shakeTime - dt);
  if (world.hitStopCooldown > 0) world.hitStopCooldown = Math.max(0, world.hitStopCooldown - dt);
  if (p.attackAnimTimer > 0) p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt);
  if (p.spinAnimTimer > 0) p.spinAnimTimer = Math.max(0, p.spinAnimTimer - dt);
  if (p.dodgeTimer > 0) p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
  if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  if (p.dashSlashReadyTimer > 0) p.dashSlashReadyTimer = Math.max(0, p.dashSlashReadyTimer - dt);
  if (p.perfectDodgeCooldown > 0) p.perfectDodgeCooldown = Math.max(0, p.perfectDodgeCooldown - dt);
  if (p.guaranteedCritTimer > 0) p.guaranteedCritTimer = Math.max(0, p.guaranteedCritTimer - dt);
  // Nota: `voidBladeTimer` se decrementa dentro de `updateTsukiSystems` para disparar el envaine + detonación de Cortes Latentes al llegar a 0.

  const chalice = world.passiveLevels.get('crimson_chalice') ?? 0;
  if (chalice > 0 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + chalice * 0.65 * dt);
  }
}

export function updatePlayerMovement(
  world: WorldState,
  dt: number,
  moveX: number,
  moveY: number,
  aimDirX?: number,
  aimDirY?: number
): void {
  const p = world.player;

  if (p.dodgeTimer > 0) {
    const progress = p.dodgeTimer / PLAYER_TIMINGS.dodgeDuration;
    const burstMult = 1.25 + 2.05 * progress;
    const dashSpeed = getMoveSpeed(world) * burstMult;
    p.vx = p.dodgeDirX * dashSpeed;
    p.vy = p.dodgeDirY * dashSpeed;
    if (world.bossArena?.active) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else {
      const resolved = resolveCathedralCollisions(p.x + p.vx * dt, p.y + p.vy * dt, 18, true);
      p.x = resolved.x;
      p.y = resolved.y;
    }
    if (p.characterId === 'jayce') {
      p.facingX = p.dodgeDirX;
      p.facingY = p.dodgeDirY;
    } else if (aimDirX !== undefined && aimDirY !== undefined) {
      p.facingX = aimDirX;
      p.facingY = aimDirY;
    } else {
      p.facingX = p.dodgeDirX;
      p.facingY = p.dodgeDirY;
    }
    p.isMoving = true;

    p.dodgeTrailTick -= dt;
    if (p.dodgeTrailTick <= 0) {
      p.dodgeTrailTick = 0.036;
      const dashAngle = Math.atan2(p.dodgeDirY, p.dodgeDirX);
      const dodgeColor = getDodgeColor(world);
      const perpX = -p.dodgeDirY;
      const perpY = p.dodgeDirX;
      const offset = (Math.random() - 0.5) * 24;
      world.dashStreaks.push({
        x: p.x - p.dodgeDirX * 18 + perpX * offset,
        y: p.y - p.dodgeDirY * 18 + perpY * offset,
        angle: dashAngle,
        length: 92 + Math.random() * 44,
        color: dodgeColor,
        life: 0.16,
        maxLife: 0.16,
      });
    }
    return;
  }

  const len = Math.hypot(moveX, moveY);
  const speed = getMoveSpeed(world);
  const targetVx = len > 0 ? (moveX / len) * speed : 0;
  const targetVy = len > 0 ? (moveY / len) * speed : 0;
  const rate = len > 0 ? 16 : 13;
  const blend = 1 - Math.exp(-rate * dt);
  p.vx += (targetVx - p.vx) * blend;
  p.vy += (targetVy - p.vy) * blend;

  const hasMouseAim = aimDirX !== undefined && aimDirY !== undefined;
  if (hasMouseAim) {
    p.facingX = aimDirX;
    p.facingY = aimDirY;
  }

  const curSpeed = Math.hypot(p.vx, p.vy);
  p.isMoving = curSpeed > 14;
  if (curSpeed > 1) {
    if (world.bossArena?.active) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else {
      const resolved = resolveCathedralCollisions(p.x + p.vx * dt, p.y + p.vy * dt, 18, true);
      p.x = resolved.x;
      p.y = resolved.y;
    }
    if (!hasMouseAim && len > 0) {
      p.facingX = moveX / len;
      p.facingY = moveY / len;
    }
    p.walkAnim += dt * (curSpeed / Math.max(1, speed)) * 11.5;

    // Plumas negras cayendo suavemente al correr con Tsuki
    if (p.characterId === 'tsuki' && curSpeed > 60) {
      p.featherTick -= dt;
      if (p.featherTick <= 0) {
        p.featherTick = p.voidBladeTimer > 0 ? 0.16 : 0.42;
        spawnCrowFeathers(world, p.x, p.y, 1);
      }
    }
  }
}
