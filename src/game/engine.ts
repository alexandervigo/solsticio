import type { Renderer3D, RenderState3D } from './renderer3d';
import { SoundEngine } from './audio';
import { CHARACTER_MAP, PASSIVES, WEAPONS } from './catalog';
import {
  SpriteAtlas,
  buildGothicFloorTile,
  type IllustratedKey,
  type PropKey,
} from './sprites';
import type {
  CharacterId,
  HudSnapshot,
  PassiveId,
  PerformanceTier,
  RunSummary,
  SaveData,
  UpgradeChoice,
  WeaponId,
} from './types';

interface Enemy {
  id: number;
  kind: 'wisp' | 'acolyte' | 'golem' | 'wraith' | 'cultist' | 'miniboss' | 'boss';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  goldValue: number;
  hitFlash: number;
  shootTimer: number;
  name?: string;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierce: number;
  life: number;
  maxLife: number;
  color: string;
  fromEnemy: boolean;
  isWave?: boolean;
  hitIds: Set<number>;
}

interface ArcaneBeam {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  life: number;
  maxLife: number;
  evolved: boolean;
}

interface GravityWell {
  x: number;
  y: number;
  radius: number;
  pullStrength: number;
  damagePerTick: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  evolved: boolean;
}

interface AlchemySeal {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  evolved: boolean;
}

interface DashStreak {
  x: number;
  y: number;
  angle: number;
  length: number;
  color: string;
  life: number;
  maxLife: number;
}

interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  life: number;
  maxLife: number;
  evolved: boolean;
}

interface FireZone {
  x: number;
  y: number;
  radius: number;
  damagePerTick: number;
  life: number;
  maxLife: number;
  tickTimer: number;
}

interface ThrownFlask {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  height: number;
  progress: number;
  duration: number;
  radius: number;
  damage: number;
  zoneLife: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface LightningBolt {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface Gem {
  x: number;
  y: number;
  value: number;
  tier: 'small' | 'med' | 'large';
  magnetized: boolean;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'heal' | 'magnet' | 'gold' | 'chest';
  value: number;
  bob: number;
}

interface Brazier {
  x: number;
  y: number;
  hp: number;
  hitFlash: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  crit: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelUp: (choices: UpgradeChoice[], reason: 'level' | 'chest') => void;
  onToast: (message: string) => void;
  onRunEnd: (summary: RunSummary) => void;
  onPauseRequest: () => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundEngine;
  private callbacks: EngineCallbacks;

  private floorPattern: CanvasPattern | null = null;
  private sprites = new SpriteAtlas();
  private renderer3d: Renderer3D | null = null;
  private renderer3dLoading = false;
  private webglAvailable: boolean | null = null;
  private isMoving = false;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private running = false;
  private paused = false;
  private endlessMode = false;
  private godMode = false;

  // Performance & accessibility (3D exclusivo)
  private reducedMotion = false;
  private autoTier: PerformanceTier = 2;
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private hudThrottle = 0;

  // Input state
  private keys = new Set<string>();
  private touchActive = false;
  private touchId: number | null = null;
  private touchOriginX = 0;
  private touchOriginY = 0;
  private touchCurrX = 0;
  private touchCurrY = 0;

  // Player & run state
  private characterId: CharacterId = 'vaelen';
  private saveSnapshot!: SaveData;
  private px = 0;
  private py = 0;
  private pvx = 0;
  private pvy = 0;
  private facingX = 1;
  private facingY = 0;
  private hp = 100;
  private maxHp = 100;
  private invulnTimer = 0;
  private xp = 0;
  private xpNext = 10;
  private level = 1;
  private elapsed = 0;
  private kills = 0;
  private runGold = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private orbAngle = 0;
  private walkAnim = 0;
  private attackAnimTimer = 0;
  private readonly attackAnimDuration = 0.28;
  private spinAnimTimer = 0;
  private readonly spinAnimDuration = 0.52;
  private dodgeTimer = 0;
  private readonly dodgeDuration = 0.16;
  private dodgeCooldown = 0;
  private readonly dodgeCooldownMax = 0.95;
  private dodgeDirX = 1;
  private dodgeDirY = 0;
  private dodgeTrailTick = 0;

  // Weapons & passives
  private weaponLevels = new Map<WeaponId, number>();
  private evolvedWeapons = new Set<WeaponId>();
  private weaponTimers = new Map<WeaponId, number>();
  private passiveLevels = new Map<PassiveId, number>();

  // Entities
  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private slashes: SlashEffect[] = [];
  private fireZones: FireZone[] = [];
  private thrownFlasks: ThrownFlask[] = [];
  private shockwaves: Shockwave[] = [];
  private bolts: LightningBolt[] = [];
  private beams: ArcaneBeam[] = [];
  private vortices: GravityWell[] = [];
  private alchemySeals: AlchemySeal[] = [];
  private dashStreaks: DashStreak[] = [];
  private gems: Gem[] = [];
  private pickups: Pickup[] = [];
  private braziers: Brazier[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  // Director timers
  private spawnTimer = 0;
  private brazierTimer = 4;
  private nextMiniBossTime = 110;
  private bossSpawned = false;
  private waveAnnounced = 0;

  // Bound handlers for clean disposal
  private readonly onResizeBound: () => void;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onVisibilityBound: () => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      throw new Error('No se pudo inicializar el contexto Canvas 2D.');
    }
    this.ctx = context;
    this.sound = sound;
    this.callbacks = callbacks;

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.detectInitialTier();
    this.buildFloorPattern();

    this.onResizeBound = () => this.resize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onVisibilityBound = () => {
      if (document.hidden && this.running && !this.paused) {
        this.callbacks.onPauseRequest();
      }
    };
    this.onTouchStartBound = (e) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e) => this.handleTouchMove(e);
    this.onTouchEndBound = (e) => this.handleTouchEnd(e);

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    this.canvas.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.canvas.addEventListener('touchend', this.onTouchEndBound);
    this.canvas.addEventListener('touchcancel', this.onTouchEndBound);

    this.resize();
    this.renderAttractBackdrop();
  }

  private detectInitialTier(): void {
    this.autoTier = 2;
  }

  public getEffectiveTier(): PerformanceTier {
    return this.autoTier;
  }

  private async ensureRenderer3D(): Promise<void> {
    if (this.renderer3d || this.renderer3dLoading || this.webglAvailable === false) return;
    this.renderer3dLoading = true;
    try {
      const mod = await import('./renderer3d');
      this.webglAvailable = true;
      const parent = this.canvas.parentElement;
      if (parent && !this.renderer3d) {
        this.renderer3d = new mod.Renderer3D(parent);
        this.renderer3d.resize(window.innerWidth, window.innerHeight, this.getEffectiveTier());
        this.renderer3d.setVisible(this.running);
      }
    } catch {
      this.webglAvailable = false;
    } finally {
      this.renderer3dLoading = false;
    }
  }

  private resize(): void {
    const tier = this.getEffectiveTier();
    const maxDpr = tier === 0 ? 1 : tier === 1 ? 1.25 : 1.75;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(320, Math.floor(window.innerWidth));
    const h = Math.max(320, Math.floor(window.innerHeight));
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.renderer3d) {
      this.renderer3d.resize(w, h, tier);
    }
    if (!this.running) {
      this.renderAttractBackdrop();
    }
  }

  private buildFloorPattern(): void {
    const tile = buildGothicFloorTile();
    this.floorPattern = this.ctx.createPattern(tile, 'repeat');
  }

  public renderAttractBackdrop(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.ctx.fillStyle = '#0E0F12';
    this.ctx.fillRect(0, 0, w, h);
    if (this.floorPattern) {
      this.ctx.fillStyle = this.floorPattern;
      this.ctx.fillRect(0, 0, w, h);
    }
    const grad = this.ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.45, Math.max(w, h) * 0.65);
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
    grad.addColorStop(1, 'rgba(8, 9, 12, 0.72)');
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, w, h);
  }

  public startRun(characterId: CharacterId, save: SaveData): void {
    this.characterId = characterId;
    this.saveSnapshot = save;
    const char = CHARACTER_MAP[characterId];

    this.px = 0;
    this.py = 0;
    this.pvx = 0;
    this.pvy = 0;
    this.facingX = 1;
    this.facingY = 0;
    this.maxHp = char.stats.maxHp + save.metaLevels.vitality * 15;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.xp = 0;
    this.xpNext = 8;
    this.level = 1;
    this.elapsed = 0;
    this.kills = 0;
    this.runGold = 0;
    this.shakeTime = 0;
    this.orbAngle = 0;
    this.attackAnimTimer = 0;
    this.spinAnimTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.endlessMode = false;

    this.weaponLevels.clear();
    this.evolvedWeapons.clear();
    this.weaponTimers.clear();
    this.passiveLevels.clear();

    this.weaponLevels.set(char.startWeapon, 1);
    this.weaponTimers.set(char.startWeapon, 0.15);

    this.enemies = [];
    this.projectiles = [];
    this.slashes = [];
    this.fireZones = [];
    this.thrownFlasks = [];
    this.shockwaves = [];
    this.bolts = [];
    this.beams = [];
    this.vortices = [];
    this.alchemySeals = [];
    this.dashStreaks = [];
    this.gems = [];
    this.pickups = [];
    this.braziers = [];
    this.particles = [];
    this.floatingTexts = [];

    this.spawnTimer = 0.2;
    this.brazierTimer = 3;
    this.nextMiniBossTime = 110;
    this.bossSpawned = false;
    this.waveAnnounced = 0;
    this.keys.clear();
    this.touchActive = false;

    // Initial braziers around spawn
    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI * 2 * i) / 4 + 0.4;
      this.braziers.push({ x: Math.cos(ang) * 320, y: Math.sin(ang) * 320, hp: 20, hitFlash: 0 });
    }

    this.running = true;
    this.paused = false;
    this.fpsSamples.length = 0;
    this.autoTier = 2;
    this.lastFrameTime = performance.now();
    this.sound.unlock();
    this.sound.startMusic();
    void this.ensureRenderer3D();
    if (this.renderer3d) {
      this.renderer3d.setVisible(true);
    }
    this.emitHud();

    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.running) {
      this.lastFrameTime = performance.now();
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public continueEndless(): void {
    this.endlessMode = true;
    this.paused = false;
    this.lastFrameTime = performance.now();
    this.callbacks.onToast('MODO INFINITO ACTIVADO');
  }

  // =========================================================================
  // CAMPO DE PRUEBAS (Studio Sandbox para inspeccionar cambios en 1 clic)
  // =========================================================================
  public setGodMode(enabled: boolean): void {
    this.godMode = enabled;
    if (enabled) this.hp = this.maxHp;
    this.emitHud();
  }

  public isGodMode(): boolean {
    return this.godMode;
  }

  public debugSwitchCharacter(id: CharacterId): void {
    this.characterId = id;
    const char = CHARACTER_MAP[id];
    // Limpiar armas del héroe anterior para mantener separación estricta por personaje
    this.weaponLevels.clear();
    this.evolvedWeapons.clear();
    this.weaponTimers.clear();
    this.weaponLevels.set(char.startWeapon, 1);
    this.weaponTimers.set(char.startWeapon, 0.1);
    this.hp = this.maxHp;
    this.emitHud();
    this.callbacks.onToast(`HÉROE ACTIVO: ${char.name.toUpperCase()}`);
  }

  public debugToggleWeapon(wId: WeaponId, evolve = false): boolean {
    const isActive = this.weaponLevels.has(wId) && (evolve ? this.evolvedWeapons.has(wId) : !this.evolvedWeapons.has(wId));
    if (isActive) {
      if (evolve) {
        this.evolvedWeapons.delete(wId);
      } else {
        this.weaponLevels.delete(wId);
        this.evolvedWeapons.delete(wId);
        this.weaponTimers.delete(wId);
      }
      this.emitHud();
      return false;
    }
    this.weaponLevels.set(wId, evolve ? 5 : Math.max(1, this.weaponLevels.get(wId) ?? 1));
    if (evolve) this.evolvedWeapons.add(wId);
    else this.evolvedWeapons.delete(wId);
    this.weaponTimers.set(wId, 0);
    this.emitHud();
    return true;
  }

  public debugSpawnEnemy(kind: Enemy['kind']): void {
    const ang = Math.atan2(this.facingY, this.facingX);
    const dist = kind === 'boss' ? 240 : 185;
    const x = this.px + Math.cos(ang) * dist;
    const y = this.py + Math.sin(ang) * dist;
    this.spawnEnemy(kind, Math.max(1, this.elapsed / 60));
    const latest = this.enemies[this.enemies.length - 1];
    if (latest) {
      latest.x = x;
      latest.y = y;
    }
    if (kind === 'boss' || kind === 'miniboss') {
      this.sound.playBossHorn();
    }
    this.emitHud();
  }

  public debugClearEnemies(): void {
    this.enemies = [];
    this.projectiles = [];
    this.emitHud();
  }

  public debugOpenLevelUp(): void {
    this.triggerUpgradeModal('level');
  }

  public debugTriggerDeath(): void {
    this.finishRun(false);
  }

  public stopRun(): void {
    this.running = false;
    this.paused = false;
    this.sound.stopMusic();
    if (this.renderer3d) {
      this.renderer3d.setVisible(false);
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.renderAttractBackdrop();
  }

  public applyUpgrade(choice: UpgradeChoice): void {
    if (choice.kind === 'evolution') {
      const wId = choice.id as WeaponId;
      this.evolvedWeapons.add(wId);
      this.sound.playPickupSpecial();
      const def = WEAPONS[wId];
      this.callbacks.onToast(`EVOLUCIÓN: ${def.evolvedName ?? def.name}`);
    } else if (choice.kind === 'weapon') {
      const wId = choice.id as WeaponId;
      const prev = this.weaponLevels.get(wId) ?? 0;
      this.weaponLevels.set(wId, prev + 1);
      if (prev === 0) this.weaponTimers.set(wId, 0.2);
    } else if (choice.kind === 'passive') {
      const pId = choice.id as PassiveId;
      const prev = this.passiveLevels.get(pId) ?? 0;
      this.passiveLevels.set(pId, prev + 1);
      if (pId === 'crimson_chalice') {
        this.maxHp += 25;
        this.hp = Math.min(this.maxHp, this.hp + 25);
      }
    } else if (choice.kind === 'heal') {
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.4));
      this.runGold += 25;
    }

    this.paused = false;
    this.lastFrameTime = performance.now();
    this.emitHud();
  }

  private loop(now: number): void {
    if (!this.running) return;
    this.rafId = requestAnimationFrame((t) => this.loop(t));

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (!this.paused && rawDt > 0 && rawDt < 0.25) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length > 60) {
        const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
        this.currentFps = Math.round(avg);
        this.fpsSamples.length = 0;
      }
    }

    if (!this.paused) {
      this.update(dt);
    }
    this.render();
  }

  // Computed stats
  private getDamageMult(): number {
    const char = CHARACTER_MAP[this.characterId];
    const passive = (this.passiveLevels.get('ember_heart') ?? 0) * 0.18;
    const meta = this.saveSnapshot.metaLevels.might * 0.08;
    return char.stats.damageMult + passive + meta;
  }

  private getCooldownMult(): number {
    const char = CHARACTER_MAP[this.characterId];
    const passive = (this.passiveLevels.get('hourglass') ?? 0) * 0.1;
    return Math.max(0.38, char.stats.cooldownMult - passive);
  }

  private getAreaMult(): number {
    return 1 + (this.passiveLevels.get('gravity_tome') ?? 0) * 0.12;
  }

  private getMoveSpeed(): number {
    const char = CHARACTER_MAP[this.characterId];
    const passive = (this.passiveLevels.get('ash_boots') ?? 0) * 0.12;
    const meta = this.saveSnapshot.metaLevels.swiftness * 0.06;
    return char.stats.speed * (1 + passive + meta);
  }

  private getPickupRadius(): number {
    const char = CHARACTER_MAP[this.characterId];
    const passive = (this.passiveLevels.get('gravity_tome') ?? 0) * 0.28;
    return char.stats.pickupRadius * (1 + passive);
  }

  private getCritStats(): { chance: number; mult: number } {
    const char = CHARACTER_MAP[this.characterId];
    const lvl = this.passiveLevels.get('obsidian_lens') ?? 0;
    return {
      chance: Math.min(0.75, char.stats.critChance + lvl * 0.09),
      mult: 1.75 + lvl * 0.25,
    };
  }

  private update(dt: number): void {
    this.elapsed += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.shakeTime > 0) this.shakeTime -= dt;
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    if (this.spinAnimTimer > 0) this.spinAnimTimer = Math.max(0, this.spinAnimTimer - dt);
    if (this.dodgeTimer > 0) this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

    // HP regen from Crimson Chalice
    const chalice = this.passiveLevels.get('crimson_chalice') ?? 0;
    if (chalice > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + chalice * 0.65 * dt);
    }

    this.updatePlayerMovement(dt);
    this.updateWaveDirector(dt);
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateThrownFlasks(dt);
    this.updateFireZones(dt);
    this.updateVortices(dt);
    this.updateEnemies(dt);
    this.updateGemsAndPickups(dt);
    this.updateEffects(dt);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.12) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private updatePlayerMovement(dt: number): void {
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    if (this.touchActive) {
      const dx = this.touchCurrX - this.touchOriginX;
      const dy = this.touchCurrY - this.touchOriginY;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        mx = dx / dist;
        my = dy / dist;
      }
    }

    // Dash ultra veloz con curva ease-out explosiva y estelas direccionales
    if (this.dodgeTimer > 0) {
      const progress = this.dodgeTimer / this.dodgeDuration; // 1 -> 0
      const burstMult = 2.2 + 3.4 * progress; // arranca a 5.6x (~1100 px/s) y frena seco
      const dashSpeed = this.getMoveSpeed() * burstMult;
      this.pvx = this.dodgeDirX * dashSpeed;
      this.pvy = this.dodgeDirY * dashSpeed;
      this.px += this.pvx * dt;
      this.py += this.pvy * dt;
      this.facingX = this.dodgeDirX;
      this.facingY = this.dodgeDirY;
      this.isMoving = true;

      this.dodgeTrailTick -= dt;
      if (this.dodgeTrailTick <= 0) {
        this.dodgeTrailTick = 0.032;
        const dashAngle = Math.atan2(this.dodgeDirY, this.dodgeDirX);
        const dodgeColor =
          this.characterId === 'lyra'
            ? '#56F0D2'
            : this.characterId === 'kael'
              ? '#FF4C4C'
              : '#F6D38B';
        const perpX = -this.dodgeDirY;
        const perpY = this.dodgeDirX;
        const offset = (Math.random() - 0.5) * 24;
        this.dashStreaks.push({
          x: this.px - this.dodgeDirX * 18 + perpX * offset,
          y: this.py - this.dodgeDirY * 18 + perpY * offset,
          angle: dashAngle,
          length: 92 + Math.random() * 44,
          color: dodgeColor,
          life: 0.16,
          maxLife: 0.16,
        });
      }
      return;
    }

    const len = Math.hypot(mx, my);
    const speed = this.getMoveSpeed();
    const targetVx = len > 0 ? (mx / len) * speed : 0;
    const targetVy = len > 0 ? (my / len) * speed : 0;
    const rate = len > 0 ? 16 : 13;
    const blend = 1 - Math.exp(-rate * dt);
    this.pvx += (targetVx - this.pvx) * blend;
    this.pvy += (targetVy - this.pvy) * blend;

    const curSpeed = Math.hypot(this.pvx, this.pvy);
    this.isMoving = curSpeed > 14;
    if (curSpeed > 1) {
      this.px += this.pvx * dt;
      this.py += this.pvy * dt;
      if (len > 0) {
        this.facingX = mx / len;
        this.facingY = my / len;
      }
      this.walkAnim += dt * (curSpeed / Math.max(1, speed)) * 11.5;
    }
  }

  private updateWaveDirector(dt: number): void {
    const minutes = this.elapsed / 60;
    const waveIdx = Math.floor(minutes) + 1;
    if (waveIdx > this.waveAnnounced && waveIdx <= 6) {
      this.waveAnnounced = waveIdx;
      if (waveIdx === 2) this.callbacks.onToast('OLEADA II — LOS ACÓLITOS DESPIERTAN');
      if (waveIdx === 3) this.callbacks.onToast('OLEADA III — GÓLEMS DE PIZARRA');
      if (waveIdx === 4) this.callbacks.onToast('OLEADA IV — CULTISTAS RÚNICOS');
      if (waveIdx === 5) this.callbacks.onToast('EL ECLIPSE SE CIERRA...');
    }

    // Mini-boss every ~110 seconds
    if (this.elapsed >= this.nextMiniBossTime) {
      this.nextMiniBossTime += 110;
      this.spawnEnemy('miniboss', minutes);
      this.sound.playBossHorn();
      this.callbacks.onToast('¡CAMPEÓN DE OBSIDIANA APARECE!');
    }

    // Final boss at 5:00 (300s)
    if (!this.bossSpawned && this.elapsed >= 300) {
      this.bossSpawned = true;
      this.spawnEnemy('boss', minutes);
      this.sound.playBossHorn();
      this.callbacks.onToast('JEFE FINAL: ARCONTE DEL SOLSTICIO');
    }

    // Regular spawning
    const maxEnemies = this.getEffectiveTier() === 0 ? 95 : 165;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < maxEnemies) {
      const interval = Math.max(0.22, 1.05 - minutes * 0.14);
      this.spawnTimer = interval;
      const batch = Math.min(5, 1 + Math.floor(minutes * 0.85));
      for (let i = 0; i < batch; i++) {
        const roll = Math.random();
        let kind: Enemy['kind'] = 'wisp';
        if (minutes >= 3 && roll < 0.18) kind = 'cultist';
        else if (minutes >= 2 && roll < 0.34) kind = 'golem';
        else if (minutes >= 1.2 && roll < 0.56) kind = 'wraith';
        else if (minutes >= 0.45 && roll < 0.82) kind = 'acolyte';
        this.spawnEnemy(kind, minutes);
      }
    }

    // Spawn braziers periodically
    this.brazierTimer -= dt;
    if (this.brazierTimer <= 0 && this.braziers.length < 7) {
      this.brazierTimer = 14;
      const ang = Math.random() * Math.PI * 2;
      const dist = 420 + Math.random() * 240;
      this.braziers.push({
        x: this.px + Math.cos(ang) * dist,
        y: this.py + Math.sin(ang) * dist,
        hp: 20,
        hitFlash: 0,
      });
    }
  }

  private spawnEnemy(kind: Enemy['kind'], minutes: number): void {
    const viewR = Math.hypot(window.innerWidth * 0.5, window.innerHeight * 0.5) + 90;
    const ang = Math.random() * Math.PI * 2;
    const x = this.px + Math.cos(ang) * viewR;
    const y = this.py + Math.sin(ang) * viewR;
    const scale = 1 + minutes * 0.38;

    const specs: Record<Enemy['kind'], { r: number; hp: number; spd: number; dmg: number; xp: number; gold: number; name?: string }> = {
      wisp: { r: 22, hp: 16 * scale, spd: 86, dmg: 7, xp: 2, gold: 0 },
      acolyte: { r: 24, hp: 32 * scale, spd: 72, dmg: 11, xp: 3, gold: 1 },
      wraith: { r: 23, hp: 24 * scale, spd: 116, dmg: 10, xp: 3, gold: 1 },
      golem: { r: 36, hp: 96 * scale, spd: 46, dmg: 18, xp: 7, gold: 2 },
      cultist: { r: 26, hp: 46 * scale, spd: 60, dmg: 12, xp: 5, gold: 2 },
      miniboss: { r: 42, hp: 440 * scale, spd: 76, dmg: 22, xp: 25, gold: 18, name: 'Campeón de Obsidiana' },
      boss: { r: 58, hp: 2400 * (1 + minutes * 0.15), spd: 78, dmg: 28, xp: 80, gold: 75, name: 'Arconte del Solsticio' },
    };

    const s = specs[kind];
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: s.r,
      hp: s.hp,
      maxHp: s.hp,
      speed: s.spd,
      damage: s.dmg,
      xpValue: s.xp,
      goldValue: s.gold,
      hitFlash: 0,
      shootTimer: kind === 'boss' ? 2.4 : 3.0,
      name: s.name,
    });
  }

  private updateWeapons(dt: number): void {
    const cdMult = this.getCooldownMult();
    const dmgMult = this.getDamageMult();
    const areaMult = this.getAreaMult();

    // Orbiting orbs are continuous
    const orbLvl = this.weaponLevels.get('orbs') ?? 0;
    if (orbLvl > 0) {
      const evolved = this.evolvedWeapons.has('orbs');
      const speed = evolved ? 4.8 : 2.6 + orbLvl * 0.25;
      this.orbAngle += dt * speed;
      const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
      const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * areaMult;
      const orbHitR = evolved ? 18 : 13;
      const dmg = (evolved ? 34 : 13 + orbLvl * 5) * dmgMult;

      const t = (this.weaponTimers.get('orbs') ?? 0) - dt;
      if (t <= 0) {
        this.weaponTimers.set('orbs', evolved ? 0.14 : 0.24);
        for (let i = 0; i < count; i++) {
          const a = this.orbAngle + (Math.PI * 2 * i) / count;
          const ox = this.px + Math.cos(a) * orbitR;
          const oy = this.py + Math.sin(a) * orbitR;
          this.damageArea(ox, oy, orbHitR + 14, dmg, 130);
        }
      } else {
        this.weaponTimers.set('orbs', t);
      }
    }

    // Cooldown-based weapons
    for (const [wId, lvl] of this.weaponLevels.entries()) {
      if (wId === 'orbs') continue;
      let timer = (this.weaponTimers.get(wId) ?? 0) - dt;
      if (timer > 0) {
        this.weaponTimers.set(wId, timer);
        continue;
      }

      const evolved = this.evolvedWeapons.has(wId);

      if (wId === 'scythe') {
        timer = (evolved ? 0.72 : Math.max(0.75, 1.32 - lvl * 0.09)) * cdMult;
        const radius = (evolved ? 148 : 96 + lvl * 12) * areaMult;
        const angle = Math.atan2(this.facingY, this.facingX);
        const arc = evolved ? Math.PI * 2 : Math.PI * 0.85;
        const dmg = (evolved ? 54 : 20 + lvl * 8) * dmgMult;

        this.slashes.push({ x: this.px, y: this.py, angle, radius, arc, life: 0.26, maxLife: 0.26, evolved });
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playSlash(evolved);
        this.spawnParticles(
          this.px + Math.cos(angle) * (radius * 0.72),
          this.py + Math.sin(angle) * (radius * 0.72),
          evolved ? '#F0C878' : '#C89B54',
          5
        );

        let hits = 0;
        for (const e of this.enemies) {
          const dx = e.x - this.px;
          const dy = e.y - this.py;
          const dist = Math.hypot(dx, dy);
          if (dist <= radius + e.radius) {
            if (evolved) {
              this.damageEnemy(e, dmg, dx, dy, 170);
              hits++;
            } else {
              const ea = Math.atan2(dy, dx);
              const diff = Math.abs(normalizeAngle(ea - angle));
              if (diff <= arc * 0.55) {
                this.damageEnemy(e, dmg, dx, dy, 150);
                hits++;
              }
            }
          }
        }
        if (evolved && hits > 0) {
          this.hp = Math.min(this.maxHp, this.hp + Math.min(4, hits * 0.8));
        }
        this.hitBraziersInRadius(this.px, this.py, radius);
      } else if (wId === 'golden_wave') {
        timer = (evolved ? 0.72 : Math.max(0.85, 1.45 - lvl * 0.1)) * cdMult;
        const baseAng = Math.atan2(this.facingY, this.facingX);
        const count = evolved ? 2 : 1;
        const dmg = (evolved ? 52 : 24 + lvl * 8) * dmgMult;
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playSlash(true);
        for (let i = 0; i < count; i++) {
          const ang = baseAng + (count === 2 ? (i === 0 ? -0.18 : 0.18) : 0);
          const spd = evolved ? 520 : 440;
          this.projectiles.push({
            x: this.px + Math.cos(ang) * 28,
            y: this.py + Math.sin(ang) * 28,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            radius: (evolved ? 38 : 26 + lvl * 3) * areaMult,
            damage: dmg,
            pierce: 99,
            life: 1.05,
            maxLife: 1.05,
            color: '#F6D38B',
            fromEnemy: false,
            isWave: true,
            hitIds: new Set(),
          });
        }
      } else if (wId === 'arcane_beam') {
        timer = (evolved ? 1.15 : Math.max(1.35, 2.35 - lvl * 0.18)) * cdMult;
        const angle = Math.atan2(this.facingY, this.facingX);
        const length = (evolved ? 680 : 480 + lvl * 32) * areaMult;
        const width = (evolved ? 48 : 28 + lvl * 4) * areaMult;
        const dmg = (evolved ? 72 : 30 + lvl * 11) * dmgMult;
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playLightning();
        this.beams.push({ x: this.px, y: this.py, angle, length, width, life: 0.34, maxLife: 0.34, evolved });

        // Daño a todos los enemigos a lo largo del haz direccional
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);
        for (const e of this.enemies) {
          const rx = e.x - this.px;
          const ry = e.y - this.py;
          const proj = rx * dirX + ry * dirY;
          if (proj < 0 || proj > length) continue;
          const perp = Math.abs(rx * -dirY + ry * dirX);
          if (perp <= width * 0.55 + e.radius) {
            this.damageEnemy(e, dmg, dirX, dirY, 130);
          }
        }
      } else if (wId === 'gravity_well') {
        timer = (evolved ? 2.4 : Math.max(2.8, 4.2 - lvl * 0.25)) * cdMult;
        const angle = Math.atan2(this.facingY, this.facingX);
        const dist = 175;
        const vx = this.px + Math.cos(angle) * dist;
        const vy = this.py + Math.sin(angle) * dist;
        const radius = (evolved ? 220 : 145 + lvl * 18) * areaMult;
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playNova();
        this.vortices.push({
          x: vx,
          y: vy,
          radius,
          pullStrength: evolved ? 420 : 280 + lvl * 30,
          damagePerTick: (evolved ? 24 : 9 + lvl * 3.5) * dmgMult,
          life: evolved ? 3.2 : 2.6,
          maxLife: evolved ? 3.2 : 2.6,
          tickTimer: 0.2,
          evolved,
        });
      } else if (wId === 'alchemical_blast') {
        timer = (evolved ? 1.5 : Math.max(1.85, 3.1 - lvl * 0.22)) * cdMult;
        const radius = (evolved ? 240 : 165 + lvl * 18) * areaMult;
        const dmg = (evolved ? 54 : 20 + lvl * 8) * dmgMult;
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playNova();
        this.triggerShake(0.14, 5);
        this.shockwaves.push({
          x: this.px,
          y: this.py,
          radius: 16,
          maxRadius: radius,
          life: 0.34,
          maxLife: 0.34,
          color: '#FF5A36',
        });
        this.shockwaves.push({
          x: this.px,
          y: this.py,
          radius: 8,
          maxRadius: radius * 0.72,
          life: 0.26,
          maxLife: 0.26,
          color: '#FFD066',
        });
        this.alchemySeals.push({
          x: this.px,
          y: this.py,
          radius,
          life: 2.8,
          maxLife: 2.8,
          evolved,
        });
        this.damageArea(this.px, this.py, radius, dmg, evolved ? 620 : 480);
        this.spawnParticles(this.px, this.py, '#FF5A36', 14);
      } else if (wId === 'whirlwind') {
        timer = (evolved ? 0.95 : Math.max(1.35, 2.5 - lvl * 0.2)) * cdMult;
        const radius = (evolved ? 165 : 118 + lvl * 14) * areaMult;
        const dmg = (evolved ? 48 : 22 + lvl * 8) * dmgMult;
        this.spinAnimTimer = this.spinAnimDuration;
        this.slashes.push({ x: this.px, y: this.py, angle: 0, radius, arc: Math.PI * 2, life: 0.42, maxLife: 0.42, evolved: true });
        this.shockwaves.push({
          x: this.px,
          y: this.py,
          radius: 18,
          maxRadius: radius,
          life: 0.36,
          maxLife: 0.36,
          color: evolved ? '#F6D38B' : '#CFD6E3',
        });
        this.sound.playSlash(true);
        this.damageArea(this.px, this.py, radius, dmg, 210);
      } else if (wId === 'knives') {
        timer = (evolved ? 0.24 : Math.max(0.45, 0.95 - lvl * 0.08)) * cdMult;
        const count = evolved ? 5 : Math.min(5, 2 + Math.floor(lvl / 2));
        const baseAng = Math.atan2(this.facingY, this.facingX);
        const dmg = (evolved ? 32 : 16 + lvl * 5) * dmgMult;
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playNeedle(evolved);
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) / 2) * 0.14;
          const ang = baseAng + spread;
          const speed = evolved ? 620 : 520;
          this.projectiles.push({
            x: this.px,
            y: this.py,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            radius: 6,
            damage: dmg,
            pierce: evolved ? 3 : 1 + Math.floor(lvl / 4),
            life: 1.15,
            maxLife: 1.15,
            color: '#CFD6E3',
            fromEnemy: false,
            hitIds: new Set(),
          });
        }
      } else if (wId === 'needles') {
        timer = (evolved ? 0.2 : Math.max(0.45, 0.95 - lvl * 0.08)) * cdMult;
        const count = evolved ? 3 : Math.min(4, 1 + Math.floor(lvl / 2));
        const targets = this.findNearestEnemies(count);
        if (targets.length > 0) {
          this.attackAnimTimer = this.attackAnimDuration;
          this.sound.playNeedle(evolved);
          const dmg = (evolved ? 34 : 15 + lvl * 5) * dmgMult;
          for (let i = 0; i < count; i++) {
            const target = targets[i % targets.length];
            const ang = Math.atan2(target.y - this.py, target.x - this.px) + (i - (count - 1) / 2) * 0.09;
            const speed = evolved ? 560 : 440;
            this.projectiles.push({
              x: this.px,
              y: this.py,
              vx: Math.cos(ang) * speed,
              vy: Math.sin(ang) * speed,
              radius: evolved ? 7 : 5,
              damage: dmg,
              pierce: evolved ? 4 : 1 + Math.floor(lvl / 3),
              life: 1.4,
              maxLife: 1.4,
              color: evolved ? '#FBBF24' : '#F59E0B',
              fromEnemy: false,
              hitIds: new Set(),
            });
          }
        } else {
          timer = 0.25;
        }
      } else if (wId === 'lightning') {
        timer = Math.max(0.75, 1.9 - lvl * 0.18) * cdMult;
        const count = 1 + lvl;
        const candidates = this.enemies.filter((e) => Math.hypot(e.x - this.px, e.y - this.py) < 420);
        if (candidates.length > 0) {
          this.attackAnimTimer = this.attackAnimDuration;
          this.sound.playLightning();
          const dmg = (28 + lvl * 10) * dmgMult;
          const splash = 62 * areaMult;
          for (let i = 0; i < count; i++) {
            const target = candidates[Math.floor(Math.random() * candidates.length)];
            this.bolts.push({ x: target.x, y: target.y, life: 0.22, maxLife: 0.22 });
            this.shockwaves.push({
              x: target.x,
              y: target.y,
              radius: 8,
              maxRadius: splash,
              life: 0.24,
              maxLife: 0.24,
              color: '#FDE68A',
            });
            this.damageArea(target.x, target.y, splash, dmg, 90);
          }
        } else {
          timer = 0.35;
        }
      } else if (wId === 'flask') {
        timer = (evolved ? 0.72 : Math.max(1.15, 2.15 - lvl * 0.18)) * cdMult;
        // Nivel 1: 1 frasco; Nivel 2: 2 frascos; Nivel 3+: 3 frascos en abanico; Evol: 5 frascos
        const count = evolved ? 5 : lvl >= 3 ? 3 : lvl;
        const radius = (evolved ? 84 : 58 + lvl * 8) * areaMult;
        const dmg = (evolved ? 18 : 11 + lvl * 4) * dmgMult;
        this.attackAnimTimer = this.attackAnimDuration;
        const baseAng = Math.atan2(this.facingY, this.facingX);
        for (let i = 0; i < count; i++) {
          const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.38;
          const ang = baseAng + spread;
          const dist = 145 + (i % 2) * 38 + Math.random() * 24;
          const tx = this.px + Math.cos(ang) * dist;
          const ty = this.py + Math.sin(ang) * dist;
          this.thrownFlasks.push({
            startX: this.px,
            startY: this.py,
            targetX: tx,
            targetY: ty,
            x: this.px,
            y: this.py,
            height: 0.85,
            progress: 0,
            duration: 0.4 + i * 0.04,
            radius,
            damage: dmg,
            zoneLife: 3.4 + lvl * 0.3,
          });
        }
      } else if (wId === 'nova') {
        timer = Math.max(1.4, 3.0 - lvl * 0.25) * cdMult;
        const maxR = (135 + lvl * 22) * areaMult;
        const dmg = (22 + lvl * 9) * dmgMult;
        this.shockwaves.push({
          x: this.px,
          y: this.py,
          radius: 16,
          maxRadius: maxR,
          life: 0.35,
          maxLife: 0.35,
          color: '#FB7185',
        });
        this.attackAnimTimer = this.attackAnimDuration;
        this.sound.playNova();
        this.damageArea(this.px, this.py, maxR, dmg, 260);
      }

      this.weaponTimers.set(wId, timer);
    }
  }

  private findNearestEnemies(count: number): Enemy[] {
    if (this.enemies.length === 0) return [];
    return [...this.enemies]
      .sort((a, b) => Math.hypot(a.x - this.px, a.y - this.py) - Math.hypot(b.x - this.px, b.y - this.py))
      .slice(0, count);
  }

  private damageArea(x: number, y: number, radius: number, damage: number, knockback: number): void {
    for (const e of this.enemies) {
      const dx = e.x - x;
      const dy = e.y - y;
      if (Math.hypot(dx, dy) <= radius + e.radius) {
        this.damageEnemy(e, damage, dx, dy, knockback);
      }
    }
    this.hitBraziersInRadius(x, y, radius);
  }

  private hitBraziersInRadius(x: number, y: number, radius: number): void {
    for (let i = this.braziers.length - 1; i >= 0; i--) {
      const b = this.braziers[i];
      if (Math.hypot(b.x - x, b.y - y) <= radius + 18) {
        b.hp -= 20;
        b.hitFlash = 0.12;
        if (b.hp <= 0) {
          const roll = Math.random();
          if (roll < 0.38) {
            this.pickups.push({ x: b.x, y: b.y, kind: 'heal', value: 30, bob: 0 });
          } else if (roll < 0.62) {
            this.pickups.push({ x: b.x, y: b.y, kind: 'magnet', value: 1, bob: 0 });
          } else {
            this.pickups.push({ x: b.x, y: b.y, kind: 'gold', value: 14, bob: 0 });
          }
          this.spawnParticles(b.x, b.y, '#F59E0B', 8);
          this.braziers.splice(i, 1);
        }
      }
    }
  }

  private damageEnemy(e: Enemy, baseDamage: number, dx: number, dy: number, knockback: number): void {
    const crit = this.getCritStats();
    const isCrit = Math.random() < crit.chance;
    const finalDmg = Math.max(1, Math.round(baseDamage * (isCrit ? crit.mult : 1)));
    e.hp -= finalDmg;
    e.hitFlash = 0.1;

    const kbResist = e.kind === 'boss' ? 0.05 : e.kind === 'miniboss' ? 0.2 : e.kind === 'golem' ? 0.35 : 1;
    const dist = Math.hypot(dx, dy) || 1;
    e.vx += (dx / dist) * knockback * kbResist;
    e.vy += (dy / dist) * knockback * kbResist;

    if (this.floatingTexts.length < 48) {
      this.floatingTexts.push({
        x: e.x + (Math.random() - 0.5) * 14,
        y: e.y - e.radius,
        text: isCrit ? `${finalDmg}!` : `${finalDmg}`,
        color: isCrit ? '#FBBF24' : '#F4EFE6',
        life: 0.55,
        maxLife: 0.55,
        crit: isCrit,
      });
    }

    this.sound.playHit(isCrit);
    if (isCrit && (e.kind === 'boss' || e.kind === 'miniboss')) {
      this.triggerShake(0.08, 4);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromEnemy) {
        if (Math.hypot(p.x - this.px, p.y - this.py) < p.radius + 13) {
          this.damagePlayer(p.damage);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      let removed = false;
      for (const e of this.enemies) {
        if (p.hitIds.has(e.id)) continue;
        if (Math.hypot(p.x - e.x, p.y - e.y) <= p.radius + e.radius) {
          p.hitIds.add(e.id);
          this.damageEnemy(e, p.damage, p.vx, p.vy, 90);
          p.pierce -= 1;
          if (p.pierce <= 0) {
            this.projectiles.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (!removed) {
        this.hitBraziersInRadius(p.x, p.y, p.radius);
      }
    }
  }

  private updateThrownFlasks(dt: number): void {
    for (let i = this.thrownFlasks.length - 1; i >= 0; i--) {
      const fl = this.thrownFlasks[i];
      fl.progress += dt / fl.duration;
      const t = Math.min(1, fl.progress);
      fl.x = fl.startX + (fl.targetX - fl.startX) * t;
      fl.y = fl.startY + (fl.targetY - fl.startY) * t;
      fl.height = 0.8 * (1 - t) + 4 * t * (1 - t) * 2.6;

      if (fl.progress >= 1) {
        this.sound.playFlask();
        this.damageArea(fl.targetX, fl.targetY, fl.radius * 0.85, fl.damage * 1.4, 70);
        this.shockwaves.push({
          x: fl.targetX,
          y: fl.targetY,
          radius: 10,
          maxRadius: fl.radius,
          life: 0.28,
          maxLife: 0.28,
          color: '#E63C3E',
        });
        this.fireZones.push({
          x: fl.targetX,
          y: fl.targetY,
          radius: fl.radius,
          damagePerTick: fl.damage,
          life: fl.zoneLife,
          maxLife: fl.zoneLife,
          tickTimer: 0.15,
        });
        this.spawnParticles(fl.targetX, fl.targetY, '#E63C3E', 8);
        this.thrownFlasks.splice(i, 1);
      }
    }
  }

  private updateVortices(dt: number): void {
    for (let i = this.vortices.length - 1; i >= 0; i--) {
      const v = this.vortices[i];
      v.life -= dt;
      v.tickTimer -= dt;

      // Atrae suavemente a todos los enemigos dentro del radio hacia el centro del vórtice
      for (const e of this.enemies) {
        const dx = v.x - e.x;
        const dy = v.y - e.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 10 && dist <= v.radius + e.radius) {
          const resist = e.kind === 'boss' ? 0.12 : e.kind === 'miniboss' ? 0.35 : 1;
          const pull = v.pullStrength * resist * dt;
          e.x += (dx / dist) * pull;
          e.y += (dy / dist) * pull;
        }
      }

      if (v.tickTimer <= 0) {
        v.tickTimer = 0.32;
        this.damageArea(v.x, v.y, v.radius * 0.72, v.damagePerTick, 0);
      }

      if (v.life <= 0) {
        // Implosión final al cerrarse el vórtice
        this.shockwaves.push({
          x: v.x,
          y: v.y,
          radius: 12,
          maxRadius: v.radius * 0.85,
          life: 0.28,
          maxLife: 0.28,
          color: v.evolved ? '#F6D38B' : '#56F0D2',
        });
        this.damageArea(v.x, v.y, v.radius * 0.85, v.damagePerTick * 2.2, 60);
        this.spawnParticles(v.x, v.y, '#56F0D2', 12);
        this.vortices.splice(i, 1);
      }
    }
  }

  private updateFireZones(dt: number): void {
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const f = this.fireZones[i];
      f.life -= dt;
      f.tickTimer -= dt;
      if (f.tickTimer <= 0) {
        f.tickTimer = 0.35;
        this.damageArea(f.x, f.y, f.radius, f.damagePerTick, 20);
      }
      if (f.life <= 0) {
        this.fireZones.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;

      if (e.hp <= 0) {
        this.handleEnemyDeath(e);
        this.enemies.splice(i, 1);
        continue;
      }

      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      // Despawn far-away regular enemies so waves stay dense around the player
      if (dist > 1450 && e.kind !== 'boss' && e.kind !== 'miniboss') {
        const ang = Math.random() * Math.PI * 2;
        e.x = this.px + Math.cos(ang) * 780;
        e.y = this.py + Math.sin(ang) * 780;
        continue;
      }

      const moveFactor = e.kind === 'cultist' && dist < 240 ? 0.35 : 1;
      e.x += ((dx / dist) * e.speed * moveFactor + e.vx) * dt;
      e.y += ((dy / dist) * e.speed * moveFactor + e.vy) * dt;
      e.vx *= Math.pow(0.04, dt);
      e.vy *= Math.pow(0.04, dt);

      // Ranged attacks for cultist & boss
      if (e.kind === 'cultist' || e.kind === 'boss') {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && dist < 520) {
          if (e.kind === 'cultist') {
            e.shootTimer = 3.2;
            const ang = Math.atan2(dy, dx);
            this.projectiles.push({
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
          } else {
            e.shootTimer = 2.6;
            const ringCount = 10;
            const baseAng = Math.atan2(dy, dx);
            for (let k = 0; k < ringCount; k++) {
              const a = baseAng + (Math.PI * 2 * k) / ringCount;
              this.projectiles.push({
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
          }
        }
      }

      // Soft separation with a neighbor
      if (i > 0) {
        const other = this.enemies[i - 1];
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

      // Contact damage to player
      if (dist < e.radius + 14) {
        this.damagePlayer(e.damage);
      }
    }
  }

  private handleEnemyDeath(e: Enemy): void {
    this.kills++;
    const greedMult = 1 + this.saveSnapshot.metaLevels.greed * 0.2;
    this.runGold += Math.round(e.goldValue * greedMult);

    this.spawnParticles(e.x, e.y, e.kind === 'boss' ? '#F59E0B' : '#E11D48', e.kind === 'boss' ? 24 : 6);
    this.sound.playEnemyDeath(e.kind === 'boss' || e.kind === 'miniboss');

    const gemTier: Gem['tier'] = e.xpValue >= 15 ? 'large' : e.xpValue >= 5 ? 'med' : 'small';
    if (this.gems.length < 260) {
      this.gems.push({ x: e.x, y: e.y, value: e.xpValue, tier: gemTier, magnetized: false });
    } else {
      this.gems[0].value += e.xpValue;
    }

    if (e.kind === 'miniboss') {
      this.pickups.push({ x: e.x, y: e.y, kind: 'chest', value: 1, bob: 0 });
      this.triggerShake(0.18, 6);
    }

    if (e.kind === 'boss' && !this.endlessMode) {
      this.triggerShake(0.3, 9);
      this.finishRun(true);
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.godMode) return;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.48;
    this.sound.playPlayerHurt();
    this.triggerShake(0.14, 5);
    this.spawnParticles(this.px, this.py, '#FB7185', 8);

    if (this.hp <= 0) {
      this.finishRun(false);
    }
  }

  private updateGemsAndPickups(dt: number): void {
    const pickupR = this.getPickupRadius();
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      const dx = this.px - g.x;
      const dy = this.py - g.y;
      const dist = Math.hypot(dx, dy);

      if (dist < pickupR) g.magnetized = true;
      if (g.magnetized && dist > 1) {
        const pullSpeed = 480;
        g.x += (dx / dist) * pullSpeed * dt;
        g.y += (dy / dist) * pullSpeed * dt;
      }

      if (dist < 18) {
        this.xp += g.value;
        this.gems.splice(i, 1);
        this.sound.playGem();
        if (this.xp >= this.xpNext) {
          this.xp -= this.xpNext;
          this.level++;
          this.xpNext = Math.round(8 + this.level * 6 + Math.pow(this.level, 1.38) * 1.4);
          this.triggerUpgradeModal('level');
          return;
        }
      }
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.bob += dt * 4;
      if (Math.hypot(this.px - p.x, this.py - p.y) < 30) {
        this.pickups.splice(i, 1);
        this.sound.playPickupSpecial();
        if (p.kind === 'heal') {
          this.hp = Math.min(this.maxHp, this.hp + p.value);
          this.floatingTexts.push({
            x: this.px,
            y: this.py - 22,
            text: `+${p.value} HP`,
            color: '#34D399',
            life: 0.9,
            maxLife: 0.9,
            crit: true,
          });
        } else if (p.kind === 'magnet') {
          for (const g of this.gems) g.magnetized = true;
          this.callbacks.onToast('IMÁN DE ALMAS ACTIVADO');
        } else if (p.kind === 'gold') {
          const greedMult = 1 + this.saveSnapshot.metaLevels.greed * 0.2;
          const gain = Math.round(p.value * greedMult);
          this.runGold += gain;
          this.floatingTexts.push({
            x: this.px,
            y: this.py - 22,
            text: `+${gain} ORO`,
            color: '#FBBF24',
            life: 0.9,
            maxLife: 0.9,
            crit: true,
          });
        } else if (p.kind === 'chest') {
          this.hp = Math.min(this.maxHp, this.hp + 35);
          this.triggerUpgradeModal('chest');
          return;
        }
      }
    }
  }

  private triggerUpgradeModal(reason: 'level' | 'chest'): void {
    this.paused = true;
    this.sound.playLevelUp();
    const choices = this.rollUpgradeChoices();
    this.emitHud();
    this.callbacks.onLevelUp(choices, reason);
  }

  private rollUpgradeChoices(): UpgradeChoice[] {
    const pool: UpgradeChoice[] = [];

    // 1. Check eligible evolutions first (featured card!)
    for (const [wId, lvl] of this.weaponLevels.entries()) {
      const def = WEAPONS[wId];
      if (
        lvl >= def.maxLevel &&
        def.evolvesWith &&
        !this.evolvedWeapons.has(wId) &&
        (this.passiveLevels.get(def.evolvesWith) ?? 0) >= 1
      ) {
        pool.push({
          kind: 'evolution',
          id: wId,
          title: def.evolvedName ?? def.name,
          description: def.evolvedDescription ?? def.description,
          icon: def.evolvedIcon ?? def.icon,
          badge: 'EVOLUCIÓN',
          featured: true,
        });
      }
    }

    // 2. Weapons (coherentes con el arquetipo elegido)
    const maxWeaponSlots = 5;
    const allowed = CHARACTER_MAP[this.characterId].allowedWeapons;
    for (const def of Object.values(WEAPONS)) {
      if (!allowed.includes(def.id)) continue;
      const cur = this.weaponLevels.get(def.id) ?? 0;
      if (cur >= def.maxLevel) continue;
      if (cur === 0 && this.weaponLevels.size >= maxWeaponSlots) continue;
      pool.push({
        kind: 'weapon',
        id: def.id,
        title: def.name,
        description: def.description,
        icon: def.icon,
        badge: cur === 0 ? 'NUEVA ARMA' : `NIVEL ${cur + 1}`,
        featured: cur === 0,
        nextLevel: cur + 1,
      });
    }

    // 3. Passives
    const maxPassiveSlots = 5;
    for (const def of Object.values(PASSIVES)) {
      const cur = this.passiveLevels.get(def.id) ?? 0;
      if (cur >= def.maxLevel) continue;
      if (cur === 0 && this.passiveLevels.size >= maxPassiveSlots) continue;
      pool.push({
        kind: 'passive',
        id: def.id,
        title: def.name,
        description: def.description,
        icon: def.icon,
        badge: cur === 0 ? 'RELIQUIA' : `NIVEL ${cur + 1}`,
        featured: false,
        nextLevel: cur + 1,
      });
    }

    // Prioritize evolutions, then shuffle rest
    const evolutions = pool.filter((c) => c.kind === 'evolution');
    const rest = pool.filter((c) => c.kind !== 'evolution').sort(() => Math.random() - 0.5);
    const picked = [...evolutions, ...rest].slice(0, 3);

    // Ensure only 1 featured card max (Hero Accent Surface rule)
    let hasFeatured = false;
    for (const c of picked) {
      if (c.kind === 'evolution') {
        c.featured = true;
        hasFeatured = true;
      } else {
        c.featured = false;
      }
    }
    if (!hasFeatured && picked.length > 0) {
      picked[0].featured = true;
    }

    while (picked.length < 3) {
      picked.push({
        kind: 'heal',
        id: `heal_${picked.length}`,
        title: 'Elixir de Ceniza',
        description: 'Restaura 40% de tu vitalidad máxima y concede +25 de oro.',
        icon: 'heal',
        badge: 'OFRENDA',
        featured: picked.length === 0,
      });
    }

    return picked;
  }

  private updateEffects(dt: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      this.slashes[i].x = this.px;
      this.slashes[i].y = this.py;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const p = 1 - s.life / s.maxLife;
      s.radius = s.maxRadius * p;
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt;
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.alchemySeals.length - 1; i >= 0; i--) {
      this.alchemySeals[i].life -= dt;
      if (this.alchemySeals[i].life <= 0) this.alchemySeals.splice(i, 1);
    }
    for (let i = this.dashStreaks.length - 1; i >= 0; i--) {
      this.dashStreaks[i].life -= dt;
      if (this.dashStreaks[i].life <= 0) this.dashStreaks.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (const b of this.braziers) {
      if (b.hitFlash > 0) b.hitFlash -= dt;
    }
  }

  private spawnParticles(x: number, y: number, color: string, baseCount: number): void {
    const tier = this.getEffectiveTier();
    const mult = tier === 0 ? 0.25 : tier === 1 ? 0.6 : 1;
    const count = Math.max(1, Math.round(baseCount * mult));
    const cap = tier === 0 ? 50 : 180;
    for (let i = 0; i < count && this.particles.length < cap; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 3.5,
        color,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
      });
    }
  }

  private triggerShake(duration: number, magnitude: number): void {
    if (this.reducedMotion || this.getEffectiveTier() === 0) return;
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeMag = Math.max(this.shakeMag, magnitude);
  }

  private finishRun(victory: boolean): void {
    this.paused = true;
    const char = CHARACTER_MAP[this.characterId];
    const isNewRecord = this.elapsed > this.saveSnapshot.bestTime;
    this.emitHud();
    this.callbacks.onRunEnd({
      victory,
      elapsed: this.elapsed,
      kills: this.kills,
      level: this.level,
      goldEarned: this.runGold,
      characterName: char.name,
      isNewRecord,
    });
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.kind === 'boss' || e.kind === 'miniboss') ?? null;
    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.hp),
      maxHp: Math.ceil(this.maxHp),
      dodgeReady: Math.max(0, Math.min(1, 1 - this.dodgeCooldown / this.dodgeCooldownMax)),
      xp: this.xp,
      xpNext: this.xpNext,
      level: this.level,
      elapsed: this.elapsed,
      kills: this.kills,
      gold: this.runGold,
      fps: this.currentFps,
      tier: this.getEffectiveTier(),
      weapons: Array.from(this.weaponLevels.entries()).map(([id, level]) => {
        const evolved = this.evolvedWeapons.has(id);
        const def = WEAPONS[id];
        return {
          id,
          icon: evolved ? def.evolvedIcon ?? def.icon : def.icon,
          name: evolved ? def.evolvedName ?? def.name : def.name,
          level,
          evolved,
        };
      }),
      passives: Array.from(this.passiveLevels.entries()).map(([id, level]) => ({
        id,
        icon: PASSIVES[id].icon,
        name: PASSIVES[id].name,
        level,
      })),
      boss: (() => {
        if (!boss) return null;
        const dx = boss.x - this.px;
        const dy = boss.y - this.py;
        const dist = Math.round(Math.hypot(dx, dy) / 40);
        const w = window.innerWidth;
        const h = window.innerHeight;
        const projected = this.renderer3d
          ? this.renderer3d.projectToScreen(boss.x, boss.y, 1.5)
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
    });
  }

  // =========================================================================
  // RENDER (3 planos: Suelo -> Sombras/AoE -> Entidades/VFX + Viñeta)
  // =========================================================================
  private render(): void {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const tier = this.getEffectiveTier();

    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    // Si estamos en Tier 1/2 y Three.js 3D está activo, renderizamos en 3D Low-Poly
    if (tier >= 1 && this.renderer3d) {
      this.renderer3d.setVisible(true);
      this.renderScene3D(tier, shakeX, shakeY);
      this.renderOverlay2D(w, h, true);
      return;
    }
    if (this.renderer3d) {
      this.renderer3d.setVisible(false);
    }

    const camX = this.px - w * 0.5 + shakeX;
    const camY = this.py - h * 0.5 + shakeY;

    // 1. Suelo infinito cacheado
    ctx.save();
    ctx.fillStyle = '#0E0F12';
    ctx.fillRect(0, 0, w, h);
    if (this.floorPattern) {
      ctx.translate(-camX, -camY);
      ctx.fillStyle = this.floorPattern;
      ctx.fillRect(camX - 256, camY - 256, w + 512, h + 512);
    } else {
      ctx.translate(-camX, -camY);
    }

    // 2. Zonas de fuego alquímico y ondas en el suelo
    for (const f of this.fireZones) {
      const alpha = Math.min(0.45, (f.life / f.maxLife) * 0.55);
      ctx.fillStyle = `rgba(245, 158, 11, ${alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(251, 191, 36, ${alpha * 1.4})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const s of this.shockwaves) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Gemas de XP (cristales)
    ctx.imageSmoothingEnabled = false;
    for (const g of this.gems) {
      if (Math.abs(g.x - this.px) > w * 0.65 || Math.abs(g.y - this.py) > h * 0.65) continue;
      const key: PropKey = g.tier === 'large' ? 'gem_large' : g.tier === 'med' ? 'gem_med' : 'gem_small';
      this.drawProp(key, g.x, g.y, 2.4, 0, false);
    }

    // 4. Pickups especiales y braseros
    const animTick = Math.floor(this.elapsed * 5);
    for (const p of this.pickups) {
      const by = p.y + Math.sin(p.bob) * 4;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 13, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      this.drawProp(p.kind, p.x, by, p.kind === 'chest' ? 3.2 : 2.6, 0, false);
    }

    for (const b of this.braziers) {
      if (Math.abs(b.x - this.px) > w * 0.7 || Math.abs(b.y - this.py) > h * 0.7) continue;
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

    // 5. Enemigos (ilustraciones góticas de alta resolución a escala heroica)
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    for (const e of this.enemies) {
      if (Math.abs(e.x - this.px) > w * 0.72 || Math.abs(e.y - this.py) > h * 0.72) continue;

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
        e.kind === 'wraith'
          ? 'wisp'
          : e.kind === 'miniboss'
            ? 'golem'
            : e.kind;

      // Sombra proyectada en el suelo
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + size * 0.36, size * 0.3, size * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Aura de jefe o mini-jefe
      if (e.kind === 'boss' || e.kind === 'miniboss') {
        ctx.strokeStyle = e.kind === 'boss' ? 'rgba(200, 155, 84, 0.55)' : 'rgba(196, 62, 62, 0.52)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + size * 0.36, size * 0.38, size * 0.15, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const flipX = this.px < e.x;
      const phase = this.elapsed * (e.kind === 'wisp' || e.kind === 'wraith' ? 5.5 : 4.2) + e.id;
      const bobY = Math.sin(phase) * (e.kind === 'wisp' || e.kind === 'wraith' ? 5 : 2.5);
      const tilt = Math.cos(phase) * 0.045;
      const alpha = e.kind === 'wraith' ? 0.8 : 1;

      this.drawIllustrated(spriteKey, e.x, e.y - size * 0.08 + bobY, size, flipX, tilt, e.hitFlash > 0, alpha);
    }

    // 6. Jugador (ilustración gótica heroica 88x88px con paso orgánico)
    const char = CHARACTER_MAP[this.characterId];
    const heroSize = 88;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(this.px, this.py + 31, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sello sutil bajo los pies del héroe
    ctx.strokeStyle = char.accentColor;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(this.px, this.py + 31, 30, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const isAttacking = this.attackAnimTimer > 0;
    const attackProgress = isAttacking ? this.attackAnimTimer / this.attackAnimDuration : 0;
    const lunge = isAttacking ? Math.sin(attackProgress * Math.PI) * 11 : 0;
    const heroDrawSize = isAttacking ? heroSize * 1.08 : heroSize;
    const heroKey: IllustratedKey = isAttacking
      ? (`${this.characterId}_attack` as IllustratedKey)
      : this.characterId;

    const heroBob = isAttacking ? -2 : Math.sin(this.walkAnim) * 3;
    const heroTilt = isAttacking ? (this.facingX < 0 ? -0.07 : 0.07) : Math.cos(this.walkAnim) * 0.05;
    const hurtFlash = this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0;
    this.drawIllustrated(
      heroKey,
      this.px + this.facingX * lunge,
      this.py - 6 + heroBob + this.facingY * lunge * 0.5,
      heroDrawSize,
      this.facingX < 0,
      heroTilt,
      hurtFlash,
      1
    );

    // Orbes orbitales (sol eclipsado)
    const orbLvl = this.weaponLevels.get('orbs') ?? 0;
    if (orbLvl > 0) {
      const evolved = this.evolvedWeapons.has('orbs');
      const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
      const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * this.getAreaMult();
      for (let i = 0; i < count; i++) {
        const a = this.orbAngle + (Math.PI * 2 * i) / count;
        const ox = this.px + Math.cos(a) * orbitR;
        const oy = this.py + Math.sin(a) * orbitR;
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

    // 7. Cortes de Hoz / Guadaña (filo de acero + estela de brasa)
    for (const sl of this.slashes) {
      const alpha = Math.max(0, sl.life / sl.maxLife);
      ctx.lineCap = 'round';
      // Halo de brasa
      ctx.strokeStyle = sl.evolved ? `rgba(228, 184, 110, ${alpha * 0.7})` : `rgba(200, 155, 84, ${alpha * 0.6})`;
      ctx.lineWidth = sl.evolved ? 16 : 12;
      ctx.beginPath();
      if (sl.evolved) {
        ctx.arc(sl.x, sl.y, sl.radius * 0.86, 0, Math.PI * 2);
      } else {
        ctx.arc(sl.x, sl.y, sl.radius * 0.84, sl.angle - sl.arc * 0.5, sl.angle + sl.arc * 0.5);
      }
      ctx.stroke();

      // Filo metálico blanco-hueso interior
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

    // 8. Rayos de Relámpago
    for (const bolt of this.bolts) {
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

    // 9. Proyectiles (agujas afiladas / orbes carmesí)
    for (const p of this.projectiles) {
      if (p.fromEnemy) {
        ctx.fillStyle = '#8F2426';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F4EFE6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.radius * 2.1, 0);
        ctx.lineTo(-p.radius * 0.6, p.radius * 0.75);
        ctx.lineTo(-p.radius * 1.6, 0);
        ctx.lineTo(-p.radius * 0.6, -p.radius * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFF8EC';
        ctx.fillRect(-1, -1, p.radius * 1.1, 2);
        ctx.restore();
      }
    }

    // 10. Partículas
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 11. Números de daño flotantes
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = ft.crit ? '700 15px "JetBrains Mono", monospace' : '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 12. Viñeta atmosférica en Tier 1/2
    if (tier >= 1) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(6, 7, 10, 0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    // 13. Joystick táctil virtual si está activo
    if (this.touchActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.fillStyle = 'rgba(23, 25, 30, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.touchOriginX, this.touchOriginY, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const dx = this.touchCurrX - this.touchOriginX;
      const dy = this.touchCurrY - this.touchOriginY;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(34, d);
      const kx = d > 0 ? this.touchOriginX + (dx / d) * clamped : this.touchOriginX;
      const ky = d > 0 ? this.touchOriginY + (dy / d) * clamped : this.touchOriginY;
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(kx, ky, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderScene3D(tier: PerformanceTier, shakeX: number, shakeY: number): void {
    if (!this.renderer3d) return;
    const char = CHARACTER_MAP[this.characterId];
    const orbLvl = this.weaponLevels.get('orbs') ?? 0;
    const orbs: RenderState3D['orbs'] = [];
    if (orbLvl > 0) {
      const evolved = this.evolvedWeapons.has('orbs');
      const count = evolved ? 6 : Math.min(5, 1 + orbLvl);
      const orbitR = (evolved ? 112 : 76 + orbLvl * 6) * this.getAreaMult();
      for (let i = 0; i < count; i++) {
        const a = this.orbAngle + (Math.PI * 2 * i) / count;
        orbs.push({ x: this.px + Math.cos(a) * orbitR, y: this.py + Math.sin(a) * orbitR, evolved });
      }
    }

    const state: RenderState3D = {
      elapsed: this.elapsed,
      tier,
      shakeX,
      shakeY,
      player: {
        characterId: this.characterId,
        x: this.px,
        y: this.py,
        facingX: this.facingX,
        facingY: this.facingY,
        walkPhase: this.walkAnim,
        isMoving: this.isMoving,
        attackProgress: this.attackAnimTimer > 0 ? this.attackAnimTimer / this.attackAnimDuration : 0,
        spinProgress: this.spinAnimTimer > 0 ? this.spinAnimTimer / this.spinAnimDuration : 0,
        dodgeProgress: this.dodgeTimer > 0 ? this.dodgeTimer / this.dodgeDuration : 0,
        hurtFlash: this.invulnTimer > 0 && this.dodgeTimer <= 0 && Math.floor(this.invulnTimer * 18) % 2 === 0,
        accentColor: char.accentColor,
      },
      orbs,
      thrownFlasks: this.thrownFlasks.map((f) => ({ x: f.x, y: f.y, height: f.height, progress: f.progress })),
      beams: this.beams.map((b) => ({
        x: b.x,
        y: b.y,
        angle: b.angle,
        length: b.length,
        width: b.width,
        alpha: b.life / b.maxLife,
        evolved: b.evolved,
      })),
      vortices: this.vortices.map((v) => ({
        x: v.x,
        y: v.y,
        radius: v.radius,
        alpha: Math.min(1, v.life / Math.min(0.6, v.maxLife)),
        evolved: v.evolved,
      })),
      alchemySeals: this.alchemySeals.map((a) => ({
        x: a.x,
        y: a.y,
        radius: a.radius,
        alpha: Math.min(1, a.life / Math.min(0.9, a.maxLife)),
        evolved: a.evolved,
      })),
      dashStreaks: this.dashStreaks.map((s) => ({
        x: s.x,
        y: s.y,
        angle: s.angle,
        length: s.length,
        color: s.color,
        alpha: s.life / s.maxLife,
      })),
      particles: this.particles.map((pt) => ({
        x: pt.x,
        y: pt.y,
        color: pt.color,
        size: pt.size,
        alpha: pt.life / pt.maxLife,
      })),
      enemies: this.enemies.map((e) => ({
        id: e.id,
        kind: e.kind,
        x: e.x,
        y: e.y,
        hitFlash: e.hitFlash > 0,
      })),
      projectiles: this.projectiles.map((p) => ({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        radius: p.radius,
        color: p.color,
        fromEnemy: p.fromEnemy,
        isWave: Boolean(p.isWave),
      })),
      slashes: this.slashes.map((s) => ({
        x: s.x,
        y: s.y,
        angle: s.angle,
        radius: s.radius,
        arc: s.arc,
        alpha: s.life / s.maxLife,
        evolved: s.evolved,
      })),
      fireZones: this.fireZones.map((f) => ({
        x: f.x,
        y: f.y,
        radius: f.radius,
        alpha: f.life / f.maxLife,
      })),
      shockwaves: this.shockwaves.map((s) => ({
        x: s.x,
        y: s.y,
        radius: s.radius,
        alpha: s.life / s.maxLife,
        color: s.color,
      })),
      bolts: this.bolts.map((b) => ({
        x: b.x,
        y: b.y,
        alpha: b.life / b.maxLife,
      })),
      gems: this.gems.map((g) => ({ x: g.x, y: g.y, tier: g.tier })),
      pickups: this.pickups.map((p) => ({ x: p.x, y: p.y, kind: p.kind, bob: p.bob })),
      braziers: this.braziers.map((b) => ({ x: b.x, y: b.y, hitFlash: b.hitFlash > 0 })),
    };

    this.renderer3d.render(state);
  }

  private renderOverlay2D(w: number, h: number, clearFirst: boolean): void {
    const ctx = this.ctx;
    if (clearFirst) ctx.clearRect(0, 0, w, h);

    // Números de daño flotantes proyectados desde el mundo 3D
    if (this.renderer3d) {
      ctx.textAlign = 'center';
      for (const ft of this.floatingTexts) {
        const pt = this.renderer3d.projectToScreen(ft.x, ft.y, 1.9);
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = ft.crit ? '700 16px "Cinzel", serif' : '600 13px "Cinzel", serif';
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, pt.x, pt.y);
      }
      ctx.globalAlpha = 1;
    }

    // Joystick táctil virtual si está activo
    if (this.touchActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 155, 84, 0.5)';
      ctx.fillStyle = 'rgba(17, 17, 21, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.touchOriginX, this.touchOriginY, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const dx = this.touchCurrX - this.touchOriginX;
      const dy = this.touchCurrY - this.touchOriginY;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(34, d);
      const kx = d > 0 ? this.touchOriginX + (dx / d) * clamped : this.touchOriginX;
      const ky = d > 0 ? this.touchOriginY + (dy / d) * clamped : this.touchOriginY;
      ctx.fillStyle = '#C89B54';
      ctx.beginPath();
      ctx.arc(kx, ky, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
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
    const entry = this.sprites.getIllustrated(key);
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
    const prop = this.sprites.getProp(key);
    const list = flash ? prop.flashFrames : prop.frames;
    const img = list[Math.abs(frameTick) % list.length];
    const dw = prop.width * scale;
    const dh = prop.height * scale;
    this.ctx.drawImage(img, x - dw * 0.5, y - dh * 0.5, dw, dh);
  }

  // Input handlers
  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape' && this.running) {
      this.callbacks.onPauseRequest();
      return;
    }
    if (e.code === 'Space' && this.running && !this.paused) {
      e.preventDefault();
      if (this.dodgeCooldown <= 0 && this.dodgeTimer <= 0) {
        let dx = 0;
        let dy = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
        const d = Math.hypot(dx, dy);
        this.dodgeDirX = d > 0 ? dx / d : this.facingX;
        this.dodgeDirY = d > 0 ? dy / d : this.facingY;
        this.dodgeTimer = this.dodgeDuration;
        this.dodgeCooldown = this.dodgeCooldownMax;
        this.dodgeTrailTick = 0;
        this.invulnTimer = Math.max(this.invulnTimer, 0.28);
        this.sound.playSlash(false);
        const dashAngle = Math.atan2(this.dodgeDirY, this.dodgeDirX);
        const dodgeColor =
          this.characterId === 'lyra'
            ? '#56F0D2'
            : this.characterId === 'kael'
              ? '#FF4C4C'
              : '#F6D38B';
        // 3 líneas de corte de viento direccionales (velocidad pura, sin anillo redondo)
        const perpX = -this.dodgeDirY;
        const perpY = this.dodgeDirX;
        for (const off of [-16, 0, 16]) {
          this.dashStreaks.push({
            x: this.px + perpX * off,
            y: this.py + perpY * off,
            angle: dashAngle,
            length: off === 0 ? 135 : 95,
            color: dodgeColor,
            life: 0.18,
            maxLife: 0.18,
          });
        }
        // Chispas disparadas hacia atrás en cono estrecho
        for (let i = 0; i < 8; i++) {
          const spread = (Math.random() - 0.5) * 0.45;
          const backAng = dashAngle + Math.PI + spread;
          const spd = 240 + Math.random() * 220;
          this.particles.push({
            x: this.px,
            y: this.py,
            vx: Math.cos(backAng) * spd,
            vy: Math.sin(backAng) * spd,
            size: 2.2 + Math.random() * 2.2,
            color: dodgeColor,
            life: 0.18,
            maxLife: 0.18,
          });
        }
      }
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.running && !this.paused) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleTouchStart(e: TouchEvent): void {
    if (!this.running || this.paused) return;
    e.preventDefault();
    if (this.touchActive || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    this.touchActive = true;
    this.touchId = t.identifier;
    this.touchOriginX = t.clientX;
    this.touchOriginY = t.clientY;
    this.touchCurrX = t.clientX;
    this.touchCurrY = t.clientY;
  }

  private handleTouchMove(e: TouchEvent): void {
    if (!this.touchActive) return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.touchId) {
        this.touchCurrX = t.clientX;
        this.touchCurrY = t.clientY;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.touchId) {
        this.touchActive = false;
        this.touchId = null;
      }
    }
  }

  public dispose(): void {
    this.stopRun();
    if (this.renderer3d) {
      this.renderer3d.dispose();
      this.renderer3d = null;
    }
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.removeEventListener('touchstart', this.onTouchStartBound);
    this.canvas.removeEventListener('touchmove', this.onTouchMoveBound);
    this.canvas.removeEventListener('touchend', this.onTouchEndBound);
    this.canvas.removeEventListener('touchcancel', this.onTouchEndBound);
  }
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}
