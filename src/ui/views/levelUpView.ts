import { isEn, t } from '../../game/i18n';
import type { CharacterId, UpgradeChoice } from '../../game/types';
import { renderIcon } from '../icons';

const PASSIVE_CREST_ICONS: Record<string, string> = {
  ember_heart: 'might',
  hourglass: 'hourglass',
  crimson_chalice: 'vitality',
  obsidian_lens: 'obsidian_lens',
  gravity_tome: 'gravity_tome',
  ash_boots: 'swiftness',
};

/** Medallón 1:1 perfectamente centrado detrás del ícono (nunca se deforma ni descentra) */
function renderCardMedallion(charId: CharacterId, isWeaponLike: boolean): string {
  if (!isWeaponLike) {
    return `
      <svg class="reliquary-card__medallion-bg" viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="62" fill="none" stroke="currentColor" stroke-opacity="0.26" stroke-width="1.1"/>
        <circle cx="80" cy="80" r="54" fill="none" stroke="currentColor" stroke-opacity="0.12" stroke-width="0.8" stroke-dasharray="3 4"/>
      </svg>`;
  }

  const motif =
    charId === 'lyra'
      ? `<circle cx="80" cy="80" r="68" fill="none" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.1" stroke-dasharray="4 4"/>
         <circle cx="80" cy="80" r="50" fill="none" stroke="currentColor" stroke-opacity="0.56" stroke-width="1.2"/>
         <path d="M80 6 V20 M80 140 V154 M6 80 H20 M140 80 H154" stroke="currentColor" stroke-opacity="0.6" stroke-width="1.1"/>`
      : charId === 'kael'
        ? `<polygon points="80,10 150,80 80,150 10,80" fill="none" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.15"/>
           <circle cx="80" cy="80" r="52" fill="none" stroke="currentColor" stroke-opacity="0.52" stroke-width="1.15"/>`
        : charId === 'tsuki'
          ? `<path d="M22 132 L138 28" stroke="currentColor" stroke-opacity="0.24" stroke-width="1.1"/>
             <path d="M104 28 A58 58 0 1 0 104 132 A44 58 0 1 1 104 28 Z" fill="currentColor" fill-opacity="0.11"/>
             <circle cx="80" cy="80" r="54" fill="none" stroke="currentColor" stroke-opacity="0.46" stroke-width="1.1"/>`
          : charId === 'jayce'
            ? `<polygon points="80,10 140,45 140,115 80,150 20,115 20,45" fill="none" stroke="currentColor" stroke-opacity="0.42" stroke-width="1.2"/>
               <circle cx="80" cy="80" r="50" fill="none" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.1"/>
               <path d="M6 66 L18 80 L8 94 M154 66 L142 80 L152 94" stroke="currentColor" stroke-opacity="0.65" stroke-width="1.3" fill="none"/>`
            : `<circle cx="80" cy="80" r="68" fill="none" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.15"/>
               <circle cx="80" cy="80" r="50" fill="none" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.2"/>
               <path d="M36 36 L46 46 M124 36 L114 46 M36 124 L46 114 M124 124 L114 114" stroke="currentColor" stroke-opacity="0.52" stroke-width="1"/>`;

  return `<svg class="reliquary-card__medallion-bg" viewBox="0 0 160 160" aria-hidden="true">${motif}</svg>`;
}

/**
 * Marco reliquia esculpido en SVG para cartas de Arma/Evolución (personalidad propia por héroe)
 * Inspirado en cartas tarot góticas: esquinas cóncavas, remate cenital, ondas metálicas laterales y escudo inferior.
 */
function renderReliquaryFrame(_charId: CharacterId, isWeaponLike: boolean, uid: string): string {
  if (!isWeaponLike) {
    // Marco sobrio para Buffs (más limpio para que las Armas destaquen como reliquias mayores)
    return `
      <svg class="reliquary-frame reliquary-frame--buff" viewBox="0 0 260 400" preserveAspectRatio="none" aria-hidden="true">
        <path d="M22 10 H116 L130 2 L144 10 H238 A14 14 0 0 0 250 22 V378 A14 14 0 0 0 238 390 H156 L130 398 L104 390 H22 A14 14 0 0 0 10 378 V22 A14 14 0 0 0 22 10 Z"
          fill="none" stroke="currentColor" stroke-opacity="0.52" stroke-width="1.35"/>
        <path d="M26 16 H234 V384 H26 Z" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-width="0.8"/>
        <polygon points="130,3 135,10 130,17 125,10" fill="currentColor" fill-opacity="0.72"/>
      </svg>`;
  }

  return `
    <svg class="reliquary-frame reliquary-frame--weapon" viewBox="0 0 260 400" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="rfGold-${uid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="currentColor" stop-opacity="0.95"/>
          <stop offset="50%" stop-color="#FFF4D8" stop-opacity="0.88"/>
          <stop offset="100%" stop-color="currentColor" stop-opacity="0.7"/>
        </linearGradient>
        <linearGradient id="rfDrape-${uid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="currentColor" stop-opacity="0.34"/>
          <stop offset="55%" stop-color="currentColor" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="currentColor" stop-opacity="0.28"/>
        </linearGradient>
      </defs>

      <!-- Ondas metálicas barrocas en flancos medios e inferiores -->
      <path d="M10 118 C24 154 44 176 74 196 L10 196 Z" fill="url(#rfDrape-${uid})"/>
      <path d="M250 118 C236 154 216 176 186 196 L250 196 Z" fill="url(#rfDrape-${uid})"/>
      <path d="M10 310 C42 332 70 356 96 388 L22 388 A12 12 0 0 1 10 376 Z" fill="url(#rfDrape-${uid})"/>
      <path d="M250 310 C218 332 190 356 164 388 L238 388 A12 12 0 0 0 250 376 Z" fill="url(#rfDrape-${uid})"/>

      <!-- Líneas curvas de filigrana -->
      <path d="M10 114 C28 156 50 182 82 198 M250 114 C232 156 210 182 178 198" fill="none" stroke="currentColor" stroke-opacity="0.65" stroke-width="1.35"/>
      <path d="M10 316 C44 342 74 366 106 388 M250 316 C216 342 186 366 154 388" fill="none" stroke="currentColor" stroke-opacity="0.62" stroke-width="1.3"/>

      <!-- Marco exterior esculpido con esquinas cóncavas y puntas góticas -->
      <path d="M24 10 H114 L130 2 L146 10 H236 A14 14 0 0 0 250 24 V376 A14 14 0 0 0 236 390 H156 L130 398 L104 390 H24 A14 14 0 0 0 10 376 V24 A14 14 0 0 0 24 10 Z"
        fill="none" stroke="url(#rfGold-${uid})" stroke-width="1.85"/>
      <path d="M28 16 H232 A10 10 0 0 0 244 28 V372 A10 10 0 0 0 232 384 H28 A10 10 0 0 0 16 372 V28 A10 10 0 0 0 28 16 Z"
        fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-width="0.9"/>

      <!-- Remate cenital en estrella de 4 puntas -->
      <polygon points="130,0 137,11 130,24 123,11" fill="url(#rfGold-${uid})"/>
    </svg>`;
}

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

  public open(choices: UpgradeChoice[], reason: 'level' | 'chest', charId: CharacterId = 'vaelen'): void {
    this.cancelPendingTimers();

    if (choices.length === 0) {
      this.isOpen = false;
      this.choices = [];
      this.screenEl.dataset.open = 'false';
      return;
    }

    this.choices = choices.slice();
    this.isOpen = true;
    this.screenEl.dataset.char = charId;
    this.titleEl.textContent = t(reason === 'chest' ? 'levelup_title_chest' : 'levelup_title');
    this.badgeEl.textContent = t(reason === 'chest' ? 'levelup_badge_chest' : 'levelup_badge');

    this.gridEl.innerHTML = '';
    this.choices.forEach((choice, idx) => {
      const isWeaponLike = choice.kind === 'weapon' || choice.kind === 'evolution';
      const kindClass =
        choice.kind === 'evolution'
          ? 'skew-card--evolution'
          : choice.kind === 'weapon'
            ? 'skew-card--weapon'
            : choice.kind === 'passive'
              ? 'skew-card--passive'
              : 'skew-card--heal';

      const highlightedDesc = choice.description.replace(
        /([+−-]?\d+%?)/g,
        '<span class="stat-hl">$1</span>'
      );

      const isHittingMax =
        choice.kind === 'evolution' ||
        (choice.nextLevel !== undefined && choice.maxLevel !== undefined && choice.nextLevel >= choice.maxLevel);

      let levelPlaqueText = choice.badge;
      if (choice.kind === 'evolution') {
        levelPlaqueText = t('card_evolution');
      } else if (choice.kind === 'weapon' || choice.kind === 'passive') {
        const typeTag = t(choice.kind === 'weapon' ? 'card_weapon_tag' : 'card_buff_tag');
        const cur = choice.currentLevel ?? 0;
        const next = choice.nextLevel ?? 1;
        const max = choice.maxLevel ?? 5;
        if (cur === 0) {
          levelPlaqueText = t('card_lvl_new', { tag: typeTag, max });
        } else if (next >= max) {
          levelPlaqueText = t('card_lvl_max', { tag: typeTag, cur, next, max });
        } else {
          levelPlaqueText = t('card_lvl_up', { tag: typeTag, cur, next, max });
        }
      }

      const crestIconName = isWeaponLike
        ? 'might'
        : choice.kind === 'passive'
          ? (PASSIVE_CREST_ICONS[choice.id] ?? choice.icon)
          : 'heal';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skew-card reliquary-card ${kindClass}`;
      btn.dataset.char = charId;
      btn.setAttribute(
        'aria-label',
        `${choice.title} — ${levelPlaqueText}. ${isEn() ? 'Key' : 'Tecla'} ${idx + 1}`
      );
      btn.innerHTML = `
        ${renderReliquaryFrame(charId, isWeaponLike, `${charId}-${idx}`)}
        <div class="reliquary-card__art">
          ${renderCardMedallion(charId, isWeaponLike)}
          <span class="reliquary-card__emblem">${renderIcon(choice.icon, isWeaponLike ? 64 : 52)}</span>
        </div>
        <div class="reliquary-card__plaque ${isHittingMax ? 'reliquary-card__plaque--max' : ''}">
          <span>${levelPlaqueText}</span>
        </div>
        <div class="reliquary-card__body">
          <h3 class="reliquary-card__title">${choice.title}</h3>
          <div class="reliquary-card__rule" aria-hidden="true"><span></span></div>
          <p class="reliquary-card__desc">${highlightedDesc}</p>
        </div>
        <div class="reliquary-card__crest" aria-hidden="true">
          <span class="reliquary-card__crest-seal">${renderIcon(crestIconName, 16)}</span>
          <span class="reliquary-card__key">${idx + 1}</span>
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
