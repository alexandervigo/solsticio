import type { CharacterId, RunSummary } from '../../game/types';
import { formatTime } from '../format';
import { renderIcon } from '../icons';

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
  private readonly breakdownEl: HTMLElement;
  private readonly btnEndless: HTMLButtonElement;
  private readonly btnRetry: HTMLButtonElement;
  private openRafId: number | null = null;
  private isOpen = false;

  constructor(root: HTMLElement, callbacks: GameOverViewCallbacks) {
    this.screenEl = root.querySelector<HTMLElement>('#screen-gameover')!;
    this.portraitEl = root.querySelector<HTMLImageElement>('#gameover-portrait')!;
    this.eyebrowEl = root.querySelector<HTMLElement>('#gameover-eyebrow')!;
    this.titleEl = root.querySelector<HTMLElement>('#gameover-title')!;
    this.subtitleEl = root.querySelector<HTMLElement>('#gameover-subtitle')!;
    this.kpisEl = root.querySelector<HTMLElement>('#gameover-kpis')!;
    this.breakdownEl = root.querySelector<HTMLElement>('#gameover-damage-breakdown')!;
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

    if (summary.damageBreakdown && summary.damageBreakdown.length > 0) {
      this.breakdownEl.hidden = false;
      this.breakdownEl.innerHTML = `
        <div class="damage-breakdown__title">✦ Registro de Daño por Arma ✦</div>
        <div class="damage-breakdown__list">
          ${summary.damageBreakdown
            .slice(0, 6)
            .map(
              (row) => `
            <div class="damage-row">
              <div class="damage-row__head">
                <span class="damage-row__name">${renderIcon(row.icon, 14)} ${row.name}</span>
                <span class="damage-row__val tabular">${row.damage.toLocaleString('es-AR')} <em>(${row.share}%)</em></span>
              </div>
              <div class="damage-row__track">
                <div class="damage-row__fill" style="width:${Math.max(2, row.share)}%"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    } else {
      this.breakdownEl.hidden = true;
    }

    this.btnEndless.hidden = !summary.victory;
    this.btnRetry.textContent = summary.victory ? '✦ Nueva Vigilia ✦' : '✦ Intentar de Nuevo ✦';

    if (this.openRafId !== null) {
      cancelAnimationFrame(this.openRafId);
      this.openRafId = null;
    }
    this.isOpen = true;
    this.openRafId = requestAnimationFrame(() => {
      this.openRafId = null;
      if (!this.isOpen) return;
      this.screenEl.dataset.open = 'true';
      this.btnRetry.focus();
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
