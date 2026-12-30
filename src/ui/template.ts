import { renderIcon } from './icons';

export function buildAppShellHtml(): string {
  return `
    <main id="main-stage" class="app-shell" tabindex="-1" aria-label="Arena de Solsticio de Ceniza">
      <canvas id="game-canvas" class="game-canvas" aria-label="Lienzo interactivo del videojuego"></canvas>

      <!-- HUD minimalista estilo Dark Souls III -->
      <section id="hud" class="hud" hidden aria-label="Indicadores de partida">
        <div>
          <div class="xp-track" role="progressbar" aria-label="Experiencia" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="xp-bar-role">
            <div class="xp-fill" id="xp-fill"></div>
          </div>
          <div class="hud-top">
            <div class="ds-vitality">
              <div class="hud-hearts" id="hud-hearts" role="meter" aria-label="Vitalidad" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"></div>
              <div class="ds-stamina-frame" title="Esquive [Espacio]">
                <div class="ds-stamina-fill" id="hud-dodge-fill"></div>
              </div>
              <button type="button" class="ds-ult-frame" id="hud-ult-btn" title="Perihelio — Pulsa [Q] al 100% para desatar tu Ultimate">
                <div class="ds-ult-fill" id="hud-ult-fill"></div>
                <span class="ds-ult-label tabular" id="hud-ult-text">PERIHELIO 0%</span>
              </button>
              <div class="ds-vitality-meta tabular">
                <strong id="hud-lvl">NV 1</strong>
                <span id="hud-hp-text">100 / 100</span>
              </div>
            </div>

            <div class="hud-center-stack">
              <div class="hud-timer tabular" id="hud-timer" aria-live="off">00:00</div>
              <button
                type="button"
                class="hud-pending-upgrade"
                id="btn-hud-pending-upgrade"
                hidden
                aria-label="Abrir mejoras pendientes"
                title="Reabrir selector de mejoras [Tab]"
              >
                <span class="hud-pending-upgrade__star" aria-hidden="true">✦</span>
                <span id="hud-pending-upgrade-label">Mejora lista (1)</span>
                <kbd class="hud-pending-upgrade__kbd">TAB</kbd>
              </button>
            </div>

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
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-hud-studio" data-i18n="btn_studio" data-i18n-title="btn_studio_title" title="Abrir Campo de Pruebas en vivo">Pruebas</button>
              <button type="button" class="ds-btn ds-btn--icon" id="btn-hud-fullscreen" aria-label="Pantalla completa" aria-pressed="false" title="Pantalla completa [F]">
                ${renderIcon('fullscreen', 16)}
              </button>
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
          <div class="hud-bottom-row">
            <div class="slot-dock" id="hud-slots" aria-label="Armas y reliquias equipadas"></div>
            <div class="touch-actions">
              <button type="button" class="touch-ult-btn" id="btn-hud-ult-touch" hidden aria-label="Desatar Ultimate">
                <span>ULT</span>
              </button>
              <button type="button" class="touch-dodge-btn" id="btn-hud-dodge" aria-label="Esquivar">
                <span data-i18n="hud_dodge_touch">ESQ</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Indicador direccional de Mini-Jefe / Jefe Final fuera de pantalla -->
        <div id="boss-indicator" class="boss-indicator" data-kind="boss" hidden aria-hidden="true">
          <div class="boss-indicator__arrow" id="boss-indicator-arrow"></div>
          <div class="boss-indicator__badge">
            <span id="boss-indicator-icon">${renderIcon('skull', 15)}</span>
            <span class="boss-indicator__dist tabular" id="boss-indicator-dist">0m</span>
          </div>
          <span class="indicator-tag" id="boss-indicator-tag">JEFE</span>
        </div>

        <!-- Indicador direccional de Altar de Buff fuera de pantalla -->
        <div id="altar-indicator" class="altar-indicator" hidden aria-hidden="true">
          <div class="altar-indicator__arrow" id="altar-indicator-arrow"></div>
          <div class="altar-indicator__badge">
            ${renderIcon('altar', 15)}
            <span class="boss-indicator__dist tabular" id="altar-indicator-dist">0m</span>
          </div>
          <span class="indicator-tag indicator-tag--altar" data-i18n="hud_tag_altar">ALTAR</span>
        </div>

        <!-- Indicador direccional de Portal del Jefe Final / Pilares Rituales -->
        <div id="portal-indicator" class="portal-indicator" data-kind="portal" hidden aria-hidden="true">
          <div class="portal-indicator__arrow" id="portal-indicator-arrow"></div>
          <div class="portal-indicator__badge">
            <span id="portal-indicator-icon">${renderIcon('portal', 16)}</span>
            <span class="boss-indicator__dist tabular" id="portal-indicator-dist">0m</span>
          </div>
          <span class="indicator-tag" id="portal-indicator-tag">PORTAL</span>
        </div>
      </section>

      <!-- Efecto de vida crítica (desaturación grisácea + viñeteado pulsante carmesí) -->
      <div id="low-hp-veil" class="low-hp-veil" aria-hidden="true"></div>

      <!-- Bandas Letterbox Cinematográficas (2.39:1 durante la carga de Ultimate) -->
      <div id="ult-letterbox" class="ult-letterbox" data-open="false" aria-hidden="true">
        <div class="ult-letterbox__bar ult-letterbox__bar--top"></div>
        <div class="ult-letterbox__bar ult-letterbox__bar--bottom"></div>
      </div>

      <!-- Impact Frame Cinematográfico de Ultimate (Hit-stop + Flash de 3 pasos) -->
      <div id="ult-impact-frame" class="ult-impact-frame" data-active="false" data-char="vaelen" aria-hidden="true">
        <svg class="ult-impact-frame__rays" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none">
          <g stroke="currentColor" stroke-linecap="butt">
            <line x1="600" y1="400" x2="600" y2="-40" stroke-width="4" opacity="0.85"/>
            <line x1="600" y1="400" x2="600" y2="840" stroke-width="4" opacity="0.85"/>
            <line x1="600" y1="400" x2="-40" y2="400" stroke-width="4" opacity="0.85"/>
            <line x1="600" y1="400" x2="1240" y2="400" stroke-width="4" opacity="0.85"/>
            <line x1="600" y1="400" x2="60" y2="30" stroke-width="6" opacity="0.9"/>
            <line x1="600" y1="400" x2="1140" y2="770" stroke-width="6" opacity="0.9"/>
            <line x1="600" y1="400" x2="1140" y2="30" stroke-width="6" opacity="0.9"/>
            <line x1="600" y1="400" x2="60" y2="770" stroke-width="6" opacity="0.9"/>
            <line x1="600" y1="400" x2="310" y2="-40" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="890" y2="-40" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="310" y2="840" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="890" y2="840" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="-40" y2="190" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="1240" y2="190" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="-40" y2="610" stroke-width="2.5" opacity="0.7"/>
            <line x1="600" y1="400" x2="1240" y2="610" stroke-width="2.5" opacity="0.7"/>
          </g>
          <circle cx="600" cy="400" r="145" stroke="currentColor" stroke-width="3" opacity="0.9"/>
        </svg>
      </div>

      <!-- Cut-in Cinematográfico de Ultimate (Estilo Metaphor × Dark Souls III) -->
      <div id="ult-banner" class="ult-banner" data-open="false" data-char="" aria-hidden="true">
        <div class="ult-banner__inner">
          <div class="ult-banner__cutin">
            <img id="ult-banner-portrait" class="ult-banner__portrait" alt="" decoding="sync" />
          </div>
          <div class="ult-banner__copy">
            <div class="ult-banner__eyebrow" data-i18n="ult_eyebrow">✦ CENIT DEL PERIHELIO ✦</div>
            <div class="ult-banner__callout" id="ult-banner-callout">QUE CAIGA EL JUICIO</div>
            <div class="ult-banner__sub" id="ult-banner-sub"></div>
          </div>
        </div>
      </div>

      <!-- Banner Cinematográfico de Presentación del Jefe Final -->
      <div id="boss-intro-banner" class="boss-intro-banner" data-open="false" aria-hidden="true">
        <div class="boss-intro-banner__rule"></div>
        <div class="boss-intro-banner__eyebrow" id="boss-intro-eyebrow">✦ SOBERANO DEL ÚLTIMO ECLIPSE ✦</div>
        <div class="boss-intro-banner__title" id="boss-intro-title">ARCONTE DEL SOLSTICIO</div>
        <div class="boss-intro-banner__rule"></div>
      </div>

      <!-- Subtítulo Litúrgico Cinematográfico del Monólogo del Jefe (Alternativa A) -->
      <div id="boss-intro-dialogue" class="boss-intro-dialogue" data-open="false" aria-live="polite">
        <div class="boss-intro-dialogue__speaker" id="boss-intro-speaker">ARCONTE DEL SOLSTICIO</div>
        <p class="boss-intro-dialogue__line" id="boss-intro-dialogue-text" data-visible="false"></p>
      </div>
      <button type="button" id="btn-boss-intro-skip" class="boss-intro-skip" hidden aria-label="Omitir cinemática del jefe" data-i18n-html="boss_skip">
        Omitir <kbd>ESPACIO</kbd>
      </button>

      <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>

      <!-- Panel Flotante: Campo de Pruebas (Studio Sandbox en vivo) -->
      <aside id="studio-drawer" class="studio-drawer" data-open="false" aria-label="Campo de Pruebas">
        <div class="studio-drawer__head">
          <span class="studio-drawer__title" data-i18n="studio_title">✦ Campo de Pruebas</span>
          <button type="button" class="studio-chip" id="btn-studio-close" aria-label="Cerrar Campo de Pruebas">✕</button>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" data-i18n="studio_hero_lbl">Cambiar Héroe en vivo</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" data-dbg-hero="vaelen">Vaelen</button>
            <button type="button" class="studio-chip" data-dbg-hero="lyra">Lyra</button>
            <button type="button" class="studio-chip" data-dbg-hero="kael">Kael</button>
            <button type="button" class="studio-chip" data-dbg-hero="tsuki">Tsuki</button>
            <button type="button" class="studio-chip" data-dbg-hero="jayce">Jayce</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" id="studio-skins-label">Skins de Vaelen</span>
          <div class="studio-grid studio-grid--3" id="studio-skins-grid"></div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" data-i18n="studio_anims_lbl">Probar Animaciones</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-roll" data-i18n="studio_roll">Probar Roll</button>
            <button type="button" class="studio-chip" id="btn-dbg-attack" data-i18n="studio_attack">Probar Ataque</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" id="studio-weapons-label">Habilidades de Vaelen</span>
          <div class="studio-grid" id="studio-weapons-grid"></div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" data-i18n="studio_enemies_lbl">Invocar Enemigos y Jefes</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" data-dbg-enemy="wisp" data-i18n="studio_enemy_wisp">Sombra</button>
            <button type="button" class="studio-chip" data-dbg-enemy="acolyte" data-i18n="studio_enemy_acolyte">Acólito</button>
            <button type="button" class="studio-chip" data-dbg-enemy="golem" data-i18n="studio_enemy_golem">Gólem</button>
            <button type="button" class="studio-chip" data-dbg-enemy="cultist" data-i18n="studio_enemy_cultist">Cultista</button>
            <button type="button" class="studio-chip" data-dbg-enemy="miniboss" data-i18n="studio_enemy_miniboss">Campeón</button>
            <button type="button" class="studio-chip" data-dbg-enemy="boss" data-i18n="studio_enemy_boss">Arconte Jefe</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" data-i18n="studio_tools_lbl">Herramientas</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-god">Invencible: OFF</button>
            <button type="button" class="studio-chip" id="btn-dbg-clear" data-i18n="studio_clear">Limpiar Arena</button>
            <button type="button" class="studio-chip" id="btn-dbg-ult" data-i18n="studio_ult">Cargar Ultimate [Q]</button>
            <button type="button" class="studio-chip" id="btn-dbg-altar" data-i18n="studio_altar">Invocar Altar</button>
            <button type="button" class="studio-chip" id="btn-dbg-lowhp" style="grid-column: span 2;" data-i18n="studio_lowhp">Vida Crítica (Viñeteado)</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" data-i18n="studio_boss_lbl">Eventos de Jefe y Rituales</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-ritual" data-i18n="studio_ritual">3 Pilares (V·M·R)</button>
            <button type="button" class="studio-chip" id="btn-dbg-portal" data-i18n="studio_portal">Portal en Llamas</button>
            <button type="button" class="studio-chip" id="btn-dbg-bossintro" data-i18n="studio_bossintro">Intro + Zona Jefe</button>
            <button type="button" class="studio-chip" id="btn-dbg-bossphase2" data-i18n="studio_bossphase2">Jefe Fase II</button>
          </div>
        </div>

        <div class="studio-group" style="margin-bottom:0;">
          <span class="studio-group__label" data-i18n="studio_screens_lbl">Ver Pantallas y Eventos</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-lvl" data-i18n="studio_lvl">Subir Nivel</button>
            <button type="button" class="studio-chip" id="btn-dbg-chest" data-i18n="studio_chest">Cofre / Botín</button>
            <button type="button" class="studio-chip" id="btn-dbg-pause" data-i18n="studio_pause">Ver Pausa</button>
            <button type="button" class="studio-chip" id="btn-dbg-death" data-i18n="studio_death">Ver Muerte</button>
            <button type="button" class="studio-chip" id="btn-dbg-victory" style="grid-column: span 2;" data-i18n="studio_victory">✦ Ver Victoria (Solsticio)</button>
          </div>
        </div>
      </aside>

      <!-- Pantalla Principal (Remake: Catedral del Eclipse — Portones + Brasas 2D en vivo) -->
      <section id="screen-title" class="title-stage" role="dialog" aria-modal="true" aria-labelledby="title-main-heading">
        <div class="title-stage__media" aria-hidden="true">
          <div class="title-gate title-gate--left">
            <img
              class="title-stage__art"
              src="/art/title_cathedral_eclipse.webp"
              alt=""
              width="1344"
              height="756"
              fetchpriority="high"
              decoding="async"
            />
            <div class="title-stage__veil"></div>
          </div>
          <div class="title-gate title-gate--right">
            <img
              class="title-stage__art"
              src="/art/title_cathedral_eclipse.webp"
              alt=""
              width="1344"
              height="756"
              decoding="async"
            />
            <div class="title-stage__veil"></div>
          </div>
          <div class="title-gate__seal">
            <svg viewBox="0 0 220 220" fill="none">
              <circle cx="110" cy="110" r="88" stroke="#f6d38b" stroke-width="1.6" stroke-dasharray="10 6" opacity="0.9"/>
              <circle cx="110" cy="110" r="64" stroke="#e6dfd3" stroke-width="2.2" opacity="0.95"/>
              <path d="M110 10v32M110 178v32M10 110h32M178 110h32" stroke="#f6d38b" stroke-width="1.6"/>
            </svg>
          </div>
          <canvas id="title-embers-canvas" class="title-stage__embers"></canvas>
        </div>

        <header class="title-stage__topbar">
          <span class="title-stage__edition" data-i18n="title_edition">Catedral de Ceniza · Acto I</span>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="ds-btn ds-btn--quiet ds-btn--fs" id="btn-title-fullscreen" aria-label="Pantalla completa" aria-pressed="false" title="Pantalla completa">
              ${renderIcon('fullscreen', 15)} <span>Pantalla completa</span>
            </button>
            <button type="button" class="ds-btn ds-btn--quiet" id="btn-title-mute" aria-label="Silenciar o activar sonido"></button>
          </div>
        </header>

        <div class="title-stage__spacer" aria-hidden="true"></div>

        <div class="title-stage__hero">
          <h1 id="title-main-heading" class="title-stage__heading">Solsticio</h1>

          <div class="title-stage__rule" aria-hidden="true">
            <span class="title-stage__rule-line"></span>
            <span class="title-stage__byline">✦ by inception estudio ✦</span>
            <span class="title-stage__rule-line title-stage__rule-line--right"></span>
          </div>

          <button type="button" class="title-enter-btn" id="btn-title-enter">
            <span class="title-enter-btn__line" aria-hidden="true"></span>
            <span class="title-enter-btn__text" data-i18n="title_enter">✦ Pulsa cualquier tecla o haz clic para entrar ✦</span>
            <span class="title-enter-btn__line title-enter-btn__line--right" aria-hidden="true"></span>
          </button>
        </div>
      </section>

      <!-- Pantalla de Inicio Full-Bleed: Mesa de Planeación Medieval 3D Interactiva -->
      <div id="screen-start" class="start-stage start-stage--table3d" data-char="none" data-view="table" role="dialog" aria-modal="true" aria-labelledby="game-title" hidden>
        <div class="start-backdrop" aria-hidden="true">
          <div class="start-backdrop__slash"></div>
        </div>
        <div id="hub-table-3d-host" class="hub-table-3d-host"></div>

        <!-- Pins diegéticos interactivos proyectados sobre los objetos 3D de la mesa -->
        <div id="panel-table" class="table-pins-layer" role="tabpanel" aria-labelledby="tab-table">
          <button type="button" class="table-pin" id="table-pin-expedition" data-zone="expedition">
            <span class="table-pin__icon">${renderIcon('vaelen', 16)}</span>
            <span class="table-pin__text">
              <strong class="table-pin__title" data-i18n="pin_expedition_title">Arquetipos</strong>
              <span class="table-pin__sub" id="table-pin-hero-sub">Elegir portador</span>
            </span>
          </button>

          <button type="button" class="table-pin" id="table-pin-sanctuary" data-zone="sanctuary">
            <span class="table-pin__icon">${renderIcon('altar', 16)}</span>
            <span class="table-pin__text">
              <strong class="table-pin__title" data-i18n="pin_sanctuary_title">Santuario</strong>
              <span class="table-pin__sub tabular" id="table-pin-sanctuary-sub">0/20 rangos</span>
            </span>
          </button>

          <button type="button" class="table-pin" id="table-pin-settings" data-zone="settings">
            <span class="table-pin__icon">${renderIcon('sound_on', 16)}</span>
            <span class="table-pin__text">
              <strong class="table-pin__title" data-i18n="pin_settings_title">Ajustes</strong>
              <span class="table-pin__sub" id="table-pin-settings-sub">Gráficos Altos</span>
            </span>
          </button>
        </div>

        <div class="start-inner hub-dashboard">
          <header class="hub-topbar">
            <h1 id="game-title" class="hub-brand">
              <span class="hub-brand__star" aria-hidden="true">✦</span>
              <span>Solsticio</span>
            </h1>

            <nav class="hub-nav" id="ribbon-tabs" data-active="table" role="tablist" aria-label="Secciones de la mesa de planeación">
              <button type="button" class="hub-nav__btn" role="tab" id="tab-table" aria-selected="true" aria-controls="panel-table" data-i18n="nav_table">
                Mesa
              </button>
              <button type="button" class="hub-nav__btn" role="tab" id="tab-expedition" aria-selected="false" aria-controls="panel-expedition" data-i18n="nav_expedition">
                Arquetipos
              </button>
              <button type="button" class="hub-nav__btn" role="tab" id="tab-sanctuary" aria-selected="false" aria-controls="panel-sanctuary" data-i18n="nav_sanctuary">
                Santuario
              </button>
              <button type="button" class="hub-nav__btn" role="tab" id="tab-settings" aria-selected="false" aria-controls="panel-settings" data-i18n="nav_settings">
                Ajustes
              </button>
            </nav>

            <div class="hub-utils">
              <span class="hub-gold-pill tabular" id="hub-gold-pill" data-i18n-title="gold_title" title="Oro acumulado">${renderIcon('coin', 14)} <span>0</span></span>
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-start-studio" data-i18n="btn_studio" data-i18n-title="btn_studio_title" title="Abrir Campo de Pruebas">Pruebas</button>
              <button type="button" class="ds-btn ds-btn--quiet ds-btn--fs" id="btn-start-fullscreen" aria-label="Pantalla completa" aria-pressed="false" title="Pantalla completa">
                ${renderIcon('fullscreen', 15)}
              </button>
            </div>
          </header>

          <div class="hub-stage">
            <!-- Vista 1: Selector de Arquetipos (carrusel flotante limpio, sin card ni cabecera) -->
            <section id="panel-expedition" class="hub-panel hub-panel--expedition" role="tabpanel" aria-labelledby="tab-expedition" hidden>
              <div class="pantheon-carousel" id="pantheon-carousel">
                <button type="button" class="pantheon-carousel__nav pantheon-carousel__nav--prev" id="carousel-prev" aria-label="Arquetipo anterior">‹</button>
                <div class="pantheon-carousel__viewport" id="carousel-viewport">
                  <div class="metaphor-triptych pantheon-carousel__track" id="char-grid"></div>
                </div>
                <button type="button" class="pantheon-carousel__nav pantheon-carousel__nav--next" id="carousel-next" aria-label="Siguiente arquetipo">›</button>
              </div>
              <div class="pantheon-dots" id="carousel-dots" role="tablist" aria-label="Navegar arquetipos"></div>
            </section>

            <!-- Vista 2: Santuario de Mejoras Permanentes (registro modular sin cards) -->
            <section id="panel-sanctuary" class="hub-panel hub-panel--sanctuary" role="tabpanel" aria-labelledby="tab-sanctuary" hidden>
              <div class="sanctuary-header">
                <div class="sanctuary-header__left">
                  <span class="sanctuary-header__title" data-i18n="sanctuary_title">Santuario de Bendiciones</span>
                  <span class="sanctuary-header__sub" id="sanctuary-active-preview"></span>
                </div>
                <span class="hud-stat hud-stat--gold tabular" id="start-gold-pill">${renderIcon('coin', 15)} <span>0 Oro</span></span>
              </div>
              <div class="sanctuary-ledger" id="meta-grid"></div>
            </section>

            <!-- Vista 3: Ajustes Integrados — Códice de Calibración (registro modular sin cards) -->
            <section id="panel-settings" class="hub-panel hub-panel--settings" role="tabpanel" aria-labelledby="tab-settings" hidden>
              <div class="settings-header">
                <div class="settings-header__left">
                  <span class="settings-header__title" data-i18n="settings_title">Códice de Calibración</span>
                  <span class="gfx-custom-badge" data-gfx-custom-badge data-i18n="settings_custom_badge" hidden>Personalizado</span>
                </div>
                <div class="settings-header__right">
                  <button type="button" class="ds-btn ds-btn--quiet settings-reset-btn" id="btn-gfx-reset" data-i18n="settings_reset" hidden>Restaurar</button>
                  <span class="settings-header__hint" data-gfx-hint>Bloom HDR · Sombras 2K</span>
                </div>
              </div>

              <div class="settings-ledger">
                <div class="settings-col settings-col--left">
                  <div class="settings-section">
                    <div class="settings-section__head">
                      <span class="settings-section__label" data-i18n="settings_audio">Audio</span>
                      <button type="button" class="ds-btn ds-btn--quiet settings-mute-btn" id="btn-start-mute"></button>
                    </div>
                    <div class="settings-sliders">
                      <div class="audio-slider-row">
                        <label class="audio-slider-label" for="vol-start-music">
                          <span data-i18n="settings_music">Música</span>
                          <strong class="tabular" id="vol-start-music-val">45%</strong>
                        </label>
                        <input type="range" id="vol-start-music" class="ds-range" min="0" max="100" value="45" />
                      </div>
                      <div class="audio-slider-row">
                        <label class="audio-slider-label" for="vol-start-sfx">
                          <span data-i18n="settings_sfx">Efectos (SFX)</span>
                          <strong class="tabular" id="vol-start-sfx-val">75%</strong>
                        </label>
                        <input type="range" id="vol-start-sfx" class="ds-range" min="0" max="100" value="75" />
                      </div>
                    </div>
                  </div>

                  <div class="settings-section settings-section--profile">
                    <div class="settings-section__head">
                      <span class="settings-section__label" data-i18n="settings_language">Idioma</span>
                    </div>
                    <div class="quality-seg quality-seg--two" role="group" aria-label="Idioma / Language">
                      <button type="button" class="quality-seg__btn" data-lang="es" aria-pressed="true">Español</button>
                      <button type="button" class="quality-seg__btn" data-lang="en" aria-pressed="false">English</button>
                    </div>
                  </div>

                  <div class="settings-section settings-section--profile">
                    <div class="settings-section__head">
                      <span class="settings-section__label" data-i18n="settings_profile">Perfil Gráfico</span>
                    </div>
                    <div class="quality-seg" role="group" aria-label="Perfil gráfico general">
                      <button type="button" class="quality-seg__btn" data-gfx-quality="low" aria-pressed="false" data-i18n="gfx_low">Bajos</button>
                      <button type="button" class="quality-seg__btn" data-gfx-quality="medium" aria-pressed="false" data-i18n="gfx_medium">Medios</button>
                      <button type="button" class="quality-seg__btn" data-gfx-quality="high" aria-pressed="true" data-i18n="gfx_high">Altos</button>
                    </div>
                    <p class="gfx-tier-meta settings-tier-meta" data-gfx-tier-summary>
                      Incluye ruido procedural, mapas PBR (normales y rugosidad), oclusión de contacto y barniz en vidrios y cristales.
                    </p>
                    <div class="gfx-tier0-notice" id="gfx-tier0-notice" role="status" data-i18n="gfx_tier0_notice" hidden>
                      Modo ligero sin aceleración GPU detectado: los controles 3D se mantienen desactivados para preservar fluidez.
                    </div>
                  </div>
                </div>

                <div class="settings-col settings-col--right">
                  <div class="settings-section__head">
                    <span class="settings-section__label" data-i18n="settings_visual_prefs">Preferencias Visuales</span>
                    <span class="settings-section__sub" data-i18n="settings_live">En vivo</span>
                  </div>
                  <div class="settings-toggle-ledger" role="group" aria-label="Preferencias visuales individuales">
                    <div class="settings-toggle-item">
                      <div class="settings-toggle-item__info">
                        <div class="settings-toggle-item__head">
                          <span class="settings-toggle-item__name" id="lbl-gfx-shadows" data-i18n="gfx_shadows_name">Sombras suaves</span>
                          <span class="gfx-impact gfx-impact--high" data-i18n="impact_high">Alto</span>
                        </div>
                        <p class="settings-toggle-item__desc" data-i18n="gfx_shadows_desc">Sombras direccionales en héroes, enemigos y catedral.</p>
                      </div>
                      <button type="button" class="gfx-switch" role="switch" aria-checked="true" aria-labelledby="lbl-gfx-shadows" data-gfx-toggle="shadows">
                        <span class="gfx-switch__thumb" aria-hidden="true"></span>
                      </button>
                    </div>

                    <div class="settings-toggle-item">
                      <div class="settings-toggle-item__info">
                        <div class="settings-toggle-item__head">
                          <span class="settings-toggle-item__name" id="lbl-gfx-bloom" data-i18n="gfx_bloom_name">Resplandor emisivo</span>
                          <span class="gfx-impact gfx-impact--med" data-i18n="impact_med">Medio</span>
                        </div>
                        <p class="settings-toggle-item__desc" data-i18n="gfx_bloom_desc">Halo Bloom HDR en rayos, velas y habilidades.</p>
                      </div>
                      <button type="button" class="gfx-switch" role="switch" aria-checked="true" aria-labelledby="lbl-gfx-bloom" data-gfx-toggle="bloom">
                        <span class="gfx-switch__thumb" aria-hidden="true"></span>
                      </button>
                    </div>

                    <div class="settings-toggle-item">
                      <div class="settings-toggle-item__info">
                        <div class="settings-toggle-item__head">
                          <span class="settings-toggle-item__name" id="lbl-gfx-grade" data-i18n="gfx_grade_name">Etalonaje fílmico</span>
                          <span class="gfx-impact gfx-impact--low" data-i18n="impact_low">Bajo</span>
                        </div>
                        <p class="settings-toggle-item__desc" data-i18n="gfx_grade_desc">Contraste gótico y viñeteado sutil (ACES activo).</p>
                      </div>
                      <button type="button" class="gfx-switch" role="switch" aria-checked="true" aria-labelledby="lbl-gfx-grade" data-gfx-toggle="colorGrading">
                        <span class="gfx-switch__thumb" aria-hidden="true"></span>
                      </button>
                    </div>

                    <div class="settings-toggle-item">
                      <div class="settings-toggle-item__info">
                        <div class="settings-toggle-item__head">
                          <span class="settings-toggle-item__name" id="lbl-gfx-fog" data-i18n="gfx_fog_name">Niebla atmosférica</span>
                          <span class="gfx-impact gfx-impact--med" data-i18n="impact_med">Medio</span>
                        </div>
                        <p class="settings-toggle-item__desc" data-i18n="gfx_fog_desc">Bruma en movimiento y brasas flotantes.</p>
                      </div>
                      <button type="button" class="gfx-switch" role="switch" aria-checked="true" aria-labelledby="lbl-gfx-fog" data-gfx-toggle="volumetricFog">
                        <span class="gfx-switch__thumb" aria-hidden="true"></span>
                      </button>
                    </div>

                    <div class="settings-toggle-item">
                      <div class="settings-toggle-item__info">
                        <div class="settings-toggle-item__head">
                          <span class="settings-toggle-item__name" id="lbl-gfx-mesh" data-i18n="gfx_mesh_name">Modelos HD y nitidez</span>
                          <span class="gfx-impact gfx-impact--high" data-i18n="impact_high">Alto</span>
                        </div>
                        <p class="settings-toggle-item__desc" data-i18n="gfx_mesh_desc">Mallas esculpidas y mayor nitidez de pantalla.</p>
                      </div>
                      <button type="button" class="gfx-switch" role="switch" aria-checked="true" aria-labelledby="lbl-gfx-mesh" data-gfx-toggle="highDensityMesh">
                        <span class="gfx-switch__thumb" aria-hidden="true"></span>
                      </button>
                    </div>

                    <div class="settings-toggle-item">
                      <div class="settings-toggle-item__info">
                        <div class="settings-toggle-item__head">
                          <span class="settings-toggle-item__name" id="lbl-gfx-blur" data-i18n="gfx_blur_name">Desenfoque en esquive</span>
                          <span class="gfx-impact gfx-impact--low" data-i18n="impact_low">Bajo</span>
                        </div>
                        <p class="settings-toggle-item__desc" id="desc-gfx-blur" data-i18n="gfx_blur_desc">Estela direccional sutil en esquives.</p>
                      </div>
                      <button type="button" class="gfx-switch" role="switch" aria-checked="false" aria-labelledby="lbl-gfx-blur" data-gfx-toggle="motionBlur">
                        <span class="gfx-switch__thumb" aria-hidden="true"></span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <!-- Apartado inferior: Estadísticas | Personaje activo + CTA | Controles -->
          <footer class="hub-footer choreo-cta">
            <div class="hub-dock-card">
              <div class="hub-dock-card__label" data-i18n="footer_stats">Estadísticas</div>
              <div class="quiet-records tabular" id="start-records" aria-label="Récords del Santuario"></div>
            </div>

            <div class="hub-cta-block">
              <p class="hub-disclaimer" id="start-play-disclaimer" data-state="warning" aria-live="polite">⚠ Primero debés elegir un personaje</p>
              <span class="ds-btn--parchment-wrap">
                <button type="button" class="ds-btn--parchment" id="btn-play" disabled>✦ Comenzar Expedición ✦</button>
              </span>
            </div>

            <div class="hub-dock-card">
              <div class="hub-dock-card__label" data-i18n="footer_controls">Controles</div>
              <div class="controls-kbd" aria-label="Controles principales">
                <span class="controls-kbd__item"><kbd>WASD</kbd><span data-i18n="ctrl_move">Mover</span></span>
                <span class="controls-kbd__item"><kbd>MOUSE</kbd><span data-i18n="ctrl_aim">Apuntar</span></span>
                <span class="controls-kbd__item"><kbd data-i18n="ctrl_space">ESPACIO</kbd><span data-i18n="ctrl_dodge">Esquive</span></span>
                <span class="controls-kbd__item"><kbd>Q</kbd><span data-i18n="ctrl_ult">Ultimate</span></span>
                <span class="controls-kbd__item"><kbd>ESC</kbd><span data-i18n="ctrl_pause">Pausa</span></span>
              </div>
            </div>
          </footer>
        </div>
      </div>

      <!-- Mini aviso diegético sobre el personaje al subir de nivel -->
      <div id="hero-levelup-callout" class="hero-levelup-callout" data-active="false" aria-hidden="true">
        <span class="hero-levelup-callout__text" id="hero-levelup-callout-text" data-i18n="levelup_callout">✦ SUBE DE NIVEL ✦</span>
      </div>

      <!-- Pantalla Full-Bleed de Subida de Nivel -->
      <div id="screen-levelup" class="levelup-stage" data-open="false" role="dialog" aria-modal="true" aria-labelledby="levelup-title">
        <div class="levelup-inner">
          <header class="levelup-header">
            <h2 id="levelup-title" class="levelup-title">Subida de Nivel</h2>
            <div class="levelup-sub" id="levelup-badge">✦ Elige una mejora ✦</div>
          </header>
          <div class="levelup-grid" id="upgrade-grid"></div>
          <div class="levelup-actions">
            <button type="button" class="ds-btn levelup-hide-btn" id="btn-levelup-hide" data-i18n-html="levelup_hide">
              ✦ Ocultar y seguir combatiendo <kbd>TAB</kbd>
            </button>
          </div>
          <div class="levelup-hints" data-i18n="levelup_hints">Clic o teclas [1] [2] [3] para confirmar · [TAB] para ocultar</div>
        </div>
      </div>

      <!-- Cartel Tutorial de Primera Expedición -->
      <div id="screen-tutorial" class="tutorial-stage" data-open="false" data-char="vaelen" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <div class="tutorial-panel">
          <div class="title-crest">${renderIcon('eclipse', 28)}</div>
          <div class="eyebrow" id="tutorial-eyebrow">✦ Primera Vigilia ✦</div>
          <h2 id="tutorial-title" class="tutorial-title" data-i18n="tut_title">Guía de Expedición</h2>
          <p class="tutorial-lead" data-i18n="tut_lead">Sobreviví a las oleadas del Eclipse, recolectá almas para forjar tu arsenal y encendé los pilares rituales.</p>

          <div class="tutorial-grid">
            <div class="tutorial-item">
              <div class="tutorial-item__keys"><kbd>WASD</kbd> + <kbd>MOUSE</kbd></div>
              <div class="tutorial-item__title" data-i18n="tut_move_title">Movimiento y Apuntado</div>
              <p class="tutorial-item__desc" data-i18n-html="tut_move_desc">Desplazate con WASD y apuntá con el mouse. En móvil: arrastrá a la <strong>izquierda</strong> para moverte y a la <strong>derecha</strong> para apuntar.</p>
            </div>
            <div class="tutorial-item">
              <div class="tutorial-item__keys" data-i18n-html="tut_dodge_keys"><kbd>ESPACIO</kbd> <span>o ESQ</span></div>
              <div class="tutorial-item__title" data-i18n="tut_dodge_title">Esquive</div>
              <p class="tutorial-item__desc" data-i18n="tut_dodge_desc">Rueda con invulnerabilidad breve para cruzar proyectiles y salir de encierros.</p>
            </div>
            <div class="tutorial-item">
              <div class="tutorial-item__keys" data-i18n-html="tut_ult_keys"><kbd>Q</kbd> <span>o ULT al 100%</span></div>
              <div class="tutorial-item__title" data-i18n="tut_ult_title">Perihelio (Ultimate)</div>
              <p class="tutorial-item__desc" data-i18n="tut_ult_desc">Abatí enemigos para cargar la barra y desatá el poder definitivo de tu arquetipo.</p>
            </div>
            <div class="tutorial-item">
              <div class="tutorial-item__keys"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> · <kbd>TAB</kbd></div>
              <div class="tutorial-item__title" data-i18n="tut_lvl_title">Subidas de Nivel</div>
              <p class="tutorial-item__desc" data-i18n-html="tut_lvl_desc">Elegí una mejora o pulsá <strong>Ocultar</strong> para seguir moviéndote y reabrirla luego sin perder niveles.</p>
            </div>
          </div>

          <div class="tutorial-cta">
            <span class="ds-btn--parchment-wrap">
              <button type="button" class="ds-btn--parchment" id="btn-tutorial-start" data-i18n="tut_cta">✦ Comenzar Vigilia ✦</button>
            </span>
          </div>
        </div>
      </div>

      <!-- Pantalla de Pausa Editorial Full-Bleed -->
      <div id="screen-pause" class="pause-stage" data-open="false" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div class="pause-panel">
          <div class="title-crest">${renderIcon('eclipse', 30)}</div>
          <div class="eyebrow" style="margin-top:4px;" data-i18n="pause_eyebrow">✦ Vigilia Detenida ✦</div>
          <h2 id="pause-title" class="title-display" style="font-size:2.1rem;margin-top:4px;" data-i18n="pause_title">Pausa</h2>
          <div class="pause-summary tabular" id="pause-summary"></div>
          <div class="pause-tabs" role="tablist" aria-label="Secciones de pausa">
            <button type="button" class="pause-tab" id="pause-tab-options" role="tab" aria-selected="true" aria-controls="pause-view-options" data-i18n="pause_tab_options">Opciones</button>
            <button type="button" class="pause-tab" id="pause-tab-arsenal" role="tab" aria-selected="false" aria-controls="pause-view-arsenal"><span data-i18n="pause_tab_arsenal">Arsenal</span> <span class="tabular" id="pause-arsenal-count">(0)</span></button>
          </div>
          <div class="pause-view pause-view--options" id="pause-view-options" role="tabpanel" aria-labelledby="pause-tab-options">
            <div class="pause-audio-box" aria-label="Control de volumen">
              <div class="audio-slider-row">
                <label class="audio-slider-label" for="vol-pause-music">
                  <span data-i18n="settings_music">Música</span>
                  <strong class="tabular" id="vol-pause-music-val">45%</strong>
                </label>
                <input type="range" id="vol-pause-music" class="ds-range" min="0" max="100" value="45" />
              </div>
              <div class="audio-slider-row">
                <label class="audio-slider-label" for="vol-pause-sfx">
                  <span data-i18n="settings_sfx">Efectos (SFX)</span>
                  <strong class="tabular" id="vol-pause-sfx-val">75%</strong>
                </label>
                <input type="range" id="vol-pause-sfx" class="ds-range" min="0" max="100" value="75" />
              </div>
              <div class="quality-group">
                <div class="audio-slider-label">
                  <span data-i18n="settings_language">Idioma</span>
                </div>
                <div class="quality-seg quality-seg--two" role="group" aria-label="Idioma / Language">
                  <button type="button" class="quality-seg__btn" data-lang="es" aria-pressed="true">Español</button>
                  <button type="button" class="quality-seg__btn" data-lang="en" aria-pressed="false">English</button>
                </div>
              </div>
              <div class="quality-group">
                <div class="audio-slider-label">
                  <span data-i18n="settings_graphics">Gráficos</span>
                  <strong class="quality-hint" data-gfx-hint>Bloom HDR · Sombras 2K</strong>
                </div>
                <div class="quality-seg" role="group" aria-label="Calidad gráfica">
                  <button type="button" class="quality-seg__btn" data-gfx-quality="low" aria-pressed="false" data-i18n="gfx_low">Bajos</button>
                  <button type="button" class="quality-seg__btn" data-gfx-quality="medium" aria-pressed="false" data-i18n="gfx_medium">Medios</button>
                  <button type="button" class="quality-seg__btn" data-gfx-quality="high" aria-pressed="true" data-i18n="gfx_high">Altos</button>
                </div>
                <div class="pause-quick-toggles" role="group" aria-label="Preferencias gráficas rápidas">
                  <button type="button" class="pause-quick-chip" role="switch" aria-checked="true" data-gfx-toggle="shadows" data-i18n="quick_shadows">Sombras</button>
                  <button type="button" class="pause-quick-chip" role="switch" aria-checked="true" data-gfx-toggle="bloom" data-i18n="quick_bloom">Bloom</button>
                  <button type="button" class="pause-quick-chip" role="switch" aria-checked="true" data-gfx-toggle="colorGrading" data-i18n="quick_grade">Etalonaje</button>
                </div>
              </div>
            </div>
            <div class="pause-actions">
              <span class="ds-btn--parchment-wrap">
                <button type="button" class="ds-btn--parchment" id="btn-pause-resume" data-i18n="pause_resume">✦ Continuar ✦</button>
              </span>
              <button type="button" class="ds-btn" style="width:100%;" id="btn-pause-studio" data-i18n="pause_studio">✦ Campo de Pruebas</button>
              <button type="button" class="ds-btn" style="width:100%;" id="btn-pause-mute"></button>
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-pause-quit" data-i18n="pause_quit">Volver al Santuario</button>
            </div>
          </div>
          <div class="pause-view pause-view--arsenal" id="pause-view-arsenal" role="tabpanel" aria-labelledby="pause-tab-arsenal" hidden>
            <div class="pause-arsenal-list" id="pause-arsenal-list"></div>
          </div>
        </div>
      </div>

      <!-- Pantalla Editorial de Derrota / Victoria -->
      <div id="screen-gameover" class="ceremony-stage" data-open="false" data-outcome="defeat" role="dialog" aria-modal="true" aria-labelledby="gameover-title">
        <div class="ceremony-card">
          <img id="gameover-portrait" class="ceremony-portrait" src="/portraits/vaelen.webp" alt="" aria-hidden="true" />
          <div class="ceremony-eyebrow" id="gameover-eyebrow">✦ Vigilia Extinta ✦</div>
          <h2 id="gameover-title" class="ceremony-title ceremony-title--defeat">Ceniza Dispersa</h2>
          <p class="ceremony-subtitle" id="gameover-subtitle"></p>
          <div class="ceremony-stats tabular" id="gameover-kpis"></div>
          <div class="damage-breakdown" id="gameover-damage-breakdown" hidden></div>
          <div class="ceremony-actions">
            <button type="button" class="ds-btn" id="btn-over-menu" data-i18n="over_btn_menu">Volver al Santuario</button>
            <button type="button" class="ds-btn" id="btn-over-endless" data-i18n="over_btn_endless" hidden>Seguir en Modo Infinito</button>
            <span class="ds-btn--parchment-wrap">
              <button type="button" class="ds-btn--parchment" id="btn-over-retry">✦ Intentar de Nuevo ✦</button>
            </span>
          </div>
        </div>
      </div>

      <!-- Pantalla de Carga Manuscrita — «Pergamino Iluminado: El Perihelio» (Alternativa B) -->
      <div id="screen-loading" class="codex-loading codex-loading--parchment" data-open="false" data-ready="false" role="status" aria-live="polite" aria-label="Cargando expedición">
        <div class="codex-folio">
          <div class="codex-folio__corner codex-folio__corner--tl" aria-hidden="true"></div>
          <div class="codex-folio__corner codex-folio__corner--tr" aria-hidden="true"></div>
          <div class="codex-folio__corner codex-folio__corner--bl" aria-hidden="true"></div>
          <div class="codex-folio__corner codex-folio__corner--br" aria-hidden="true"></div>

          <div class="codex-folio__masthead" aria-hidden="true">
            <span class="codex-folio__ornament">✦</span>
            <span class="codex-folio__brand">Solsticio</span>
            <span class="codex-folio__ornament">✦</span>
          </div>

          <div class="codex-folio__grid">
            <figure class="codex-diagram" aria-hidden="true">
              <svg class="codex-diagram__svg" viewBox="0 0 290 206" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <radialGradient id="periParchmentSun" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#9E7432" stop-opacity="0.42" />
                    <stop offset="60%" stop-color="#9E7432" stop-opacity="0.12" />
                    <stop offset="100%" stop-color="#9E7432" stop-opacity="0" />
                  </radialGradient>
                  <radialGradient id="periWaxGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#8F2426" stop-opacity="0.72" />
                    <stop offset="55%" stop-color="#B04028" stop-opacity="0.28" />
                    <stop offset="100%" stop-color="#8F2426" stop-opacity="0" />
                  </radialGradient>
                </defs>

                <!-- Anillo graduado de astrolabio medieval en tinta obsidiana -->
                <circle cx="145" cy="103" r="82" stroke="#1E1815" stroke-opacity="0.58" stroke-width="1" />
                <circle cx="145" cy="103" r="76" stroke="#1E1815" stroke-opacity="0.34" stroke-width="0.8" stroke-dasharray="2 3" />
                <line x1="20" y1="103" x2="270" y2="103" stroke="#1E1815" stroke-opacity="0.28" stroke-width="0.8" />
                <line x1="176" y1="18" x2="176" y2="188" stroke="#1E1815" stroke-opacity="0.24" stroke-width="0.8" stroke-dasharray="2 4" />

                <!-- Órbita elíptica completa -->
                <ellipse cx="136" cy="103" rx="92" ry="52" stroke="#1E1815" stroke-opacity="0.72" stroke-width="1.2" />
                <ellipse cx="136" cy="103" rx="96" ry="56" stroke="#9E7432" stroke-opacity="0.35" stroke-width="0.75" stroke-dasharray="3 4" />

                <!-- Arco carmesí incandescente acercándose al Perihelio (derecha) -->
                <path d="M 206 67 A 92 52 0 0 1 206 139" stroke="#8F2426" stroke-width="2.2" stroke-linecap="round" />
                <path d="M 218 80 A 92 52 0 0 1 218 126" stroke="#B5382C" stroke-width="2.6" stroke-linecap="round" />

                <!-- Sol Eclipsado (foco derecho) con rayos grabados -->
                <circle cx="176" cy="103" r="38" fill="url(#periParchmentSun)" />
                <g stroke="#9E7432" stroke-width="1" stroke-linecap="round" opacity="0.82">
                  <line x1="176" y1="71" x2="176" y2="80" />
                  <line x1="176" y1="126" x2="176" y2="135" />
                  <line x1="144" y1="103" x2="153" y2="103" />
                  <line x1="199" y1="103" x2="208" y2="103" />
                  <line x1="154" y1="81" x2="160" y2="87" />
                  <line x1="192" y1="119" x2="198" y2="125" />
                  <line x1="198" y1="81" x2="192" y2="87" />
                  <line x1="160" y1="119" x2="154" y2="125" />
                </g>
                <circle cx="176" cy="103" r="16" fill="#1C1714" stroke="#9E7432" stroke-width="1.8" />
                <path d="M180 88 A15 15 0 0 1 180 118 A11 15 0 0 0 180 88 Z" fill="#C89B54" fill-opacity="0.72" />

                <!-- Punto de Afelio (izquierda, apagado) -->
                <circle cx="44" cy="103" r="4" fill="#1C1714" stroke="#DDD1BC" stroke-width="1" />
                <text x="26" y="96" fill="#3A2F27" font-family="Cinzel, serif" font-size="8" font-weight="600" letter-spacing="1.2" text-anchor="middle" data-i18n="load_svg_aphelion">AFELIO</text>

                <!-- Punto de Perihelio (derecha, lacre carmesí ardiente) -->
                <g class="codex-diagram__peri">
                  <circle cx="228" cy="103" r="17" fill="url(#periWaxGlow)" />
                  <path d="M228 88 C234 94 235 101 228 112 C221 101 222 94 228 88 Z" fill="#8F2426" fill-opacity="0.28" />
                  <circle cx="228" cy="103" r="5" fill="#8F2426" stroke="#D49A42" stroke-width="1.5" />
                </g>

                <!-- Rótulos manuscritos -->
                <text x="128" y="106" fill="#1C1714" font-family="Cinzel, serif" font-size="8.5" font-weight="700" letter-spacing="1.5" text-anchor="middle" data-i18n="load_svg_solstice">SOLSTICIO</text>
                <text x="244" y="65" fill="#8F2426" font-family="Cinzel, serif" font-size="9" font-weight="700" letter-spacing="1.4" text-anchor="middle" data-i18n="load_svg_perihelion">PERIHELIO</text>
                <text x="244" y="76" fill="#5A2A24" font-family="EB Garamond, serif" font-style="italic" font-size="8.5" text-anchor="middle" data-i18n="load_svg_sub">mínima distancia · máximo ardor</text>
                <text x="145" y="198" fill="#4A3E34" font-family="Cinzel, serif" font-size="7.5" letter-spacing="2" text-anchor="middle" data-i18n="load_svg_fig">FIG. IV · CÓDICE DE LOS PORTADORES</text>
              </svg>
            </figure>

            <div class="codex-text">
              <div class="codex-text__eyebrow" data-i18n="load_eyebrow">✦ Tratado del Eclipse · Folio IV ✦</div>
              <h2 class="codex-text__title" data-i18n="load_title">El Perihelio</h2>
              <p class="codex-text__para" data-i18n-html="load_para1">
                <span class="codex-dropcap" aria-hidden="true">P</span>erihelio llaman los escribas al punto de la órbita donde un astro roza al Sol y arde con máxima furia. Cuando el Eclipse detuvo el cielo, solo los <strong>Portadores de Ceniza</strong> lograron templar su sangre para canalizar ese instante.
              </p>
              <p class="codex-text__para codex-text__para--lore" data-i18n="load_para2">
                Al abatir a las legiones del Solsticio, estos héroes acercan su espíritu a la corona solar hasta quebrar el límite mortal y desatar su arte definitivo.
              </p>
            </div>
          </div>

          <div class="codex-footer">
            <div class="codex-progress" aria-hidden="true">
              <div class="codex-progress__fill" id="loading-progress-fill"></div>
            </div>
            <div class="codex-footer__meta">
              <span class="codex-footer__status" id="loading-status">Consagrando la Catedral...</span>
              <span class="codex-footer__hero" id="loading-hero-tag"></span>
            </div>
          </div>
        </div>
      </div>
    </main>
  `;
}
