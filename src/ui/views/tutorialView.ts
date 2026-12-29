import { CHARACTER_MAP } from '../../game/catalog';
import { t } from '../../game/i18n';
import type { CharacterId } from '../../game/types';

export class TutorialView {
  private readonly screenEl: HTMLElement;
  private readonly eyebrowEl: HTMLElement;
  private readonly btnStart: HTMLButtonElement;
  private openRafId: number | null = null;
  private isOpen = false;
  private readonly onConfirm: () => void;

  constructor(root: HTMLElement, onConfirm: () => void) {
    this.onConfirm = onConfirm;
    this.screenEl = root.querySelector<HTMLElement>('#screen-tutorial')!;
    this.eyebrowEl = root.querySelector<HTMLElement>('#tutorial-eyebrow')!;
    this.btnStart = root.querySelector<HTMLButtonElement>('#btn-tutorial-start')!;

    this.btnStart.addEventListener('click', () => this.confirm());
  }

  public open(charId: CharacterId): void {
    if (this.openRafId !== null) {
      cancelAnimationFrame(this.openRafId);
      this.openRafId = null;
    }
    const hero = CHARACTER_MAP[charId];
    this.screenEl.dataset.char = charId;
    this.eyebrowEl.textContent = t('tut_eyebrow', { name: hero.name });
    this.isOpen = true;
    this.screenEl.dataset.open = 'false';

    this.openRafId = requestAnimationFrame(() => {
      this.openRafId = null;
      if (!this.isOpen) return;
      this.screenEl.dataset.open = 'true';
      this.btnStart.focus();
    });
  }

  public confirm(): void {
    if (!this.isOpen) return;
    this.close();
    this.onConfirm();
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
