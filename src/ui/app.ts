import { SoundEngine } from '../game/audio';
import { GameEngine } from '../game/engine';
import { loadSave, persistSave } from '../game/storage';
import type {
  CharacterId,
  HudSnapshot,
  MetaUpgradeId,
  RunSummary,
  SaveData,
  UpgradeChoice,
} from '../game/types';
import { buildAppShellHtml } from './template';
import { GameOverView } from './views/gameOverView';
import { HudView } from './views/hudView';
import { LevelUpView } from './views/levelUpView';
import { PauseView } from './views/pauseView';
import { StartView } from './views/startView';
import { StudioDrawerView } from './views/studioDrawerView';

type ActiveModal = 'none' | 'start' | 'levelup' | 'pause' | 'gameover';

export function mountApp(root: HTMLElement): () => void {
  const save: SaveData = loadSave();
  const sound = new SoundEngine();
  sound.setMuted(save.muted);

  let selectedChar: CharacterId = 'vaelen';
  let activeModal: ActiveModal = 'start';
  let lastHudSnap: HudSnapshot | null = null;
  let toastTimeout: number | null = null;
  let pauseResumeTimer: number | null = null;

  root.innerHTML = buildAppShellHtml();

  const canvas = root.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const toastEl = root.querySelector<HTMLElement>('#toast')!;
  const ultBanner = root.querySelector<HTMLElement>('#ult-banner')!;
  const ultBannerCallout = root.querySelector<HTMLElement>('#ult-banner-callout')!;
  const ultBannerSub = root.querySelector<HTMLElement>('#ult-banner-sub')!;
  let ultBannerTimer: number | null = null;

  const engine = new GameEngine(canvas, sound, {
    onHudUpdate: (snap) => handleHudUpdate(snap),
    onLevelUp: (choices, reason) => openLevelUp(choices, reason),
    onToast: (msg) => showToast(msg),
    onRunEnd: (summary) => openGameOver(summary),
    onPauseRequest: () => togglePause(),
    onUltimate: (charId, callout, subtitle) => {
      ultBanner.dataset.char = charId;
      ultBannerCallout.textContent = callout;
      ultBannerSub.textContent = subtitle;
      ultBanner.dataset.open = 'true';
      if (ultBannerTimer !== null) window.clearTimeout(ultBannerTimer);
      ultBannerTimer = window.setTimeout(() => {
        ultBanner.dataset.open = 'false';
      }, 1450);
    },
  });

  const startView = new StartView(root, {
    getSelectedChar: () => selectedChar,
    onSelectChar: (id) => {
      selectedChar = id;
      sound.unlock();
      sound.playUiClick();
    },
    onBuyMeta: (id: MetaUpgradeId, cost: number) => {
      save.gold -= cost;
      save.metaLevels[id] += 1;
      persistSave(save);
      sound.unlock();
      sound.playPickupSpecial();
      startView.render(save);
    },
    onPlay: () => startRun(),
    onStartStudio: () => {
      startRun();
      engine.setGodMode(true);
      studioView.syncGodButton(true);
      studioView.toggle(true, lastHudSnap);
      showToast('CAMPO DE PRUEBAS · MODO INVENCIBLE');
    },
    onToggleMute: () => toggleMute(),
    onTabClick: () => {
      sound.unlock();
      sound.playUiClick();
    },
  });

  const hudView = new HudView(root, {
    onToggleStudio: () => studioView.toggle(undefined, lastHudSnap),
    onToggleMute: () => toggleMute(),
    onTogglePause: () => togglePause(),
    onTriggerUltimate: () => engine.triggerUltimate(),
  });

  const levelUpView = new LevelUpView(
    root,
    () => {
      activeModal = 'none';
      sound.playUiClick();
    },
    (choice) => {
      engine.applyUpgrade(choice);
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
    onMenu: () => returnToMenu(),
    onRetry: () => startRun(),
    onEndless: () => {
      gameOverView.close();
      activeModal = 'none';
      engine.continueEndless();
    },
  });

  const studioView = new StudioDrawerView(root, {
    getSelectedChar: () => selectedChar,
    getSelectedSkin: (id) => save.selectedSkins[id],
    onSwitchHero: (id) => {
      selectedChar = id;
      engine.debugSwitchCharacter(id);
      studioView.renderWeapons(lastHudSnap);
    },
    onSelectSkin: (skinId) => {
      save.selectedSkins[selectedChar] = skinId;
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
  });

  function syncAllMuteButtons(): void {
    startView.syncMuteButton(save.muted);
    pauseView.syncMuteButton(save.muted);
    hudView.syncMuteButton(save.muted);
  }

  function toggleMute(): void {
    save.muted = !save.muted;
    sound.setMuted(save.muted);
    persistSave(save);
    syncAllMuteButtons();
  }

  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimeout !== null) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function startRun(): void {
    activeModal = 'none';
    startView.setVisible(false);
    gameOverView.close();
    pauseView.close();
    levelUpView.closeImmediate();
    hudView.setVisible(true);
    syncAllMuteButtons();
    engine.startRun(selectedChar, save);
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
    levelUpView.open(choices, reason);
  }

  function togglePause(): void {
    if (!engine.isRunning()) return;
    if (activeModal === 'levelup' || activeModal === 'gameover') return;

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
      pauseView.open(selectedChar, lastHudSnap);
    }
  }

  function openGameOver(summary: RunSummary): void {
    activeModal = 'gameover';
    studioView.toggle(false);
    save.gold += summary.goldEarned;
    if (summary.elapsed > save.bestTime) save.bestTime = summary.elapsed;
    if (summary.kills > save.bestKills) save.bestKills = summary.kills;
    if (summary.victory) save.victories += 1;
    persistSave(save);

    gameOverView.open(selectedChar, summary);
  }

  function returnToMenu(): void {
    engine.stopRun();
    engine.setGodMode(false);
    studioView.syncGodButton(false);
    studioView.toggle(false);
    hudView.setVisible(false);
    pauseView.close();
    gameOverView.close();
    levelUpView.closeImmediate();
    activeModal = 'start';
    startView.render(save);
    startView.setVisible(true);
  }

  const onWindowKeyDown = (e: KeyboardEvent): void => {
    if (activeModal === 'levelup') {
      if (e.key === '1') levelUpView.pick(0);
      else if (e.key === '2') levelUpView.pick(1);
      else if (e.key === '3') levelUpView.pick(2);
    }
  };
  window.addEventListener('keydown', onWindowKeyDown);

  syncAllMuteButtons();
  startView.render(save);

  return () => {
    window.removeEventListener('keydown', onWindowKeyDown);
    if (toastTimeout !== null) window.clearTimeout(toastTimeout);
    if (pauseResumeTimer !== null) window.clearTimeout(pauseResumeTimer);
    if (ultBannerTimer !== null) window.clearTimeout(ultBannerTimer);
    engine.dispose();
    sound.dispose();
  };
}
