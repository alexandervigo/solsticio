import { getUltimateTimings, type WorldState } from '../core/worldState';
import { getUltimateText } from '../i18n';
import type { CharacterId } from '../types';
import {
  damageArea,
  damageEnemy,
  damagePlayer,
  spawnParticles,
  triggerShake,
  type CombatContext,
} from './combatSystem';
import { getDamageMult } from './stats';

export interface UltimateHooks {
  onUltimate?: (charId: CharacterId, callout: string, subtitle: string) => void;
  onUltimateImpact?: (charId: CharacterId) => void;
  onToast: (message: string) => void;
  onTriggerChest: () => void;
}

export function triggerPlayerUltimate(
  world: WorldState,
  combat: CombatContext,
  hooks: UltimateHooks
): boolean {
  const p = world.player;
  if (
    !world.running ||
    world.paused ||
    world.bossIntro?.active ||
    world.victoryCinematic?.active ||
    p.ultTimer > 0 ||
    p.ultCharge < 100
  ) {
    return false;
  }
  p.ultCharge = 0;
  const timings = getUltimateTimings(p.characterId);
  p.ultTimer = timings.duration;
  p.ultDetonated = false;
  p.ultSecondaryDone = false;
  p.ultAnchorX = p.x;
  p.ultAnchorY = p.y;
  p.ultAnchorAngle = Math.atan2(p.facingY, p.facingX);
  p.invulnTimer = Math.max(p.invulnTimer, timings.duration + 0.6);
  combat.sound.playUltimateCharge(p.characterId, timings.detonateAt);
  const meta = getUltimateText(p.characterId);
  hooks.onUltimate?.(p.characterId, meta.callout, meta.subtitle);
  return true;
}

export function stepUltimateTimeScale(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  onImpact?: (charId: CharacterId) => void
): number {
  updateHeavenlyScythes(world, dt, combat);

  const p = world.player;
  if (p.ultTimer <= 0) return dt;

  const prevTimer = p.ultTimer;
  const timings = getUltimateTimings(p.characterId);
  p.ultTimer = Math.max(0, p.ultTimer - dt);
  const ultElapsed = timings.duration - p.ultTimer;
  if (ultElapsed < timings.detonateAt) {
    // Lyra: implosión de partículas esmeralda succionadas hacia su núcleo antes del estallido
    if (p.characterId === 'lyra' && Math.random() < dt * 26) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 140;
      const spd = 240 + Math.random() * 160;
      world.particles.push({
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        vx: -Math.cos(ang) * spd,
        vy: -Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 2.4,
        color: Math.random() < 0.5 ? '#34D399' : '#A7F3D0',
        life: 0.45,
        maxLife: 0.45,
      });
    } else if (p.characterId === 'tsuki' && Math.random() < dt * 28) {
      // Tsuki (Corte Dimensional estilo Raiden): succión de vacío y chispas plateadas hacia el filo
      const ang = Math.random() * Math.PI * 2;
      const dist = 110 + Math.random() * 165;
      const spd = 260 + Math.random() * 180;
      world.particles.push({
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        vx: -Math.cos(ang) * spd,
        vy: -Math.sin(ang) * spd,
        size: 2.0 + Math.random() * 2.4,
        color: Math.random() < 0.55 ? '#DCE4F2' : Math.random() < 0.7 ? '#818CF8' : '#181924',
        life: 0.4,
        maxLife: 0.4,
      });
    } else if (p.characterId === 'jayce' && Math.random() < dt * 30) {
      // Jayce (Juicio del Único): chispas voltaicas azules y bronce convergiendo en su lanza
      const ang = Math.random() * Math.PI * 2;
      const dist = 115 + Math.random() * 170;
      const spd = 280 + Math.random() * 190;
      world.particles.push({
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        vx: -Math.cos(ang) * spd,
        vy: -Math.sin(ang) * spd,
        size: 2.0 + Math.random() * 2.5,
        color: Math.random() < 0.6 ? '#7DD3FC' : Math.random() < 0.85 ? '#E0F4FF' : '#C49A52',
        life: 0.38,
        maxLife: 0.38,
      });
    }
    return dt * 0.08;
  }
  if (!p.ultDetonated && prevTimer > 0) {
    p.ultDetonated = true;
    onImpact?.(p.characterId);
    detonateUltimate(world, combat);
  }
  // Impact frame hit-stop (130ms congelado) + Speed Ramp (0.22x -> 1.0x en 230ms)
  const postElapsed = ultElapsed - timings.detonateAt;
  // Segunda detonación de Tsuki: colapso/estallido de cristales dimensionales 0.48s después del corte
  if (p.characterId === 'tsuki' && p.ultDetonated && !p.ultSecondaryDone && postElapsed >= 0.48) {
    p.ultSecondaryDone = true;
    detonateTsukiDimensionalShatter(world, combat);
  }
  if (postElapsed < 0.13) {
    return dt * 0.01;
  }
  if (postElapsed < 0.36) {
    const ramp = (postElapsed - 0.13) / 0.23;
    return dt * (0.22 + 0.78 * ramp * ramp);
  }
  return dt;
}

function updateHeavenlyScythes(world: WorldState, dt: number, combat: CombatContext): void {
  if (world.heavenlyScythes.length === 0) return;
  const dmgMult = getDamageMult(world);
  for (let i = world.heavenlyScythes.length - 1; i >= 0; i--) {
    const hs = world.heavenlyScythes[i];
    if (hs.delay > 0) {
      hs.delay -= dt;
      continue;
    }
    hs.elapsed += dt;
    // En el 34% de su animación el filo de la guadaña impacta hacia abajo sobre los enemigos
    if (!hs.struck && hs.elapsed >= hs.duration * 0.34) {
      hs.struck = true;
      const cleaveRadius = 275;
      combat.sound.playSlash(true);
      triggerShake(world, 0.12, 4.8);
      world.slashes.push({
        x: hs.x,
        y: hs.y,
        angle: hs.angle,
        radius: cleaveRadius,
        arc: Math.PI * 0.95,
        life: 0.45,
        maxLife: 0.45,
        evolved: false,
        style: 'vaelen_scythe',
        outerColor: '#8F2426',
        innerColor: '#FFF4D6',
      });
      world.groundScars.push({
        x: hs.x,
        y: hs.y,
        angle: hs.angle,
        length: cleaveRadius * 0.78,
        color: '#C89B54',
        life: 1.65,
        maxLife: 1.65,
      });
      world.shockwaves.push({
        x: hs.x,
        y: hs.y,
        radius: 16,
        maxRadius: cleaveRadius * 0.92,
        life: 0.52,
        maxLife: 0.52,
        color: '#C89B54',
      });
      damageArea(world, combat, hs.x, hs.y, cleaveRadius, 215 * dmgMult, 390, 'ult_vaelen');
      spawnParticles(world, hs.x, hs.y, '#FFF4D6', 12);
      spawnParticles(world, hs.x, hs.y, '#C89B54', 10);
      spawnParticles(world, hs.x, hs.y, '#8F2426', 6);
    }
    if (hs.elapsed >= hs.duration) {
      world.heavenlyScythes.splice(i, 1);
    }
  }
}

function detonateUltimate(world: WorldState, combat: CombatContext): void {
  const p = world.player;
  const dmgMult = getDamageMult(world);
  const ultSource = `ult_${p.characterId}`;
  combat.sound.playUltimateRelease(p.characterId);
  triggerShake(world, 0.52, 11);

  if (p.characterId === 'vaelen') {
    // Juicio Solar: onda inicial amplia + lluvia de 12 guadañas doradas cayendo con el filo hacia abajo
    const initialRadius = 480;
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 26,
      maxRadius: initialRadius,
      life: 1.05,
      maxLife: 1.05,
      color: '#C89B54',
    });
    damageArea(world, combat, p.x, p.y, initialRadius, 360 * dmgMult, 440, ultSource);
    spawnParticles(world, p.x, p.y, '#FFF4D6', 24);
    spawnParticles(world, p.x, p.y, '#C89B54', 16);
    spawnParticles(world, p.x, p.y, '#8F2426', 10);

    // Seleccionar hasta 12 enemigos reales en un radio amplio (780px) para maximizar cobertura
    // Si hay un Jefe en rango, garantizar hasta 3 impactos celestes enfocados en él para mantener paridad con 7200 HP
    const bossInRange = world.enemies.find(
      (e) => e.kind === 'boss' && Math.hypot(e.x - p.x, e.y - p.y) < 780
    );
    const nearby = world.enemies
      .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
      .filter((item) => item.d < 780)
      .sort((a, b) => a.d - b.d);

    const strikeCount = 12;
    for (let i = 0; i < strikeCount; i++) {
      let tx: number;
      let ty: number;
      if (bossInRange && i < 3) {
        const jitterA = (i / 3) * Math.PI * 2;
        tx = bossInRange.x + Math.cos(jitterA) * (i === 0 ? 0 : 48);
        ty = bossInRange.y + Math.sin(jitterA) * (i === 0 ? 0 : 48);
      } else if (i < nearby.length) {
        tx = nearby[i].e.x;
        ty = nearby[i].e.y;
      } else {
        const ringAngle = (i / strikeCount) * Math.PI * 2 + 0.28;
        const dist = 160 + (i % 3) * 145;
        tx = p.x + Math.cos(ringAngle) * dist;
        ty = p.y + Math.sin(ringAngle) * dist;
      }
      const cleaveAngle = Math.atan2(ty - p.y, tx - p.x);
      world.heavenlyScythes.push({
        x: tx,
        y: ty,
        angle: cleaveAngle,
        delay: 0.04 + i * 0.145,
        elapsed: 0,
        duration: 0.86,
        struck: false,
      });
    }
  } else if (p.characterId === 'lyra') {
    const radius = 740;
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 18,
      maxRadius: radius,
      life: 1.85,
      maxLife: 1.85,
      color: '#5B9A8B',
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 10,
      maxRadius: radius * 0.84,
      life: 1.45,
      maxLife: 1.45,
      color: '#E8FFF9',
    });
    // 6 grietas rúnicas radiales en Jade Espectral grabadas en la piedra
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + 0.26;
      world.groundScars.push({
        x: p.x + Math.cos(ang) * 165,
        y: p.y + Math.sin(ang) * 165,
        angle: ang,
        length: 250,
        color: '#56F0D2',
        life: 1.85,
        maxLife: 1.85,
      });
    }
    damageArea(world, combat, p.x, p.y, radius, 820 * dmgMult, 640, ultSource);
    spawnParticles(world, p.x, p.y, '#56F0D2', 32);
    spawnParticles(world, p.x, p.y, '#E8FFF9', 24);
    spawnParticles(world, p.x, p.y, '#5B9A8B', 16);
  } else if (p.characterId === 'jayce') {
    // Juicio del Único: tormenta de lanzas eléctricas + estado Sobrecarga Soberana (5.5s)
    const radius = 580;
    p.stormOverloadTimer = 5.5;
    p.dodgeCooldown = 0;

    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 20,
      maxRadius: radius,
      life: 1.35,
      maxLife: 1.35,
      color: '#7DD3FC',
      style: 'jayce_pulse',
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 12,
      maxRadius: radius * 0.72,
      life: 1.05,
      maxLife: 1.05,
      color: '#E0F4FF',
      style: 'jayce_pulse',
    });
    damageArea(world, combat, p.x, p.y, radius, 420 * dmgMult, 480, ultSource);
    spawnParticles(world, p.x, p.y, '#7DD3FC', 36);
    spawnParticles(world, p.x, p.y, '#E0F4FF', 22);

    // 9 lanzas de relámpago verticales cayendo sobre enemigos / jefe en la arena
    const targets = world.enemies
      .filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 720)
      .sort((a, b) => b.maxHp - a.maxHp);

    for (let i = 0; i < 9; i++) {
      const target = targets[i];
      const ang = (i / 9) * Math.PI * 2 + 0.2;
      const tx = target ? target.x : p.x + Math.cos(ang) * (150 + (i % 3) * 110);
      const ty = target ? target.y : p.y + Math.sin(ang) * (150 + (i % 3) * 110);
      world.bolts.push({
        x: tx,
        y: ty,
        life: 0.42 + i * 0.03,
        maxLife: 0.42 + i * 0.03,
        seed: Math.random() * 1000,
      });
      damageArea(world, combat, tx, ty, 145, 220 * dmgMult, 260, ultSource);
    }

    if (world.floatingTexts.length < 48) {
      world.floatingTexts.push({
        x: p.x,
        y: p.y - 34,
        text: '✦ SOBRECARGA SOBERANA ✦',
        color: '#9BD4FF',
        life: 1.15,
        maxLife: 1.15,
        crit: true,
      });
    }
  } else if (p.characterId === 'tsuki') {
    // Corte Dimensional (estilo Shogun Raiden): tajo horizontal ancho ANCLADO en el mundo frente a Tsuki
    const angle = Math.atan2(p.facingY, p.facingX);
    p.ultAnchorX = p.x;
    p.ultAnchorY = p.y;
    p.ultAnchorAngle = angle;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const perpX = -sin;
    const perpY = cos;

    // Centro de la brecha en media luna frente a Tsuki
    const cx = p.x + cos * 220;
    const cy = p.y + sin * 220;
    const halfSpan = 540;

    world.shockwaves.push({
      x: cx,
      y: cy,
      radius: 22,
      maxRadius: 480,
      life: 0.9,
      maxLife: 0.9,
      color: '#C7D2FE',
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 14,
      maxRadius: 340,
      life: 0.68,
      maxLife: 0.68,
      color: '#8F1F26',
    });

    // Daño balanceado (-40% frente a 420 -> 252) + despierta "Filo del Vacío" durante 5 segundos!
    p.voidBladeTimer = 5.0;
    combat.onToast?.('✦ FILO DEL VACÍO ACTIVO (5s) · +40% VELOCIDAD ✦');
    const dmg = 252 * dmgMult;
    for (const e of world.enemies) {
      const rx = e.x - p.x;
      const ry = e.y - p.y;
      const along = rx * cos + ry * sin;
      const across = Math.abs(-rx * sin + ry * cos);
      const inWideFront = along >= -90 && along <= 490 + e.radius && across <= halfSpan + e.radius;
      const inRadial = Math.hypot(rx, ry) <= 340 + e.radius;
      if (inWideFront || inRadial) {
        damageEnemy(world, combat, e, dmg, rx, ry, 520, ultSource);
      }
    }

    // Chispas siguiendo la curva exacta de la media luna
    for (let k = -3; k <= 3; k++) {
      const pn = (k / 3) * 0.85;
      const fwd = 216 + (0.52 - 1.32 * pn * pn) * 284;
      const side = pn * 455;
      const fx = p.x + cos * fwd + perpX * side;
      const fy = p.y + sin * fwd + perpY * side;
      spawnParticles(world, fx, fy, '#F0F6FF', 6);
      spawnParticles(world, fx, fy, '#6366F1', 5);
      spawnParticles(world, fx, fy, '#11121B', 6);
    }
  } else {
    const radius = 640;
    combat.sound.playFlask();
    world.alchemySeals.push({
      x: p.x,
      y: p.y,
      radius,
      life: 3.1,
      maxLife: 3.1,
      evolved: true,
    });
    world.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 20,
      maxRadius: radius,
      life: 1.45,
      maxLife: 1.45,
      color: '#E63C3E',
    });
    // Ondas concéntricas alquímicas en cadena + columnas elementales en los 6 vértices del sello
    for (let v = 0; v < 6; v++) {
      const a = (v / 6) * Math.PI * 2;
      const vx = p.x + Math.cos(a) * (radius * 0.52);
      const vy = p.y + Math.sin(a) * (radius * 0.52);
      world.shockwaves.push({
        x: vx,
        y: vy,
        radius: 10,
        maxRadius: 150,
        life: 0.72 + v * 0.08,
        maxLife: 0.72 + v * 0.08,
        color: v % 2 === 0 ? '#FF5A36' : '#FBBF24',
      });
      spawnParticles(world, vx, vy, v % 2 === 0 ? '#FF4D2E' : '#FDE68A', 10);
    }
    const elements = ['#FF4D2E', '#38BDF8', '#A855F7', '#34D399', '#FBBF24'];
    const dmg = 780 * dmgMult;
    for (const e of world.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (Math.hypot(dx, dy) <= radius + e.radius) {
        const elemColor = elements[e.id % elements.length];
        damageEnemy(world, combat, e, dmg, dx, dy, 460, ultSource);
        spawnParticles(world, e.x, e.y, elemColor, 8);
        if (world.shockwaves.length < 28) {
          world.shockwaves.push({
            x: e.x,
            y: e.y,
            radius: 8,
            maxRadius: 72,
            life: 0.34,
            maxLife: 0.34,
            color: elemColor,
          });
        }
      }
    }
  }
}

/** Fase 2 del Corte Dimensional de Tsuki: el espacio rasgado (anclado en el mundo) se quiebra y estalla */
function detonateTsukiDimensionalShatter(world: WorldState, combat: CombatContext): void {
  const p = world.player;
  const dmgMult = getDamageMult(world);
  const angle = p.ultAnchorAngle;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const perpX = -sin;
  const perpY = cos;
  const cx = p.ultAnchorX + cos * 150;
  const cy = p.ultAnchorY + sin * 150;

  combat.sound.playSlash(true);
  combat.sound.playNova();
  triggerShake(world, 0.34, 8.5);

  // 5 detonaciones encadenadas siguiendo la curva de la media luna anclada en el mundo
  for (let k = -2; k <= 2; k++) {
    const pn = (k / 2) * 0.8;
    const fwd = 216 + (0.52 - 1.32 * pn * pn) * 284;
    const side = pn * 455;
    const fx = p.ultAnchorX + cos * fwd + perpX * side;
    const fy = p.ultAnchorY + sin * fwd + perpY * side;
    world.shockwaves.push({
      x: fx,
      y: fy,
      radius: 16,
      maxRadius: 210,
      life: 0.46,
      maxLife: 0.46,
      color: Math.abs(k) % 2 === 0 ? '#E0E7FF' : '#818CF8',
    });
    spawnParticles(world, fx, fy, '#F5F9FF', 8);
    spawnParticles(world, fx, fy, '#8F1F26', 5);
  }
  // Daño secundario balanceado (-40% frente a 210 -> 126)
  damageArea(world, combat, cx, cy, 580, 126 * dmgMult, 360, 'ult_tsuki');
}

export function updateTelegraphs(world: WorldState, dt: number, combat: CombatContext): void {
  const p = world.player;
  for (let i = world.telegraphs.length - 1; i >= 0; i--) {
    const tg = world.telegraphs[i];
    tg.timer -= dt;
    if (tg.timer <= 0) {
      combat.sound.playNova();
      triggerShake(world, 0.16, 6);
      world.shockwaves.push({
        x: tg.x,
        y: tg.y,
        radius: 12,
        maxRadius: tg.radius,
        life: 0.34,
        maxLife: 0.34,
        color: '#E11D48',
      });
      spawnParticles(world, tg.x, tg.y, '#FB7185', 14);
      if (Math.hypot(p.x - tg.x, p.y - tg.y) <= tg.radius + 10) {
        damagePlayer(world, combat, tg.damage);
      }
      world.telegraphs.splice(i, 1);
      if (world.paused) return;
    }
  }
}

export function updateAltars(
  world: WorldState,
  dt: number,
  combat: CombatContext,
  hooks: UltimateHooks
): void {
  const p = world.player;
  for (let i = world.altars.length - 1; i >= 0; i--) {
    const a = world.altars[i];
    const dist = Math.hypot(p.x - a.x, p.y - a.y);
    if (dist <= a.radius) {
      a.progress = Math.min(1, a.progress + dt / a.duration);
      if (Math.random() < dt * 8) {
        spawnParticles(
          world,
          a.x + (Math.random() - 0.5) * a.radius,
          a.y + (Math.random() - 0.5) * a.radius,
          '#F6D38B',
          1
        );
      }
      if (a.progress >= 1) {
        world.altars.splice(i, 1);
        p.hp = Math.min(p.maxHp, p.hp + 40);
        combat.sound.playPickupSpecial();
        world.shockwaves.push({
          x: a.x,
          y: a.y,
          radius: 14,
          maxRadius: 220,
          life: 0.45,
          maxLife: 0.45,
          color: '#F6D38B',
        });
        hooks.onToast('✦ BENDICIÓN DEL ALTAR CONCEDIDA ✦');
        hooks.onTriggerChest();
        return;
      }
    } else if (a.progress > 0) {
      a.progress = Math.max(0, a.progress - dt * 0.22);
    }
  }
}
