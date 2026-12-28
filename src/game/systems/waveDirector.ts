import type { SoundEngine } from '../audio';
import type { Enemy, EnemyKind } from '../core/entities';
import type { WorldState } from '../core/worldState';

interface EnemySpec {
  r: number;
  hp: number;
  spd: number;
  dmg: number;
  xp: number;
  gold: number;
  name?: string;
}

const ENEMY_BASE_SPECS: Record<EnemyKind, EnemySpec> = {
  wisp: { r: 22, hp: 16, spd: 86, dmg: 7, xp: 2, gold: 0 },
  acolyte: { r: 24, hp: 32, spd: 72, dmg: 11, xp: 3, gold: 1 },
  wraith: { r: 23, hp: 24, spd: 116, dmg: 10, xp: 3, gold: 1 },
  golem: { r: 36, hp: 96, spd: 46, dmg: 18, xp: 7, gold: 2 },
  cultist: { r: 26, hp: 46, spd: 60, dmg: 12, xp: 5, gold: 2 },
  miniboss: { r: 42, hp: 440, spd: 76, dmg: 22, xp: 25, gold: 18, name: 'Campeón de Obsidiana' },
  boss: { r: 58, hp: 7200, spd: 78, dmg: 28, xp: 80, gold: 75, name: 'Arconte del Solsticio' },
};

const WAVE_TOASTS: Record<number, string> = {
  2: 'OLEADA II — LOS ACÓLITOS DESPIERTAN',
  3: 'OLEADA III — GÓLEMS DE PIZARRA',
  4: 'OLEADA IV — CULTISTAS RÚNICOS',
  5: 'EL ECLIPSE SE CIERRA...',
};

export interface WaveDirectorHooks {
  sound: SoundEngine;
  onToast: (message: string) => void;
}

export function spawnEnemy(
  world: WorldState,
  kind: EnemyKind,
  minutes: number,
  overridePos?: { x: number; y: number }
): Enemy {
  const viewR = Math.hypot(world.viewportWidth * 0.5, world.viewportHeight * 0.5) + 90;
  const ang = Math.random() * Math.PI * 2;
  const x = overridePos ? overridePos.x : world.player.x + Math.cos(ang) * viewR;
  const y = overridePos ? overridePos.y : world.player.y + Math.sin(ang) * viewR;
  const scale = kind === 'boss' ? 1 + minutes * 0.15 : 1 + minutes * 0.38;
  const s = ENEMY_BASE_SPECS[kind];
  const hp = s.hp * scale;

  const enemy: Enemy = {
    id: world.nextEnemyId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: s.r,
    hp,
    maxHp: hp,
    speed: s.spd,
    damage: s.dmg,
    xpValue: s.xp,
    goldValue: s.gold,
    hitFlash: 0,
    shootTimer: kind === 'boss' ? 2.4 : 3.0,
    name: s.name,
  };
  world.enemies.push(enemy);
  return enemy;
}

export function updateWaveDirector(
  world: WorldState,
  dt: number,
  hooks: WaveDirectorHooks
): void {
  // En la zona del Jefe Final, pausar oleadas comunes para duelo puro contra el Arconte
  if (world.bossArena?.active) return;

  const d = world.director;
  const minutes = world.elapsed / 60;
  const waveIdx = Math.floor(minutes) + 1;

  if (waveIdx > d.waveAnnounced && waveIdx <= 6) {
    d.waveAnnounced = waveIdx;
    const msg = WAVE_TOASTS[waveIdx];
    if (msg) hooks.onToast(msg);
  }

  // Mini-jefe cada ~110 segundos
  if (world.elapsed >= d.nextMiniBossTime) {
    d.nextMiniBossTime += 110;
    spawnEnemy(world, 'miniboss', minutes);
    hooks.sound.playBossHorn();
    hooks.onToast('¡CAMPEÓN DE OBSIDIANA APARECE!');
  }

  // Jefe final a los 5:00 (300s) si aún no se invocó vía los 3 pilares
  if (!d.bossSpawned && !d.ritualSpawned && world.elapsed >= 300) {
    d.bossSpawned = true;
    spawnEnemy(world, 'boss', minutes);
    hooks.sound.playBossHorn();
    hooks.sound.setBossMusic(true);
    hooks.onToast('JEFE FINAL: ARCONTE DEL SOLSTICIO');
  }

  // Altares interactivos en el mapa (riesgo / recompensa) cada ~75s
  d.altarSpawnTimer -= dt;
  if (d.altarSpawnTimer <= 0 && world.altars.length < 1) {
    d.altarSpawnTimer = 75;
    const ang = Math.random() * Math.PI * 2;
    const dist = 360 + Math.random() * 180;
    world.altars.push({
      x: world.player.x + Math.cos(ang) * dist,
      y: world.player.y + Math.sin(ang) * dist,
      radius: 86,
      progress: 0,
      duration: 4.0,
    });
    hooks.onToast('✦ UN ALTAR DE CENIZA HA DESPERTADO ✦');
  }

  // Oleada regular
  const maxEnemies = world.tier === 0 ? 95 : 165;
  d.spawnTimer -= dt;
  if (d.spawnTimer <= 0 && world.enemies.length < maxEnemies) {
    d.spawnTimer = Math.max(0.22, 1.05 - minutes * 0.14);
    const batch = Math.min(5, 1 + Math.floor(minutes * 0.85));
    for (let i = 0; i < batch; i++) {
      const roll = Math.random();
      let kind: EnemyKind = 'wisp';
      if (minutes >= 3 && roll < 0.18) kind = 'cultist';
      else if (minutes >= 2 && roll < 0.34) kind = 'golem';
      else if (minutes >= 1.2 && roll < 0.56) kind = 'wraith';
      else if (minutes >= 0.45 && roll < 0.82) kind = 'acolyte';
      spawnEnemy(world, kind, minutes);
    }
  }

  // Braseros periódicos (reciclar los que quedaron muy lejos para que sigan apareciendo en toda la partida)
  for (let i = world.braziers.length - 1; i >= 0; i--) {
    const b = world.braziers[i];
    if (Math.hypot(b.x - world.player.x, b.y - world.player.y) > 1500) {
      world.braziers.splice(i, 1);
    }
  }
  d.brazierTimer -= dt;
  if (d.brazierTimer <= 0 && world.braziers.length < 7) {
    d.brazierTimer = 14;
    const ang = Math.random() * Math.PI * 2;
    const dist = 420 + Math.random() * 240;
    world.braziers.push({
      x: world.player.x + Math.cos(ang) * dist,
      y: world.player.y + Math.sin(ang) * dist,
      hp: 20,
      hitFlash: 0,
    });
  }
}
