import type { CharacterId, RunSummary } from '../../game/types';
import { formatTime } from '../format';

export interface GameOverViewCallbacks {
  onMenu: () => void;
  onRetry: () => void;
  onEndless: () => void;
}

export class GameOverView {
  private readonly screenEl: HTMLElement;
  private readonly portraitEl: HTMLImageElement;
  private readonly eyebrowEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly kpisEl: HTMLElement;
  private readonly btnEndless: HTMLButtonElement;
  private readonly btnRetry: HTMLButtonElement;

  constructor(root: HTMLElement, callbacks: GameOverViewCallbacks) {
    this.screenEl = root.querySelector<HTMLElement>('#screen-gameover')!;
    this.portraitEl = root.querySelector<HTMLImageElement>('#gameover-portrait')!;
    this.eyebrowEl = root.querySelector<HTMLElement>('#gameover-eyebrow')!;
    this.titleEl = root.querySelector<HTMLElement>('#gameover-title')!;
    this.subtitleEl = root.querySelector<HTMLElement>('#gameover-subtitle')!;
    this.kpisEl = root.querySelector<HTMLElement>('#gameover-kpis')!;
    this.btnEndless = root.querySelector<HTMLButtonElement>('#btn-over-endless')!;
    this.btnRetry = root.querySelector<HTMLButtonElement>('#btn-over-retry')!;

    root.querySelector('#btn-over-menu')!.addEventListener('click', () => callbacks.onMenu());
    this.btnRetry.addEventListener('click', () => callbacks.onRetry());
    this.btnEndless.addEventListener('click', () => callbacks.onEndless());
  }

  public open(selectedChar: CharacterId, summary: RunSummary): void {
    this.screenEl.dataset.outcome = summary.victory ? 'victory' : 'defeat';
    this.portraitEl.src = `/portraits/${selectedChar}.webp`;

    this.eyebrowEl.textContent = summary.victory
      ? `✦ Eclipse Vencido · ${summary.characterName} ✦`
      : `✦ Vigilia Extinta · ${summary.characterName} ✦`;

    this.titleEl.className = `ceremony-title ${summary.victory ? 'ceremony-title--victory' : 'ceremony-title--defeat'}`;
    this.titleEl.textContent = summary.victory ? 'Solsticio Extinguido' : 'Ceniza Dispersa';

    this.subtitleEl.textContent = summary.isNewRecord
      ? `Nuevo récord con ${summary.characterName}. El oro reposa ahora en el Santuario.`
      : `${summary.characterName} ha concluido su vigilia. El oro recolectado aguarda en el Santuario.`;

    this.kpisEl.innerHTML = `
      <div class="ceremony-plaque">
        <span class="ceremony-plaque__label">Tiempo</span>
        <span class="ceremony-plaque__val">${formatTime(summary.elapsed)}</span>
      </div>
      <div class="ceremony-plaque">
        <span class="ceremony-plaque__label">Bajas</span>
        <span class="ceremony-plaque__val">${summary.kills}</span>
      </div>
      <div class="ceremony-plaque">
        <span class="ceremony-plaque__label">Nivel</span>
        <span class="ceremony-plaque__val">${summary.level}</span>
      </div>
      <div class="ceremony-plaque ceremony-plaque--gold">
        <span class="ceremony-plaque__label">Oro ganado</span>
        <span class="ceremony-plaque__val">+${summary.goldEarned}</span>
      </div>
    `;

    this.btnEndless.hidden = !summary.victory;

    requestAnimationFrame(() => {
      this.screenEl.dataset.open = 'true';
      this.btnRetry.focus();
    });
  }

  public close(): void {
    this.screenEl.dataset.open = 'false';
  }
}
