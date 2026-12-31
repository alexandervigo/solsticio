import type { SoundEngine } from './audio';
import { CHARACTER_MAP, WEAPONS } from './catalog';
import { getUltimateText, getWeaponText, t } from './i18n';
import type { EnemyKind } from './core/entities';
import { InputController } from './core/input';
import {
  clearCombatVfxAndHazards,
  createWorldState,
  getUltimateTimings,
  resetPlayerCombatState,
  resetWorldForRun,
  type WorldState,
} from './core/worldState';
import { Renderer2D } from './render/renderer2d';
import { RenderStateBuilder } from './render/renderStateBuilder';
import type { Renderer3D } from './render/renderer3d';
import type { CombatContext } from './systems/combatSystem';
import {
  enterBossZone,
  skipBossIntro,
  spawnOpenBossPortal,
  spawnRitualPillars,
  stepBossIntro,
  updateBossRitual,
  type BossRitualHooks,
} from './systems/bossRitualSystem';
import { DebugSandbox } from './systems/debugSandbox';
import { updateEnemies } from './systems/enemySystem';
import { buildHudSnapshot } from './systems/hudSnapshot';
import { updateGemsAndPickups } from './systems/pickupSystem';
import {
  triggerPlayerDodge,
  updatePlayerMovement,
  updatePlayerTimersAndRegen,
} from './systems/playerSystem';
import { applyUpgradeChoice, computeXpNext, rollUpgradeChoices } from './systems/progressionSystem';
import {
  updateEffects,
  updateFireZones,
  updateProjectiles,
  updateThrownFlasks,
  updateVortices,
} from './systems/projectileSystem';
import {
  stepUltimateTimeScale,
  triggerPlayerUltimate,
  updateAltars,
  updateTelegraphs,
  type UltimateHooks,
} from './systems/ultimateSystem';
import { updateWaveDirector } from './systems/waveDirector';
import { updateWeapons } from './systems/weaponSystem';
import type {
  CharacterId,
  GraphicsQuality,
  GraphicsSettings,
  HudSnapshot,
  PerformanceTier,
  RunSummary,
  SaveData,
  UpgradeChoice,
  WeaponId,
} from './types';
import { createGraphicsPreset } from './storage';
import { PerfGovernor, getStageParams, isCoarsePointer } from './perf';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelUp: (choices: UpgradeChoice[], reason: 'level' | 'chest') => void;
  onToast: (message: string) => void;
  onRunEnd: (summary: RunSummary) => void;
  onPauseRequest: () => void;
  onUltimate?: (charId: CharacterId, callout: string, subtitle: string) => void;
  onUltimateImpact?: (charId: CharacterId) => void;
  onBossIntroStart?: (bossName: string, bossTitle: string) => void;
  onBossIntroDialogue?: (text: string | null) => void;
  onBossIntroEnd?: () => void;
  onVictoryCinematicStart?: () => void;
}

/**
 * Orquestador principal de Solsticio.
 * Coordina el game loop, el estado de simulación (`WorldState`),
 * los sistemas desacoplados, la entrada y los renderizadores 2D/3D.
 */
export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly sound: SoundEngine;
  private readonly callbacks: EngineCallbacks;
  private readonly world: WorldState;
  private readonly input: InputController;
  private readonly renderer2d: Renderer2D;
  private readonly renderStateBuilder = new RenderStateBuilder();
  private readonly debug: DebugSandbox;
  private readonly combatContext: CombatContext;
  private readonly ultHooks: UltimateHooks;
  private readonly ritualHooks: BossRitualHooks;

  private renderer3d: Renderer3D | null = null;
  private renderer3dPromise: Promise<void> | null = null;
  private webglAvailable: boolean | null = null;
  private disposed = false;
  private graphicsSettings: GraphicsSettings = createGraphicsPreset('high');
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private fpsSamples: number[] = [];
  private readonly governor = new PerfGovernor();
  private readonly coarseDevice = isCoarsePointer();
  private hudThrottle = 0;
  private upgradeModalOpen = false;
  private activeUpgrade: { choices: UpgradeChoice[]; reason: 'level' | 'chest' } | null = null;
  private deferredUpgrade: { choices: UpgradeChoice[]; reason: 'level' | 'chest' } | null = null;
  private pendingUpgrades: Array<'level' | 'chest'> = [];

  private readonly onResizeBound: () => void;
  private readonly loopBound: (now: number) => void;
  private readonly projectorBound: (x: number, y: number, h?: number) => { x: number; y: number };

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    this.sound = sound;
    this.callbacks = callbacks;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.world = createWorldState(reducedMotion);
    this.renderer2d = new Renderer2D(canvas);

    this.combatContext = {
      sound: this.sound,
      onRunEnd: (victory) => this.finishRun(victory),
      onToast: (msg) => this.callbacks.onToast(msg),
    };

    this.ultHooks = {
      onUltimate: (charId, callout, subtitle) => this.callbacks.onUltimate?.(charId, callout, subtitle),
      onUltimateImpact: (charId) => this.callbacks.onUltimateImpact?.(charId),
      onToast: (msg) => this.callbacks.onToast(msg),
      onTriggerChest: () => this.triggerUpgradeModal('chest'),
    };

    this.ritualHooks = {
      onToast: (msg) => this.callbacks.onToast(msg),
      onBossIntroStart: (name, title) => this.callbacks.onBossIntroStart?.(name, title),
      onBossIntroDialogue: (text) => this.callbacks.onBossIntroDialogue?.(text),
      onBossIntroEnd: () => this.callbacks.onBossIntroEnd?.(),
    };

    this.input = new InputController(canvas, {
      isActive: () =>
        this.world.running &&
        !this.world.paused &&
        !this.world.bossIntro?.active &&
        !this.world.victoryCinematic?.active,
      isRunning: () => this.world.running,
      onPauseRequest: () => this.callbacks.onPauseRequest(),
      onDodgeRequest: (dx, dy) => triggerPlayerDodge(this.world, this.sound, dx, dy),
      onUltimateRequest: () => this.triggerUltimate(),
    });

    this.debug = new DebugSandbox(this.world, {
      sound: this.sound,
      emitHud: () => this.emitHud(),
      onToast: (msg) => this.callbacks.onToast(msg),
      onOpenLevelUp: () => this.triggerUpgradeModal('level'),
      onOpenChest: () => this.triggerUpgradeModal('chest'),
      onTriggerDeath: () => this.finishRun(false, true),
      onTriggerVictory: () => this.finishRun(true, true),
    });

    this.onResizeBound = () => this.resize();
    this.loopBound = (now: number) => this.loop(now);
    this.projectorBound = (x: number, y: number, h?: number) =>
      this.renderer3d!.projectToScreen(x, y, h);
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.addEventListener('resize', this.onResizeBound);

    this.resize();
    this.renderAttractBackdrop();
  }

  public getEffectiveTier(): PerformanceTier {
    return this.world.tier;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.setGraphicsSettings(createGraphicsPreset(quality));
  }

  public setGraphicsSettings(settings: GraphicsSettings): void {
    this.graphicsSettings = { ...settings };
    if (this.renderer3d) {
      this.renderer3d.setGraphicsSettings(this.graphicsSettings);
    }
  }

  /** Precarga el renderizador 3D en segundo plano durante la portada/selección para entrada instantánea */
  public preloadRenderer3D(): void {
    void this.ensureRenderer3D();
  }

  /** Espera a que el renderizador 3D esté listo (usado por la pantalla de carga manuscrita). */
  public waitForRendererReady(): Promise<void> {
    return this.ensureRenderer3D();
  }

  private ensureRenderer3D(): Promise<void> {
    if (this.disposed || this.renderer3d || this.webglAvailable === false) return Promise.resolve();
    if (this.renderer3dPromise) return this.renderer3dPromise;
    this.renderer3dPromise = (async () => {
      try {
        const [mod, webglMod] = await Promise.all([
          import('./render/renderer3d'),
          import('./render/webglSupport'),
        ]);
        if (this.disposed) return;
        if (!webglMod.isWebGLHardwareSupported()) {
          this.webglAvailable = false;
          this.callbacks.onToast(t('toast_webgl_unavailable'));
          return;
        }
        this.webglAvailable = true;
        const parent = this.canvas.parentElement;
        if (parent && !this.renderer3d && !this.disposed) {
          this.renderer3d = new mod.Renderer3D(parent);
          // Si es una GPU de bajo rendimiento/software, usar calidad 'low' en 3D (sin caer jamás al modo 2D)
          const effectiveSettings = webglMod.isLowPowerWebGL()
            ? createGraphicsPreset('low')
            : this.graphicsSettings;
          this.renderer3d.setGraphicsSettings(effectiveSettings);
          this.renderer3d.resize(
            this.world.viewportWidth,
            this.world.viewportHeight,
            this.world.tier
          );
          this.renderer3d.setVisible(this.world.running);
          this.applyPerfStage();
          if (this.world.running && this.world.paused) {
            this.render();
          }
        }
      } catch {
        this.webglAvailable = false;
      } finally {
        this.renderer3dPromise = null;
      }
    })();
    return this.renderer3dPromise;
  }

  /** Aplica la etapa de rendimiento adaptativo (resolución, tier de simulación y postprocesado). */
  private applyPerfStage(): void {
    const p = getStageParams(this.governor.stage);
    this.world.tier = p.tier;
    if (this.renderer3d) {
      this.renderer3d.setPerfProfile(p.renderScale, p.lite, this.world.tier);
    }
    this.renderer2d.resize(this.world.viewportWidth, this.world.viewportHeight, this.world.tier);
  }

  private resize(): void {
    const vv = window.visualViewport;
    const w = Math.max(320, Math.floor(vv ? vv.width : window.innerWidth));
    const h = Math.max(320, Math.floor(vv ? vv.height : window.innerHeight));
    this.world.viewportWidth = w;
    this.world.viewportHeight = h;
    this.input.invalidateRect();

    this.renderer2d.resize(w, h, this.world.tier);
    if (this.renderer3d) {
      this.renderer3d.resize(w, h, this.world.tier);
    }
    if (!this.world.running) {
      this.renderAttractBackdrop();
    } else if (this.world.paused) {
      this.render();
    }
  }

  public renderAttractBackdrop(): void {
    this.renderer2d.renderAttractBackdrop(this.world.viewportWidth, this.world.viewportHeight);
  }

  public startRun(characterId: CharacterId, save: SaveData): void {
    this.setGraphicsSettings(save.graphicsSettings);
    resetWorldForRun(this.world, characterId, save);
    this.governor.begin();
    this.applyPerfStage();
    this.upgradeModalOpen = false;
    this.activeUpgrade = null;
    this.deferredUpgrade = null;
    this.pendingUpgrades.length = 0;
    this.input.clear();
    this.fpsSamples.length = 0;
    this.hudThrottle = 0;
    this.lastFrameTime = performance.now();

    this.sound.unlock();
    this.sound.stopBossIntroVoice();
    this.sound.setBossMusic(false);
    this.sound.startMusic();
    void this.ensureRenderer3D();
    if (this.renderer3d) {
      this.renderer3d.reset(0, 0);
      this.renderer3d.setVisible(true);
    }
    this.emitHud();
    this.scheduleLoop();
  }

  private scheduleLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.loopBound);
  }

  public setPaused(paused: boolean): void {
    this.world.paused = paused;
    this.sound.setPaused(paused);
    if (paused) {
      this.input.clear();
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.world.running) {
        this.render();
      }
    } else if (this.world.running) {
      this.lastFrameTime = performance.now();
      this.scheduleLoop();
    }
  }

  public isRunning(): boolean {
    return this.world.running;
  }

  public isPaused(): boolean {
    return this.world.paused;
  }

  public continueEndless(): void {
    this.world.victoryCinematic = null;
    this.world.endlessMode = true;
    this.world.paused = false;
    this.lastFrameTime = performance.now();
    this.scheduleLoop();
    this.callbacks.onToast(t('toast_endless'));
  }

  // Facade delegada al DebugSandbox (compatibilidad pública preservada)
  public setGodMode(enabled: boolean): void {
    this.debug.setGodMode(enabled);
  }

  public isGodMode(): boolean {
    return this.debug.isGodMode();
  }

  public debugSwitchCharacter(id: CharacterId): void {
    this.debug.switchCharacter(id);
  }

  public debugSetSkin(skinId: string): void {
    this.debug.setSkin(skinId);
  }

  public debugTriggerRoll(): void {
    this.debug.triggerTestRoll();
  }

  public debugTriggerAttack(): void {
    this.debug.triggerTestAttack();
  }

  public debugToggleWeapon(wId: WeaponId, evolve = false): boolean {
    return this.debug.toggleWeapon(wId, evolve);
  }

  public debugSpawnEnemy(kind: EnemyKind): void {
    if (kind === 'boss') {
      enterBossZone(this.world, this.combatContext, this.ritualHooks);
      this.emitHud();
      return;
    }
    this.debug.spawnEnemyInFront(kind);
  }

  public debugSpawnRitualPillars(): void {
    this.debug.spawnRitualPillarsInFront(() => {
      spawnRitualPillars(
        this.world,
        this.world.player.x,
        this.world.player.y,
        this.combatContext,
        this.ritualHooks
      );
    });
  }

  public debugSpawnBossPortal(): void {
    const p = this.world.player;
    const ang = Math.atan2(p.facingY, p.facingX);
    spawnOpenBossPortal(
      this.world,
      p.x + Math.cos(ang) * 210,
      p.y + Math.sin(ang) * 210,
      this.combatContext,
      this.ritualHooks
    );
    this.emitHud();
  }

  public debugTriggerBossIntro(): void {
    enterBossZone(this.world, this.combatContext, this.ritualHooks);
    this.emitHud();
  }

  public debugTriggerBossPhase2(): void {
    const boss = this.world.enemies.find((e) => e.kind === 'boss');
    if (!boss) {
      this.callbacks.onToast('Invocá primero al Arconte Jefe para activar Fase II');
      return;
    }
    boss.hp = Math.min(boss.hp, boss.maxHp * 0.48);
    this.emitHud();
  }

  public debugToggleLowHp(): void {
    const p = this.world.player;
    const isLow = p.hp / p.maxHp < 0.35;
    p.hp = isLow ? p.maxHp : Math.max(1, Math.round(p.maxHp * 0.24));
    this.emitHud();
    this.callbacks.onToast(isLow ? '✦ VIDA RESTAURADA AL 100% ✦' : '✦ VIDA CRÍTICA (24%) — EFECTO ACTIVO ✦');
  }

  public debugClearEnemies(): void {
    this.debug.clearEnemies();
  }

  public debugOpenLevelUp(): void {
    this.debug.openLevelUp();
  }

  public debugOpenChest(): void {
    this.debug.openChest();
  }

  public debugTriggerDeath(): void {
    this.debug.triggerDeath();
  }

  public debugTriggerVictory(): void {
    this.debug.triggerVictory();
  }

  public debugChargeUltimate(): void {
    this.debug.chargeUltimate();
  }

  public debugSpawnAltar(): void {
    this.debug.spawnAltarInFront();
  }

  public triggerUltimate(): void {
    if (triggerPlayerUltimate(this.world, this.combatContext, this.ultHooks)) {
      this.emitHud();
    }
  }

  public triggerDodge(): void {
    if (!this.world.running || this.world.paused) return;
    const move = this.input.getMoveVector();
    triggerPlayerDodge(this.world, this.sound, move.x, move.y);
  }

  public isBossIntroActive(): boolean {
    return Boolean(this.world.bossIntro?.active);
  }

  public skipBossIntro(): boolean {
    return skipBossIntro(this.world, this.combatContext, this.ritualHooks);
  }

  public isVictoryCinematicActive(): boolean {
    return Boolean(this.world.victoryCinematic?.active);
  }

  public stopRun(): void {
    this.world.running = false;
    this.world.paused = false;
    this.upgradeModalOpen = false;
    this.activeUpgrade = null;
    this.deferredUpgrade = null;
    this.pendingUpgrades.length = 0;
    this.input.clear();
    const stage = this.canvas.parentElement;
    if (stage) stage.dataset.combatCursor = 'visible';
    this.sound.stopBossIntroVoice();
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
    try {
      applyUpgradeChoice(this.world, choice, {
        sound: this.sound,
        onToast: (msg) => this.callbacks.onToast(msg),
      });
    } finally {
      this.upgradeModalOpen = false;
      this.activeUpgrade = null;
    }

    if (!this.world.running) return;

    // Si había otra mejora en cola o el jugador acumuló XP para otro nivel, abrirla limpiamente
    if (this.pendingUpgrades.length > 0) {
      const nextReason = this.pendingUpgrades.shift()!;
      this.triggerUpgradeModal(nextReason);
      return;
    }

    const p = this.world.player;
    if (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = computeXpNext(p.level);
      this.triggerUpgradeModal('level');
      return;
    }

    this.world.paused = false;
    this.lastFrameTime = performance.now();
    this.scheduleLoop();
    this.emitHud();
  }

  public hideUpgradeModal(): void {
    if (!this.world.running || !this.upgradeModalOpen || !this.activeUpgrade) return;
    this.deferredUpgrade = this.activeUpgrade;
    this.activeUpgrade = null;
    this.upgradeModalOpen = false;
    const p = this.world.player;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = computeXpNext(p.level);
      this.pendingUpgrades.push('level');
    }
    this.world.paused = false;
    this.lastFrameTime = performance.now();
    this.scheduleLoop();
    this.emitHud();
    this.callbacks.onToast(t('toast_upgrade_saved'));
  }

  public hasDeferredUpgrade(): boolean {
    return this.deferredUpgrade !== null;
  }

  public reopenDeferredUpgrade(): boolean {
    if (!this.world.running || this.upgradeModalOpen || !this.deferredUpgrade) return false;
    const saved = this.deferredUpgrade;
    this.deferredUpgrade = null;
    this.activeUpgrade = saved;
    this.upgradeModalOpen = true;
    this.setPaused(true);
    this.emitHud();
    this.callbacks.onLevelUp(saved.choices, saved.reason);
    return true;
  }

  private loop(now: number): void {
    if (!this.world.running || this.world.paused) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame(this.loopBound);

    // En pantallas de 120 Hz limitar a ~60 fps sin cortar paneles de 90 Hz (11.11ms) ni 60 Hz (16.67ms)
    if (this.coarseDevice && now - this.lastFrameTime < 10.2) return;

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.max(0, Math.min(rawDt, 0.05));

    if (rawDt > 0.001 && rawDt < 0.25) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length >= 45) {
        const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
        this.world.currentFps = Math.round(avg);
        this.fpsSamples.length = 0;
        if (this.governor.onFpsWindow(avg, this.world.elapsed)) {
          this.applyPerfStage();
        }
      }
    }

    this.update(dt);
    this.render();
  }

  private update(dt: number): void {
    // Si la cinemática de Victoria está activa, mantener escena viva (héroe + Arconte caído) y abrir el cartel al completar
    if (this.world.victoryCinematic && this.world.victoryCinematic.active) {
      const vc = this.world.victoryCinematic;
      vc.elapsed += dt;
      this.world.elapsed += dt;
      this.world.player.isMoving = false;
      this.world.player.facingX = 0.18;
      this.world.player.facingY = -0.98;
      if (Math.random() < dt * 10) {
        this.world.particles.push({
          x: vc.bossX + (Math.random() - 0.5) * 90,
          y: vc.bossY + (Math.random() - 0.5) * 65,
          vx: (Math.random() - 0.5) * 24,
          vy: -18 - Math.random() * 28,
          size: 2.2 + Math.random() * 2.4,
          color: Math.random() < 0.55 ? '#C89B54' : '#9C9488',
          life: 1.25,
          maxLife: 1.25,
        });
      }
      updateEffects(this.world, dt);
      if (!vc.summaryShown && vc.elapsed >= vc.duration) {
        vc.summaryShown = true;
        this.emitRunSummary(true);
      }
      return;
    }

    // Si la cinemática de presentación del Jefe Final está activa, congelar combate y avanzar cámara + VFX
    if (stepBossIntro(this.world, dt, this.combatContext, this.ritualHooks)) {
      this.world.elapsed += dt;
      updateEffects(this.world, dt);
      this.hudThrottle += dt;
      if (this.hudThrottle >= 0.12) {
        this.hudThrottle = 0;
        this.emitHud();
      }
      return;
    }

    let worldDt = stepUltimateTimeScale(
      this.world,
      dt,
      this.combatContext,
      this.ultHooks.onUltimateImpact
    );
    if (this.world.hitStopTimer > 0) {
      this.world.hitStopTimer = Math.max(0, this.world.hitStopTimer - dt);
      worldDt *= 0.04;
    }
    this.world.elapsed += worldDt;
    updatePlayerTimersAndRegen(this.world, worldDt);

    const p = this.world.player;
    const vaelenHovering =
      p.characterId === 'vaelen' &&
      p.ultTimer > 0 &&
      p.ultTimer > getUltimateTimings('vaelen').duration * 0.14;
    if (!vaelenHovering && (p.ultTimer <= 0 || p.ultDetonated)) {
      const move = this.input.getMoveVector();
      let aimDirX: number | undefined;
      let aimDirY: number | undefined;
      const touchAim = this.input.getTouchAimVector();
      if (touchAim.active) {
        aimDirX = touchAim.x;
        aimDirY = touchAim.y;
      } else {
        const mouse = this.input.getMouseState();
        if (mouse.active && this.renderer3d) {
          const worldPt = this.renderer3d.screenToWorld(mouse.x, mouse.y);
          if (worldPt) {
            const adx = worldPt.x - p.x;
            const ady = worldPt.y - p.y;
            const adist = Math.hypot(adx, ady);
            if (adist > 10) {
              aimDirX = adx / adist;
              aimDirY = ady / adist;
            }
          }
        }
      }
      updatePlayerMovement(this.world, worldDt, move.x, move.y, aimDirX, aimDirY);
    }

    updateWaveDirector(this.world, worldDt, {
      sound: this.sound,
      onToast: (msg) => this.callbacks.onToast(msg),
    });

    updateWeapons(this.world, worldDt, this.combatContext);
    updateProjectiles(this.world, worldDt, this.combatContext);
    if (this.world.paused) return;

    updateThrownFlasks(this.world, worldDt, this.combatContext);
    updateFireZones(this.world, worldDt, this.combatContext);
    updateVortices(this.world, worldDt, this.combatContext);
    updateTelegraphs(this.world, worldDt, this.combatContext);
    if (this.world.paused) return;

    updateAltars(this.world, worldDt, this.combatContext, this.ultHooks);
    if (this.world.paused) return;

    updateBossRitual(this.world, worldDt, this.combatContext, this.ritualHooks);
    if (this.world.paused) return;

    updateEnemies(this.world, worldDt, this.combatContext, this.ritualHooks);
    if (this.world.paused || this.world.victoryCinematic?.active) return;

    updateGemsAndPickups(this.world, worldDt, {
      sound: this.sound,
      onToast: (msg) => this.callbacks.onToast(msg),
      onTriggerUpgrade: (reason) => this.triggerUpgradeModal(reason),
    });
    if (this.world.paused || this.world.victoryCinematic?.active) return;

    updateEffects(this.world, dt);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.06) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private triggerUpgradeModal(reason: 'level' | 'chest'): void {
    if (!this.world.running) return;
    if (this.upgradeModalOpen || this.deferredUpgrade !== null) {
      this.pendingUpgrades.push(reason);
      if (this.deferredUpgrade !== null) {
        try {
          this.sound.playLevelUp();
        } catch {
          // No interrumpir si falla el audio
        }
        const total = 1 + this.pendingUpgrades.length;
        this.callbacks.onToast(t('toast_level_queued', { total }));
        this.emitHud();
      }
      return;
    }
    this.upgradeModalOpen = true;
    this.setPaused(true);
    if (reason === 'level') {
      const p = this.world.player;
      this.world.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: 14,
        maxRadius: 118,
        life: 0.5,
        maxLife: 0.5,
        color: '#F3C776',
      });
    }
    try {
      this.sound.playLevelUp();
    } catch {
      // No bloquear la subida de nivel si el contexto de audio falla
    }
    const choices = rollUpgradeChoices(this.world);
    this.activeUpgrade = { choices, reason };
    this.emitHud();
    this.callbacks.onLevelUp(choices, reason);
  }

  private finishRun(victory: boolean, force = false): void {
    if (!force && (this.world.paused || this.world.victoryCinematic?.active)) return;
    this.upgradeModalOpen = false;
    this.activeUpgrade = null;
    this.deferredUpgrade = null;
    this.pendingUpgrades.length = 0;
    this.input.clear();
    this.sound.stopBossIntroVoice();
    this.sound.setBossMusic(false);

    if (victory) {
      // Iniciar cinemática de victoria: el héroe queda de espaldas a cámara contemplando al Arconte caído y la Grieta
      const p = this.world.player;
      resetPlayerCombatState(p);
      p.facingX = 0.18;
      p.facingY = -0.98;

      // Limpiar enemigos menores, proyectiles y hazards para dejar el cuadro limpio con el Arconte caído
      clearCombatVfxAndHazards(this.world);
      this.world.enemies.length = 0;

      // Posicionar al Arconte tendido detrás-derecha del héroe (encuadre garantizado en cámara 3/4)
      const bossX = p.x + 84;
      const bossY = p.y - 165;
      this.world.paused = false;
      this.world.victoryCinematic = {
        active: true,
        elapsed: 0,
        duration: this.world.reducedMotion ? 0.45 : 2.5,
        bossX,
        bossY,
        bossAngle: -0.35,
        summaryShown: false,
      };
      this.scheduleLoop();
      this.callbacks.onVictoryCinematicStart?.();
      return;
    }

    this.setPaused(true);
    this.emitRunSummary(false);
  }

  private emitRunSummary(victory: boolean): void {
    const char = CHARACTER_MAP[this.world.player.characterId];
    const isNewRecord = this.world.elapsed > this.world.saveSnapshot.bestTime;
    const goldDelta = Math.max(0, this.world.runGold - this.world.bankedRunGold);
    this.world.bankedRunGold = this.world.runGold;
    const totalDmg = Array.from(this.world.weaponDamage.values()).reduce((a, b) => a + b, 0) || 1;
    const damageBreakdown = Array.from(this.world.weaponDamage.entries())
      .map(([id, damage]) => {
        if (id.startsWith('ult_')) {
          const cId = id.replace('ult_', '') as CharacterId;
          return {
            id,
            name: `Ultimate · ${getUltimateText(cId)?.name ?? 'Solsticio'}`,
            icon: cId,
            damage: Math.round(damage),
            share: Math.round((damage / totalDmg) * 100),
          };
        }
        const def = WEAPONS[id as WeaponId];
        const wText = def ? getWeaponText(id as WeaponId) : null;
        const evolved = this.world.evolvedWeapons.has(id as WeaponId);
        return {
          id,
          name: wText ? (evolved ? wText.evolvedName ?? wText.name : wText.name) : id,
          icon: def ? (evolved ? def.evolvedIcon ?? def.icon : def.icon) : 'eclipse',
          damage: Math.round(damage),
          share: Math.round((damage / totalDmg) * 100),
        };
      })
      .sort((a, b) => b.damage - a.damage);

    this.emitHud();
    this.callbacks.onRunEnd({
      victory,
      elapsed: this.world.elapsed,
      kills: this.world.kills,
      level: this.world.player.level,
      goldEarned: goldDelta,
      characterName: char.name,
      isNewRecord,
      damageBreakdown,
    });
  }

  private emitHud(): void {
    const projector = this.renderer3d ? this.projectorBound : undefined;
    const deferredCount = this.deferredUpgrade ? 1 + this.pendingUpgrades.length : 0;
    this.callbacks.onHudUpdate(buildHudSnapshot(this.world, projector, deferredCount));
  }

  private render(): void {
    const shakeX = this.world.shakeTime > 0 ? (Math.random() - 0.5) * this.world.shakeMag * 2 : 0;
    const shakeY = this.world.shakeTime > 0 ? (Math.random() - 0.5) * this.world.shakeMag * 2 : 0;
    const touch = this.input.getTouchState();
    const touchAim = this.input.getTouchAimState();
    const mouse = this.input.getMouseState();
    const hideSystemCursor =
      mouse.active &&
      this.world.running &&
      !this.world.paused &&
      !this.world.bossIntro?.active &&
      !this.world.victoryCinematic?.active;
    const stage = this.canvas.parentElement;
    if (stage) {
      const nextVal = hideSystemCursor ? 'hidden' : 'visible';
      if (stage.dataset.combatCursor !== nextVal) {
        stage.dataset.combatCursor = nextVal;
      }
    }

    if (this.renderer3d) {
      this.renderer3d.setVisible(true);
      const state3d = this.renderStateBuilder.build(this.world, shakeX, shakeY);
      this.renderer3d.render(state3d);
      this.renderer2d.renderOverlay(
        this.world,
        touch,
        this.projectorBound,
        true,
        mouse,
        touchAim
      );
      return;
    }

    // Modo 2D heredado eliminado: limpiar el canvas overlay mientras Three.js inicializa
    const ctx2d = this.canvas.getContext('2d');
    ctx2d?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopRun();
    this.input.dispose();
    if (this.renderer3d) {
      this.renderer3d.dispose();
      this.renderer3d = null;
    }
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.removeEventListener('resize', this.onResizeBound);
  }
}
