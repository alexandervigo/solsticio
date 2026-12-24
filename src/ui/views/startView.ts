import { CHARACTER_MAP, CHARACTERS, META_UPGRADES, WEAPONS, getMetaCost } from '../../game/catalog';
import type { CharacterId, MetaUpgradeId, SaveData } from '../../game/types';
import { formatTime, ROMAN } from '../format';
import { renderIcon } from '../icons';

export interface StartViewCallbacks {
  getSelectedChar: () => CharacterId;
  onSelectChar: (id: CharacterId) => void;
  onBuyMeta: (id: MetaUpgradeId, cost: number) => void;
  onPlay: () => void;
  onStartStudio: () => void;
  onToggleMute: () => void;
  onTabClick: () => void;
}

const SLASH_COLORS: Record<CharacterId, string> = {
  vaelen: 'rgba(181, 143, 62, 0.38)',
  lyra: 'rgba(42, 118, 108, 0.42)',
  kael: 'rgba(142, 27, 32, 0.48)',
};

export class StartView {
  private readonly screenEl: HTMLElement;
  private readonly ribbonTabs: HTMLElement;
  private readonly tabExpedition: HTMLButtonElement;
  private readonly tabSanctuary: HTMLButtonElement;
  private readonly panelExpedition: HTMLElement;
  private readonly panelSanctuary: HTMLElement;
  private readonly recordsEl: HTMLElement;
  private readonly goldPillEl: HTMLElement;
  private readonly charGridEl: HTMLElement;
  private readonly metaGridEl: HTMLElement;
  private readonly previewEl: HTMLElement;
  private readonly btnPlay: HTMLButtonElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly callbacks: StartViewCallbacks;

  private activeTab: 'expedition' | 'sanctuary' = 'expedition';

  constructor(root: HTMLElement, callbacks: StartViewCallbacks) {
    this.callbacks = callbacks;
    this.screenEl = root.querySelector<HTMLElement>('#screen-start')!;
    this.ribbonTabs = root.querySelector<HTMLElement>('#ribbon-tabs')!;
    this.tabExpedition = root.querySelector<HTMLButtonElement>('#tab-expedition')!;
    this.tabSanctuary = root.querySelector<HTMLButtonElement>('#tab-sanctuary')!;
    this.panelExpedition = root.querySelector<HTMLElement>('#panel-expedition')!;
    this.panelSanctuary = root.querySelector<HTMLElement>('#panel-sanctuary')!;
    this.recordsEl = root.querySelector<HTMLElement>('#start-records')!;
    this.goldPillEl = root.querySelector<HTMLElement>('#start-gold-pill')!;
    this.charGridEl = root.querySelector<HTMLElement>('#char-grid')!;
    this.metaGridEl = root.querySelector<HTMLElement>('#meta-grid')!;
    this.previewEl = root.querySelector<HTMLElement>('#sanctuary-active-preview')!;
    this.btnPlay = root.querySelector<HTMLButtonElement>('#btn-play')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-start-mute')!;

    this.tabExpedition.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('expedition', true);
    });
    this.tabSanctuary.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('sanctuary', true);
    });
    this.btnPlay.addEventListener('click', () => this.callbacks.onPlay());
    root.querySelector('#btn-start-studio')!.addEventListener('click', () => this.callbacks.onStartStudio());
    this.btnMute.addEventListener('click', () => this.callbacks.onToggleMute());
  }

  public setVisible(visible: boolean, animateEnter = false): void {
    this.screenEl.classList.remove('start-stage--entering');
    this.screenEl.hidden = !visible;
    if (visible) {
      if (animateEnter) {
        void this.screenEl.offsetWidth;
        this.screenEl.classList.add('start-stage--entering');
      }
      this.btnPlay.focus({ preventScroll: true });
    }
  }

  public syncMuteButton(muted: boolean): void {
    this.btnMute.innerHTML = `${renderIcon(muted ? 'sound_off' : 'sound_on', 14)} <span>${muted ? 'Silencio' : 'Sonido'}</span>`;
  }

  public setTab(tab: 'expedition' | 'sanctuary', animate = false): void {
    const changed = this.activeTab !== tab;
    this.activeTab = tab;
    const isExp = tab === 'expedition';
    this.ribbonTabs.dataset.active = tab;
    this.tabExpedition.setAttribute('aria-selected', String(isExp));
    this.tabSanctuary.setAttribute('aria-selected', String(!isExp));
    this.panelExpedition.hidden = !isExp;
    this.panelSanctuary.hidden = isExp;
    if (animate && changed) {
      const activePanel = isExp ? this.panelExpedition : this.panelSanctuary;
      activePanel.classList.remove('tab-enter-left', 'tab-enter-right');
      void activePanel.offsetWidth;
      activePanel.classList.add(isExp ? 'tab-enter-left' : 'tab-enter-right');
    }
  }

  public render(save: SaveData): void {
    this.syncMuteButton(save.muted);
    this.setTab(this.activeTab);

    this.recordsEl.innerHTML = `
      <span>Mejor tiempo <strong>${formatTime(save.bestTime)}</strong></span>
      <span>Bajas <strong>${save.bestKills}</strong></span>
      <span>Victorias <strong>${save.victories}</strong></span>
      <span>Oro <strong style="color:var(--color-accent-hover);">${save.gold}</strong></span>
    `;
    this.goldPillEl.innerHTML = `${renderIcon('coin', 15)} <span>${save.gold} Oro</span>`;

    const selectedChar = this.callbacks.getSelectedChar();
    this.charGridEl.innerHTML = '';
    CHARACTERS.forEach((c, idx) => {
      const startW = WEAPONS[c.startWeapon];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'archetype-col';
      btn.dataset.char = c.id;
      btn.style.setProperty('--col-accent', c.accentColor);
      btn.style.setProperty('--col-slash', SLASH_COLORS[c.id]);
      btn.setAttribute('aria-pressed', String(selectedChar === c.id));
      btn.innerHTML = `
        <span class="archetype-col__numeral">${ROMAN[idx + 1]}</span>
        <span class="archetype-col__halo" aria-hidden="true"></span>
        <img class="archetype-col__art" src="/portraits/${c.id}.webp" alt="${c.name}" width="640" height="820" decoding="async" />
        <div class="archetype-col__scrim">
          <h2 class="archetype-col__name">${c.name}</h2>
          <p class="archetype-col__title">${c.title}</p>
          <span class="archetype-col__weapon">
            ${renderIcon(startW.icon, 14)}
            <span>${startW.name}</span>
          </span>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.callbacks.onSelectChar(c.id);
        this.charGridEl.querySelectorAll<HTMLButtonElement>('.archetype-col').forEach((el, i) => {
          el.setAttribute('aria-pressed', String(CHARACTERS[i].id === c.id));
          el.classList.remove('archetype-col--pulse');
        });
        void btn.offsetWidth;
        btn.classList.add('archetype-col--pulse');
        this.updateSanctuaryPreview(save);
      });
      this.charGridEl.appendChild(btn);
    });

    this.updateSanctuaryPreview(save);

    this.metaGridEl.innerHTML = '';
    for (const m of META_UPGRADES) {
      const lvl = save.metaLevels[m.id];
      const maxed = lvl >= m.maxLevel;
      const cost = getMetaCost(m, lvl);
      const canBuy = !maxed && save.gold >= cost;

      const row = document.createElement('div');
      row.className = 'altar-row';
      row.innerHTML = `
        <div class="altar-row__info">
          <span class="altar-row__icon">${renderIcon(m.icon, 20)}</span>
          <div>
            <div class="altar-row__name">${m.name} <span class="tabular" style="color:var(--color-text-muted);">${lvl}/${m.maxLevel}</span></div>
            <div class="altar-row__desc">${m.description}</div>
          </div>
        </div>
        <button type="button" class="ds-btn" data-meta="${m.id}" ${!canBuy ? 'disabled' : ''}>
          ${maxed ? 'MÁX' : `${renderIcon('coin', 14)} ${cost}`}
        </button>
      `;
      const buyBtn = row.querySelector<HTMLButtonElement>('button')!;
      buyBtn.addEventListener('click', () => {
        if (!canBuy) return;
        this.callbacks.onBuyMeta(m.id, cost);
      });
      this.metaGridEl.appendChild(row);
    }
  }

  public updateSanctuaryPreview(save: SaveData): void {
    const c = CHARACTER_MAP[this.callbacks.getSelectedChar()];
    const hp = c.stats.maxHp + save.metaLevels.vitality * 15;
    const dmgPct = Math.round((c.stats.damageMult - 1 + save.metaLevels.might * 0.08) * 100);
    const spd = Math.round(c.stats.speed * (1 + save.metaLevels.swiftness * 0.06));
    const goldPct = save.metaLevels.greed * 20;
    this.previewEl.textContent = `Efecto actual en ${c.name} (seleccionado): Vitalidad ${hp} · Daño ${dmgPct >= 0 ? '+' : ''}${dmgPct}% · Vel. ${spd} · Oro +${goldPct}%`;
  }
}
