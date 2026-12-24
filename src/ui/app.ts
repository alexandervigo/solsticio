import { SoundEngine } from '../game/audio';
import { CHARACTER_MAP, CHARACTERS, META_UPGRADES, WEAPONS, getMetaCost } from '../game/catalog';
import { GameEngine } from '../game/engine';
import { loadSave, persistSave } from '../game/storage';
import type {
  CharacterId,
  HudSnapshot,
  MetaUpgradeId,
  RunSummary,
  SaveData,
  UpgradeChoice,
} from '../game/types';
import { renderIcon } from './icons';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export function mountApp(root: HTMLElement): void {
  const save: SaveData = loadSave();
  const sound = new SoundEngine();
  sound.setMuted(save.muted);

  let selectedChar: CharacterId = 'vaelen';
  let startTab: 'expedition' | 'sanctuary' = 'expedition';
  let currentChoices: UpgradeChoice[] = [];
  let toastTimeout: number | null = null;
  let activeModal: 'none' | 'start' | 'levelup' | 'pause' | 'gameover' = 'start';
  let lastHudSnap: HudSnapshot | null = null;
  let pauseResumeTimer: number | null = null;

  root.innerHTML = `
    <main id="main-stage" class="app-shell" aria-label="Arena de Solsticio de Ceniza">
      <canvas id="game-canvas" class="game-canvas" aria-label="Lienzo interactivo del videojuego"></canvas>

      <!-- HUD minimalista estilo Dark Souls III -->
      <section id="hud" class="hud" hidden aria-label="Indicadores de partida">
        <div>
          <div class="xp-track" role="progressbar" aria-label="Experiencia" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="xp-bar-role">
            <div class="xp-fill" id="xp-fill"></div>
          </div>
          <div class="hud-top">
            <div class="ds-vitality">
              <div class="ds-hp-frame">
                <div class="ds-hp-fill" id="hud-hp-fill"></div>
              </div>
              <div class="ds-stamina-frame" title="Esquive [Espacio]">
                <div class="ds-stamina-fill" id="hud-dodge-fill"></div>
              </div>
              <div class="ds-vitality-meta tabular">
                <strong id="hud-lvl">NV 1</strong>
                <span id="hud-hp-text">100 / 100</span>
              </div>
            </div>

            <div class="hud-timer tabular" id="hud-timer" aria-live="off">00:00</div>

            <div class="hud-right">
              <span class="hud-stat tabular" title="Enemigos abatidos">
                ${renderIcon('skull', 15)}
                <span id="hud-kills">0</span>
              </span>
              <span class="hud-stat hud-stat--gold tabular" title="Oro recolectado">
                ${renderIcon('coin', 15)}
                <span id="hud-gold">0</span>
              </span>
              <span class="hud-fps tabular" id="hud-fps">60 FPS</span>
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-hud-studio" title="Abrir Campo de Pruebas en vivo">Pruebas</button>
              <button type="button" class="ds-btn ds-btn--icon" id="btn-hud-mute" aria-label="Silenciar o activar sonido"></button>
              <button type="button" class="ds-btn ds-btn--icon" id="btn-hud-pause" aria-label="Pausar partida">
                ${renderIcon('pause', 16)}
              </button>
            </div>
          </div>
        </div>

        <div class="hud-bottom">
          <div class="boss-bar" id="boss-bar" hidden>
            <div class="boss-bar__label">
              <span id="boss-name">ARCONTE DEL SOLSTICIO</span>
              <span class="tabular" id="boss-hp-text">100%</span>
            </div>
            <div class="boss-bar__track">
              <div class="boss-bar__fill" id="boss-hp-fill"></div>
            </div>
          </div>
          <div class="slot-dock" id="hud-slots" aria-label="Armas y reliquias equipadas"></div>
        </div>

        <!-- Indicador direccional de Jefe fuera de pantalla -->
        <div id="boss-indicator" class="boss-indicator" hidden aria-hidden="true">
          <div class="boss-indicator__arrow" id="boss-indicator-arrow"></div>
          <div class="boss-indicator__badge">
            ${renderIcon('skull', 15)}
            <span class="boss-indicator__dist tabular" id="boss-indicator-dist">0m</span>
          </div>
        </div>
      </section>

      <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>

      <!-- Panel Flotante: Campo de Pruebas (Studio Sandbox en vivo) -->
      <aside id="studio-drawer" class="studio-drawer" data-open="false" aria-label="Campo de Pruebas">
        <div class="studio-drawer__head">
          <span class="studio-drawer__title">✦ Campo de Pruebas</span>
          <button type="button" class="studio-chip" id="btn-studio-close" aria-label="Cerrar Campo de Pruebas">✕</button>
        </div>

        <div class="studio-group">
          <span class="studio-group__label">Cambiar Héroe en vivo</span>
          <div class="studio-grid studio-grid--3">
            <button type="button" class="studio-chip" data-dbg-hero="vaelen">Vaelen</button>
            <button type="button" class="studio-chip" data-dbg-hero="lyra">Lyra</button>
            <button type="button" class="studio-chip" data-dbg-hero="kael">Kael</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" id="studio-weapons-label">Habilidades de Vaelen</span>
          <div class="studio-grid" id="studio-weapons-grid"></div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label">Invocar Enemigos y Jefes</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" data-dbg-enemy="wisp">Sombra</button>
            <button type="button" class="studio-chip" data-dbg-enemy="acolyte">Acólito</button>
            <button type="button" class="studio-chip" data-dbg-enemy="golem">Gólem</button>
            <button type="button" class="studio-chip" data-dbg-enemy="cultist">Cultista</button>
            <button type="button" class="studio-chip" data-dbg-enemy="miniboss">Campeón</button>
            <button type="button" class="studio-chip" data-dbg-enemy="boss">Arconte Jefe</button>
          </div>
        </div>

        <div class="studio-group" style="margin-bottom:0;">
          <span class="studio-group__label">Herramientas</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-god">Invencible: OFF</button>
            <button type="button" class="studio-chip" id="btn-dbg-lvl">Subir Nivel</button>
            <button type="button" class="studio-chip" id="btn-dbg-clear">Limpiar Arena</button>
            <button type="button" class="studio-chip" id="btn-dbg-death">Ver Muerte</button>
          </div>
        </div>
      </aside>

      <!-- Pantalla de Inicio Full-Bleed (Estética Editorial Metaphor × DS3) -->
      <div id="screen-start" class="start-stage" role="dialog" aria-modal="true" aria-labelledby="game-title">
        <div class="start-backdrop" aria-hidden="true">
          <svg class="start-backdrop__svg" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" fill="none">
            <!-- Arcos astrológicos dorados finos -->
            <circle cx="720" cy="40" r="190" stroke="rgba(230,222,200,0.18)" stroke-width="1"/>
            <circle cx="1180" cy="240" r="280" stroke="rgba(200,155,84,0.16)" stroke-width="1"/>
            <circle cx="1180" cy="240" r="220" stroke="rgba(230,222,200,0.08)" stroke-width="1" stroke-dasharray="6 8"/>
            <!-- Silueta de catedral gótica inferior izquierda -->
            <path d="M0 820V510l26-72 26 72v-50l18-92 18 92v32l24-138 24 138v45l22-64 22 64v110l30-42 30 42v175H0Z" fill="#070709" opacity="0.88"/>
            <!-- Silueta de catedral gótica inferior derecha -->
            <path d="M1440 820V540l-28-88-28 88v-36l-22-118-22 118v44l-26-74-26 74v102l-32-52-32 52v170h242Z" fill="#070709" opacity="0.82"/>
            <!-- Trazo diagonal carmesí inferior izquierdo -->
            <path d="M0 640L190 820H90L0 730V640Z" fill="#8E1B20" opacity="0.58"/>
          </svg>
        </div>

        <div class="start-inner">
          <div class="title-topbar">
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-start-studio">✦ Campo de Pruebas</button>
            </div>
            <button type="button" class="ds-btn ds-btn--quiet" id="btn-start-mute"></button>
          </div>

          <header class="title-hero">
            <div class="choreo-lead">
              <div class="title-sun-crest" aria-hidden="true">
                <svg width="140" height="58" viewBox="0 0 140 58" fill="none">
                  <path d="M36 56a34 34 0 0 1 68 0" fill="#e6dec8" fill-opacity="0.88"/>
                  <path d="M70 6v48M46 38h48M54 22l32 32M86 22L54 54" stroke="#0b0b0e" stroke-width="1.6"/>
                  <path d="M70 20l4.5 13.5L88 38l-13.5 4.5L70 56l-4.5-13.5L52 38l13.5-4.5L70 20Z" fill="#0b0b0e"/>
                </svg>
              </div>
              <h1 id="game-title" class="title-display">Solsticio</h1>
              <div class="studio-byline">✦ by inception estudio ✦</div>
            </div>
            <div class="choreo-support">
              <p class="lore-subtitle">
                Sobrevive al eclipse en la catedral en ruinas. Forja reliquias, evoluciona tus armas y enfrenta al Arconte al quinto minuto.
              </p>
              <div class="ribbon-tabs-wrap">
                <span class="ribbon-rule" aria-hidden="true"></span>
                <div class="ribbon-tabs" id="ribbon-tabs" data-active="expedition" role="tablist" aria-label="Secciones del santuario">
                  <span class="ribbon-tabs__slider" aria-hidden="true"></span>
                  <button type="button" class="ribbon-tab" role="tab" id="tab-expedition" aria-selected="true" aria-controls="panel-expedition">
                    Expedición
                  </button>
                  <button type="button" class="ribbon-tab" role="tab" id="tab-sanctuary" aria-selected="false" aria-controls="panel-sanctuary">
                    Santuario
                  </button>
                </div>
                <span class="ribbon-rule ribbon-rule--right" aria-hidden="true"></span>
              </div>
            </div>
          </header>

          <!-- Pestaña 1: Selección de Arquetipo (Tríptico estilo Metaphor) -->
          <section id="panel-expedition" role="tabpanel" aria-labelledby="tab-expedition">
            <div class="metaphor-triptych" id="char-grid"></div>
          </section>

          <!-- Pestaña 2: Santuario de Mejoras Permanentes -->
          <section id="panel-sanctuary" role="tabpanel" aria-labelledby="tab-sanctuary" hidden>
            <div class="sanctuary-scope">
              <div>
                <div class="sanctuary-scope__title">Bendiciones Globales · Se aplican a todos los arquetipos (Vaelen · Lyra · Kael)</div>
                <div class="sanctuary-scope__preview" id="sanctuary-active-preview"></div>
              </div>
              <span class="hud-stat hud-stat--gold tabular" id="start-gold-pill"></span>
            </div>
            <div class="card-grid card-grid--two" id="meta-grid"></div>
          </section>

          <footer class="start-footer choreo-cta">
            <div class="cta-ribbon-row">
              <span class="ribbon-rule" aria-hidden="true"></span>
              <span class="ds-btn--parchment-wrap">
                <button type="button" class="ds-btn--parchment" id="btn-play">✦ Iniciar Expedición ✦</button>
              </span>
              <span class="ribbon-rule ribbon-rule--right" aria-hidden="true"></span>
            </div>
            <div class="quiet-records tabular" id="start-records"></div>
            <div class="controls-line">
              Movimiento: WASD o Flechas · Esquive: Espacio · Pausa: Esc · Elegir mejora: 1, 2 o 3
            </div>
          </footer>
        </div>
      </div>

      <!-- Pantalla Full-Bleed de Subida de Nivel (Estilo Metaphor con transición de entrada/salida) -->
      <div id="screen-levelup" class="levelup-stage" data-open="false" role="dialog" aria-modal="true" aria-labelledby="levelup-title">
        <div class="levelup-inner">
          <header class="levelup-header">
            <h2 id="levelup-title" class="levelup-title">Subida de Nivel</h2>
            <div class="levelup-sub" id="levelup-badge">✦ Elige una mejora ✦</div>
          </header>
          <div class="levelup-grid" id="upgrade-grid"></div>
          <div class="levelup-hints">Clic o teclas [1] [2] [3] para confirmar</div>
        </div>
      </div>

      <!-- Pantalla de Pausa Editorial Full-Bleed (Metaphor × Dark Souls III) -->
      <div id="screen-pause" class="pause-stage" data-open="false" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div class="pause-panel">
          <div class="title-crest">${renderIcon('eclipse', 30)}</div>
          <div class="eyebrow" style="margin-top:4px;">✦ Vigilia Detenida ✦</div>
          <h2 id="pause-title" class="title-display" style="font-size:2.1rem;margin-top:4px;">Pausa</h2>
          <div class="pause-summary tabular" id="pause-summary"></div>
          <div class="pause-actions">
            <span class="ds-btn--parchment-wrap">
              <button type="button" class="ds-btn--parchment" id="btn-pause-resume">✦ Continuar ✦</button>
            </span>
            <button type="button" class="ds-btn" style="width:100%;" id="btn-pause-studio">✦ Abrir Campo de Pruebas</button>
            <button type="button" class="ds-btn" style="width:100%;" id="btn-pause-mute"></button>
            <button type="button" class="ds-btn ds-btn--quiet" id="btn-pause-quit">Volver al Santuario</button>
          </div>
        </div>
      </div>

      <!-- Pantalla Editorial de Derrota / Victoria (Metaphor × Dark Souls III) -->
      <div id="screen-gameover" class="ceremony-stage" data-open="false" data-outcome="defeat" role="dialog" aria-modal="true" aria-labelledby="gameover-title">
        <div class="ceremony-card">
          <img id="gameover-portrait" class="ceremony-portrait" src="/portraits/vaelen.webp" alt="" aria-hidden="true" />
          <div class="ceremony-eyebrow" id="gameover-eyebrow">✦ Vigilia Extinta ✦</div>
          <h2 id="gameover-title" class="ceremony-title ceremony-title--defeat">Ceniza Dispersa</h2>
          <p class="ceremony-subtitle" id="gameover-subtitle"></p>
          <div class="ceremony-stats tabular" id="gameover-kpis"></div>
          <div class="ceremony-actions">
            <button type="button" class="ds-btn" id="btn-over-menu">Volver al Santuario</button>
            <button type="button" class="ds-btn" id="btn-over-endless" hidden>Seguir en Modo Infinito</button>
            <span class="ds-btn--parchment-wrap">
              <button type="button" class="ds-btn--parchment" id="btn-over-retry">✦ Intentar de Nuevo ✦</button>
            </span>
          </div>
        </div>
      </div>
    </main>
  `;

  // DOM refs
  const canvas = root.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const hudEl = root.querySelector<HTMLElement>('#hud')!;
  const toastEl = root.querySelector<HTMLElement>('#toast')!;
  const screenStart = root.querySelector<HTMLElement>('#screen-start')!;
  const screenLevelUp = root.querySelector<HTMLElement>('#screen-levelup')!;
  const screenPause = root.querySelector<HTMLElement>('#screen-pause')!;
  const screenGameOver = root.querySelector<HTMLElement>('#screen-gameover')!;
  const studioDrawer = root.querySelector<HTMLElement>('#studio-drawer')!;
  const btnDbgGod = root.querySelector<HTMLButtonElement>('#btn-dbg-god')!;

  const ribbonTabs = root.querySelector<HTMLElement>('#ribbon-tabs')!;
  const tabExpedition = root.querySelector<HTMLButtonElement>('#tab-expedition')!;
  const tabSanctuary = root.querySelector<HTMLButtonElement>('#tab-sanctuary')!;
  const panelExpedition = root.querySelector<HTMLElement>('#panel-expedition')!;
  const panelSanctuary = root.querySelector<HTMLElement>('#panel-sanctuary')!;

  const xpFill = root.querySelector<HTMLElement>('#xp-fill')!;
  const xpBarRole = root.querySelector<HTMLElement>('#xp-bar-role')!;
  const hudLvl = root.querySelector<HTMLElement>('#hud-lvl')!;
  const hudKills = root.querySelector<HTMLElement>('#hud-kills')!;
  const hudGold = root.querySelector<HTMLElement>('#hud-gold')!;
  const hudTimer = root.querySelector<HTMLElement>('#hud-timer')!;
  const hudFps = root.querySelector<HTMLElement>('#hud-fps')!;
  const hudHpText = root.querySelector<HTMLElement>('#hud-hp-text')!;
  const hudHpFill = root.querySelector<HTMLElement>('#hud-hp-fill')!;
  const hudDodgeFill = root.querySelector<HTMLElement>('#hud-dodge-fill')!;
  const hudSlots = root.querySelector<HTMLElement>('#hud-slots')!;
  const bossBar = root.querySelector<HTMLElement>('#boss-bar')!;
  const bossName = root.querySelector<HTMLElement>('#boss-name')!;
  const bossHpText = root.querySelector<HTMLElement>('#boss-hp-text')!;
  const bossHpFill = root.querySelector<HTMLElement>('#boss-hp-fill')!;
  const bossIndicator = root.querySelector<HTMLElement>('#boss-indicator')!;
  const bossIndicatorArrow = root.querySelector<HTMLElement>('#boss-indicator-arrow')!;
  const bossIndicatorDist = root.querySelector<HTMLElement>('#boss-indicator-dist')!;
  const studioWeaponsLabel = root.querySelector<HTMLElement>('#studio-weapons-label')!;
  const studioWeaponsGrid = root.querySelector<HTMLElement>('#studio-weapons-grid')!;

  const btnStartMute = root.querySelector<HTMLButtonElement>('#btn-start-mute')!;
  const btnPauseMute = root.querySelector<HTMLButtonElement>('#btn-pause-mute')!;
  const btnHudMute = root.querySelector<HTMLButtonElement>('#btn-hud-mute')!;
  const btnHudPause = root.querySelector<HTMLButtonElement>('#btn-hud-pause')!;

  const engine = new GameEngine(canvas, sound, {
    onHudUpdate: (snap) => updateHud(snap),
    onLevelUp: (choices, reason) => openLevelUp(choices, reason),
    onToast: (msg) => showToast(msg),
    onRunEnd: (summary) => openGameOver(summary),
    onPauseRequest: () => togglePause(),
  });

  function syncSettingsButtons(): void {
    const muteHtml = `${renderIcon(save.muted ? 'sound_off' : 'sound_on', 14)} <span>${save.muted ? 'Silencio' : 'Sonido'}</span>`;
    btnStartMute.innerHTML = muteHtml;
    btnPauseMute.innerHTML = muteHtml;
    btnHudMute.innerHTML = renderIcon(save.muted ? 'sound_off' : 'sound_on', 16);
  }

  function setStartTab(tab: 'expedition' | 'sanctuary', animate = false): void {
    const changed = startTab !== tab;
    startTab = tab;
    const isExp = tab === 'expedition';
    ribbonTabs.dataset.active = tab;
    tabExpedition.setAttribute('aria-selected', String(isExp));
    tabSanctuary.setAttribute('aria-selected', String(!isExp));
    panelExpedition.hidden = !isExp;
    panelSanctuary.hidden = isExp;
    if (animate && changed) {
      const activePanel = isExp ? panelExpedition : panelSanctuary;
      activePanel.classList.remove('tab-enter-left', 'tab-enter-right');
      void activePanel.offsetWidth;
      activePanel.classList.add(isExp ? 'tab-enter-left' : 'tab-enter-right');
    }
  }

  function toggleMute(): void {
    save.muted = !save.muted;
    sound.setMuted(save.muted);
    persistSave(save);
    syncSettingsButtons();
  }

  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimeout !== null) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function renderStartScreen(): void {
    syncSettingsButtons();
    setStartTab(startTab);

    const recordsEl = root.querySelector<HTMLElement>('#start-records')!;
    recordsEl.innerHTML = `
      <span>Mejor tiempo <strong>${formatTime(save.bestTime)}</strong></span>
      <span>Bajas <strong>${save.bestKills}</strong></span>
      <span>Victorias <strong>${save.victories}</strong></span>
      <span>Oro <strong style="color:var(--color-accent-hover);">${save.gold}</strong></span>
    `;

    root.querySelector<HTMLElement>('#start-gold-pill')!.innerHTML = `${renderIcon('coin', 15)} <span>${save.gold} Oro</span>`;

    const charGrid = root.querySelector<HTMLElement>('#char-grid')!;
    charGrid.innerHTML = '';

    const slashColors: Record<CharacterId, string> = {
      vaelen: 'rgba(181, 143, 62, 0.38)',
      lyra: 'rgba(42, 118, 108, 0.42)',
      kael: 'rgba(142, 27, 32, 0.48)',
    };
    CHARACTERS.forEach((c, idx) => {
      const startW = WEAPONS[c.startWeapon];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'archetype-col';
      btn.dataset.char = c.id;
      btn.style.setProperty('--col-accent', c.accentColor);
      btn.style.setProperty('--col-slash', slashColors[c.id]);
      btn.setAttribute('aria-pressed', String(selectedChar === c.id));
      btn.innerHTML = `
        <span class="archetype-col__numeral">${ROMAN[idx + 1]}</span>
        <img class="archetype-col__art" src="/portraits/${c.id}.webp" alt="${c.name}" width="640" height="820" decoding="async" />
        <div class="archetype-col__scrim">
          <h2 class="archetype-col__name">${c.name}</h2>
          <p class="archetype-col__title">${c.title}</p>
          <p class="archetype-col__bonus">${c.bonusText}</p>
          <span class="archetype-col__weapon">
            ${renderIcon(startW.icon, 14)}
            <span>${startW.name}</span>
          </span>
        </div>
      `;
      btn.addEventListener('click', () => {
        selectedChar = c.id;
        sound.unlock();
        sound.playUiClick();
        charGrid.querySelectorAll<HTMLButtonElement>('.archetype-col').forEach((el, i) => {
          el.setAttribute('aria-pressed', String(CHARACTERS[i].id === selectedChar));
          el.classList.remove('archetype-col--pulse');
        });
        void btn.offsetWidth;
        btn.classList.add('archetype-col--pulse');
        updateSanctuaryPreview();
      });
      charGrid.appendChild(btn);
    });

    updateSanctuaryPreview();

    const metaGrid = root.querySelector<HTMLElement>('#meta-grid')!;
    metaGrid.innerHTML = '';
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
        save.gold -= cost;
        save.metaLevels[m.id as MetaUpgradeId] = lvl + 1;
        persistSave(save);
        sound.unlock();
        sound.playPickupSpecial();
        renderStartScreen();
      });
      metaGrid.appendChild(row);
    }
  }

  function updateSanctuaryPreview(): void {
    const previewEl = root.querySelector<HTMLElement>('#sanctuary-active-preview');
    if (!previewEl) return;
    const c = CHARACTER_MAP[selectedChar];
    const hp = c.stats.maxHp + save.metaLevels.vitality * 15;
    const dmgPct = Math.round((c.stats.damageMult - 1 + save.metaLevels.might * 0.08) * 100);
    const spd = Math.round(c.stats.speed * (1 + save.metaLevels.swiftness * 0.06));
    const goldPct = save.metaLevels.greed * 20;
    previewEl.textContent = `Efecto actual en ${c.name} (seleccionado): Vitalidad ${hp} · Daño ${dmgPct >= 0 ? '+' : ''}${dmgPct}% · Vel. ${spd} · Oro +${goldPct}%`;
  }

  function startRun(): void {
    activeModal = 'none';
    screenStart.hidden = true;
    screenGameOver.dataset.open = 'false';
    screenPause.dataset.open = 'false';
    screenLevelUp.dataset.open = 'false';
    hudEl.hidden = false;
    engine.startRun(selectedChar, save);
  }

  function updateHud(snap: HudSnapshot): void {
    lastHudSnap = snap;
    const xpPct = Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpNext)) * 100));
    xpFill.style.width = `${xpPct}%`;
    xpBarRole.setAttribute('aria-valuenow', String(xpPct));

    hudLvl.textContent = `NV ${snap.level}`;
    hudKills.textContent = String(snap.kills);
    hudGold.textContent = String(snap.gold);
    hudTimer.textContent = formatTime(snap.elapsed);
    hudFps.textContent = `${snap.fps} FPS`;

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    hudHpFill.style.width = `${hpPct}%`;
    hudHpText.textContent = `${snap.hp} / ${snap.maxHp}`;
    hudDodgeFill.style.width = `${Math.round(snap.dodgeReady * 100)}%`;

    // Sincronizar estado ON/OFF de héroe y armas en Campo de Pruebas
    if (studioDrawer.dataset.open === 'true') {
      syncStudioActiveStates(snap);
    }

    if (snap.boss) {
      bossBar.hidden = false;
      bossName.textContent = snap.boss.name.toUpperCase();
      const bPct = Math.max(0, Math.min(100, (snap.boss.hp / Math.max(1, snap.boss.maxHp)) * 100));
      bossHpFill.style.width = `${bPct}%`;
      bossHpText.textContent = `${Math.ceil(bPct)}%`;

      // Indicador direccional en el borde de la pantalla cuando el jefe está fuera de cámara
      if (snap.boss.offscreen) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const cx = w * 0.5;
        const cy = h * 0.5;
        const angle = Math.atan2(snap.boss.screenY - cy, snap.boss.screenX - cx);
        const padX = w * 0.5 - 56;
        const padY = h * 0.5 - 64;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const tx = Math.abs(cos) > 1e-4 ? padX / Math.abs(cos) : Infinity;
        const ty = Math.abs(sin) > 1e-4 ? padY / Math.abs(sin) : Infinity;
        const t = Math.min(tx, ty);
        const ix = cx + cos * t;
        const iy = cy + sin * t;
        bossIndicator.hidden = false;
        bossIndicator.style.left = `${ix}px`;
        bossIndicator.style.top = `${iy}px`;
        bossIndicatorArrow.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
        bossIndicatorDist.textContent = `${snap.boss.dist}m`;
      } else {
        bossIndicator.hidden = true;
      }
    } else {
      bossBar.hidden = true;
      bossIndicator.hidden = true;
    }

    hudSlots.innerHTML = '';
    for (const w of snap.weapons) {
      const el = document.createElement('div');
      el.className = `slot ${w.evolved ? 'slot--evolved' : ''}`;
      el.title = `${w.name} (${w.evolved ? 'Evolucionada' : `Rango ${ROMAN[w.level] ?? w.level}`})`;
      el.innerHTML = `${renderIcon(w.icon, 18)}<span class="slot__lvl">${w.evolved ? '★' : (ROMAN[w.level] ?? w.level)}</span>`;
      hudSlots.appendChild(el);
    }
    for (const p of snap.passives) {
      const el = document.createElement('div');
      el.className = 'slot';
      el.title = `${p.name} (Rango ${ROMAN[p.level] ?? p.level})`;
      el.innerHTML = `${renderIcon(p.icon, 18)}<span class="slot__lvl">${ROMAN[p.level] ?? p.level}</span>`;
      hudSlots.appendChild(el);
    }
  }

  function openLevelUp(choices: UpgradeChoice[], reason: 'level' | 'chest'): void {
    currentChoices = choices;
    activeModal = 'levelup';
    root.querySelector<HTMLElement>('#levelup-title')!.textContent =
      reason === 'chest' ? 'Botín del Campeón' : 'Subida de Nivel';
    root.querySelector<HTMLElement>('#levelup-badge')!.textContent =
      reason === 'chest' ? '✦ Cofre de Reliquia · +35 Vitalidad ✦' : '✦ Elige una mejora ✦';

    const grid = root.querySelector<HTMLElement>('#upgrade-grid')!;
    grid.innerHTML = '';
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

      // Resaltar porcentajes/números en la descripción como en la referencia
      const highlightedDesc = choice.description.replace(
        /([+−-]?\d+%?)/g,
        '<span class="stat-hl">$1</span>'
      );

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skew-card ${kindClass}`;
      btn.innerHTML = `
        <span class="skew-card__star" aria-hidden="true">✦</span>
        <div class="skew-card__art-box">
          <span class="skew-card__sigil-wrap">${renderIcon(choice.icon, 44)}</span>
        </div>
        <div class="skew-card__ribbon">
          <h3 class="skew-card__title">${choice.title}</h3>
        </div>
        <div class="skew-card__body">
          <p class="skew-card__desc">${highlightedDesc}</p>
          <span class="skew-card__footer">❖ ${footerLabel} · [${idx + 1}]</span>
        </div>
      `;
      btn.addEventListener('click', () => pickUpgrade(idx, btn));
      grid.appendChild(btn);
    });

    // Disparar transición de entrada en el siguiente frame
    requestAnimationFrame(() => {
      screenLevelUp.dataset.open = 'true';
      grid.querySelector<HTMLButtonElement>('button')?.focus();
    });
  }

  function pickUpgrade(index: number, cardEl?: HTMLButtonElement): void {
    const choice = currentChoices[index];
    if (!choice || activeModal !== 'levelup') return;
    activeModal = 'none';
    currentChoices = [];
    sound.playUiClick();
    if (cardEl) cardEl.classList.add('skew-card--picked');
    screenLevelUp.dataset.open = 'false';
    // Reanudar tras completar la transición de salida (180ms)
    window.setTimeout(() => {
      engine.applyUpgrade(choice);
    }, 180);
  }

  function renderStudioWeapons(): void {
    const char = CHARACTER_MAP[selectedChar];
    studioWeaponsLabel.textContent = `Habilidades de ${char.name}`;
    studioWeaponsGrid.innerHTML = '';

    for (const wId of char.allowedWeapons) {
      const def = WEAPONS[wId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-chip';
      btn.dataset.dbgWeapon = wId;
      btn.textContent = def.name;
      btn.addEventListener('click', () => {
        engine.debugToggleWeapon(wId, false);
      });
      studioWeaponsGrid.appendChild(btn);
    }

    // Chip de evolución del arma insignia del héroe
    const startDef = WEAPONS[char.startWeapon];
    if (startDef.evolvedName) {
      const evoBtn = document.createElement('button');
      evoBtn.type = 'button';
      evoBtn.className = 'studio-chip';
      evoBtn.dataset.dbgEvo = char.startWeapon;
      evoBtn.textContent = `${startDef.evolvedName} ★`;
      evoBtn.addEventListener('click', () => {
        engine.debugToggleWeapon(char.startWeapon, true);
      });
      studioWeaponsGrid.appendChild(evoBtn);
    }

    syncStudioActiveStates(lastHudSnap);
  }

  function syncStudioActiveStates(snap: HudSnapshot | null): void {
    studioDrawer.querySelectorAll<HTMLButtonElement>('[data-dbg-hero]').forEach((b) => {
      b.classList.toggle('studio-chip--active', b.dataset.dbgHero === selectedChar);
    });
    const activeNormal = new Set<string>();
    const activeEvo = new Set<string>();
    if (snap) {
      for (const w of snap.weapons) {
        if (w.evolved) activeEvo.add(w.id);
        else activeNormal.add(w.id);
      }
    }
    studioDrawer.querySelectorAll<HTMLButtonElement>('[data-dbg-weapon]').forEach((b) => {
      const id = b.dataset.dbgWeapon ?? '';
      const on = activeNormal.has(id) || activeEvo.has(id);
      b.classList.toggle('studio-chip--active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    studioDrawer.querySelectorAll<HTMLButtonElement>('[data-dbg-evo]').forEach((b) => {
      const id = b.dataset.dbgEvo ?? '';
      const on = activeEvo.has(id);
      b.classList.toggle('studio-chip--active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function toggleStudioDrawer(force?: boolean): void {
    const next = force ?? studioDrawer.dataset.open !== 'true';
    studioDrawer.dataset.open = String(next);
    if (next) renderStudioWeapons();
  }

  function syncGodButton(): void {
    const on = engine.isGodMode();
    btnDbgGod.textContent = on ? 'Invencible: ON' : 'Invencible: OFF';
    btnDbgGod.classList.toggle('studio-chip--active', on);
  }

  function togglePause(): void {
    if (!engine.isRunning()) return;
    if (activeModal === 'levelup' || activeModal === 'gameover') return;

    if (pauseResumeTimer !== null) {
      window.clearTimeout(pauseResumeTimer);
      pauseResumeTimer = null;
    }

    if (activeModal === 'pause') {
      screenPause.dataset.open = 'false';
      activeModal = 'none';
      sound.playUiClick();
      pauseResumeTimer = window.setTimeout(() => {
        pauseResumeTimer = null;
        if (activeModal === 'none') engine.setPaused(false);
      }, 180);
    } else {
      engine.setPaused(true);
      activeModal = 'pause';
      sound.playUiClick();
      syncSettingsButtons();
      const summaryEl = root.querySelector<HTMLElement>('#pause-summary')!;
      const heroName = CHARACTER_MAP[selectedChar].name;
      summaryEl.innerHTML = `
        <span>Héroe <strong>${heroName}</strong></span>
        <span>Tiempo <strong>${formatTime(lastHudSnap?.elapsed ?? 0)}</strong></span>
        <span>NV <strong>${lastHudSnap?.level ?? 1}</strong></span>
        <span>Bajas <strong>${lastHudSnap?.kills ?? 0}</strong></span>
      `;
      requestAnimationFrame(() => {
        screenPause.dataset.open = 'true';
        root.querySelector<HTMLButtonElement>('#btn-pause-resume')?.focus();
      });
    }
  }

  function openGameOver(summary: RunSummary): void {
    activeModal = 'gameover';
    toggleStudioDrawer(false);
    save.gold += summary.goldEarned;
    if (summary.elapsed > save.bestTime) save.bestTime = summary.elapsed;
    if (summary.kills > save.bestKills) save.bestKills = summary.kills;
    if (summary.victory) save.victories += 1;
    persistSave(save);

    screenGameOver.dataset.outcome = summary.victory ? 'victory' : 'defeat';

    const portraitEl = root.querySelector<HTMLImageElement>('#gameover-portrait')!;
    portraitEl.src = `/portraits/${selectedChar}.webp`;

    const eyebrowEl = root.querySelector<HTMLElement>('#gameover-eyebrow')!;
    eyebrowEl.textContent = summary.victory
      ? `✦ Eclipse Vencido · ${summary.characterName} ✦`
      : `✦ Vigilia Extinta · ${summary.characterName} ✦`;

    const titleEl = root.querySelector<HTMLElement>('#gameover-title')!;
    titleEl.className = `ceremony-title ${summary.victory ? 'ceremony-title--victory' : 'ceremony-title--defeat'}`;
    titleEl.textContent = summary.victory ? 'Solsticio Extinguido' : 'Ceniza Dispersa';

    root.querySelector<HTMLElement>('#gameover-subtitle')!.textContent = summary.isNewRecord
      ? `Nuevo récord con ${summary.characterName}. El oro reposa ahora en el Santuario.`
      : `${summary.characterName} ha concluido su vigilia. El oro recolectado aguarda en el Santuario.`;

    root.querySelector<HTMLElement>('#gameover-kpis')!.innerHTML = `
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

    const endlessBtn = root.querySelector<HTMLButtonElement>('#btn-over-endless')!;
    endlessBtn.hidden = !summary.victory;

    requestAnimationFrame(() => {
      screenGameOver.dataset.open = 'true';
      root.querySelector<HTMLButtonElement>('#btn-over-retry')?.focus();
    });
  }

  function returnToMenu(): void {
    engine.stopRun();
    engine.setGodMode(false);
    syncGodButton();
    toggleStudioDrawer(false);
    hudEl.hidden = true;
    screenPause.dataset.open = 'false';
    screenGameOver.dataset.open = 'false';
    screenLevelUp.dataset.open = 'false';
    activeModal = 'start';
    renderStartScreen();
    screenStart.hidden = false;
    root.querySelector<HTMLButtonElement>('#btn-play')?.focus();
  }

  // Event listeners
  tabExpedition.addEventListener('click', () => {
    sound.unlock();
    sound.playUiClick();
    setStartTab('expedition', true);
  });
  tabSanctuary.addEventListener('click', () => {
    sound.unlock();
    sound.playUiClick();
    setStartTab('sanctuary', true);
  });
  root.querySelector('#btn-play')!.addEventListener('click', startRun);
  root.querySelector('#btn-start-studio')!.addEventListener('click', () => {
    startRun();
    engine.setGodMode(true);
    syncGodButton();
    toggleStudioDrawer(true);
    showToast('CAMPO DE PRUEBAS · MODO INVENCIBLE');
  });
  root.querySelector('#btn-hud-studio')!.addEventListener('click', () => toggleStudioDrawer());
  root.querySelector('#btn-studio-close')!.addEventListener('click', () => toggleStudioDrawer(false));
  root.querySelector('#btn-pause-studio')!.addEventListener('click', () => {
    togglePause();
    toggleStudioDrawer(true);
  });

  // Botones del Campo de Pruebas (en vivo)
  studioDrawer.querySelectorAll<HTMLButtonElement>('[data-dbg-hero]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.dbgHero as CharacterId;
      selectedChar = id;
      engine.debugSwitchCharacter(id);
      renderStudioWeapons();
    });
  });
  studioDrawer.querySelectorAll<HTMLButtonElement>('[data-dbg-enemy]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.debugSpawnEnemy(b.dataset.dbgEnemy as Parameters<typeof engine.debugSpawnEnemy>[0]);
    });
  });
  btnDbgGod.addEventListener('click', () => {
    engine.setGodMode(!engine.isGodMode());
    syncGodButton();
  });
  root.querySelector('#btn-dbg-lvl')!.addEventListener('click', () => {
    engine.debugOpenLevelUp();
  });
  root.querySelector('#btn-dbg-clear')!.addEventListener('click', () => {
    engine.debugClearEnemies();
  });
  root.querySelector('#btn-dbg-death')!.addEventListener('click', () => {
    engine.debugTriggerDeath();
  });
  btnStartMute.addEventListener('click', toggleMute);
  btnPauseMute.addEventListener('click', toggleMute);
  btnHudMute.addEventListener('click', toggleMute);
  btnHudPause.addEventListener('click', togglePause);

  root.querySelector('#btn-pause-resume')!.addEventListener('click', togglePause);
  root.querySelector('#btn-pause-quit')!.addEventListener('click', returnToMenu);
  root.querySelector('#btn-over-menu')!.addEventListener('click', returnToMenu);
  root.querySelector('#btn-over-retry')!.addEventListener('click', startRun);
  root.querySelector('#btn-over-endless')!.addEventListener('click', () => {
    screenGameOver.dataset.open = 'false';
    activeModal = 'none';
    engine.continueEndless();
  });

  window.addEventListener('keydown', (e) => {
    if (activeModal === 'levelup') {
      if (e.key === '1') pickUpgrade(0);
      else if (e.key === '2') pickUpgrade(1);
      else if (e.key === '3') pickUpgrade(2);
    }
  });

  renderStartScreen();
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
