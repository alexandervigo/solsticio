import type { SoundEngine } from '../../game/audio';
import { t } from '../../game/i18n';
import { renderIcon } from '../icons';

export interface FullscreenControllerOptions {
  root: HTMLElement;
  sound: SoundEngine;
  onToast: (message: string) => void;
}

/**
 * Encapsula la lógica de pantalla completa (PC + móvil + PWA standalone + bloqueo horizontal)
 * y sincroniza los 3 botones (`#btn-title-fullscreen`, `#btn-start-fullscreen`, `#btn-hud-fullscreen`).
 */
export class FullscreenController {
  private readonly btnTitleFs: HTMLButtonElement;
  private readonly btnStartFs: HTMLButtonElement;
  private readonly btnHudFs: HTMLButtonElement;
  private readonly sound: SoundEngine;
  private readonly onToast: (message: string) => void;
  private readonly onFsChangeBound: () => void;

  constructor(opts: FullscreenControllerOptions) {
    this.sound = opts.sound;
    this.onToast = opts.onToast;
    this.btnTitleFs = opts.root.querySelector<HTMLButtonElement>('#btn-title-fullscreen')!;
    this.btnStartFs = opts.root.querySelector<HTMLButtonElement>('#btn-start-fullscreen')!;
    this.btnHudFs = opts.root.querySelector<HTMLButtonElement>('#btn-hud-fullscreen')!;

    this.onFsChangeBound = () => this.syncButtons();
    this.btnTitleFs.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.toggle();
    });
    this.btnStartFs.addEventListener('click', () => void this.toggle());
    document.addEventListener('fullscreenchange', this.onFsChangeBound);
    document.addEventListener('webkitfullscreenchange', this.onFsChangeBound);
  }

  private isStandalonePwa(): boolean {
    const nav = navigator as Navigator & { standalone?: boolean };
    return (
      Boolean(nav.standalone) ||
      window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
    );
  }

  private isFullscreenActive(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  }

  public syncButtons(): void {
    const active = this.isFullscreenActive() || this.isStandalonePwa();
    const iconName = active ? 'fullscreen_exit' : 'fullscreen';
    const label = active ? t('fullscreen_exit_label') : t('fullscreen');
    this.btnTitleFs.innerHTML = `${renderIcon(iconName, 15)} <span>${active ? t('fullscreen_exit') : t('fullscreen')}</span>`;
    this.btnStartFs.innerHTML = renderIcon(iconName, 15);
    this.btnHudFs.innerHTML = renderIcon(iconName, 16);
    for (const btn of [this.btnTitleFs, this.btnStartFs, this.btnHudFs]) {
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      btn.title = `${label} [F]`;
    }
  }

  public async toggle(): Promise<void> {
    this.sound.playUiClick();
    if (this.isStandalonePwa() && !this.isFullscreenActive()) {
      this.onToast(t('toast_fs_already'));
      this.syncButtons();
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
      if (this.isFullscreenActive()) {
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
          this.onToast(t(isIos || isCoarse ? 'toast_fs_ios' : 'toast_fs_denied'));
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
        if (!this.isFullscreenActive()) {
          this.onToast(t(isCoarse ? 'toast_fs_blocked_mobile' : 'toast_fs_blocked'));
          return;
        }
        if (isCoarse) {
          const orient = screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
          };
          orient?.lock?.('landscape').catch(() => {});
        }
      }
    } catch {
      this.onToast(t(isCoarse ? 'toast_fs_err_mobile' : 'toast_fs_err'));
    } finally {
      this.syncButtons();
    }
  }

  public dispose(): void {
    document.removeEventListener('fullscreenchange', this.onFsChangeBound);
    document.removeEventListener('webkitfullscreenchange', this.onFsChangeBound);
  }
}
