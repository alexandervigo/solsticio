import type { UpgradeChoice } from '../../game/types';
import { renderIcon } from '../icons';

export class LevelUpView {
  private readonly screenEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private choices: UpgradeChoice[] = [];
  private isOpen = false;
  private pickTimer: number | null = null;
  private readonly onPickConfirm: () => void;
  private readonly onPickApply: (choice: UpgradeChoice) => void;

  constructor(
    root: HTMLElement,
    onPickConfirm: () => void,
    onPickApply: (choice: UpgradeChoice) => void
  ) {
    this.onPickConfirm = onPickConfirm;
    this.onPickApply = onPickApply;
    this.screenEl = root.querySelector<HTMLElement>('#screen-levelup')!;
    this.titleEl = root.querySelector<HTMLElement>('#levelup-title')!;
    this.badgeEl = root.querySelector<HTMLElement>('#levelup-badge')!;
    this.gridEl = root.querySelector<HTMLElement>('#upgrade-grid')!;
  }

  public open(choices: UpgradeChoice[], reason: 'level' | 'chest'): void {
    this.choices = choices;
    this.isOpen = true;
    this.titleEl.textContent = reason === 'chest' ? 'Botín del Campeón' : 'Subida de Nivel';
    this.badgeEl.textContent =
      reason === 'chest' ? '✦ Cofre de Reliquia · +35 Vitalidad ✦' : '✦ Elige una mejora ✦';

    this.gridEl.innerHTML = '';
    choices.forEach((choice, idx) => {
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

    requestAnimationFrame(() => {
      this.screenEl.dataset.open = 'true';
      this.gridEl.querySelector<HTMLButtonElement>('button')?.focus();
    });
  }

  public pick(index: number, cardEl?: HTMLButtonElement): void {
    const choice = this.choices[index];
    if (!choice || !this.isOpen) return;
    this.isOpen = false;
    this.choices = [];
    this.onPickConfirm();
    if (cardEl) cardEl.classList.add('skew-card--picked');
    this.screenEl.dataset.open = 'false';
    if (this.pickTimer !== null) window.clearTimeout(this.pickTimer);
    this.pickTimer = window.setTimeout(() => {
      this.pickTimer = null;
      this.onPickApply(choice);
    }, 180);
  }

  public closeImmediate(): void {
    this.isOpen = false;
    this.choices = [];
    if (this.pickTimer !== null) {
      window.clearTimeout(this.pickTimer);
      this.pickTimer = null;
    }
    this.screenEl.dataset.open = 'false';
  }
}
