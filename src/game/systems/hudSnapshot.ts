import { PASSIVES, ULTIMATE_NAMES, WEAPONS } from '../catalog';
import { PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import type { ScreenProjector } from '../render/renderer2d';
import type { HudSnapshot } from '../types';

export function buildHudSnapshot(
  world: WorldState,
  projector?: ScreenProjector,
  pendingUpgrades = 0
): HudSnapshot {
  const p = world.player;
  const boss = world.enemies.find((e) => e.kind === 'boss' || e.kind === 'miniboss') ?? null;
  const altar = world.altars[0] ?? null;
  const w = world.viewportWidth;
  const h = world.viewportHeight;

  return {
    hp: Math.ceil(p.hp),
    maxHp: Math.ceil(p.maxHp),
    dodgeReady: Math.max(0, Math.min(1, 1 - p.dodgeCooldown / PLAYER_TIMINGS.dodgeCooldownMax)),
    ultCharge: Math.round(p.ultCharge),
    ultActive: p.ultTimer > 0,
    ultName: ULTIMATE_NAMES[p.characterId].name,
    xp: p.xp,
    xpNext: p.xpNext,
    level: p.level,
    elapsed: world.elapsed,
    kills: world.kills,
    gold: world.runGold,
    fps: world.currentFps,
    tier: world.tier,
    pendingUpgrades,
    weapons: Array.from(world.weaponLevels.entries()).map(([id, level]) => {
      const evolved = world.evolvedWeapons.has(id);
      const def = WEAPONS[id];
      return {
        id,
        icon: evolved ? def.evolvedIcon ?? def.icon : def.icon,
        name: evolved ? def.evolvedName ?? def.name : def.name,
        level,
        maxLevel: def.maxLevel,
        evolved,
      };
    }),
    passives: Array.from(world.passiveLevels.entries()).map(([id, level]) => ({
      id,
      icon: PASSIVES[id].icon,
      name: PASSIVES[id].name,
      level,
      maxLevel: PASSIVES[id].maxLevel,
    })),
    altar: (() => {
      if (!altar) return null;
      const dx = altar.x - p.x;
      const dy = altar.y - p.y;
      const dist = Math.round(Math.hypot(dx, dy) / 40);
      const projected = projector
        ? projector(altar.x, altar.y, 1.2)
        : { x: w * 0.5 + dx, y: h * 0.5 + dy };
      const offscreen =
        projected.x < 36 || projected.x > w - 36 || projected.y < 36 || projected.y > h - 36;
      return {
        progress: altar.progress,
        dist,
        screenX: projected.x,
        screenY: projected.y,
        offscreen,
      };
    })(),
    boss: (() => {
      if (!boss) return null;
      const dx = boss.x - p.x;
      const dy = boss.y - p.y;
      const dist = Math.round(Math.hypot(dx, dy) / 40);
      const projected = projector
        ? projector(boss.x, boss.y, 1.5)
        : { x: w * 0.5 + dx, y: h * 0.5 + dy };
      const offscreen =
        projected.x < 36 || projected.x > w - 36 || projected.y < 36 || projected.y > h - 36;
      return {
        name: boss.name ?? 'Jefe',
        hp: Math.max(0, boss.hp),
        maxHp: boss.maxHp,
        dx,
        dy,
        dist,
        screenX: projected.x,
        screenY: projected.y,
        offscreen,
      };
    })(),
  };
}
