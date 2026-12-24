import { ULTIMATE_NAMES } from '../catalog';
import { resolveCathedralCollisions } from '../core/cathedralLayout';
import type { Enemy, Gem } from '../core/entities';
import type { WorldState } from '../core/worldState';
import {
  damagePlayer,
  spawnParticles,
  triggerShake,
  type CombatContext,
} from './combatSystem';

function handleEnemyDeath(world: WorldState, combat: CombatContext, e: Enemy): void {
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
    world.gems[0].value += e.xpValue;
  }

  if (e.kind === 'miniboss') {
    world.pickups.push({ x: e.x, y: e.y, kind: 'chest', value: 1, bob: 0 });
    triggerShake(world, 0.18, 6);
  }

  if (e.kind === 'boss') {
    combat.sound.setBossMusic(false);
    if (!world.endlessMode) {
      triggerShake(world, 0.3, 9);
      combat.onRunEnd(true);
    }
  }
}

export function updateEnemies(world: WorldState, dt: number, combat: CombatContext): void {
  const px = world.player.x;
  const py = world.player.y;

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    if (e.hitFlash > 0) e.hitFlash -= dt;

    if (e.hp <= 0) {
      handleEnemyDeath(world, combat, e);
      world.enemies.splice(i, 1);
      if (world.paused) return;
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

    const moveFactor = e.kind === 'cultist' && dist < 240 ? 0.35 : 1;
    const nx = e.x + ((dx / dist) * e.speed * moveFactor + e.vx) * dt;
    const ny = e.y + ((dy / dist) * e.speed * moveFactor + e.vy) * dt;
    const isFloating = e.kind === 'wisp' || e.kind === 'wraith';
    const resolved = resolveCathedralCollisions(nx, ny, e.radius * 0.72, !isFloating);
    e.x = resolved.x;
    e.y = resolved.y;
    const drag = Math.pow(0.04, dt);
    e.vx *= drag;
    e.vy *= drag;

    // Ataques a distancia y telegrafiados de cultista, campeones y jefe
    if (e.kind === 'cultist' || e.kind === 'boss' || e.kind === 'miniboss') {
      e.shootTimer -= dt;
      if (e.shootTimer <= 0 && dist < 540) {
        if (e.kind === 'cultist') {
          e.shootTimer = 3.2;
          const ang = Math.atan2(dy, dx);
          world.projectiles.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(ang) * 195,
            vy: Math.sin(ang) * 195,
            radius: 6,
            damage: 12,
            pierce: 1,
            life: 3.0,
            maxLife: 3.0,
            color: '#E11D48',
            fromEnemy: true,
            hitIds: new Set(),
          });
        } else if (e.kind === 'miniboss') {
          e.shootTimer = 3.6;
          world.telegraphs.push({
            x: px + world.player.vx * 0.25,
            y: py + world.player.vy * 0.25,
            radius: 92,
            timer: 0.85,
            maxTimer: 0.85,
            damage: 24,
          });
        } else {
          e.shootTimer = 2.6;
          const ringCount = 10;
          const baseAng = Math.atan2(dy, dx);
          for (let k = 0; k < ringCount; k++) {
            const a = baseAng + (Math.PI * 2 * k) / ringCount;
            world.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 185,
              vy: Math.sin(a) * 185,
              radius: 7,
              damage: 16,
              pierce: 1,
              life: 3.4,
              maxLife: 3.4,
              color: '#FB7185',
              fromEnemy: true,
              hitIds: new Set(),
            });
          }
          world.telegraphs.push({
            x: px + world.player.vx * 0.22,
            y: py + world.player.vy * 0.22,
            radius: 108,
            timer: 0.9,
            maxTimer: 0.9,
            damage: 30,
          });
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
