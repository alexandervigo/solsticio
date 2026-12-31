import { DEFAULT_SKIN_IDS, getSkinDef } from '../catalog';
import { getUltimateTimings, PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import { getAreaMult } from '../systems/stats';
import type { RenderState3D } from './types';

/**
 * Construye el snapshot RenderState3D reutilizando contenedores internos
 * para minimizar asignaciones por frame en el puente simulación -> Three.js.
 */
export class RenderStateBuilder {
  private readonly state: RenderState3D = {
    elapsed: 0,
    tier: 2,
    shakeX: 0,
    shakeY: 0,
    player: {
      characterId: 'vaelen',
      skinId: DEFAULT_SKIN_IDS.vaelen,
      x: 0,
      y: 0,
      facingX: 1,
      facingY: 0,
      walkPhase: 0,
      isMoving: false,
      attackProgress: 0,
      attackAnimKind: 'normal',
      attackComboStep: 0,
      spinProgress: 0,
      dodgeProgress: 0,
      ultProgress: 0,
      ultReady: false,
      voidBladeActive: false,
      voidBladeProgress: 0,
      voltBodyActive: false,
      guaranteedCrit: false,
      dashSlashReady: false,
      moveForwardDot: 1,
      moveRightDot: 0,
      moveSpeedRatio: 0,
      targetDist: 0,
      hitDirLocalX: 0,
      hitDirLocalZ: -1,
      lanternLevel: 0,
      hurtFlash: false,
      accentColor: '#C89B54',
    },
    ultimate: null,
    telegraphs: [],
    altars: [],
    ritualPillars: [],
    bossPortal: null,
    bossArena: null,
    bossIntro: null,
    victoryCinematic: null,
    orbs: [],
    thrownFlasks: [],
    beams: [],
    vortices: [],
    alchemySeals: [],
    shadowClones: [],
    heavenlyScythes: [],
    dashStreaks: [],
    groundScars: [],
    crowFeathers: [],
    particles: [],
    enemies: [],
    projectiles: [],
    slashes: [],
    fireZones: [],
    shockwaves: [],
    bolts: [],
    gems: [],
    pickups: [],
    braziers: [],
  };

  public build(world: WorldState, shakeX: number, shakeY: number): RenderState3D {
    const s = this.state;
    const p = world.player;
    const activeSkin = getSkinDef(p.characterId, p.skinId);

    s.elapsed = world.elapsed;
    s.tier = world.tier;
    s.shakeX = shakeX;
    s.shakeY = shakeY;

    s.player.characterId = p.characterId;
    s.player.skinId = activeSkin.id;
    s.player.x = p.x;
    s.player.y = p.y;
    s.player.facingX = p.facingX;
    s.player.facingY = p.facingY;
    s.player.walkPhase = p.walkAnim;
    s.player.isMoving = p.isMoving;
    const attackAnimDur = p.characterId === 'jayce' ? 0.74 : PLAYER_TIMINGS.attackAnimDuration;
    s.player.attackProgress =
      p.attackAnimTimer > 0 ? Math.min(1, p.attackAnimTimer / attackAnimDur) : 0;
    s.player.attackAnimKind = p.attackAnimKind;
    s.player.attackComboStep = p.attackComboStep;
    s.player.spinProgress =
      p.spinAnimTimer > 0 ? p.spinAnimTimer / PLAYER_TIMINGS.spinAnimDuration : 0;
    s.player.dodgeProgress =
      p.dodgeTimer > 0 ? p.dodgeTimer / PLAYER_TIMINGS.dodgeDuration : 0;
    const ultDuration = getUltimateTimings(p.characterId).duration;
    s.player.ultProgress =
      p.ultTimer > 0 ? 1 - p.ultTimer / ultDuration : 0;
    s.player.ultReady = p.ultCharge >= 100;
    s.player.voidBladeActive = p.voidBladeTimer > 0;
    s.player.voidBladeProgress = Math.min(1, p.voidBladeTimer / 5.0);
    s.player.voltBodyActive = p.voltBodyTimer > 0 || p.stormOverloadTimer > 0;
    s.player.guaranteedCrit = p.guaranteedCritTimer > 0;
    s.player.dashSlashReady = p.dashSlashReadyTimer > 0;
    const speedLen = Math.hypot(p.vx, p.vy);
    const faceLen = Math.hypot(p.facingX, p.facingY) || 1;
    const fx = p.facingX / faceLen;
    const fy = p.facingY / faceLen;
    s.player.moveForwardDot = speedLen > 12 ? (p.vx * fx + p.vy * fy) / speedLen : 1;
    // Perpendicular derecha en pantalla (para inclinación lateral estilo Hades al strafear A/D)
    s.player.moveRightDot = speedLen > 12 ? (p.vx * -fy + p.vy * fx) / speedLen : 0;
    // #6 Stride Warping: ratio real de velocidad respecto a la velocidad base de carrera (~220 px/s)
    s.player.moveSpeedRatio = p.isMoving ? Math.min(1.85, speedLen / 215) : 0;

    // #10 Motion Warping & #13 Active Ragdoll: encontrar enemigo más cercano al frente (distancia) y atacante más cercano (dirección golpe)
    let nearestFrontDistPx = 0;
    let bestFrontScore = Infinity;
    let nearestHitDistSq = Infinity;
    let hitLocalX = 0;
    let hitLocalZ = -1;
    for (let i = 0; i < world.enemies.length; i++) {
      const en = world.enemies[i];
      const dx = en.x - p.x;
      const dy = en.y - p.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < 1) continue;
      if (dSq < nearestHitDistSq) {
        nearestHitDistSq = dSq;
        const d = Math.sqrt(dSq);
        // Vector desde atacante hacia el jugador (dirección en que empuja el golpe) en espacio local del jugador
        const pushX = -dx / d;
        const pushY = -dy / d;
        // +Z local = frente (fx, fy), +X local = derecha (-fy, fx)
        hitLocalZ = pushX * fx + pushY * fy;
        hitLocalX = pushX * -fy + pushY * fx;
      }
      if (dSq < 260 * 260) {
        const d = Math.sqrt(dSq);
        const dot = (dx * fx + dy * fy) / d;
        if (dot > 0.25 && d < bestFrontScore) {
          bestFrontScore = d;
          nearestFrontDistPx = d;
        }
      }
    }
    s.player.targetDist = nearestFrontDistPx * 0.025; // en unidades 3D (WORLD_SCALE)
    s.player.hitDirLocalX = hitLocalX;
    s.player.hitDirLocalZ = hitLocalZ;
    s.player.lanternLevel =
      p.characterId === 'tsuki' ? (world.weaponLevels.get('soul_lantern') ?? 0) : 0;
    s.player.hurtFlash =
      p.hurtFlashTimer > 0 && Math.floor(p.hurtFlashTimer * 18) % 2 === 0;
    s.player.accentColor = activeSkin.accentColor;

    s.ultimate =
      p.ultTimer > 0
        ? {
            characterId: p.characterId,
            progress: 1 - p.ultTimer / ultDuration,
            detonated: p.ultDetonated,
            facingAngle: Math.atan2(p.facingY, p.facingX),
            anchorX: p.ultAnchorX,
            anchorY: p.ultAnchorY,
            anchorAngle: p.ultAnchorAngle,
          }
        : null;

    s.telegraphs.length = 0;
    for (const tg of world.telegraphs) {
      s.telegraphs.push({
        x: tg.x,
        y: tg.y,
        radius: tg.radius,
        progress: 1 - tg.timer / tg.maxTimer,
      });
    }

    s.altars.length = 0;
    for (const a of world.altars) {
      s.altars.push({
        x: a.x,
        y: a.y,
        radius: a.radius,
        progress: a.progress,
      });
    }

    s.ritualPillars.length = 0;
    if (world.ritualPillars.length > 0) {
      let cx = 0;
      let cy = 0;
      for (const rp of world.ritualPillars) {
        cx += rp.x;
        cy += rp.y;
      }
      cx /= world.ritualPillars.length;
      cy /= world.ritualPillars.length;
      const pxTarget = world.bossPortal ? world.bossPortal.x : cx;
      const pyTarget = world.bossPortal ? world.bossPortal.y : cy;
      for (const rp of world.ritualPillars) {
        s.ritualPillars.push({
          id: rp.id,
          x: rp.x,
          y: rp.y,
          radius: rp.radius,
          progress: rp.progress,
          ignited: rp.ignited,
          portalX: pxTarget,
          portalY: pyTarget,
        });
      }
    }

    s.bossPortal = world.bossPortal
      ? {
          x: world.bossPortal.x,
          y: world.bossPortal.y,
          radius: world.bossPortal.radius,
          openProgress: world.bossPortal.openProgress,
        }
      : null;

    s.bossArena = world.bossArena
      ? {
          active: world.bossArena.active,
          centerX: world.bossArena.centerX,
          centerY: world.bossArena.centerY,
          radius: world.bossArena.radius,
        }
      : null;

    s.bossIntro =
      world.bossIntro && world.bossIntro.active
        ? {
            active: true,
            progress: Math.min(1, world.bossIntro.elapsed / world.bossIntro.duration),
            elapsed: world.bossIntro.elapsed,
            duration: world.bossIntro.duration,
            bossX: world.bossIntro.bossX,
            bossY: world.bossIntro.bossY,
            playerX: world.bossIntro.playerX,
            playerY: world.bossIntro.playerY,
          }
        : null;

    s.victoryCinematic =
      world.victoryCinematic && world.victoryCinematic.active
        ? {
            active: true,
            elapsed: world.victoryCinematic.elapsed,
            duration: world.victoryCinematic.duration,
            bossX: world.victoryCinematic.bossX,
            bossY: world.victoryCinematic.bossY,
            bossAngle: world.victoryCinematic.bossAngle,
          }
        : null;

    // Orbs (Lyra: orbs, Jayce: ego_aegis)
    s.orbs.length = 0;
    const orbLvl = world.weaponLevels.get('orbs') ?? 0;
    const aegisLvl = world.weaponLevels.get('ego_aegis') ?? 0;
    if (orbLvl > 0) {
      const evolved = world.evolvedWeapons.has('orbs');
      const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
      const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * getAreaMult(world);
      for (let i = 0; i < count; i++) {
        const a = p.orbAngle + (Math.PI * 2 * i) / count;
        s.orbs.push({ x: p.x + Math.cos(a) * orbitR, y: p.y + Math.sin(a) * orbitR, evolved, kind: 'arcane' });
      }
    } else if (aegisLvl > 0) {
      const evolved = world.evolvedWeapons.has('ego_aegis');
      const count = evolved ? 5 : Math.min(4, 1 + aegisLvl);
      const orbitR = (evolved ? 114 : 78 + aegisLvl * 6) * getAreaMult(world);
      for (let i = 0; i < count; i++) {
        const a = p.orbAngle + (Math.PI * 2 * i) / count;
        s.orbs.push({ x: p.x + Math.cos(a) * orbitR, y: p.y + Math.sin(a) * orbitR, evolved, kind: 'electric' });
      }
    }

    s.thrownFlasks.length = 0;
    for (const f of world.thrownFlasks) {
      s.thrownFlasks.push({ x: f.x, y: f.y, height: f.height, progress: f.progress });
    }

    s.beams.length = 0;
    for (const b of world.beams) {
      s.beams.push({
        x: b.x,
        y: b.y,
        angle: b.angle,
        length: b.length,
        width: b.width,
        alpha: b.life / b.maxLife,
        evolved: b.evolved,
        style: b.style,
        colorOuter: b.colorOuter,
        colorCore: b.colorCore,
      });
    }

    s.vortices.length = 0;
    for (const v of world.vortices) {
      s.vortices.push({
        x: v.x,
        y: v.y,
        radius: v.radius,
        alpha: Math.min(1, v.life / Math.min(0.6, v.maxLife)),
        evolved: v.evolved,
      });
    }

    s.alchemySeals.length = 0;
    for (const a of world.alchemySeals) {
      s.alchemySeals.push({
        x: a.x,
        y: a.y,
        radius: a.radius,
        alpha: Math.min(1, a.life / Math.min(0.9, a.maxLife)),
        evolved: a.evolved,
      });
    }

    s.shadowClones.length = 0;
    for (const c of world.shadowClones) {
      s.shadowClones.push({
        x: c.x,
        y: c.y,
        angle: c.angle,
        alpha: Math.min(1, c.life / Math.min(0.28, c.maxLife)),
        evolved: c.evolved,
        spinning: c.spinTimer > 0,
      });
    }

    s.heavenlyScythes.length = 0;
    for (const hs of world.heavenlyScythes) {
      if (hs.delay > 0) continue;
      s.heavenlyScythes.push({
        x: hs.x,
        y: hs.y,
        angle: hs.angle,
        progress: Math.min(1, hs.elapsed / hs.duration),
      });
    }

    s.dashStreaks.length = 0;
    for (const ds of world.dashStreaks) {
      s.dashStreaks.push({
        x: ds.x,
        y: ds.y,
        angle: ds.angle,
        length: ds.length,
        color: ds.color,
        alpha: ds.life / ds.maxLife,
      });
    }

    s.groundScars.length = 0;
    for (const gs of world.groundScars) {
      s.groundScars.push({
        x: gs.x,
        y: gs.y,
        angle: gs.angle,
        length: gs.length,
        color: gs.color,
        alpha: gs.life / gs.maxLife,
      });
    }

    s.crowFeathers.length = 0;
    for (const cf of world.crowFeathers) {
      s.crowFeathers.push({
        x: cf.x,
        y: cf.y,
        height: cf.height,
        rot: cf.rot,
        alpha: Math.min(1, cf.life / Math.min(0.4, cf.maxLife)),
      });
    }

    s.particles.length = 0;
    for (const pt of world.particles) {
      s.particles.push({
        x: pt.x,
        y: pt.y,
        color: pt.color,
        size: pt.size,
        alpha: pt.life / pt.maxLife,
      });
    }

    s.enemies.length = 0;
    for (const e of world.enemies) {
      const animDur = e.bossAnimDuration ?? 0.5;
      const animProg =
        e.bossAnimTimer && e.bossAnimTimer > 0 && animDur > 0
          ? Math.max(0, Math.min(1, 1 - e.bossAnimTimer / animDur))
          : 0;
      s.enemies.push({
        id: e.id,
        kind: e.kind,
        x: e.x,
        y: e.y,
        hitFlash: e.hitFlash > 0,
        bossAnimKind: e.bossAnimKind,
        bossAnimProgress: animProg,
        bossDashDirX: e.bossDashDirX,
        bossDashDirY: e.bossDashDirY,
        bossDashing: e.bossDashing,
        ashMarked: Boolean(e.ashMarkTimer && e.ashMarkTimer > 0),
        ashMarkEvolved: Boolean(e.ashMarkEvolved),
        oniExposed: Boolean(e.oniExposedTimer && e.oniExposedTimer > 0),
        voidCutStacks: e.voidCutStacks ?? 0,
      });
    }

    s.projectiles.length = 0;
    for (const pr of world.projectiles) {
      s.projectiles.push({
        x: pr.x,
        y: pr.y,
        vx: pr.vx,
        vy: pr.vy,
        radius: pr.radius,
        color: pr.color,
        fromEnemy: pr.fromEnemy,
        isWave: Boolean(pr.isWave),
        visual: pr.visual,
      });
    }

    s.slashes.length = 0;
    for (const sl of world.slashes) {
      s.slashes.push({
        x: sl.x,
        y: sl.y,
        angle: sl.angle,
        radius: sl.radius,
        arc: sl.arc,
        alpha: sl.life / sl.maxLife,
        evolved: sl.evolved,
        style: sl.style,
        outerColor: sl.outerColor,
        innerColor: sl.innerColor,
      });
    }

    s.fireZones.length = 0;
    for (const f of world.fireZones) {
      s.fireZones.push({
        x: f.x,
        y: f.y,
        radius: f.radius,
        alpha: f.life / f.maxLife,
        color: f.color ?? '#FF4518',
      });
    }

    s.shockwaves.length = 0;
    for (const sw of world.shockwaves) {
      s.shockwaves.push({
        x: sw.x,
        y: sw.y,
        radius: sw.radius,
        alpha: sw.life / sw.maxLife,
        color: sw.color,
        style: sw.style,
      });
    }

    s.bolts.length = 0;
    for (const b of world.bolts) {
      s.bolts.push({ x: b.x, y: b.y, alpha: b.life / b.maxLife, seed: b.seed });
    }

    s.gems.length = 0;
    for (const g of world.gems) {
      s.gems.push({ x: g.x, y: g.y, tier: g.tier });
    }

    s.pickups.length = 0;
    for (const pk of world.pickups) {
      s.pickups.push({ x: pk.x, y: pk.y, kind: pk.kind, bob: pk.bob });
    }

    s.braziers.length = 0;
    for (const b of world.braziers) {
      s.braziers.push({ x: b.x, y: b.y, hitFlash: b.hitFlash > 0 });
    }

    return s;
  }
}
