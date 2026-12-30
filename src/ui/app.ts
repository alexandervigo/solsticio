import { CHARACTER_MAP } from '../game/catalog';
import { SoundEngine } from '../game/audio';
import { GameEngine } from '../game/engine';
import {
  applyStaticTranslations,
  getGfxHintLabel,
  getGfxTierDescription,
  getUltimateText,
  setLang,
  t,
} from '../game/i18n';
import {
  createGraphicsPreset,
  loadSave,
  persistSave,
  resolveGraphicsPreset,
} from '../game/storage';
import type {
  CharacterId,
  GraphicsQuality,
  GraphicsSettings,
  HudSnapshot,
  Language,
  MetaUpgradeId,
  RunSummary,
  SaveData,
  UpgradeChoice,
} from '../game/types';
import { buildAppShellHtml } from './template';
import { renderIcon } from './icons';
import { GameOverView } from './views/gameOverView';
import { HudView } from './views/hudView';
import { LevelUpView } from './views/levelUpView';
import { PauseView } from './views/pauseView';
import { StartView } from './views/startView';
import { StudioDrawerView } from './views/studioDrawerView';
import { TitleView } from './views/titleView';
import { TutorialView } from './views/tutorialView';

type ActiveModal = 'none' | 'title' | 'start' | 'loading' | 'tutorial' | 'levelup' | 'pause' | 'gameover';

export function mountApp(root: HTMLElement): () => void {
  const save: SaveData = loadSave();
  setLang(save.language);
  const sound = new SoundEngine();
  sound.setMusicVolume(save.musicVolume);
  sound.setSfxVolume(save.sfxVolume);
  sound.setMuted(save.muted);

  let selectedChar: CharacterId | null = null;
  let activeModal: ActiveModal = 'title';
  let lastHudSnap: HudSnapshot | null = null;
  let toastTimeout: number | null = null;
  let pauseResumeTimer: number | null = null;

  root.innerHTML = buildAppShellHtml();

  const canvas = root.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const toastEl = root.querySelector<HTMLElement>('#toast')!;
  const ultLetterbox = root.querySelector<HTMLElement>('#ult-letterbox')!;
  const ultBanner = root.querySelector<HTMLElement>('#ult-banner')!;
  const ultBannerPortrait = root.querySelector<HTMLImageElement>('#ult-banner-portrait')!;
  const ultBannerCallout = root.querySelector<HTMLElement>('#ult-banner-callout')!;
  const ultBannerSub = root.querySelector<HTMLElement>('#ult-banner-sub')!;
  const ultImpactFrame = root.querySelector<HTMLElement>('#ult-impact-frame')!;
  const bossIntroBanner = root.querySelector<HTMLElement>('#boss-intro-banner')!;
  const bossIntroTitle = root.querySelector<HTMLElement>('#boss-intro-title')!;
  const bossIntroEyebrow = root.querySelector<HTMLElement>('#boss-intro-eyebrow')!;
  const bossIntroDialogue = root.querySelector<HTMLElement>('#boss-intro-dialogue')!;
  const bossIntroSpeaker = root.querySelector<HTMLElement>('#boss-intro-speaker')!;
  const bossIntroDialogueText = root.querySelector<HTMLElement>('#boss-intro-dialogue-text')!;
  const btnBossIntroSkip = root.querySelector<HTMLButtonElement>('#btn-boss-intro-skip')!;
  const loadingScreen = root.querySelector<HTMLElement>('#screen-loading')!;
  const loadingProgressFill = root.querySelector<HTMLElement>('#loading-progress-fill')!;
  const loadingStatus = root.querySelector<HTMLElement>('#loading-status')!;
  const loadingHeroTag = root.querySelector<HTMLElement>('#loading-hero-tag')!;
  let loadingFinishHandler: (() => void) | null = null;
  let loadingRunToken = 0;
  let ultBannerTimer: number | null = null;
  let ultImpactTimer: number | null = null;
  let ultPortraitReqId = 0;
  let bossDialogueSwapTimer: number | null = null;
  let bossBannerHideTimer: number | null = null;
  let lastBossDialogue: string | null = null;

  // Precargar y decodificar los 4 retratos de Ultimate para evitar cualquier flash del héroe anterior
  const preloadedPortraits = new Map<CharacterId, HTMLImageElement>();
  const HERO_IDS: CharacterId[] = ['vaelen', 'lyra', 'kael', 'tsuki', 'jayce'];
  for (const id of HERO_IDS) {
    const img = new Image();
    img.decoding = 'sync';
    img.src = `/portraits/${id}.webp`;
    preloadedPortraits.set(id, img);
    img.decode?.().catch(() => {});
  }

  function syncUltimatePortrait(charId: CharacterId): void {
    const targetSrc = `/portraits/${charId}.webp`;
    ultBanner.dataset.char = charId;
    if (ultBannerPortrait.dataset.loadedChar === charId && ultBannerPortrait.getAttribute('src') === targetSrc) {
      ultBannerPortrait.style.opacity = '';
      return;
    }
    const reqId = ++ultPortraitReqId;
    ultBannerPortrait.dataset.loadedChar = '';
    ultBannerPortrait.style.opacity = '0';
    ultBannerPortrait.src = targetSrc;

    const reveal = () => {
      if (reqId !== ultPortraitReqId) return;
      ultBannerPortrait.dataset.loadedChar = charId;
      ultBannerPortrait.style.opacity = '';
    };

    if (ultBannerPortrait.complete && ultBannerPortrait.naturalWidth > 0) {
      if (typeof ultBannerPortrait.decode === 'function') {
        ultBannerPortrait.decode().then(reveal).catch(reveal);
      } else {
        reveal();
      }
    } else {
      ultBannerPortrait.onload = () => {
        if (typeof ultBannerPortrait.decode === 'function') {
          ultBannerPortrait.decode().then(reveal).catch(reveal);
        } else {
          reveal();
        }
      };
      ultBannerPortrait.onerror = reveal;
    }
  }

  function setBossDialogueText(text: string | null): void {
    if (text === lastBossDialogue) return;
    lastBossDialogue = text;
    if (bossDialogueSwapTimer !== null) {
      window.clearTimeout(bossDialogueSwapTimer);
      bossDialogueSwapTimer = null;
    }
    if (!text) {
      bossIntroDialogueText.dataset.visible = 'false';
      return;
    }
    const wasVisible = bossIntroDialogueText.dataset.visible === 'true';
    if (wasVisible) {
      bossIntroDialogueText.dataset.visible = 'false';
      bossDialogueSwapTimer = window.setTimeout(() => {
        bossDialogueSwapTimer = null;
        bossIntroDialogueText.textContent = text;
        void bossIntroDialogueText.offsetWidth;
        bossIntroDialogueText.dataset.visible = 'true';
      }, 220);
    } else {
      bossIntroDialogueText.textContent = text;
      void bossIntroDialogueText.offsetWidth;
      bossIntroDialogueText.dataset.visible = 'true';
    }
  }

  function resetCinematicOverlays(): void {
    if (ultBannerTimer !== null) {
      window.clearTimeout(ultBannerTimer);
      ultBannerTimer = null;
    }
    if (ultImpactTimer !== null) {
      window.clearTimeout(ultImpactTimer);
      ultImpactTimer = null;
    }
    if (bossBannerHideTimer !== null) {
      window.clearTimeout(bossBannerHideTimer);
      bossBannerHideTimer = null;
    }
    if (bossDialogueSwapTimer !== null) {
      window.clearTimeout(bossDialogueSwapTimer);
      bossDialogueSwapTimer = null;
    }
    ultLetterbox.dataset.open = 'false';
    ultBanner.dataset.open = 'false';
    ultImpactFrame.dataset.active = 'false';
    bossIntroBanner.dataset.open = 'false';
    bossIntroDialogue.dataset.open = 'false';
    btnBossIntroSkip.hidden = true;
    setBossDialogueText(null);
  }

  const engine = new GameEngine(canvas, sound, {
    onHudUpdate: (snap) => handleHudUpdate(snap),
    onLevelUp: (choices, reason) => openLevelUp(choices, reason),
    onToast: (msg) => showToast(msg),
    onRunEnd: (summary) => openGameOver(summary),
    onPauseRequest: () => togglePause(),
    onUltimate: (charId, callout, subtitle) => {
      ultLetterbox.dataset.open = 'true';
      syncUltimatePortrait(charId);
      ultBannerCallout.textContent = callout;
      ultBannerSub.textContent = subtitle;
      ultBanner.dataset.open = 'true';
      if (ultBannerTimer !== null) window.clearTimeout(ultBannerTimer);
      ultBannerTimer = window.setTimeout(() => {
        ultBanner.dataset.open = 'false';
      }, charId === 'lyra' ? 2150 : 1750);
    },
    onUltimateImpact: (charId) => {
      ultLetterbox.dataset.open = 'false';
      ultBanner.dataset.open = 'false';
      ultImpactFrame.dataset.char = charId;
      ultImpactFrame.dataset.active = 'false';
      void ultImpactFrame.offsetWidth;
      ultImpactFrame.dataset.active = 'true';
      if (ultImpactTimer !== null) window.clearTimeout(ultImpactTimer);
      ultImpactTimer = window.setTimeout(() => {
        ultImpactFrame.dataset.active = 'false';
      }, 240);
    },
    onBossIntroStart: (bossName, bossTitle) => {
      hudView.setVisible(false);
      studioView.toggle(false);
      ultLetterbox.dataset.open = 'true';
      bossIntroTitle.textContent = bossName;
      bossIntroEyebrow.textContent = `✦ ${bossTitle.toUpperCase()} ✦`;
      bossIntroSpeaker.textContent = bossName;
      bossIntroBanner.dataset.open = 'true';
      bossIntroDialogue.dataset.open = 'true';
      btnBossIntroSkip.hidden = false;
      setBossDialogueText(null);
      if (bossBannerHideTimer !== null) window.clearTimeout(bossBannerHideTimer);
      bossBannerHideTimer = window.setTimeout(() => {
        bossBannerHideTimer = null;
        bossIntroBanner.dataset.open = 'false';
      }, 4800);
    },
    onBossIntroDialogue: (text) => {
      setBossDialogueText(text);
    },
    onBossIntroEnd: () => {
      if (bossBannerHideTimer !== null) {
        window.clearTimeout(bossBannerHideTimer);
        bossBannerHideTimer = null;
      }
      ultLetterbox.dataset.open = 'false';
      bossIntroBanner.dataset.open = 'false';
      bossIntroDialogue.dataset.open = 'false';
      btnBossIntroSkip.hidden = true;
      setBossDialogueText(null);
      if (engine.isRunning() && activeModal !== 'gameover') {
        hudView.setVisible(true);
      }
    },
    onVictoryCinematicStart: () => {
      hudView.setVisible(false);
      studioView.toggle(false);
      ultLetterbox.dataset.open = 'true';
    },
  });

  const titleView = new TitleView(root, {
    onFirstInteract: () => {
      sound.unlock();
      sound.startMenuMusic();
    },
    onToggleMute: () => toggleMute(),
    onBeginEnter: () => {
      selectedChar = null;
      sound.unlock();
      sound.playGateOpen();
      startView.setTab('table');
      startView.render(save);
      startView.setVisible(true, true);
    },
    onEnter: () => {
      activeModal = 'start';
    },
  });

  const startView = new StartView(root, {
    getSelectedChar: () => selectedChar,
    onSelectChar: (id) => {
      selectedChar = id;
      syncUltimatePortrait(id);
      sound.unlock();
      sound.startMenuMusic();
      sound.playUiClick();
    },
    onBuyMeta: (id: MetaUpgradeId, cost: number) => {
      save.gold -= cost;
      save.metaLevels[id] += 1;
      persistSave(save);
      sound.unlock();
      sound.startMenuMusic();
      sound.playPickupSpecial();
      startView.render(save);
    },
    onPlay: () => startRun(false, false),
    onStartStudio: () => {
      if (!selectedChar) selectedChar = 'vaelen';
      startRun(true, true);
    },
    onToggleMute: () => toggleMute(),
    onTabClick: () => {
      sound.unlock();
      sound.startMenuMusic();
      sound.playPageTurn();
    },
  });

  const hudView = new HudView(root, {
    onToggleStudio: () => studioView.toggle(undefined, lastHudSnap),
    onToggleFullscreen: () => void toggleFullscreen(),
    onToggleMute: () => toggleMute(),
    onTogglePause: () => togglePause(),
    onTriggerUltimate: () => engine.triggerUltimate(),
    onTriggerDodge: () => engine.triggerDodge(),
    onReopenUpgrades: () => {
      if (activeModal !== 'none') return;
      sound.playUiClick();
      engine.reopenDeferredUpgrade();
    },
  });

  const tutorialView = new TutorialView(root, () => {
    save.tutorialSeen = true;
    persistSave(save);
    activeModal = 'none';
    sound.playUiClick();
    engine.setPaused(false);
  });

  const levelUpView = new LevelUpView(
    root,
    () => {
      sound.playUiClick();
    },
    (choice) => {
      activeModal = 'none';
      engine.applyUpgrade(choice);
    },
    () => {
      activeModal = 'none';
      sound.playUiClick();
      engine.hideUpgradeModal();
    }
  );

  const pauseView = new PauseView(root, {
    onResume: () => togglePause(),
    onOpenStudio: () => {
      togglePause();
      studioView.toggle(true, lastHudSnap);
    },
    onToggleMute: () => toggleMute(),
    onQuit: () => returnToMenu(),
  });

  const gameOverView = new GameOverView(root, {
    onMenu: () => {
      ultLetterbox.dataset.open = 'false';
      returnToMenu();
    },
    onRetry: () => {
      ultLetterbox.dataset.open = 'false';
      startRun();
    },
    onEndless: () => {
      ultLetterbox.dataset.open = 'false';
      gameOverView.close();
      activeModal = 'none';
      hudView.setVisible(true);
      engine.continueEndless();
    },
  });

  const studioView = new StudioDrawerView(root, {
    getSelectedChar: () => selectedChar ?? 'vaelen',
    getSelectedSkin: (id) => save.selectedSkins[id],
    onSwitchHero: (id) => {
      selectedChar = id;
      hudView.setCharacter(id);
      syncUltimatePortrait(id);
      engine.debugSwitchCharacter(id);
      studioView.renderWeapons(lastHudSnap);
    },
    onSelectSkin: (skinId) => {
      const activeHero = selectedChar ?? 'vaelen';
      save.selectedSkins[activeHero] = skinId;
      persistSave(save);
      engine.debugSetSkin(skinId);
    },
    onTriggerRoll: () => engine.debugTriggerRoll(),
    onTriggerAttack: () => engine.debugTriggerAttack(),
    onToggleWeapon: (wId, evolve) => {
      engine.debugToggleWeapon(wId, evolve);
    },
    onSpawnEnemy: (kind) => engine.debugSpawnEnemy(kind),
    onToggleGodMode: () => {
      const next = !engine.isGodMode();
      engine.setGodMode(next);
      studioView.syncGodButton(next);
    },
    onOpenLevelUp: () => engine.debugOpenLevelUp(),
    onOpenChest: () => engine.debugOpenChest(),
    onOpenPause: () => {
      studioView.toggle(false);
      togglePause();
    },
    onClearEnemies: () => engine.debugClearEnemies(),
    onTriggerDeath: () => engine.debugTriggerDeath(),
    onTriggerVictory: () => engine.debugTriggerVictory(),
    onChargeUltimate: () => engine.debugChargeUltimate(),
    onSpawnAltar: () => engine.debugSpawnAltar(),
    onSpawnRitual: () => engine.debugSpawnRitualPillars(),
    onSpawnBossPortal: () => engine.debugSpawnBossPortal(),
    onTriggerBossIntro: () => engine.debugTriggerBossIntro(),
    onTriggerBossPhase2: () => engine.debugTriggerBossPhase2(),
    onToggleLowHp: () => engine.debugToggleLowHp(),
  });

  const btnTitleFs = root.querySelector<HTMLButtonElement>('#btn-title-fullscreen')!;
  const btnStartFs = root.querySelector<HTMLButtonElement>('#btn-start-fullscreen')!;
  const btnHudFs = root.querySelector<HTMLButtonElement>('#btn-hud-fullscreen')!;

  function isStandalonePwa(): boolean {
    const nav = navigator as Navigator & { standalone?: boolean };
    return (
      Boolean(nav.standalone) ||
      window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
    );
  }

  function isFullscreenActive(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  }

  function syncFullscreenButtons(): void {
    const active = isFullscreenActive() || isStandalonePwa();
    const iconName = active ? 'fullscreen_exit' : 'fullscreen';
    const label = active ? t('fullscreen_exit_label') : t('fullscreen');
    btnTitleFs.innerHTML = `${renderIcon(iconName, 15)} <span>${active ? t('fullscreen_exit') : t('fullscreen')}</span>`;
    btnStartFs.innerHTML = renderIcon(iconName, 15);
    btnHudFs.innerHTML = renderIcon(iconName, 16);
    for (const btn of [btnTitleFs, btnStartFs, btnHudFs]) {
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
  }

  async function toggleFullscreen(): Promise<void> {
    sound.playUiClick();
    if (isStandalonePwa() && !isFullscreenActive()) {
      showToast(t('toast_fs_already'));
      syncFullscreenButtons();
      return;
    }
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
      webkitFullscreenEnabled?: boolean;
    };
    const rootEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const isIos =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

    try {
      if (isFullscreenActive()) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        const canFs =
          (Boolean(rootEl.requestFullscreen) && document.fullscreenEnabled !== false) ||
          (Boolean(rootEl.webkitRequestFullscreen) && doc.webkitFullscreenEnabled !== false);
        if (!canFs || isIos) {
          showToast(t(isIos || isCoarse ? 'toast_fs_ios' : 'toast_fs_denied'));
          return;
        }
        const fsPromise = rootEl.requestFullscreen
          ? rootEl.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
          : rootEl.webkitRequestFullscreen
            ? Promise.resolve(rootEl.webkitRequestFullscreen())
            : Promise.resolve();
        await Promise.race([
          fsPromise,
          new Promise<void>((resolve) => window.setTimeout(resolve, 400)),
        ]);
        if (!isFullscreenActive()) {
          showToast(t(isCoarse ? 'toast_fs_blocked_mobile' : 'toast_fs_blocked'));
          return;
        }
        // En móvil, intentar bloquear orientación horizontal automáticamente al entrar en pantalla completa
        if (isCoarse) {
          const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          orient?.lock?.('landscape').catch(() => {});
        }
      }
    } catch {
      showToast(t(isCoarse ? 'toast_fs_err_mobile' : 'toast_fs_err'));
    } finally {
      syncFullscreenButtons();
    }
  }

  btnTitleFs.addEventListener('click', (e) => {
    e.stopPropagation();
    void toggleFullscreen();
  });
  btnStartFs.addEventListener('click', () => void toggleFullscreen());
  document.addEventListener('fullscreenchange', syncFullscreenButtons);
  document.addEventListener('webkitfullscreenchange', syncFullscreenButtons);

  function syncAllMuteButtons(): void {
    titleView.syncMuteButton(save.muted);
    startView.syncMuteButton(save.muted);
    pauseView.syncMuteButton(save.muted);
    hudView.syncMuteButton(save.muted);
  }

  // Controles sincronizados de volumen (Hub Ajustes + Pausa)
  const musicSliders = [
    root.querySelector<HTMLInputElement>('#vol-start-music')!,
    root.querySelector<HTMLInputElement>('#vol-pause-music')!,
  ];
  const musicLabels = [
    root.querySelector<HTMLElement>('#vol-start-music-val')!,
    root.querySelector<HTMLElement>('#vol-pause-music-val')!,
  ];
  const sfxSliders = [
    root.querySelector<HTMLInputElement>('#vol-start-sfx')!,
    root.querySelector<HTMLInputElement>('#vol-pause-sfx')!,
  ];
  const sfxLabels = [
    root.querySelector<HTMLElement>('#vol-start-sfx-val')!,
    root.querySelector<HTMLElement>('#vol-pause-sfx-val')!,
  ];

  function syncVolumeUI(): void {
    const mPct = Math.round(save.musicVolume * 100);
    const sPct = Math.round(save.sfxVolume * 100);
    musicSliders.forEach((el) => { el.value = String(mPct); });
    musicLabels.forEach((el) => { el.textContent = `${mPct}%`; });
    sfxSliders.forEach((el) => { el.value = String(sPct); });
    sfxLabels.forEach((el) => { el.textContent = `${sPct}%`; });
  }

  musicSliders.forEach((slider) => {
    slider.addEventListener('input', () => {
      const prev = save.musicVolume;
      const val = Math.max(0, Math.min(1, Number(slider.value) / 100));
      const dir: 1 | -1 = val >= prev ? 1 : -1;
      save.musicVolume = val;
      if (save.muted && val > 0) {
        save.muted = false;
        sound.setMuted(false);
        syncAllMuteButtons();
      }
      sound.unlock();
      sound.setMusicVolume(val);
      sound.playSliderTick(val, dir);
      persistSave(save);
      syncVolumeUI();
      startView.syncTableSummaries(save);
    });
  });

  sfxSliders.forEach((slider) => {
    slider.addEventListener('input', () => {
      const prev = save.sfxVolume;
      const val = Math.max(0, Math.min(1, Number(slider.value) / 100));
      const dir: 1 | -1 = val >= prev ? 1 : -1;
      save.sfxVolume = val;
      if (save.muted && val > 0) {
        save.muted = false;
        sound.setMuted(false);
        syncAllMuteButtons();
      }
      sound.unlock();
      sound.setSfxVolume(val);
      sound.playSliderTick(val, dir);
      persistSave(save);
      syncVolumeUI();
      startView.syncTableSummaries(save);
    });
  });

  // Controles sincronizados de Calidad Gráfica — Códice de Calibración (Hub + Mesa 3D + Pausa + Combate)
  type GraphicsToggleKey =
    | 'shadows'
    | 'bloom'
    | 'colorGrading'
    | 'volumetricFog'
    | 'highDensityMesh'
    | 'motionBlur';

  const gfxButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-gfx-quality]'));
  const gfxHints = Array.from(root.querySelectorAll<HTMLElement>('[data-gfx-hint]'));
  const gfxToggleButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-gfx-toggle]'));
  const gfxCustomBadges = Array.from(root.querySelectorAll<HTMLElement>('[data-gfx-custom-badge]'));
  const gfxTierSummary = root.querySelector<HTMLElement>('[data-gfx-tier-summary]');
  const gfxResetBtn = root.querySelector<HTMLButtonElement>('#btn-gfx-reset');
  const gfxTier0Notice = root.querySelector<HTMLElement>('#gfx-tier0-notice');
  const gfxBlurDesc = root.querySelector<HTMLElement>('#desc-gfx-blur');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hasHardware3D = startView.isHub3DSupported();

  // Controles sincronizados de Idioma (ES / EN) en Hub Ajustes y Pausa
  const langButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-lang]'));

  function syncLanguageUI(): void {
    langButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === save.language));
    });
  }

  function applyLanguage(lang: Language): void {
    save.language = lang;
    setLang(lang);
    persistSave(save);
    applyStaticTranslations(root);
    syncLanguageUI();
    syncAllMuteButtons();
    syncFullscreenButtons();
    syncGraphicsUI();
    startView.render(save);
    studioView.syncGodButton(engine.isGodMode());
    if (studioView.isOpen()) {
      studioView.renderWeapons(lastHudSnap);
    }
    if (activeModal === 'pause') {
      pauseView.refreshContent(selectedChar ?? 'vaelen', lastHudSnap);
    }
    if (lastHudSnap) {
      hudView.update(lastHudSnap);
    }
  }

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.lang as Language | undefined;
      if ((next !== 'es' && next !== 'en') || next === save.language) return;
      sound.unlock();
      sound.playUiClick();
      applyLanguage(next);
    });
  });

  function applyGraphicsSettings(): void {
    const s: GraphicsSettings = save.graphicsSettings;
    if (reducedMotionQuery.matches && s.motionBlur) {
      s.motionBlur = false;
    }
    s.preset = resolveGraphicsPreset(s);
    save.graphicsQuality = s.baseTier;
    persistSave(save);
    engine.setGraphicsSettings(s);
    startView.syncGraphicsSettings(s);
    syncGraphicsUI();
    startView.syncTableSummaries(save);
  }

  function syncGraphicsUI(): void {
    const s = save.graphicsSettings;
    const isCustom = s.preset === 'custom';
    const isReducedMotion = reducedMotionQuery.matches;

    gfxButtons.forEach((btn) => {
      const q = btn.dataset.gfxQuality as GraphicsQuality | undefined;
      btn.setAttribute('aria-pressed', String(!isCustom && q === s.preset));
      btn.disabled = !hasHardware3D;
    });
    gfxHints.forEach((el) => {
      el.textContent = getGfxHintLabel(s.preset);
    });
    gfxCustomBadges.forEach((el) => {
      el.hidden = !isCustom;
    });
    if (gfxTierSummary) {
      gfxTierSummary.textContent = getGfxTierDescription(s.baseTier);
    }
    if (gfxResetBtn) {
      gfxResetBtn.hidden = !isCustom || !hasHardware3D;
    }
    if (gfxTier0Notice) {
      gfxTier0Notice.hidden = hasHardware3D;
    }
    if (gfxBlurDesc) {
      gfxBlurDesc.textContent = isReducedMotion ? t('gfx_blur_locked') : t('gfx_blur_desc');
    }

    gfxToggleButtons.forEach((btn) => {
      const key = btn.dataset.gfxToggle as GraphicsToggleKey | undefined;
      if (!key) return;
      const lockedByMotion = key === 'motionBlur' && isReducedMotion;
      const checked = lockedByMotion ? false : Boolean(s[key]);
      btn.setAttribute('aria-checked', String(checked));
      btn.disabled = !hasHardware3D || lockedByMotion;
    });
  }

  gfxButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!hasHardware3D) return;
      const q = btn.dataset.gfxQuality as GraphicsQuality | undefined;
      if (q !== 'low' && q !== 'medium' && q !== 'high') return;
      save.graphicsSettings = createGraphicsPreset(q);
      applyGraphicsSettings();
      sound.unlock();
      sound.playUiClick();
    });
  });

  gfxToggleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!hasHardware3D || btn.disabled) return;
      const key = btn.dataset.gfxToggle as GraphicsToggleKey | undefined;
      if (!key) return;
      if (key === 'motionBlur' && reducedMotionQuery.matches) return;
      save.graphicsSettings[key] = !save.graphicsSettings[key];
      const nextEnabled = Boolean(save.graphicsSettings[key]);
      applyGraphicsSettings();
      sound.unlock();
      sound.playSwitchToggle(nextEnabled);
    });
  });

  gfxResetBtn?.addEventListener('click', () => {
    if (!hasHardware3D) return;
    save.graphicsSettings = createGraphicsPreset(save.graphicsSettings.baseTier);
    applyGraphicsSettings();
    sound.unlock();
    sound.playUiClick();
  });

  function toggleMute(): void {
    save.muted = !save.muted;
    sound.setMuted(save.muted);
    persistSave(save);
    syncAllMuteButtons();
    startView.syncTableSummaries(save);
  }

  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimeout !== null) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function closeLoadingScreen(): void {
    loadingFinishHandler = null;
    loadingScreen.dataset.open = 'false';
    loadingScreen.dataset.ready = 'false';
  }

  loadingScreen.addEventListener('click', () => {
    if (loadingScreen.dataset.ready === 'true' && loadingFinishHandler) {
      loadingFinishHandler();
    }
  });

  function startRun(skipTutorial = false, studioMode = false): void {
    const heroId: CharacterId = selectedChar ?? 'vaelen';
    selectedChar = heroId;
    const token = ++loadingRunToken;
    closeLoadingScreen();
    resetCinematicOverlays();

    activeModal = 'loading';
    startView.setVisible(false);
    gameOverView.close();
    pauseView.close();
    tutorialView.close();
    levelUpView.closeImmediate();
    studioView.toggle(false);
    hudView.setCharacter(heroId);
    syncUltimatePortrait(heroId);
    hudView.setVisible(false);
    syncAllMuteButtons();

    const heroDef = CHARACTER_MAP[heroId];
    const ultDef = getUltimateText(heroId);
    loadingHeroTag.textContent = `${heroDef.name} · ${ultDef?.name ?? 'Perihelio'}`;
    loadingStatus.textContent = t('load_status_init');
    loadingProgressFill.style.transform = 'scaleX(0.28)';
    loadingScreen.dataset.ready = 'false';
    loadingScreen.dataset.open = 'true';

    engine.startRun(heroId, save);
    if (studioMode) {
      engine.setGodMode(true);
      studioView.syncGodButton(true);
    } else {
      studioView.syncGodButton(false);
    }
    engine.setPaused(true);

    const enterCombat = () => {
      if (token !== loadingRunToken) return;
      closeLoadingScreen();
      hudView.setVisible(true);
      if (!skipTutorial && !save.tutorialSeen) {
        engine.setPaused(true);
        activeModal = 'tutorial';
        tutorialView.open(heroId);
      } else {
        activeModal = 'none';
        engine.setPaused(false);
        if (studioMode) {
          studioView.toggle(true, lastHudSnap);
          showToast(t('toast_studio'));
        }
      }
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const minLoadMs = reducedMotion ? 200 : 700;

    const minDelay = new Promise<void>((r) => window.setTimeout(r, minLoadMs));
    void Promise.all([engine.waitForRendererReady(), minDelay]).then(() => {
      if (token !== loadingRunToken) return;
      loadingProgressFill.style.transform = 'scaleX(1)';
      loadingStatus.textContent = t(isCoarse ? 'load_status_ready_touch' : 'load_status_ready_pc');
      loadingScreen.dataset.ready = 'true';
      loadingFinishHandler = enterCombat;
    });
  }

  function handleHudUpdate(snap: HudSnapshot): void {
    lastHudSnap = snap;
    hudView.update(snap);
    if (studioView.isOpen()) {
      studioView.syncActiveStates(snap);
    }
  }

  function openLevelUp(choices: UpgradeChoice[], reason: 'level' | 'chest'): void {
    activeModal = 'levelup';
    levelUpView.open(choices, reason, selectedChar ?? 'vaelen');
  }

  function togglePause(): void {
    if (!engine.isRunning()) return;
    if (
      activeModal === 'loading' ||
      activeModal === 'levelup' ||
      activeModal === 'gameover' ||
      activeModal === 'tutorial' ||
      engine.isBossIntroActive() ||
      engine.isVictoryCinematicActive()
    ) {
      return;
    }

    if (pauseResumeTimer !== null) {
      window.clearTimeout(pauseResumeTimer);
      pauseResumeTimer = null;
    }

    if (activeModal === 'pause') {
      pauseView.close();
      activeModal = 'none';
      sound.playUiClick();
      pauseResumeTimer = window.setTimeout(() => {
        pauseResumeTimer = null;
        if (activeModal === 'none') engine.setPaused(false);
      }, 180);
    } else {
      engine.setPaused(true);
      activeModal = 'pause';
      sound.playUiClick();
      syncAllMuteButtons();
      pauseView.open(selectedChar ?? 'vaelen', lastHudSnap);
    }
  }

  function openGameOver(summary: RunSummary): void {
    levelUpView.closeImmediate();
    pauseView.close();
    tutorialView.close();
    activeModal = 'gameover';
    studioView.toggle(false);
    save.gold += summary.goldEarned;
    if (summary.elapsed > save.bestTime) save.bestTime = summary.elapsed;
    if (summary.kills > save.bestKills) save.bestKills = summary.kills;
    if (summary.victory) save.victories += 1;
    persistSave(save);

    gameOverView.open(selectedChar ?? 'vaelen', summary);
  }

  function returnToMenu(): void {
    loadingRunToken++;
    closeLoadingScreen();
    resetCinematicOverlays();
    engine.stopRun();
    engine.setGodMode(false);
    studioView.syncGodButton(false);
    studioView.toggle(false);
    hudView.setVisible(false);
    pauseView.close();
    gameOverView.close();
    tutorialView.close();
    levelUpView.closeImmediate();
    activeModal = 'start';
    startView.render(save);
    startView.setVisible(true);
    sound.startMenuMusic();
  }

  btnBossIntroSkip.addEventListener('click', () => {
    sound.playUiClick();
    engine.skipBossIntro();
  });

  const onWindowKeyDown = (e: KeyboardEvent): void => {
    if (activeModal === 'title') {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift' || e.key === 'Tab') return;
      e.preventDefault();
      titleView.triggerEnter();
      return;
    }
    if (activeModal === 'none' && engine.isBossIntroActive()) {
      if (e.repeat) return;
      if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        sound.playUiClick();
        engine.skipBossIntro();
      }
      return;
    }
    if (activeModal === 'loading') {
      if (e.repeat) return;
      if (loadingScreen.dataset.ready === 'true' && loadingFinishHandler) {
        e.preventDefault();
        loadingFinishHandler();
      }
      return;
    }
    if (activeModal === 'tutorial') {
      if (e.repeat) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        tutorialView.confirm();
      }
      return;
    }
    if (activeModal === 'levelup') {
      if (e.repeat) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        levelUpView.hide();
        return;
      }
      if (e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1') {
        e.preventDefault();
        levelUpView.pick(0);
      } else if (e.key === '2' || e.code === 'Digit2' || e.code === 'Numpad2') {
        e.preventDefault();
        levelUpView.pick(1);
      } else if (e.key === '3' || e.code === 'Digit3' || e.code === 'Numpad3') {
        e.preventDefault();
        levelUpView.pick(2);
      }
      return;
    }
    if (activeModal === 'none' && e.key === 'Tab' && engine.isRunning() && engine.hasDeferredUpgrade()) {
      if (e.repeat) return;
      e.preventDefault();
      sound.playUiClick();
      engine.reopenDeferredUpgrade();
    }
  };
  window.addEventListener('keydown', onWindowKeyDown);

  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };
  window.addEventListener('contextmenu', onContextMenu);

  // Desbloquear música de menú automáticamente en cuanto el navegador permita audio o al primer gesto
  const onFirstUserGesture = (): void => {
    sound.unlock();
    if (activeModal === 'title' || activeModal === 'start') {
      sound.startMenuMusic();
    }
    if (!sound.isMenuAutoplayBlocked()) {
      window.removeEventListener('pointerdown', onFirstUserGesture, true);
      window.removeEventListener('touchstart', onFirstUserGesture, true);
      window.removeEventListener('keydown', onFirstUserGesture, true);
      window.removeEventListener('click', onFirstUserGesture, true);
    }
  };
  window.addEventListener('pointerdown', onFirstUserGesture, true);
  window.addEventListener('touchstart', onFirstUserGesture, true);
  window.addEventListener('keydown', onFirstUserGesture, true);
  window.addEventListener('click', onFirstUserGesture, true);

  applyStaticTranslations(root);
  syncLanguageUI();
  syncAllMuteButtons();
  syncFullscreenButtons();
  syncVolumeUI();
  syncGraphicsUI();
  engine.setGraphicsSettings(save.graphicsSettings);
  startView.syncGraphicsSettings(save.graphicsSettings);
  startView.render(save);
  startView.setVisible(false);
  titleView.setVisible(true);
  // Intenta iniciar el soundtrack de menú inmediatamente (y se desbloquea en el primer gesto si el navegador lo pausa)
  sound.startMenuMusic();
  // Precargar el motor 3D en segundo plano en escritorio; en móvil se crea al entrar en combate para evitar doble contexto WebGL en el Hub
  const isCoarseStartup = window.matchMedia('(pointer: coarse)').matches;
  const preloadTimer = isCoarseStartup
    ? null
    : window.setTimeout(() => engine.preloadRenderer3D(), 350);

  return () => {
    if (preloadTimer !== null) window.clearTimeout(preloadTimer);
    window.removeEventListener('keydown', onWindowKeyDown);
    window.removeEventListener('contextmenu', onContextMenu);
    document.removeEventListener('fullscreenchange', syncFullscreenButtons);
    document.removeEventListener('webkitfullscreenchange', syncFullscreenButtons);
    window.removeEventListener('pointerdown', onFirstUserGesture, true);
    window.removeEventListener('touchstart', onFirstUserGesture, true);
    window.removeEventListener('keydown', onFirstUserGesture, true);
    window.removeEventListener('click', onFirstUserGesture, true);
    titleView.dispose();
    startView.dispose();
    if (toastTimeout !== null) window.clearTimeout(toastTimeout);
    if (pauseResumeTimer !== null) window.clearTimeout(pauseResumeTimer);
    if (ultBannerTimer !== null) window.clearTimeout(ultBannerTimer);
    if (ultImpactTimer !== null) window.clearTimeout(ultImpactTimer);
    if (bossDialogueSwapTimer !== null) window.clearTimeout(bossDialogueSwapTimer);
    if (bossBannerHideTimer !== null) window.clearTimeout(bossBannerHideTimer);
    engine.dispose();
    sound.dispose();
  };
}
