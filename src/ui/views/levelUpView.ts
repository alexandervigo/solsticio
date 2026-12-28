import type { UpgradeChoice } from '../../game/types';
import { renderIcon } from '../icons';

export class LevelUpView {
  private readonly screenEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly btnHide: HTMLButtonElement;
  private readonly calloutEl: HTMLElement;
  private choices: UpgradeChoice[] = [];
  private isOpen = false;
  private openRafId: number | null = null;
  private openDelayTimer: number | null = null;
  private pickTimer: number | null = null;
  private readonly onPickConfirm: () => void;
  private readonly onPickApply: (choice: UpgradeChoice) => void;
  private readonly onHide: () => void;

  constructor(
    root: HTMLElement,
    onPickConfirm: () => void,
    onPickApply: (choice: UpgradeChoice) => void,
    onHide: () => void
  ) {
    this.onPickConfirm = onPickConfirm;
    this.onPickApply = onPickApply;
    this.onHide = onHide;
    this.screenEl = root.querySelector<HTMLElement>('#screen-levelup')!;
    this.titleEl = root.querySelector<HTMLElement>('#levelup-title')!;
    this.badgeEl = root.querySelector<HTMLElement>('#levelup-badge')!;
    this.gridEl = root.querySelector<HTMLElement>('#upgrade-grid')!;
    this.btnHide = root.querySelector<HTMLButtonElement>('#btn-levelup-hide')!;
    this.calloutEl = root.querySelector<HTMLElement>('#hero-levelup-callout')!;
    this.btnHide.addEventListener('click', () => this.hide());
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  public open(choices: UpgradeChoice[], reason: 'level' | 'chest'): void {
    this.cancelPendingTimers();

    if (choices.length === 0) {
      this.isOpen = false;
      this.choices = [];
      this.screenEl.dataset.open = 'false';
      return;
    }

    this.choices = choices.slice();
    this.isOpen = true;
    this.titleEl.textContent = reason === 'chest' ? 'Botín del Campeón' : 'Subida de Nivel';
    this.badgeEl.textContent =
      reason === 'chest' ? '✦ Cofre de Reliquia · +35 Vitalidad ✦' : '✦ Elige una mejora ✦';

    this.gridEl.innerHTML = '';
    this.choices.forEach((choice, idx) => {
      const kindClass =
        choice.kind === 'evolution'
          ? 'skew-card--evolution'
          : choice.kind === 'weapon'
            ? 'skew-card--weapon'
            : choice.kind === 'passive'
              ? 'skew-card--passive'
              : 'skew-card--heal';

      const footerLabel =
        choice.kind === 'evolution'
          ? 'HABILIDAD'
          : choice.kind === 'weapon'
            ? 'ARMA'
            : choice.kind === 'passive'
              ? 'BUFF'
              : 'OFRENDA';

      const highlightedDesc = choice.description.replace(
        /([+−-]?\d+%?)/g,
        '<span class="stat-hl">$1</span>'
      );

      const isHittingMax =
        choice.kind === 'evolution' ||
        (choice.nextLevel !== undefined && choice.maxLevel !== undefined && choice.nextLevel >= choice.maxLevel);

      let levelPillText = choice.badge;
      if (choice.kind === 'evolution') {
        levelPillText = '★ EVOLUCIÓN · NIVEL MÁXIMO ★';
      } else if (choice.kind === 'weapon' || choice.kind === 'passive') {
        const cur = choice.currentLevel ?? 0;
        const next = choice.nextLevel ?? 1;
        const max = choice.maxLevel ?? 5;
        if (cur === 0) {
          levelPillText = `NUEVA · SUBE A NV 1/${max}`;
        } else if (next >= max) {
          levelPillText = `NV ${cur} → NV ${next}/${max} · MÁXIMO ★`;
        } else {
          levelPillText = `NV ${cur} → SUBE A NV ${next}/${max}`;
        }
      }

      const synergyHtml = choice.synergyText
        ? `<div class="skew-card__synergy ${choice.synergyActive ? 'skew-card__synergy--active' : ''}">${choice.synergyActive ? '✓ ' : '◇ '}${choice.synergyText}</div>`
        : '';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skew-card ${kindClass}`;
      btn.innerHTML = `
        <span class="skew-card__star" aria-hidden="true">✦</span>
        <div class="skew-card__art-box">
          <span class="skew-card__level-badge ${isHittingMax ? 'skew-card__level-badge--max' : ''}">${levelPillText}</span>
          <span class="skew-card__sigil-wrap">${renderIcon(choice.icon, 54)}</span>
        </div>
        <div class="skew-card__ribbon">
          <h3 class="skew-card__title">${choice.title}</h3>
        </div>
        <div class="skew-card__body">
          <p class="skew-card__desc">${highlightedDesc}</p>
          ${synergyHtml}
          <span class="skew-card__footer">❖ ${footerLabel} · Tecla [${idx + 1}]</span>
        </div>
      `;
      btn.addEventListener('click', () => this.pick(idx, btn));
      this.gridEl.appendChild(btn);
    });

    // Al subir de nivel: mostrar mini "✦ SUBE DE NIVEL ✦" sobre el personaje y revelar sutilmente la pantalla
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.screenEl.dataset.open = 'false';

    if (reason === 'level' && !prefersReduced) {
      this.calloutEl.dataset.active = 'false';
      void this.calloutEl.offsetWidth;
      this.calloutEl.dataset.active = 'true';
      this.openDelayTimer = window.setTimeout(() => {
        this.openDelayTimer = null;
        this.calloutEl.dataset.active = 'false';
        if (!this.isOpen) return;
        this.screenEl.dataset.open = 'true';
      }, 540);
    } else {
      this.openRafId = requestAnimationFrame(() => {
        this.openRafId = null;
        if (!this.isOpen) return;
        this.screenEl.dataset.open = 'true';
      });
    }
  }

  public pick(index: number, cardEl?: HTMLButtonElement): void {
    const choice = this.choices[index];
    if (!choice || !this.isOpen) return;

    this.cancelPendingTimers();
    this.isOpen = false;
    this.choices = [];

    const targetCard =
      cardEl ?? (this.gridEl.children[index] as HTMLButtonElement | undefined);
    if (targetCard) targetCard.classList.add('skew-card--picked');
    this.screenEl.dataset.open = 'false';

    try {
      this.onPickConfirm();
    } catch {
      // Nunca dejar el selector trabado si falla el sonido o feedback de confirmación
    }

    this.pickTimer = window.setTimeout(() => {
      this.pickTimer = null;
      this.onPickApply(choice);
    }, 180);
  }

  public hide(): void {
    if (!this.isOpen) return;
    this.cancelPendingTimers();
    this.isOpen = false;
    this.choices = [];
    this.screenEl.dataset.open = 'false';
    this.onHide();
  }

  public closeImmediate(): void {
    this.cancelPendingTimers();
    this.isOpen = false;
    this.choices = [];
    this.screenEl.dataset.open = 'false';
  }

  private cancelPendingTimers(): void {
    if (this.openRafId !== null) {
      cancelAnimationFrame(this.openRafId);
      this.openRafId = null;
    }
    if (this.openDelayTimer !== null) {
      window.clearTimeout(this.openDelayTimer);
      this.openDelayTimer = null;
    }
    if (this.pickTimer !== null) {
      window.clearTimeout(this.pickTimer);
      this.pickTimer = null;
    }
    this.calloutEl.dataset.active = 'false';
  }
}
