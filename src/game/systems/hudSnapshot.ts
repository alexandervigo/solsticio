import { PASSIVES, WEAPONS } from '../catalog';
import { PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import { getBossName, getPassiveText, getUltimateText, getWeaponText } from '../i18n';
import type { HudSnapshot, ScreenProjector } from '../types';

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
    ultName: getUltimateText(p.characterId).name,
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
      const wText = getWeaponText(id);
      const maxCd = id === 'orbs' ? 0 : (world.weaponCooldownMax.get(id) ?? 0);
      const remCd = id === 'orbs' ? 0 : Math.max(0, world.weaponTimers.get(id) ?? 0);
      const cdRatio = maxCd > 0.05 ? Math.max(0, Math.min(1, remCd / maxCd)) : 0;
      return {
        id,
        icon: evolved ? def.evolvedIcon ?? def.icon : def.icon,
        name: evolved ? wText.evolvedName ?? wText.name : wText.name,
        level,
        maxLevel: def.maxLevel,
        evolved,
        cdRatio,
      };
    }),
    passives: Array.from(world.passiveLevels.entries()).map(([id, level]) => ({
      id,
      icon: PASSIVES[id].icon,
      name: getPassiveText(id).name,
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
        dx,
        dy,
        dist,
        screenX: projected.x,
        screenY: projected.y,
        offscreen,
      };
    })(),
    portal: (() => {
      if (world.bossArena?.active) return null;
      const openPortal = world.bossPortal && !world.bossPortal.entered ? world.bossPortal : null;
      let targetX: number | null = null;
      let targetY: number | null = null;
      let kind: 'portal' | 'ritual' = 'portal';

      if (openPortal) {
        targetX = openPortal.x;
        targetY = openPortal.y;
        kind = 'portal';
      } else if (world.ritualPillars.length > 0) {
        let bestDistSq = Infinity;
        for (const pillar of world.ritualPillars) {
          if (pillar.ignited) continue;
          const dSq = (pillar.x - p.x) ** 2 + (pillar.y - p.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            targetX = pillar.x;
            targetY = pillar.y;
          }
        }
        kind = 'ritual';
      }

      if (targetX === null || targetY === null) return null;
      const dx = targetX - p.x;
      const dy = targetY - p.y;
      const dist = Math.round(Math.hypot(dx, dy) / 40);
      const projected = projector
        ? projector(targetX, targetY, 1.4)
        : { x: w * 0.5 + dx, y: h * 0.5 + dy };
      const offscreen =
        projected.x < 36 || projected.x > w - 36 || projected.y < 36 || projected.y > h - 36;
      return {
        kind,
        dx,
        dy,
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
      const bossKind = boss.kind === 'miniboss' ? 'miniboss' : 'boss';
      return {
        kind: bossKind,
        name: getBossName(bossKind),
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
