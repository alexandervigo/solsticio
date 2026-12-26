import { CHARACTER_MAP } from '../../game/catalog';
import type { CharacterId, HudSnapshot } from '../../game/types';
import { formatTime } from '../format';
import { renderIcon } from '../icons';

export interface PauseViewCallbacks {
  onResume: () => void;
  onOpenStudio: () => void;
  onToggleMute: () => void;
  onQuit: () => void;
}

export class PauseView {
  private readonly screenEl: HTMLElement;
  private readonly summaryEl: HTMLElement;
  private readonly btnResume: HTMLButtonElement;
  private readonly btnMute: HTMLButtonElement;
  private openRafId: number | null = null;
  private isOpen = false;

  constructor(root: HTMLElement, callbacks: PauseViewCallbacks) {
    this.screenEl = root.querySelector<HTMLElement>('#screen-pause')!;
    this.summaryEl = root.querySelector<HTMLElement>('#pause-summary')!;
    this.btnResume = root.querySelector<HTMLButtonElement>('#btn-pause-resume')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-pause-mute')!;

    this.btnResume.addEventListener('click', () => callbacks.onResume());
    root.querySelector('#btn-pause-studio')!.addEventListener('click', () => callbacks.onOpenStudio());
    this.btnMute.addEventListener('click', () => callbacks.onToggleMute());
    root.querySelector('#btn-pause-quit')!.addEventListener('click', () => callbacks.onQuit());
  }

  public syncMuteButton(muted: boolean): void {
    this.btnMute.innerHTML = `${renderIcon(muted ? 'sound_off' : 'sound_on', 14)} <span>${muted ? 'Silencio' : 'Sonido'}</span>`;
  }

  public open(charId: CharacterId, snap: HudSnapshot | null): void {
    if (this.openRafId !== null) {
      cancelAnimationFrame(this.openRafId);
      this.openRafId = null;
    }
    this.isOpen = true;
    const heroName = CHARACTER_MAP[charId].name;
    this.summaryEl.innerHTML = `
      <span>Héroe <strong>${heroName}</strong></span>
      <span>Tiempo <strong>${formatTime(snap?.elapsed ?? 0)}</strong></span>
      <span>NV <strong>${snap?.level ?? 1}</strong></span>
      <span>Bajas <strong>${snap?.kills ?? 0}</strong></span>
    `;
    this.openRafId = requestAnimationFrame(() => {
      this.openRafId = null;
      if (!this.isOpen) return;
      this.screenEl.dataset.open = 'true';
      this.btnResume.focus();
    });
  }

  public close(): void {
    this.isOpen = false;
    if (this.openRafId !== null) {
      cancelAnimationFrame(this.openRafId);
      this.openRafId = null;
    }
    this.screenEl.dataset.open = 'false';
  }
}
