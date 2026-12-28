import { CHARACTER_MAP, PASSIVES, ULTIMATE_NAMES, WEAPONS } from '../../game/catalog';
import type { CharacterId, HudSnapshot } from '../../game/types';
import { formatTime, ROMAN } from '../format';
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
  private readonly tabOptions: HTMLButtonElement;
  private readonly tabArsenal: HTMLButtonElement;
  private readonly viewOptions: HTMLElement;
  private readonly viewArsenal: HTMLElement;
  private readonly arsenalCountEl: HTMLElement;
  private readonly arsenalListEl: HTMLElement;
  private openRafId: number | null = null;
  private isOpen = false;

  constructor(root: HTMLElement, callbacks: PauseViewCallbacks) {
    this.screenEl = root.querySelector<HTMLElement>('#screen-pause')!;
    this.summaryEl = root.querySelector<HTMLElement>('#pause-summary')!;
    this.btnResume = root.querySelector<HTMLButtonElement>('#btn-pause-resume')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-pause-mute')!;
    this.tabOptions = root.querySelector<HTMLButtonElement>('#pause-tab-options')!;
    this.tabArsenal = root.querySelector<HTMLButtonElement>('#pause-tab-arsenal')!;
    this.viewOptions = root.querySelector<HTMLElement>('#pause-view-options')!;
    this.viewArsenal = root.querySelector<HTMLElement>('#pause-view-arsenal')!;
    this.arsenalCountEl = root.querySelector<HTMLElement>('#pause-arsenal-count')!;
    this.arsenalListEl = root.querySelector<HTMLElement>('#pause-arsenal-list')!;

    this.btnResume.addEventListener('click', () => callbacks.onResume());
    root.querySelector('#btn-pause-studio')!.addEventListener('click', () => callbacks.onOpenStudio());
    this.btnMute.addEventListener('click', () => callbacks.onToggleMute());
    root.querySelector('#btn-pause-quit')!.addEventListener('click', () => callbacks.onQuit());

    this.tabOptions.addEventListener('click', () => this.setActiveTab('options'));
    this.tabArsenal.addEventListener('click', () => this.setActiveTab('arsenal'));
  }

  private setActiveTab(tab: 'options' | 'arsenal'): void {
    const isOpt = tab === 'options';
    this.tabOptions.setAttribute('aria-selected', String(isOpt));
    this.tabArsenal.setAttribute('aria-selected', String(!isOpt));
    this.viewOptions.hidden = !isOpt;
    this.viewArsenal.hidden = isOpt;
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
    this.setActiveTab('options');
    const heroName = CHARACTER_MAP[charId].name;
    this.summaryEl.innerHTML = `
      <span>Héroe <strong>${heroName}</strong></span>
      <span>Tiempo <strong>${formatTime(snap?.elapsed ?? 0)}</strong></span>
      <span>NV <strong>${snap?.level ?? 1}</strong></span>
      <span>Bajas <strong>${snap?.kills ?? 0}</strong></span>
    `;
    this.renderArsenal(charId, snap);
    this.openRafId = requestAnimationFrame(() => {
      this.openRafId = null;
      if (!this.isOpen) return;
      this.screenEl.dataset.open = 'true';
      this.btnResume.focus();
    });
  }

  private renderArsenal(charId: CharacterId, snap: HudSnapshot | null): void {
    const weapons = snap?.weapons ?? [];
    const passives = snap?.passives ?? [];
    const total = weapons.length + passives.length;
    this.arsenalCountEl.textContent = `(${total})`;

    const items: string[] = [];
    const ult = ULTIMATE_NAMES[charId];
    if (ult) {
      items.push(`
        <article class="pause-arsenal-item pause-arsenal-item--ult">
          <div class="pause-arsenal-item__icon">${renderIcon('eclipse', 18)}</div>
          <div class="pause-arsenal-item__body">
            <div class="pause-arsenal-item__head">
              <strong class="pause-arsenal-item__name">${ult.name}</strong>
              <span class="pause-arsenal-item__meta">PERIHELIO · ${snap?.ultCharge ?? 0}%</span>
            </div>
            <p class="pause-arsenal-item__desc">${ult.subtitle}</p>
          </div>
        </article>
      `);
    }

    for (const w of weapons) {
      const def = WEAPONS[w.id];
      const isMaxed = w.evolved || w.level >= w.maxLevel;
      const badge = w.evolved
        ? 'EVOLUCIONADA'
        : isMaxed
          ? `ARMA · NV ${w.level}/${w.maxLevel} (MÁX)`
          : `ARMA · NV ${ROMAN[w.level] ?? w.level}/${w.maxLevel}`;
      const desc = w.evolved ? (def?.evolvedDescription ?? def?.description ?? '') : (def?.description ?? '');
      items.push(`
        <article class="pause-arsenal-item ${w.evolved ? 'pause-arsenal-item--evolved' : ''}">
          <div class="pause-arsenal-item__icon">${renderIcon(w.icon, 18)}</div>
          <div class="pause-arsenal-item__body">
            <div class="pause-arsenal-item__head">
              <strong class="pause-arsenal-item__name">${w.name}</strong>
              <span class="pause-arsenal-item__meta ${isMaxed ? 'pause-arsenal-item__meta--max' : ''}">${badge}</span>
            </div>
            <p class="pause-arsenal-item__desc">${desc}</p>
          </div>
        </article>
      `);
    }

    for (const p of passives) {
      const def = PASSIVES[p.id];
      const isMaxed = p.level >= p.maxLevel;
      const badge = isMaxed
        ? `RELIQUIA · NV ${p.level}/${p.maxLevel} (MÁX)`
        : `RELIQUIA · NV ${ROMAN[p.level] ?? p.level}/${p.maxLevel}`;
      items.push(`
        <article class="pause-arsenal-item">
          <div class="pause-arsenal-item__icon">${renderIcon(p.icon, 18)}</div>
          <div class="pause-arsenal-item__body">
            <div class="pause-arsenal-item__head">
              <strong class="pause-arsenal-item__name">${p.name}</strong>
              <span class="pause-arsenal-item__meta ${isMaxed ? 'pause-arsenal-item__meta--max' : ''}">${badge}</span>
            </div>
            <p class="pause-arsenal-item__desc">${def?.description ?? ''}</p>
          </div>
        </article>
      `);
    }

    this.arsenalListEl.innerHTML = items.join('');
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
