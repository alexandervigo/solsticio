import { CHARACTER_MAP, getSkinDef } from '../catalog';
import type { MouseAimState, TouchJoystickState } from '../core/input';
import { PLAYER_TIMINGS, type WorldState } from '../core/worldState';
import {
  SpriteAtlas,
  buildGothicFloorTile,
  type IllustratedKey,
  type PropKey,
} from '../sprites';
import { getAreaMult } from '../systems/stats';
import type { PerformanceTier } from '../types';

export type ScreenProjector = (wx2d: number, wy2d: number, height3d?: number) => { x: number; y: number };

/**
 * Renderizador Canvas 2D (fallback completo sin GPU + capa overlay de textos flotantes
 * y joystick virtual sobre el renderizador 3D).
 */
export class Renderer2D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private sprites: SpriteAtlas | null = null;
  private floorPattern: CanvasPattern | null = null;

  private getSprites(): SpriteAtlas {
    if (!this.sprites) {
      this.sprites = new SpriteAtlas();
    }
    return this.sprites;
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto Canvas 2D.');
    }
    this.ctx = ctx;
    const tile = buildGothicFloorTile();
    this.floorPattern = this.ctx.createPattern(tile, 'repeat');
  }

  public resize(width: number, height: number, tier: PerformanceTier): void {
    const isCoarse =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    const maxDpr = isCoarse ? (tier === 0 ? 1 : 1.25) : tier === 0 ? 1 : tier === 1 ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public renderAttractBackdrop(w: number, h: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0E0F12';
    ctx.fillRect(0, 0, w, h);
    if (this.floorPattern) {
      ctx.fillStyle = this.floorPattern;
      ctx.fillRect(0, 0, w, h);
    }
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.45,
      30,
      w * 0.5,
      h * 0.45,
      Math.max(w, h) * 0.65
    );
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
    grad.addColorStop(1, 'rgba(8, 9, 12, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  public renderOverlay(
    world: WorldState,
    touch: TouchJoystickState,
    projector: ScreenProjector,
    clearFirst: boolean,
    mouse?: MouseAimState,
    touchAim?: TouchJoystickState
  ): void {
    const ctx = this.ctx;
    const w = world.viewportWidth;
    const h = world.viewportHeight;
    if (clearFirst) ctx.clearRect(0, 0, w, h);

    ctx.textAlign = 'center';
    for (const ft of world.floatingTexts) {
      const pt = projector(ft.x, ft.y, 1.9);
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = ft.crit ? '700 16px "Cinzel", serif' : '600 13px "Cinzel", serif';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pt.x, pt.y);
    }
    ctx.globalAlpha = 1;

    this.drawTouchJoystick(touch, true, false);
    if (touchAim) {
      this.drawTouchJoystick(touchAim, true, true);
    }

    // Retícula gótica sutil en la posición del mouse durante el combate activo (estilo Hades)
    if (
      mouse?.active &&
      world.running &&
      !world.paused &&
      !world.bossIntro?.active &&
      !world.victoryCinematic?.active
    ) {
      const accent = getSkinDef(world.player.characterId, world.player.skinId).accentColor;
      const mx = mouse.x;
      const my = mouse.y;
      ctx.save();
      ctx.translate(mx, my);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.25;
      // Rombo sutil + 4 marcas finas exteriores
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, -8);
      ctx.moveTo(0, 8);
      ctx.lineTo(0, 12);
      ctx.moveTo(-12, 0);
      ctx.lineTo(-8, 0);
      ctx.moveTo(8, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();

      ctx.fillStyle = '#f4efe6';
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  public renderScene(
    world: WorldState,
    touch: TouchJoystickState,
    shakeX: number,
    shakeY: number
  ): void {
    const ctx = this.ctx;
    const w = world.viewportWidth;
    const h = world.viewportHeight;
    const tier = world.tier;
    const p = world.player;

    const camX = p.x - w * 0.5 + shakeX;
    const camY = p.y - h * 0.5 + shakeY;

    // 1. Suelo infinito cacheado
    ctx.save();
    ctx.fillStyle = '#0E0F12';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(-camX, -camY);
    if (this.floorPattern) {
      ctx.fillStyle = this.floorPattern;
      ctx.fillRect(camX - 256, camY - 256, w + 512, h + 512);
    }

    // 2. Zonas en el suelo (fuego alquímico, vórtices, sellos alquímicos, ondas)
    for (const f of world.fireZones) {
      const alpha = Math.min(0.45, (f.life / f.maxLife) * 0.55);
      ctx.fillStyle = `rgba(245, 158, 11, ${alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(251, 191, 36, ${alpha * 1.4})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const v of world.vortices) {
      const alpha = Math.min(0.65, (v.life / Math.min(0.6, v.maxLife)) * 0.55);
      ctx.fillStyle = v.evolved ? `rgba(246, 211, 139, ${alpha * 0.35})` : `rgba(86, 240, 210, ${alpha * 0.32})`;
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = v.evolved ? `rgba(246, 211, 139, ${alpha})` : `rgba(86, 240, 210, ${alpha})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    for (const seal of world.alchemySeals) {
      const alpha = Math.min(0.8, seal.life / Math.min(0.9, seal.maxLife));
      const stroke = seal.evolved ? `rgba(255, 200, 100, ${alpha})` : `rgba(255, 76, 56, ${alpha})`;
      ctx.save();
      ctx.translate(seal.x, seal.y);
      ctx.rotate(world.elapsed * 0.55);
      ctx.strokeStyle = stroke;
      ctx.fillStyle = stroke;
      ctx.lineWidth = 2.2;
      const rMain = seal.radius * 0.78;
      ctx.beginPath();
      ctx.arc(0, 0, rMain, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, rMain * 0.52, 0, Math.PI * 2);
      ctx.stroke();
      // 6 arcos cóncavos + 6 nodos solares
      for (let i = 0; i < 6; i++) {
        const a1 = -Math.PI / 2 + (i * Math.PI) / 3;
        const a2 = a1 + Math.PI / 3;
        const midA = a1 + Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * rMain, Math.sin(a1) * rMain);
        ctx.quadraticCurveTo(
          Math.cos(midA) * rMain * 0.56,
          Math.sin(midA) * rMain * 0.56,
          Math.cos(a2) * rMain,
          Math.sin(a2) * rMain
        );
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(Math.cos(a1) * rMain, Math.sin(a1) * rMain, Math.max(3, seal.radius * 0.08), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, seal.radius * 0.14), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const s of world.shockwaves) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Gemas de XP
    ctx.imageSmoothingEnabled = false;
    for (const g of world.gems) {
      if (Math.abs(g.x - p.x) > w * 0.65 || Math.abs(g.y - p.y) > h * 0.65) continue;
      const key: PropKey = g.tier === 'large' ? 'gem_large' : g.tier === 'med' ? 'gem_med' : 'gem_small';
      this.drawProp(key, g.x, g.y, 2.4, 0, false);
    }

    // 4. Pickups y braseros
    const animTick = Math.floor(world.elapsed * 5);
    for (const pk of world.pickups) {
      const by = pk.y + Math.sin(pk.bob) * 4;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(pk.x, pk.y + 13, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      this.drawProp(pk.kind, pk.x, by, pk.kind === 'chest' ? 3.2 : 2.6, 0, false);
    }

    for (const b of world.braziers) {
      if (Math.abs(b.x - p.x) > w * 0.7 || Math.abs(b.y - p.y) > h * 0.7) continue;
      if (tier >= 1) {
        const glow = ctx.createRadialGradient(b.x, b.y - 6, 6, b.x, b.y - 6, 86);
        glow.addColorStop(0, 'rgba(200, 155, 84, 0.25)');
        glow.addColorStop(1, 'rgba(200, 155, 84, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 6, 86, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 16, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      this.drawProp('brazier', b.x, b.y - 4, 3.0, animTick, b.hitFlash > 0);
    }

    // 5. Enemigos
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (const e of world.enemies) {
      if (Math.abs(e.x - p.x) > w * 0.72 || Math.abs(e.y - p.y) > h * 0.72) continue;

      const size =
        e.kind === 'boss'
          ? 172
          : e.kind === 'miniboss'
            ? 122
            : e.kind === 'golem'
              ? 108
              : e.kind === 'cultist'
                ? 84
                : e.kind === 'acolyte'
                  ? 76
                  : e.kind === 'wraith'
                    ? 72
                    : 66;

      const spriteKey: IllustratedKey =
        e.kind === 'wraith' ? 'wisp' : e.kind === 'miniboss' ? 'golem' : e.kind;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + size * 0.36, size * 0.3, size * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.kind === 'boss' || e.kind === 'miniboss') {
        ctx.strokeStyle =
          e.kind === 'boss' ? 'rgba(200, 155, 84, 0.55)' : 'rgba(196, 62, 62, 0.52)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + size * 0.36, size * 0.38, size * 0.15, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const flipX = p.x < e.x;
      const phase = world.elapsed * (e.kind === 'wisp' || e.kind === 'wraith' ? 5.5 : 4.2) + e.id;
      const bobY = Math.sin(phase) * (e.kind === 'wisp' || e.kind === 'wraith' ? 5 : 2.5);
      const tilt = Math.cos(phase) * 0.045;
      const alpha = e.kind === 'wraith' ? 0.8 : 1;

      this.drawIllustrated(spriteKey, e.x, e.y - size * 0.08 + bobY, size, flipX, tilt, e.hitFlash > 0, alpha);
    }

    // 6. Estelas de esquive
    for (const ds of world.dashStreaks) {
      const alpha = Math.max(0, ds.life / ds.maxLife);
      ctx.save();
      ctx.translate(ds.x, ds.y);
      ctx.rotate(ds.angle);
      ctx.strokeStyle = ds.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-ds.length * 0.5, 0);
      ctx.lineTo(ds.length * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 7. Jugador
    const char = CHARACTER_MAP[p.characterId];
    const heroSize = 88;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 31, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = char.accentColor;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 31, 30, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const isAttacking = p.attackAnimTimer > 0;
    const attackProgress = isAttacking ? p.attackAnimTimer / PLAYER_TIMINGS.attackAnimDuration : 0;
    const lunge = isAttacking ? Math.sin(attackProgress * Math.PI) * 11 : 0;
    const heroDrawSize = isAttacking ? heroSize * 1.08 : heroSize;
    const heroKey: IllustratedKey = isAttacking
      ? (`${p.characterId}_attack` as IllustratedKey)
      : p.characterId;

    const heroBob = isAttacking ? -2 : Math.sin(p.walkAnim) * 3;
    const heroTilt = isAttacking ? (p.facingX < 0 ? -0.07 : 0.07) : Math.cos(p.walkAnim) * 0.05;
    const hurtFlash = p.invulnTimer > 0 && p.dodgeTimer <= 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;
    this.drawIllustrated(
      heroKey,
      p.x + p.facingX * lunge,
      p.y - 6 + heroBob + p.facingY * lunge * 0.5,
      heroDrawSize,
      p.facingX < 0,
      heroTilt,
      hurtFlash,
      1
    );

    // Orbes orbitales
    const orbLvl = world.weaponLevels.get('orbs') ?? 0;
    if (orbLvl > 0) {
      const evolved = world.evolvedWeapons.has('orbs');
      const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
      const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * getAreaMult(world);
      for (let i = 0; i < count; i++) {
        const a = p.orbAngle + (Math.PI * 2 * i) / count;
        const ox = p.x + Math.cos(a) * orbitR;
        const oy = p.y + Math.sin(a) * orbitR;
        ctx.fillStyle = evolved ? '#E4B86E' : '#C89B54';
        ctx.beginPath();
        ctx.arc(ox, oy, evolved ? 11 : 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0A0A0C';
        ctx.beginPath();
        ctx.arc(ox, oy, evolved ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 8. Cortes, rayos arcanos, frascos en vuelo y relámpagos
    for (const sl of world.slashes) {
      const alpha = Math.max(0, sl.life / sl.maxLife);
      ctx.lineCap = 'round';
      ctx.strokeStyle = sl.evolved
        ? `rgba(228, 184, 110, ${alpha * 0.7})`
        : `rgba(200, 155, 84, ${alpha * 0.6})`;
      ctx.lineWidth = sl.evolved ? 16 : 12;
      ctx.beginPath();
      if (sl.evolved) {
        ctx.arc(sl.x, sl.y, sl.radius * 0.86, 0, Math.PI * 2);
      } else {
        ctx.arc(sl.x, sl.y, sl.radius * 0.84, sl.angle - sl.arc * 0.5, sl.angle + sl.arc * 0.5);
      }
      ctx.stroke();

      ctx.strokeStyle = `rgba(230, 223, 211, ${alpha * 0.95})`;
      ctx.lineWidth = sl.evolved ? 4 : 3;
      ctx.beginPath();
      if (sl.evolved) {
        ctx.arc(sl.x, sl.y, sl.radius * 0.89, 0, Math.PI * 2);
      } else {
        ctx.arc(sl.x, sl.y, sl.radius * 0.87, sl.angle - sl.arc * 0.46, sl.angle + sl.arc * 0.46);
      }
      ctx.stroke();
    }

    for (const beam of world.beams) {
      const alpha = Math.max(0, beam.life / beam.maxLife);
      const ex = beam.x + Math.cos(beam.angle) * beam.length;
      const ey = beam.y + Math.sin(beam.angle) * beam.length;
      ctx.lineCap = 'round';
      ctx.strokeStyle = beam.evolved
        ? `rgba(255, 207, 96, ${alpha * 0.68})`
        : `rgba(86, 240, 210, ${alpha * 0.68})`;
      ctx.lineWidth = beam.width * alpha;
      ctx.beginPath();
      ctx.moveTo(beam.x, beam.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = `rgba(242, 255, 251, ${alpha})`;
      ctx.lineWidth = Math.max(2, beam.width * 0.3 * alpha);
      ctx.stroke();
    }

    for (const fl of world.thrownFlasks) {
      const fy = fl.y - fl.height * 22;
      ctx.fillStyle = '#E63C3E';
      ctx.beginPath();
      ctx.arc(fl.x, fy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFD066';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    for (const bolt of world.bolts) {
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.strokeStyle = `rgba(228, 184, 110, ${alpha * 0.55})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(bolt.x + 12, bolt.y - 260);
      ctx.lineTo(bolt.x - 10, bolt.y - 160);
      ctx.lineTo(bolt.x + 8, bolt.y - 80);
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 248, 235, ${alpha})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // 9. Proyectiles
    for (const pr of world.projectiles) {
      if (pr.fromEnemy) {
        ctx.fillStyle = '#8F2426';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F4EFE6';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ang = Math.atan2(pr.vy, pr.vx);
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(ang);
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.moveTo(pr.radius * 2.1, 0);
        ctx.lineTo(-pr.radius * 0.6, pr.radius * 0.75);
        ctx.lineTo(-pr.radius * 1.6, 0);
        ctx.lineTo(-pr.radius * 0.6, -pr.radius * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFF8EC';
        ctx.fillRect(-1, -1, pr.radius * 1.1, 2);
        ctx.restore();
      }
    }

    // 10. Partículas
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 11. Textos flotantes
    ctx.textAlign = 'center';
    for (const ft of world.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = ft.crit
        ? '700 15px "JetBrains Mono", monospace'
        : '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 12. Viñeta atmosférica en Tier 1/2
    if (tier >= 1) {
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.34,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(6, 7, 10, 0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    this.drawTouchJoystick(touch, false);
  }

  private drawTouchJoystick(
    touch: TouchJoystickState,
    overlayStyle: boolean,
    isAim = false
  ): void {
    if (!touch.active) return;
    const ctx = this.ctx;
    const compact = window.innerHeight < 540 || window.innerWidth < 760;
    const outerR = compact ? 34 : 42;
    const knobR = compact ? 13 : 16;
    const maxTravel = compact ? 26 : 34;
    ctx.save();
    ctx.strokeStyle = isAim
      ? 'rgba(230, 223, 211, 0.62)'
      : overlayStyle
        ? 'rgba(200, 155, 84, 0.58)'
        : 'rgba(245, 158, 11, 0.45)';
    ctx.fillStyle = overlayStyle ? 'rgba(14, 14, 18, 0.46)' : 'rgba(23, 25, 30, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(touch.originX, touch.originY, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const dx = touch.currX - touch.originX;
    const dy = touch.currY - touch.originY;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(maxTravel, d);
    const kx = d > 0 ? touch.originX + (dx / d) * clamped : touch.originX;
    const ky = d > 0 ? touch.originY + (dy / d) * clamped : touch.originY;

    if (isAim) {
      // Mira direccional sutil en el stick derecho para indicar hacia dónde apunta el héroe
      if (d > 6) {
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(touch.originX + Math.cos(ang) * (outerR + 8), touch.originY + Math.sin(ang) * (outerR + 8));
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(246, 211, 139, 0.92)';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -4.5);
        ctx.lineTo(-4, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(230, 223, 211, 0.88)';
    } else {
      ctx.fillStyle = overlayStyle ? 'rgba(230, 190, 112, 0.88)' : '#F59E0B';
    }
    ctx.beginPath();
    ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawIllustrated(
    key: IllustratedKey,
    x: number,
    y: number,
    size: number,
    flipX: boolean,
    tilt: number,
    flash: boolean,
    alpha: number
  ): void {
    const entry = this.getSprites().getIllustrated(key);
    if (!entry.loaded) return;
    const src = flash && entry.flash ? entry.flash : entry.img;
    this.ctx.save();
    this.ctx.translate(x, y);
    if (tilt !== 0) this.ctx.rotate(tilt);
    if (flipX) this.ctx.scale(-1, 1);
    if (alpha < 1) this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(src, -size * 0.5, -size * 0.5, size, size);
    this.ctx.restore();
  }

  private drawProp(
    key: PropKey,
    x: number,
    y: number,
    scale: number,
    frameTick: number,
    flash: boolean
  ): void {
    const prop = this.getSprites().getProp(key);
    const list = flash ? prop.flashFrames : prop.frames;
    const img = list[Math.abs(frameTick) % list.length];
    const dw = prop.width * scale;
    const dh = prop.height * scale;
    this.ctx.drawImage(img, x - dw * 0.5, y - dh * 0.5, dw, dh);
  }
}
