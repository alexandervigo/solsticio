import { CHARACTER_MAP, CHARACTERS, META_UPGRADES, WEAPONS, getMetaCost } from '../../game/catalog';
import { HubTable3D, type HubTableZone } from '../../game/hubTable3d';
import type { CharacterId, GraphicsQuality, MetaUpgradeId, SaveData } from '../../game/types';
import { formatTime, ROMAN } from '../format';
import { renderIcon } from '../icons';

export type HubTab = HubTableZone;

export interface StartViewCallbacks {
  getSelectedChar: () => CharacterId | null;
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
  tsuki: 'rgba(130, 144, 174, 0.38)',
};

const GFX_LABELS: Record<GraphicsQuality, string> = {
  low: 'Gráficos Bajos',
  medium: 'Gráficos Medios',
  high: 'Gráficos Altos',
};

export class StartView {
  private readonly screenEl: HTMLElement;
  private readonly ribbonTabs: HTMLElement;
  private readonly tabTable: HTMLButtonElement;
  private readonly tabExpedition: HTMLButtonElement;
  private readonly tabSanctuary: HTMLButtonElement;
  private readonly tabSettings: HTMLButtonElement;
  private readonly panelTable: HTMLElement;
  private readonly panelExpedition: HTMLElement;
  private readonly panelSanctuary: HTMLElement;
  private readonly panelSettings: HTMLElement;
  private readonly pinExpedition: HTMLButtonElement;
  private readonly pinSanctuary: HTMLButtonElement;
  private readonly pinSettings: HTMLButtonElement;
  private readonly pinHeroSub: HTMLElement;
  private readonly pinSanctuarySub: HTMLElement;
  private readonly pinSettingsSub: HTMLElement;
  private readonly recordsEl: HTMLElement;
  private readonly goldPillEl: HTMLElement;
  private readonly hubGoldPillEl: HTMLElement;
  private readonly charGridEl: HTMLElement;
  private readonly metaGridEl: HTMLElement;
  private readonly previewEl: HTMLElement;
  private readonly btnPlay: HTMLButtonElement;
  private readonly disclaimerEl: HTMLElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly callbacks: StartViewCallbacks;
  private readonly hubTable3d: HubTable3D | null = null;

  private activeTab: HubTab = 'table';
  private readonly selectedArtCache = new Map<CharacterId, string | null>();

  constructor(root: HTMLElement, callbacks: StartViewCallbacks) {
    this.callbacks = callbacks;
    this.screenEl = root.querySelector<HTMLElement>('#screen-start')!;
    this.ribbonTabs = root.querySelector<HTMLElement>('#ribbon-tabs')!;
    this.tabTable = root.querySelector<HTMLButtonElement>('#tab-table')!;
    this.tabExpedition = root.querySelector<HTMLButtonElement>('#tab-expedition')!;
    this.tabSanctuary = root.querySelector<HTMLButtonElement>('#tab-sanctuary')!;
    this.tabSettings = root.querySelector<HTMLButtonElement>('#tab-settings')!;
    this.panelTable = root.querySelector<HTMLElement>('#panel-table')!;
    this.panelExpedition = root.querySelector<HTMLElement>('#panel-expedition')!;
    this.panelSanctuary = root.querySelector<HTMLElement>('#panel-sanctuary')!;
    this.panelSettings = root.querySelector<HTMLElement>('#panel-settings')!;
    this.pinExpedition = root.querySelector<HTMLButtonElement>('#table-pin-expedition')!;
    this.pinSanctuary = root.querySelector<HTMLButtonElement>('#table-pin-sanctuary')!;
    this.pinSettings = root.querySelector<HTMLButtonElement>('#table-pin-settings')!;
    this.pinHeroSub = root.querySelector<HTMLElement>('#table-pin-hero-sub')!;
    this.pinSanctuarySub = root.querySelector<HTMLElement>('#table-pin-sanctuary-sub')!;
    this.pinSettingsSub = root.querySelector<HTMLElement>('#table-pin-settings-sub')!;
    this.recordsEl = root.querySelector<HTMLElement>('#start-records')!;
    this.goldPillEl = root.querySelector<HTMLElement>('#start-gold-pill')!;
    this.hubGoldPillEl = root.querySelector<HTMLElement>('#hub-gold-pill')!;
    this.charGridEl = root.querySelector<HTMLElement>('#char-grid')!;
    this.metaGridEl = root.querySelector<HTMLElement>('#meta-grid')!;
    this.previewEl = root.querySelector<HTMLElement>('#sanctuary-active-preview')!;
    this.btnPlay = root.querySelector<HTMLButtonElement>('#btn-play')!;
    this.disclaimerEl = root.querySelector<HTMLElement>('#start-play-disclaimer')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-start-mute')!;

    // Entorno 3D interactivo de la Mesa de Planeación Medieval (con fallback Tier 0 sin WebGL)
    const tableHost = root.querySelector<HTMLElement>('#hub-table-3d-host');
    if (tableHost && HubTable3D.isSupported()) {
      try {
        this.hubTable3d = new HubTable3D(tableHost, {
          onSelectZone: (zone) => {
            this.callbacks.onTabClick();
            this.setTab(zone, true);
          },
          onProjectAnchors: (pos) => {
            this.applyPinProjection(this.pinExpedition, pos.expedition);
            this.applyPinProjection(this.pinSanctuary, pos.sanctuary);
            this.applyPinProjection(this.pinSettings, pos.settings);
          },
        });
        this.panelTable.dataset.projected = 'true';
      } catch {
        this.hubTable3d = null;
        this.panelTable.dataset.projected = 'false';
      }
    } else {
      this.panelTable.dataset.projected = 'false';
    }

    this.tabTable.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('table', true);
    });
    this.tabExpedition.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('expedition', true);
    });
    this.tabSanctuary.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('sanctuary', true);
    });
    this.tabSettings.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('settings', true);
    });

    this.pinExpedition.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('expedition', true);
    });
    this.pinSanctuary.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('sanctuary', true);
    });
    this.pinSettings.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.setTab('settings', true);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-hub-back]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onTabClick();
        this.setTab('table', true);
      });
    });

    this.btnPlay.addEventListener('click', () => {
      if (!this.callbacks.getSelectedChar()) return;
      this.callbacks.onPlay();
    });
    root.querySelector('#btn-start-studio')!.addEventListener('click', () => this.callbacks.onStartStudio());
    this.btnMute.addEventListener('click', () => this.callbacks.onToggleMute());
  }

  private applyPinProjection(
    el: HTMLButtonElement,
    pos: { x: number; y: number; visible: boolean }
  ): void {
    if (!pos.visible) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    el.style.opacity = '';
    el.style.pointerEvents = '';
    el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }

  public setVisible(visible: boolean, animateEnter = false): void {
    this.screenEl.classList.remove('start-stage--entering');
    this.screenEl.hidden = !visible;
    this.hubTable3d?.setActive(visible);
    if (visible) {
      this.hubTable3d?.setZone(this.activeTab);
      if (animateEnter) {
        void this.screenEl.offsetWidth;
        this.screenEl.classList.add('start-stage--entering');
      }
      if (this.callbacks.getSelectedChar()) {
        this.btnPlay.focus({ preventScroll: true });
      }
    }
  }

  private syncPlayButton(selected: CharacterId | null): void {
    const hasHero = selected !== null;
    this.screenEl.dataset.hasHero = hasHero ? 'true' : 'false';
    this.hubTable3d?.setHeroAccent(selected);
    this.btnPlay.disabled = !hasHero;
    this.btnPlay.textContent = '✦ Comenzar Expedición ✦';

    if (hasHero) {
      const hero = CHARACTER_MAP[selected];
      this.disclaimerEl.dataset.state = 'ready';
      this.disclaimerEl.innerHTML = `Arquetipo activo: <strong>${hero.name}</strong> · ${hero.title}`;
      this.pinHeroSub.textContent = `${hero.name} · Cambiar`;
    } else {
      this.disclaimerEl.dataset.state = 'warning';
      this.disclaimerEl.textContent = '⚠ Primero debés elegir un personaje';
      this.pinHeroSub.textContent = 'Elegir portador';
    }
  }

  public syncTableSummaries(save: SaveData): void {
    const totalRanks = META_UPGRADES.reduce((acc, m) => acc + save.metaLevels[m.id], 0);
    const maxRanks = META_UPGRADES.reduce((acc, m) => acc + m.maxLevel, 0);
    this.pinSanctuarySub.textContent = `${totalRanks}/${maxRanks} rangos`;
    this.pinSettingsSub.textContent = save.muted ? 'Audio silenciado' : GFX_LABELS[save.graphicsQuality];
  }

  public syncMuteButton(muted: boolean): void {
    this.btnMute.innerHTML = `${renderIcon(muted ? 'sound_off' : 'sound_on', 14)} <span>${muted ? 'Audio silenciado · Activar' : 'Audio activo · Silenciar'}</span>`;
  }

  public setTab(tab: HubTab, animate = false): void {
    const prevOrder: Record<HubTab, number> = { table: 0, expedition: 1, sanctuary: 2, settings: 3 };
    const changed = this.activeTab !== tab;
    const goingRight = prevOrder[tab] > prevOrder[this.activeTab];
    this.activeTab = tab;

    this.screenEl.dataset.view = tab;
    this.ribbonTabs.dataset.active = tab;
    this.tabTable.setAttribute('aria-selected', String(tab === 'table'));
    this.tabExpedition.setAttribute('aria-selected', String(tab === 'expedition'));
    this.tabSanctuary.setAttribute('aria-selected', String(tab === 'sanctuary'));
    this.tabSettings.setAttribute('aria-selected', String(tab === 'settings'));

    this.panelTable.hidden = tab !== 'table';
    this.panelExpedition.hidden = tab !== 'expedition';
    this.panelSanctuary.hidden = tab !== 'sanctuary';
    this.panelSettings.hidden = tab !== 'settings';

    this.hubTable3d?.setZone(tab);

    if (animate && changed && tab !== 'table') {
      const activePanel =
        tab === 'expedition'
          ? this.panelExpedition
          : tab === 'sanctuary'
            ? this.panelSanctuary
            : this.panelSettings;
      activePanel.classList.remove('tab-enter-left', 'tab-enter-right');
      void activePanel.offsetWidth;
      activePanel.classList.add(goingRight ? 'tab-enter-right' : 'tab-enter-left');
    }
  }

  private async resolveSelectedPortrait(id: CharacterId): Promise<string | null> {
    if (this.selectedArtCache.has(id)) {
      return this.selectedArtCache.get(id) ?? null;
    }
    for (const ext of ['webp', 'png', 'jpg']) {
      const url = `/portraits/${id}_selected.${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const ct = res.headers.get('content-type') ?? '';
        if (res.ok && !ct.includes('text/html') && ct.startsWith('image/')) {
          this.selectedArtCache.set(id, url);
          return url;
        }
      } catch {
        // ignore missing optional variant
      }
    }
    this.selectedArtCache.set(id, null);
    return null;
  }

  public render(save: SaveData): void {
    this.syncMuteButton(save.muted);
    this.setTab(this.activeTab);
    this.syncTableSummaries(save);

    this.recordsEl.innerHTML = `
      <div class="record-kpi">
        <span class="record-kpi__label">Tiempo</span>
        <strong class="record-kpi__value">${formatTime(save.bestTime)}</strong>
      </div>
      <div class="record-kpi">
        <span class="record-kpi__label">Bajas</span>
        <strong class="record-kpi__value">${save.bestKills}</strong>
      </div>
      <div class="record-kpi">
        <span class="record-kpi__label">Victorias</span>
        <strong class="record-kpi__value">${save.victories}</strong>
      </div>
      <div class="record-kpi">
        <span class="record-kpi__label">Oro</span>
        <strong class="record-kpi__value record-kpi__value--accent">${save.gold}</strong>
      </div>
    `;
    this.goldPillEl.innerHTML = `${renderIcon('coin', 15)} <span>${save.gold} Oro</span>`;
    this.hubGoldPillEl.innerHTML = `${renderIcon('coin', 14)} <span>${save.gold}</span>`;

    const selectedChar = this.callbacks.getSelectedChar();
    this.screenEl.dataset.char = selectedChar ?? 'none';
    this.syncPlayButton(selectedChar);

    this.charGridEl.innerHTML = '';
    CHARACTERS.forEach((c, idx) => {
      const startW = WEAPONS[c.startWeapon];
      const isSelected = selectedChar === c.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'archetype-col';
      btn.dataset.char = c.id;
      btn.style.setProperty('--col-accent', c.accentColor);
      btn.style.setProperty('--col-slash', SLASH_COLORS[c.id]);
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.innerHTML = `
        <span class="archetype-col__numeral">${ROMAN[idx + 1]}</span>
        <span class="archetype-col__badge" aria-hidden="true">Elegido</span>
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
      void this.resolveSelectedPortrait(c.id).then((selectedUrl) => {
        if (!selectedUrl || !btn.isConnected) return;
        const baseImg = btn.querySelector('.archetype-col__art');
        if (!baseImg || btn.querySelector('.archetype-col__art--selected')) return;
        const selImg = document.createElement('img');
        selImg.className = 'archetype-col__art archetype-col__art--selected';
        selImg.src = selectedUrl;
        selImg.alt = '';
        selImg.setAttribute('aria-hidden', 'true');
        selImg.width = 640;
        selImg.height = 820;
        selImg.decoding = 'async';
        baseImg.after(selImg);
      });
      btn.addEventListener('click', () => {
        this.callbacks.onSelectChar(c.id);
        this.screenEl.dataset.char = c.id;
        this.syncPlayButton(c.id);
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
    const selected = this.callbacks.getSelectedChar();
    if (!selected) {
      this.previewEl.textContent = 'Seleccioná un arquetipo en Arquetipos para ver sus estadísticas con estas bendiciones.';
      return;
    }
    const c = CHARACTER_MAP[selected];
    const hp = c.stats.maxHp + save.metaLevels.vitality * 15;
    const dmgPct = Math.round((c.stats.damageMult - 1 + save.metaLevels.might * 0.08) * 100);
    const spd = Math.round(c.stats.speed * (1 + save.metaLevels.swiftness * 0.06));
    const goldPct = save.metaLevels.greed * 20;
    this.previewEl.textContent = `Efecto actual en ${c.name} (seleccionado): Vitalidad ${hp} · Daño ${dmgPct >= 0 ? '+' : ''}${dmgPct}% · Vel. ${spd} · Oro +${goldPct}%`;
  }

  public dispose(): void {
    this.hubTable3d?.dispose();
  }
}
