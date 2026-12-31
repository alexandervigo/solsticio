import { DEFAULT_SKIN_IDS, getSkinDef } from '../catalog';
import { getAreaMult } from '../core/stats';
import { getUltimateTimings, PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import type { RenderState3D } from './types';

/**
 * Construye el snapshot RenderState3D con pools prealocados in-place
 * (cero alocaciones por frame en estado estacionario en el puente simulación -> Three.js).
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

  // Contenedores singulares prealocados (evitan literales nuevos cada frame)
  private readonly ultimateBuf: NonNullable<RenderState3D['ultimate']> = {
    characterId: 'vaelen',
    progress: 0,
    detonated: false,
    facingAngle: 0,
    anchorX: 0,
    anchorY: 0,
    anchorAngle: 0,
  };
  private readonly bossPortalBuf: NonNullable<RenderState3D['bossPortal']> = {
    x: 0,
    y: 0,
    radius: 0,
    openProgress: 0,
  };
  private readonly bossArenaBuf: NonNullable<RenderState3D['bossArena']> = {
    active: false,
    centerX: 0,
    centerY: 0,
    radius: 0,
  };
  private readonly bossIntroBuf: NonNullable<RenderState3D['bossIntro']> = {
    active: false,
    progress: 0,
    elapsed: 0,
    duration: 1,
    bossX: 0,
    bossY: 0,
    playerX: 0,
    playerY: 0,
  };
  private readonly victoryCinematicBuf: NonNullable<RenderState3D['victoryCinematic']> = {
    active: false,
    elapsed: 0,
    duration: 1,
    bossX: 0,
    bossY: 0,
    bossAngle: 0,
  };

  // Pools de respaldo crecientes por lista: cada slot se crea una sola vez y se muta in-place
  private readonly telegraphPool: RenderState3D['telegraphs'] = [];
  private readonly altarPool: RenderState3D['altars'] = [];
  private readonly ritualPillarPool: RenderState3D['ritualPillars'] = [];
  private readonly orbPool: RenderState3D['orbs'] = [];
  private readonly flaskPool: RenderState3D['thrownFlasks'] = [];
  private readonly beamPool: RenderState3D['beams'] = [];
  private readonly vortexPool: RenderState3D['vortices'] = [];
  private readonly sealPool: RenderState3D['alchemySeals'] = [];
  private readonly clonePool: RenderState3D['shadowClones'] = [];
  private readonly scythePool: RenderState3D['heavenlyScythes'] = [];
  private readonly dashStreakPool: RenderState3D['dashStreaks'] = [];
  private readonly groundScarPool: RenderState3D['groundScars'] = [];
  private readonly crowFeatherPool: RenderState3D['crowFeathers'] = [];
  private readonly particlePool: RenderState3D['particles'] = [];
  private readonly enemyPool: RenderState3D['enemies'] = [];
  private readonly projectilePool: RenderState3D['projectiles'] = [];
  private readonly slashPool: RenderState3D['slashes'] = [];
  private readonly fireZonePool: RenderState3D['fireZones'] = [];
  private readonly shockwavePool: RenderState3D['shockwaves'] = [];
  private readonly boltPool: RenderState3D['bolts'] = [];
  private readonly gemPool: RenderState3D['gems'] = [];
  private readonly pickupPool: RenderState3D['pickups'] = [];
  private readonly brazierPool: RenderState3D['braziers'] = [];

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
    const ultDuration = Math.max(1e-4, getUltimateTimings(p.characterId).duration);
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

    if (p.ultTimer > 0) {
      const u = this.ultimateBuf;
      u.characterId = p.characterId;
      u.progress = 1 - p.ultTimer / ultDuration;
      u.detonated = p.ultDetonated;
      u.facingAngle = Math.atan2(p.facingY, p.facingX);
      u.anchorX = p.ultAnchorX;
      u.anchorY = p.ultAnchorY;
      u.anchorAngle = p.ultAnchorAngle;
      s.ultimate = u;
    } else {
      s.ultimate = null;
    }

    let count = 0;
    for (let i = 0; i < world.telegraphs.length; i++) {
      const tg = world.telegraphs[i];
      let slot = this.telegraphPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, radius: 0, progress: 0 };
        this.telegraphPool[count] = slot;
      }
      slot.x = tg.x;
      slot.y = tg.y;
      slot.radius = tg.radius;
      slot.progress = 1 - tg.timer / Math.max(1e-4, tg.maxTimer);
      s.telegraphs[count++] = slot;
    }
    s.telegraphs.length = count;

    count = 0;
    for (let i = 0; i < world.altars.length; i++) {
      const a = world.altars[i];
      let slot = this.altarPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, radius: 0, progress: 0 };
        this.altarPool[count] = slot;
      }
      slot.x = a.x;
      slot.y = a.y;
      slot.radius = a.radius;
      slot.progress = a.progress;
      s.altars[count++] = slot;
    }
    s.altars.length = count;

    count = 0;
    if (world.ritualPillars.length > 0) {
      let cx = 0;
      let cy = 0;
      for (let i = 0; i < world.ritualPillars.length; i++) {
        cx += world.ritualPillars[i].x;
        cy += world.ritualPillars[i].y;
      }
      cx /= world.ritualPillars.length;
      cy /= world.ritualPillars.length;
      const pxTarget = world.bossPortal ? world.bossPortal.x : cx;
      const pyTarget = world.bossPortal ? world.bossPortal.y : cy;
      for (let i = 0; i < world.ritualPillars.length; i++) {
        const rp = world.ritualPillars[i];
        let slot = this.ritualPillarPool[count];
        if (!slot) {
          slot = { id: rp.id, x: 0, y: 0, radius: 0, progress: 0, ignited: false, portalX: 0, portalY: 0 };
          this.ritualPillarPool[count] = slot;
        }
        slot.id = rp.id;
        slot.x = rp.x;
        slot.y = rp.y;
        slot.radius = rp.radius;
        slot.progress = rp.progress;
        slot.ignited = rp.ignited;
        slot.portalX = pxTarget;
        slot.portalY = pyTarget;
        s.ritualPillars[count++] = slot;
      }
    }
    s.ritualPillars.length = count;

    if (world.bossPortal) {
      const bp = this.bossPortalBuf;
      bp.x = world.bossPortal.x;
      bp.y = world.bossPortal.y;
      bp.radius = world.bossPortal.radius;
      bp.openProgress = world.bossPortal.openProgress;
      s.bossPortal = bp;
    } else {
      s.bossPortal = null;
    }

    if (world.bossArena) {
      const ba = this.bossArenaBuf;
      ba.active = world.bossArena.active;
      ba.centerX = world.bossArena.centerX;
      ba.centerY = world.bossArena.centerY;
      ba.radius = world.bossArena.radius;
      s.bossArena = ba;
    } else {
      s.bossArena = null;
    }

    if (world.bossIntro && world.bossIntro.active) {
      const bi = this.bossIntroBuf;
      bi.active = true;
      bi.progress = Math.min(1, world.bossIntro.elapsed / Math.max(1e-4, world.bossIntro.duration));
      bi.elapsed = world.bossIntro.elapsed;
      bi.duration = world.bossIntro.duration;
      bi.bossX = world.bossIntro.bossX;
      bi.bossY = world.bossIntro.bossY;
      bi.playerX = world.bossIntro.playerX;
      bi.playerY = world.bossIntro.playerY;
      s.bossIntro = bi;
    } else {
      s.bossIntro = null;
    }

    if (world.victoryCinematic && world.victoryCinematic.active) {
      const vc = this.victoryCinematicBuf;
      vc.active = true;
      vc.elapsed = world.victoryCinematic.elapsed;
      vc.duration = world.victoryCinematic.duration;
      vc.bossX = world.victoryCinematic.bossX;
      vc.bossY = world.victoryCinematic.bossY;
      vc.bossAngle = world.victoryCinematic.bossAngle;
      s.victoryCinematic = vc;
    } else {
      s.victoryCinematic = null;
    }

    // Orbs (Lyra: orbs, Jayce: ego_aegis)
    count = 0;
    const orbLvl = world.weaponLevels.get('orbs') ?? 0;
    const aegisLvl = world.weaponLevels.get('ego_aegis') ?? 0;
    if (orbLvl > 0) {
      const evolved = world.evolvedWeapons.has('orbs');
      const orbCount = evolved ? 6 : Math.min(5, 1 + orbLvl);
      const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * getAreaMult(world);
      for (let i = 0; i < orbCount; i++) {
        const a = p.orbAngle + (Math.PI * 2 * i) / orbCount;
        let slot = this.orbPool[count];
        if (!slot) {
          slot = { x: 0, y: 0, evolved: false, kind: 'arcane' };
          this.orbPool[count] = slot;
        }
        slot.x = p.x + Math.cos(a) * orbitR;
        slot.y = p.y + Math.sin(a) * orbitR;
        slot.evolved = evolved;
        slot.kind = 'arcane';
        s.orbs[count++] = slot;
      }
    } else if (aegisLvl > 0) {
      const evolved = world.evolvedWeapons.has('ego_aegis');
      const orbCount = evolved ? 5 : Math.min(4, 1 + aegisLvl);
      const orbitR = (evolved ? 114 : 78 + aegisLvl * 6) * getAreaMult(world);
      for (let i = 0; i < orbCount; i++) {
        const a = p.orbAngle + (Math.PI * 2 * i) / orbCount;
        let slot = this.orbPool[count];
        if (!slot) {
          slot = { x: 0, y: 0, evolved: false, kind: 'electric' };
          this.orbPool[count] = slot;
        }
        slot.x = p.x + Math.cos(a) * orbitR;
        slot.y = p.y + Math.sin(a) * orbitR;
        slot.evolved = evolved;
        slot.kind = 'electric';
        s.orbs[count++] = slot;
      }
    }
    s.orbs.length = count;

    count = 0;
    for (let i = 0; i < world.thrownFlasks.length; i++) {
      const f = world.thrownFlasks[i];
      let slot = this.flaskPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, height: 0, progress: 0 };
        this.flaskPool[count] = slot;
      }
      slot.x = f.x;
      slot.y = f.y;
      slot.height = f.height;
      slot.progress = f.progress;
      s.thrownFlasks[count++] = slot;
    }
    s.thrownFlasks.length = count;

    count = 0;
    for (let i = 0; i < world.beams.length; i++) {
      const b = world.beams[i];
      let slot = this.beamPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, angle: 0, length: 0, width: 0, alpha: 0, evolved: false };
        this.beamPool[count] = slot;
      }
      slot.x = b.x;
      slot.y = b.y;
      slot.angle = b.angle;
      slot.length = b.length;
      slot.width = b.width;
      slot.alpha = b.life / Math.max(1e-4, b.maxLife);
      slot.evolved = b.evolved;
      slot.style = b.style;
      slot.colorOuter = b.colorOuter;
      slot.colorCore = b.colorCore;
      s.beams[count++] = slot;
    }
    s.beams.length = count;

    count = 0;
    for (let i = 0; i < world.vortices.length; i++) {
      const v = world.vortices[i];
      let slot = this.vortexPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, radius: 0, alpha: 0, evolved: false };
        this.vortexPool[count] = slot;
      }
      slot.x = v.x;
      slot.y = v.y;
      slot.radius = v.radius;
      slot.alpha = Math.min(1, v.life / Math.max(1e-4, Math.min(0.6, v.maxLife)));
      slot.evolved = v.evolved;
      s.vortices[count++] = slot;
    }
    s.vortices.length = count;

    count = 0;
    for (let i = 0; i < world.alchemySeals.length; i++) {
      const a = world.alchemySeals[i];
      let slot = this.sealPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, radius: 0, alpha: 0, evolved: false };
        this.sealPool[count] = slot;
      }
      slot.x = a.x;
      slot.y = a.y;
      slot.radius = a.radius;
      slot.alpha = Math.min(1, a.life / Math.max(1e-4, Math.min(0.9, a.maxLife)));
      slot.evolved = a.evolved;
      s.alchemySeals[count++] = slot;
    }
    s.alchemySeals.length = count;

    count = 0;
    for (let i = 0; i < world.shadowClones.length; i++) {
      const c = world.shadowClones[i];
      let slot = this.clonePool[count];
      if (!slot) {
        slot = { x: 0, y: 0, angle: 0, alpha: 0, evolved: false, spinning: false };
        this.clonePool[count] = slot;
      }
      slot.x = c.x;
      slot.y = c.y;
      slot.angle = c.angle;
      slot.alpha = Math.min(1, c.life / Math.max(1e-4, Math.min(0.28, c.maxLife)));
      slot.evolved = c.evolved;
      slot.spinning = c.spinTimer > 0;
      s.shadowClones[count++] = slot;
    }
    s.shadowClones.length = count;

    count = 0;
    for (let i = 0; i < world.heavenlyScythes.length; i++) {
      const hs = world.heavenlyScythes[i];
      if (hs.delay > 0) continue;
      let slot = this.scythePool[count];
      if (!slot) {
        slot = { x: 0, y: 0, angle: 0, progress: 0 };
        this.scythePool[count] = slot;
      }
      slot.x = hs.x;
      slot.y = hs.y;
      slot.angle = hs.angle;
      slot.progress = Math.min(1, hs.elapsed / Math.max(1e-4, hs.duration));
      s.heavenlyScythes[count++] = slot;
    }
    s.heavenlyScythes.length = count;

    count = 0;
    for (let i = 0; i < world.dashStreaks.length; i++) {
      const ds = world.dashStreaks[i];
      let slot = this.dashStreakPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, angle: 0, length: 0, color: '#FFFFFF', alpha: 0 };
        this.dashStreakPool[count] = slot;
      }
      slot.x = ds.x;
      slot.y = ds.y;
      slot.angle = ds.angle;
      slot.length = ds.length;
      slot.color = ds.color;
      slot.alpha = ds.life / Math.max(1e-4, ds.maxLife);
      s.dashStreaks[count++] = slot;
    }
    s.dashStreaks.length = count;

    count = 0;
    for (let i = 0; i < world.groundScars.length; i++) {
      const gs = world.groundScars[i];
      let slot = this.groundScarPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, angle: 0, length: 0, color: '#FFFFFF', alpha: 0 };
        this.groundScarPool[count] = slot;
      }
      slot.x = gs.x;
      slot.y = gs.y;
      slot.angle = gs.angle;
      slot.length = gs.length;
      slot.color = gs.color;
      slot.alpha = gs.life / Math.max(1e-4, gs.maxLife);
      s.groundScars[count++] = slot;
    }
    s.groundScars.length = count;

    count = 0;
    for (let i = 0; i < world.crowFeathers.length; i++) {
      const cf = world.crowFeathers[i];
      let slot = this.crowFeatherPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, height: 0, rot: 0, alpha: 0 };
        this.crowFeatherPool[count] = slot;
      }
      slot.x = cf.x;
      slot.y = cf.y;
      slot.height = cf.height;
      slot.rot = cf.rot;
      slot.alpha = Math.min(1, cf.life / Math.max(1e-4, Math.min(0.4, cf.maxLife)));
      s.crowFeathers[count++] = slot;
    }
    s.crowFeathers.length = count;

    count = 0;
    for (let i = 0; i < world.particles.length; i++) {
      const pt = world.particles[i];
      let slot = this.particlePool[count];
      if (!slot) {
        slot = { x: 0, y: 0, color: '#FFFFFF', size: 0, alpha: 0 };
        this.particlePool[count] = slot;
      }
      slot.x = pt.x;
      slot.y = pt.y;
      slot.color = pt.color;
      slot.size = pt.size;
      slot.alpha = pt.life / Math.max(1e-4, pt.maxLife);
      s.particles[count++] = slot;
    }
    s.particles.length = count;

    count = 0;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      const animDur = e.bossAnimDuration ?? 0.5;
      const animProg =
        e.bossAnimTimer && e.bossAnimTimer > 0 && animDur > 0
          ? Math.max(0, Math.min(1, 1 - e.bossAnimTimer / animDur))
          : 0;
      let slot = this.enemyPool[count];
      if (!slot) {
        slot = {
          id: 0,
          kind: e.kind,
          x: 0,
          y: 0,
          hitFlash: false,
          bossAnimKind: undefined,
          bossAnimProgress: 0,
          bossDashDirX: undefined,
          bossDashDirY: undefined,
          bossDashing: undefined,
          ashMarked: false,
          ashMarkEvolved: false,
          oniExposed: false,
          voidCutStacks: 0,
        };
        this.enemyPool[count] = slot;
      }
      slot.id = e.id;
      slot.kind = e.kind;
      slot.x = e.x;
      slot.y = e.y;
      slot.hitFlash = e.hitFlash > 0;
      slot.bossAnimKind = e.bossAnimKind;
      slot.bossAnimProgress = animProg;
      slot.bossDashDirX = e.bossDashDirX;
      slot.bossDashDirY = e.bossDashDirY;
      slot.bossDashing = e.bossDashing;
      slot.ashMarked = Boolean(e.ashMarkTimer && e.ashMarkTimer > 0);
      slot.ashMarkEvolved = Boolean(e.ashMarkEvolved);
      slot.oniExposed = Boolean(e.oniExposedTimer && e.oniExposedTimer > 0);
      slot.voidCutStacks = e.voidCutStacks ?? 0;
      s.enemies[count++] = slot;
    }
    s.enemies.length = count;

    count = 0;
    for (let i = 0; i < world.projectiles.length; i++) {
      const pr = world.projectiles[i];
      let slot = this.projectilePool[count];
      if (!slot) {
        slot = { x: 0, y: 0, vx: 0, vy: 0, radius: 0, color: '#FFFFFF', fromEnemy: false, isWave: false };
        this.projectilePool[count] = slot;
      }
      slot.x = pr.x;
      slot.y = pr.y;
      slot.vx = pr.vx;
      slot.vy = pr.vy;
      slot.radius = pr.radius;
      slot.color = pr.color;
      slot.fromEnemy = pr.fromEnemy;
      slot.isWave = Boolean(pr.isWave);
      slot.visual = pr.visual;
      s.projectiles[count++] = slot;
    }
    s.projectiles.length = count;

    count = 0;
    for (let i = 0; i < world.slashes.length; i++) {
      const sl = world.slashes[i];
      let slot = this.slashPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, angle: 0, radius: 0, arc: 0, alpha: 0, evolved: false };
        this.slashPool[count] = slot;
      }
      slot.x = sl.x;
      slot.y = sl.y;
      slot.angle = sl.angle;
      slot.radius = sl.radius;
      slot.arc = sl.arc;
      slot.alpha = sl.life / Math.max(1e-4, sl.maxLife);
      slot.evolved = sl.evolved;
      slot.style = sl.style;
      slot.outerColor = sl.outerColor;
      slot.innerColor = sl.innerColor;
      s.slashes[count++] = slot;
    }
    s.slashes.length = count;

    count = 0;
    for (let i = 0; i < world.fireZones.length; i++) {
      const f = world.fireZones[i];
      let slot = this.fireZonePool[count];
      if (!slot) {
        slot = { x: 0, y: 0, radius: 0, alpha: 0, color: '#FF4518' };
        this.fireZonePool[count] = slot;
      }
      slot.x = f.x;
      slot.y = f.y;
      slot.radius = f.radius;
      slot.alpha = f.life / Math.max(1e-4, f.maxLife);
      slot.color = f.color ?? '#FF4518';
      s.fireZones[count++] = slot;
    }
    s.fireZones.length = count;

    count = 0;
    for (let i = 0; i < world.shockwaves.length; i++) {
      const sw = world.shockwaves[i];
      let slot = this.shockwavePool[count];
      if (!slot) {
        slot = { x: 0, y: 0, radius: 0, alpha: 0, color: '#FFFFFF' };
        this.shockwavePool[count] = slot;
      }
      slot.x = sw.x;
      slot.y = sw.y;
      slot.radius = sw.radius;
      slot.alpha = sw.life / Math.max(1e-4, sw.maxLife);
      slot.color = sw.color;
      slot.style = sw.style;
      s.shockwaves[count++] = slot;
    }
    s.shockwaves.length = count;

    count = 0;
    for (let i = 0; i < world.bolts.length; i++) {
      const b = world.bolts[i];
      let slot = this.boltPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, alpha: 0, seed: 0 };
        this.boltPool[count] = slot;
      }
      slot.x = b.x;
      slot.y = b.y;
      slot.alpha = b.life / Math.max(1e-4, b.maxLife);
      slot.seed = b.seed;
      s.bolts[count++] = slot;
    }
    s.bolts.length = count;

    count = 0;
    for (let i = 0; i < world.gems.length; i++) {
      const g = world.gems[i];
      let slot = this.gemPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, tier: 'small' };
        this.gemPool[count] = slot;
      }
      slot.x = g.x;
      slot.y = g.y;
      slot.tier = g.tier;
      s.gems[count++] = slot;
    }
    s.gems.length = count;

    count = 0;
    for (let i = 0; i < world.pickups.length; i++) {
      const pk = world.pickups[i];
      let slot = this.pickupPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, kind: 'heal', bob: 0 };
        this.pickupPool[count] = slot;
      }
      slot.x = pk.x;
      slot.y = pk.y;
      slot.kind = pk.kind;
      slot.bob = pk.bob;
      s.pickups[count++] = slot;
    }
    s.pickups.length = count;

    count = 0;
    for (let i = 0; i < world.braziers.length; i++) {
      const b = world.braziers[i];
      let slot = this.brazierPool[count];
      if (!slot) {
        slot = { x: 0, y: 0, hitFlash: false };
        this.brazierPool[count] = slot;
      }
      slot.x = b.x;
      slot.y = b.y;
      slot.hitFlash = b.hitFlash > 0;
      s.braziers[count++] = slot;
    }
    s.braziers.length = count;

    return s;
  }
}
