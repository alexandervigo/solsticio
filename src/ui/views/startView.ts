import { CHARACTER_MAP, CHARACTERS, META_UPGRADES, WEAPONS, getMetaCost } from '../../game/catalog';
import { getGfxPinLabel, getHeroTitle, getMetaText, getWeaponText, t } from '../../game/i18n';
import type { HubTable3D, HubTableZone } from '../../game/hubTable3d';
import { isWebGLHardwareSupported } from '../../game/perf';
import type {
  CharacterId,
  GraphicsSettings,
  MetaUpgradeId,
  SaveData,
} from '../../game/types';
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
  jayce: 'rgba(65, 134, 214, 0.44)',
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
  private readonly carouselViewportEl: HTMLElement;
  private readonly carouselPrevBtn: HTMLButtonElement;
  private readonly carouselNextBtn: HTMLButtonElement;
  private readonly carouselDotsEl: HTMLElement;
  private readonly metaGridEl: HTMLElement;
  private readonly previewEl: HTMLElement;
  private readonly btnPlay: HTMLButtonElement;
  private readonly disclaimerEl: HTMLElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly callbacks: StartViewCallbacks;
  private readonly tableHost: HTMLElement | null;
  private readonly webglSupported: boolean;
  private hubTable3d: HubTable3D | null = null;
  private hubTableLoading = false;
  private hubVisible = false;
  private disposed = false;
  private pendingGraphicsSettings: GraphicsSettings | null = null;
  private pendingHeroAccent: CharacterId | null = null;
  private focusCarouselRafId: number | null = null;

  private activeTab: HubTab = 'table';
  private carouselIndex = 0;
  private lastSave: SaveData | null = null;
  private dragActive = false;
  private dragStartX = 0;
  private dragStartScroll = 0;
  private dragMoved = false;
  private suppressClickUntil = 0;
  private readonly selectedArtCache = new Map<CharacterId, string | null>();
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onDragMoveBound: (e: PointerEvent) => void;
  private readonly onDragEndBound: () => void;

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
    this.carouselViewportEl = root.querySelector<HTMLElement>('#carousel-viewport')!;
    this.carouselPrevBtn = root.querySelector<HTMLButtonElement>('#carousel-prev')!;
    this.carouselNextBtn = root.querySelector<HTMLButtonElement>('#carousel-next')!;
    this.carouselDotsEl = root.querySelector<HTMLElement>('#carousel-dots')!;
    this.metaGridEl = root.querySelector<HTMLElement>('#meta-grid')!;
    this.previewEl = root.querySelector<HTMLElement>('#sanctuary-active-preview')!;
    this.btnPlay = root.querySelector<HTMLButtonElement>('#btn-play')!;
    this.disclaimerEl = root.querySelector<HTMLElement>('#start-play-disclaimer')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-start-mute')!;

    // Entorno 3D interactivo de la Mesa de Planeación Medieval (carga diferida para mantener liviano el bundle inicial)
    this.tableHost = root.querySelector<HTMLElement>('#hub-table-3d-host');
    this.webglSupported = Boolean(this.tableHost) && isWebGLHardwareSupported();
    this.panelTable.dataset.projected = this.webglSupported ? 'true' : 'false';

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

    this.carouselPrevBtn.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.stepCarousel(-1);
    });
    this.carouselNextBtn.addEventListener('click', () => {
      this.callbacks.onTabClick();
      this.stepCarousel(1);
    });

    // Arrastre 1:1 con mouse/puntero sobre el carrete + rueda horizontal
    this.onDragMoveBound = (e: PointerEvent) => {
      if (!this.dragActive) return;
      const dx = e.clientX - this.dragStartX;
      if (!this.dragMoved && Math.abs(dx) > 6) {
        this.dragMoved = true;
        this.carouselViewportEl.classList.add('is-dragging');
      }
      if (this.dragMoved) {
        this.carouselViewportEl.scrollLeft = this.dragStartScroll - dx;
      }
    };

    this.onDragEndBound = () => {
      if (!this.dragActive) return;
      this.dragActive = false;
      this.carouselViewportEl.classList.remove('is-dragging');
      window.removeEventListener('pointermove', this.onDragMoveBound);
      window.removeEventListener('pointerup', this.onDragEndBound);
      window.removeEventListener('pointercancel', this.onDragEndBound);
      if (this.dragMoved) {
        this.suppressClickUntil = performance.now() + 180;
        this.syncCarouselIndexFromScroll();
      }
    };

    this.carouselViewportEl.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      this.dragActive = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartScroll = this.carouselViewportEl.scrollLeft;
      window.addEventListener('pointermove', this.onDragMoveBound);
      window.addEventListener('pointerup', this.onDragEndBound);
      window.addEventListener('pointercancel', this.onDragEndBound);
    });

    this.carouselViewportEl.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          this.carouselViewportEl.scrollLeft += e.deltaY;
          this.syncCarouselIndexFromScroll();
        }
      },
      { passive: false }
    );

    this.carouselViewportEl.addEventListener('scroll', () => {
      if (!this.dragActive) {
        this.syncCarouselIndexFromScroll();
      }
    });

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (this.screenEl.hidden || this.activeTab !== 'expedition') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.callbacks.onTabClick();
        this.stepCarousel(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.callbacks.onTabClick();
        this.stepCarousel(1);
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  private stepCarousel(delta: number): void {
    const nextIdx = (this.carouselIndex + delta + CHARACTERS.length) % CHARACTERS.length;
    this.focusCarouselIndex(nextIdx, true, true);
  }

  private syncCarouselIndexFromScroll(): void {
    const cards = this.charGridEl.querySelectorAll<HTMLButtonElement>('.archetype-col');
    if (cards.length === 0) return;
    const viewCenter = this.carouselViewportEl.scrollLeft + this.carouselViewportEl.clientWidth * 0.5;
    let closestIdx = this.carouselIndex;
    let bestDist = Infinity;
    cards.forEach((card, i) => {
      const cardCenter = card.offsetLeft + card.offsetWidth * 0.5;
      const dist = Math.abs(cardCenter - viewCenter);
      if (dist < bestDist) {
        bestDist = dist;
        closestIdx = i;
      }
    });
    if (closestIdx !== this.carouselIndex) {
      this.carouselIndex = closestIdx;
      this.carouselDotsEl.querySelectorAll<HTMLButtonElement>('.pantheon-dot').forEach((dot, i) => {
        dot.setAttribute('aria-selected', String(i === this.carouselIndex));
      });
    }
  }

  private focusCarouselIndex(idx: number, smooth: boolean, selectHero: boolean): void {
    this.carouselIndex = Math.max(0, Math.min(CHARACTERS.length - 1, idx));
    const cards = this.charGridEl.querySelectorAll<HTMLButtonElement>('.archetype-col');
    const targetCard = cards[this.carouselIndex];

    if (selectHero) {
      const hero = CHARACTERS[this.carouselIndex];
      this.callbacks.onSelectChar(hero.id);
      this.screenEl.dataset.char = hero.id;
      this.syncPlayButton(hero.id);
      cards.forEach((el, i) => {
        el.setAttribute('aria-pressed', String(i === this.carouselIndex));
        el.classList.remove('archetype-col--pulse');
      });
      if (targetCard) {
        void targetCard.offsetWidth;
        targetCard.classList.add('archetype-col--pulse');
      }
      if (this.lastSave) this.updateSanctuaryPreview(this.lastSave);
    }

    this.carouselDotsEl.querySelectorAll<HTMLButtonElement>('.pantheon-dot').forEach((dot, i) => {
      dot.setAttribute('aria-selected', String(i === this.carouselIndex));
    });

    if (targetCard) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const targetLeft =
        targetCard.offsetLeft - (this.carouselViewportEl.clientWidth - targetCard.offsetWidth) / 2;
      this.carouselViewportEl.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: smooth && !reduced ? 'smooth' : 'auto',
      });
    }
  }

  private ensureHubTable3D(): void {
    if (this.disposed || this.hubTable3d || this.hubTableLoading || !this.webglSupported || !this.tableHost) {
      return;
    }
    this.hubTableLoading = true;
    void import('../../game/hubTable3d')
      .then(({ HubTable3D }) => {
        if (this.disposed || !this.tableHost) return;
        try {
          const table = new HubTable3D(this.tableHost, {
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
          this.hubTable3d = table;
          this.panelTable.dataset.projected = 'true';
          if (this.pendingGraphicsSettings) {
            table.setGraphicsSettings(this.pendingGraphicsSettings);
          }
          table.setHeroAccent(this.pendingHeroAccent);
          table.setZone(this.activeTab);
          table.setActive(this.hubVisible);
        } catch {
          this.hubTable3d = null;
          this.panelTable.dataset.projected = 'false';
        }
      })
      .catch(() => {
        this.panelTable.dataset.projected = 'false';
      })
      .finally(() => {
        this.hubTableLoading = false;
      });
  }

  private applyPinProjection(
    el: HTMLButtonElement,
    pos: { x: number; y: number; visible: boolean }
  ): void {
    if (!pos.visible) {
      if (el.dataset.pinState !== 'hidden') {
        el.dataset.pinState = 'hidden';
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      }
      return;
    }
    const rx = Math.round(pos.x * 2) * 0.5;
    const ry = Math.round(pos.y * 2) * 0.5;
    const stateKey = `${rx},${ry}`;
    if (el.dataset.pinState === stateKey) return;
    el.dataset.pinState = stateKey;
    el.style.opacity = '';
    el.style.pointerEvents = '';
    el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
  }

  public setVisible(visible: boolean, animateEnter = false): void {
    this.hubVisible = visible;
    this.screenEl.classList.remove('start-stage--entering');
    this.screenEl.hidden = !visible;
    if (visible) {
      this.ensureHubTable3D();
    }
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
    this.pendingHeroAccent = selected;
    this.hubTable3d?.setHeroAccent(selected);
    this.btnPlay.disabled = !hasHero;
    this.btnPlay.textContent = t('btn_play');

    if (hasHero) {
      const hero = CHARACTER_MAP[selected];
      this.disclaimerEl.dataset.state = 'ready';
      this.disclaimerEl.innerHTML = t('disclaimer_ready', {
        name: hero.name,
        title: getHeroTitle(selected),
      });
      this.pinHeroSub.textContent = t('pin_expedition_sub_selected', { name: hero.name });
    } else {
      this.disclaimerEl.dataset.state = 'warning';
      this.disclaimerEl.textContent = t('disclaimer_warning');
      this.pinHeroSub.textContent = t('pin_expedition_sub_empty');
    }
  }

  public syncTableSummaries(save: SaveData): void {
    const totalRanks = META_UPGRADES.reduce((acc, m) => acc + save.metaLevels[m.id], 0);
    const maxRanks = META_UPGRADES.reduce((acc, m) => acc + m.maxLevel, 0);
    this.pinSanctuarySub.textContent = t('pin_sanctuary_sub', { ranks: totalRanks, max: maxRanks });
    const presetKey = save.graphicsSettings?.preset ?? save.graphicsQuality;
    this.pinSettingsSub.textContent = save.muted ? t('pin_settings_muted') : getGfxPinLabel(presetKey);
  }

  public syncGraphicsSettings(settings: GraphicsSettings): void {
    this.pendingGraphicsSettings = { ...settings };
    this.hubTable3d?.setGraphicsSettings(settings);
  }

  public isHub3DSupported(): boolean {
    return this.webglSupported;
  }

  public syncMuteButton(muted: boolean): void {
    this.btnMute.innerHTML = `${renderIcon(muted ? 'sound_off' : 'sound_on', 14)} <span>${t(muted ? 'settings_audio_muted' : 'settings_audio_active')}</span>`;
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

    if (tab === 'expedition') {
      if (this.focusCarouselRafId !== null) cancelAnimationFrame(this.focusCarouselRafId);
      this.focusCarouselRafId = requestAnimationFrame(() => {
        this.focusCarouselRafId = null;
        this.focusCarouselIndex(this.carouselIndex, false, false);
      });
    }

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
    this.lastSave = save;
    this.syncMuteButton(save.muted);
    this.setTab(this.activeTab);
    this.syncTableSummaries(save);

    this.recordsEl.innerHTML = `
      <div class="record-kpi">
        <span class="record-kpi__label">${t('stat_time')}</span>
        <strong class="record-kpi__value">${formatTime(save.bestTime)}</strong>
      </div>
      <div class="record-kpi">
        <span class="record-kpi__label">${t('stat_kills')}</span>
        <strong class="record-kpi__value">${save.bestKills}</strong>
      </div>
      <div class="record-kpi">
        <span class="record-kpi__label">${t('stat_victories')}</span>
        <strong class="record-kpi__value">${save.victories}</strong>
      </div>
      <div class="record-kpi">
        <span class="record-kpi__label">${t('stat_gold')}</span>
        <strong class="record-kpi__value record-kpi__value--accent">${save.gold}</strong>
      </div>
    `;
    this.goldPillEl.innerHTML = `${renderIcon('coin', 15)} <span>${t('sanctuary_gold_pill', { gold: save.gold })}</span>`;
    this.hubGoldPillEl.innerHTML = `${renderIcon('coin', 14)} <span>${save.gold}</span>`;

    const selectedChar = this.callbacks.getSelectedChar();
    this.screenEl.dataset.char = selectedChar ?? 'none';
    this.syncPlayButton(selectedChar);

    if (selectedChar) {
      const foundIdx = CHARACTERS.findIndex((c) => c.id === selectedChar);
      if (foundIdx >= 0) this.carouselIndex = foundIdx;
    }

    this.charGridEl.innerHTML = '';
    this.carouselDotsEl.innerHTML = '';
    CHARACTERS.forEach((c, idx) => {
      const startW = WEAPONS[c.startWeapon];
      const startWText = getWeaponText(c.startWeapon);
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
        <span class="archetype-col__badge" aria-hidden="true">${t('archetype_chosen')}</span>
        <span class="archetype-col__halo" aria-hidden="true"></span>
        <img class="archetype-col__art" src="/portraits/${c.id}.webp" alt="${c.name}" width="640" height="820" decoding="async" draggable="false" />
        <div class="archetype-col__scrim">
          <h2 class="archetype-col__name">${c.name}</h2>
          <p class="archetype-col__title">${getHeroTitle(c.id)}</p>
          <span class="archetype-col__weapon">
            ${renderIcon(startW.icon, 14)}
            <span>${startWText.name}</span>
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
        selImg.draggable = false;
        baseImg.after(selImg);
      });
      btn.addEventListener('click', () => {
        if (performance.now() < this.suppressClickUntil) return;
        this.focusCarouselIndex(idx, true, true);
      });
      this.charGridEl.appendChild(btn);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'pantheon-dot';
      dot.role = 'tab';
      dot.style.setProperty('--dot-accent', c.accentColor);
      dot.setAttribute('aria-selected', String(idx === this.carouselIndex));
      dot.setAttribute('aria-label', `${ROMAN[idx + 1]} · ${c.name}`);
      dot.innerHTML = `<span class="pantheon-dot__pip" aria-hidden="true"></span>`;
      dot.addEventListener('click', () => {
        this.callbacks.onTabClick();
        this.focusCarouselIndex(idx, true, true);
      });
      this.carouselDotsEl.appendChild(dot);
    });

    this.updateSanctuaryPreview(save);

    this.metaGridEl.innerHTML = '';
    for (const m of META_UPGRADES) {
      const mText = getMetaText(m.id);
      const lvl = save.metaLevels[m.id];
      const maxed = lvl >= m.maxLevel;
      const cost = getMetaCost(m, lvl);
      const canBuy = !maxed && save.gold >= cost;
      const pips = Array.from(
        { length: m.maxLevel },
        (_, i) => `<span class="ledger-pip${i < lvl ? ' ledger-pip--on' : ''}" aria-hidden="true"></span>`
      ).join('');

      const row = document.createElement('div');
      row.className = `ledger-row${maxed ? ' ledger-row--maxed' : ''}`;
      row.innerHTML = `
        <span class="ledger-row__icon" aria-hidden="true">${renderIcon(m.icon, 18)}</span>
        <div class="ledger-row__body">
          <div class="ledger-row__head">
            <span class="ledger-row__title">${mText.name}</span>
            <span class="ledger-row__lvl tabular">${lvl}/${m.maxLevel}</span>
            <span class="ledger-pips" aria-hidden="true">${pips}</span>
          </div>
          <div class="ledger-row__desc">${mText.description}</div>
        </div>
        <button type="button" class="ledger-row__btn tabular" data-meta="${m.id}" ${!canBuy ? 'disabled' : ''}>
          ${maxed ? t('meta_max') : `${renderIcon('coin', 13)} <span>${cost}</span>`}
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
      this.previewEl.textContent = t('sanctuary_preview_empty');
      return;
    }
    const c = CHARACTER_MAP[selected];
    const hp = c.stats.maxHp + save.metaLevels.vitality * 15;
    const dmgPct = Math.round((c.stats.damageMult - 1 + save.metaLevels.might * 0.08) * 100);
    const spd = Math.round(c.stats.speed * (1 + save.metaLevels.swiftness * 0.06));
    const goldPct = save.metaLevels.greed * 20;
    this.previewEl.textContent = t('sanctuary_preview_hero', {
      name: c.name,
      hp,
      dmg: `${dmgPct >= 0 ? '+' : ''}${dmgPct}%`,
      spd,
      gold: goldPct,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.focusCarouselRafId !== null) {
      cancelAnimationFrame(this.focusCarouselRafId);
      this.focusCarouselRafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('pointermove', this.onDragMoveBound);
    window.removeEventListener('pointerup', this.onDragEndBound);
    window.removeEventListener('pointercancel', this.onDragEndBound);
    this.hubTable3d?.dispose();
    this.hubTable3d = null;
  }
}
