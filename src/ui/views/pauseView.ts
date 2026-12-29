import { CHARACTER_MAP } from '../../game/catalog';
import { getPassiveText, getUltimateText, getWeaponText, t } from '../../game/i18n';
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
    this.btnMute.innerHTML = `${renderIcon(muted ? 'sound_off' : 'sound_on', 14)} <span>${t(muted ? 'sound_off' : 'sound_on')}</span>`;
  }

  public refreshContent(charId: CharacterId, snap: HudSnapshot | null): void {
    if (!this.isOpen) return;
    const heroName = CHARACTER_MAP[charId].name;
    this.summaryEl.innerHTML = `
      <span>${t('pause_summary_hero')} <strong>${heroName}</strong></span>
      <span>${t('stat_time')} <strong>${formatTime(snap?.elapsed ?? 0)}</strong></span>
      <span>${t('pause_summary_lvl')} <strong>${snap?.level ?? 1}</strong></span>
      <span>${t('stat_kills')} <strong>${snap?.kills ?? 0}</strong></span>
    `;
    this.renderArsenal(charId, snap);
  }

  public open(charId: CharacterId, snap: HudSnapshot | null): void {
    if (this.openRafId !== null) {
      cancelAnimationFrame(this.openRafId);
      this.openRafId = null;
    }
    this.isOpen = true;
    this.setActiveTab('options');
    this.refreshContent(charId, snap);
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
    const ult = getUltimateText(charId);
    if (ult) {
      items.push(`
        <article class="pause-arsenal-item pause-arsenal-item--ult">
          <div class="pause-arsenal-item__icon">${renderIcon('eclipse', 18)}</div>
          <div class="pause-arsenal-item__body">
            <div class="pause-arsenal-item__head">
              <strong class="pause-arsenal-item__name">${ult.name}</strong>
              <span class="pause-arsenal-item__meta">${t('pause_arsenal_ult', { pct: snap?.ultCharge ?? 0 })}</span>
            </div>
            <p class="pause-arsenal-item__desc">${ult.subtitle}</p>
          </div>
        </article>
      `);
    }

    for (const w of weapons) {
      const def = getWeaponText(w.id);
      const isMaxed = w.evolved || w.level >= w.maxLevel;
      const badge = w.evolved
        ? t('pause_arsenal_evolved')
        : isMaxed
          ? t('pause_arsenal_weapon_max', { lvl: w.level, max: w.maxLevel })
          : t('pause_arsenal_weapon', { lvl: ROMAN[w.level] ?? w.level, max: w.maxLevel });
      const desc = w.evolved ? (def.evolvedDescription ?? def.description) : def.description;
      const name = w.evolved ? (def.evolvedName ?? def.name) : def.name;
      items.push(`
        <article class="pause-arsenal-item ${w.evolved ? 'pause-arsenal-item--evolved' : ''}">
          <div class="pause-arsenal-item__icon">${renderIcon(w.icon, 18)}</div>
          <div class="pause-arsenal-item__body">
            <div class="pause-arsenal-item__head">
              <strong class="pause-arsenal-item__name">${name}</strong>
              <span class="pause-arsenal-item__meta ${isMaxed ? 'pause-arsenal-item__meta--max' : ''}">${badge}</span>
            </div>
            <p class="pause-arsenal-item__desc">${desc}</p>
          </div>
        </article>
      `);
    }

    for (const p of passives) {
      const def = getPassiveText(p.id);
      const isMaxed = p.level >= p.maxLevel;
      const badge = isMaxed
        ? t('pause_arsenal_passive_max', { lvl: p.level, max: p.maxLevel })
        : t('pause_arsenal_passive', { lvl: ROMAN[p.level] ?? p.level, max: p.maxLevel });
      items.push(`
        <article class="pause-arsenal-item">
          <div class="pause-arsenal-item__icon">${renderIcon(p.icon, 18)}</div>
          <div class="pause-arsenal-item__body">
            <div class="pause-arsenal-item__head">
              <strong class="pause-arsenal-item__name">${def.name}</strong>
              <span class="pause-arsenal-item__meta ${isMaxed ? 'pause-arsenal-item__meta--max' : ''}">${badge}</span>
            </div>
            <p class="pause-arsenal-item__desc">${def.description}</p>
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
