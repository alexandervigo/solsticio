import { renderIcon } from './icons';

export function buildAppShellHtml(): string {
  return `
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
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-hud-studio" title="Abrir Campo de Pruebas en vivo">Pruebas</button>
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
                <span>ESQ</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Indicador direccional de Jefe fuera de pantalla -->
        <div id="boss-indicator" class="boss-indicator" hidden aria-hidden="true">
          <div class="boss-indicator__arrow" id="boss-indicator-arrow"></div>
          <div class="boss-indicator__badge">
            ${renderIcon('skull', 15)}
            <span class="boss-indicator__dist tabular" id="boss-indicator-dist">0m</span>
          </div>
        </div>

        <!-- Indicador direccional de Altar de Ceniza fuera de pantalla -->
        <div id="altar-indicator" class="altar-indicator" hidden aria-hidden="true">
          <div class="altar-indicator__badge">
            ${renderIcon('altar', 15)}
            <span class="boss-indicator__dist tabular" id="altar-indicator-dist">0m</span>
          </div>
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
      <div id="ult-banner" class="ult-banner" data-open="false" data-char="vaelen" aria-hidden="true">
        <div class="ult-banner__inner">
          <div class="ult-banner__cutin">
            <img id="ult-banner-portrait" class="ult-banner__portrait" src="/portraits/vaelen.webp" alt="" decoding="async" />
          </div>
          <div class="ult-banner__copy">
            <div class="ult-banner__eyebrow">✦ CENIT DEL PERIHELIO ✦</div>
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
      <button type="button" id="btn-boss-intro-skip" class="boss-intro-skip" hidden aria-label="Omitir cinemática del jefe">
        Omitir <kbd>ESPACIO</kbd>
      </button>

      <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>

      <!-- Panel Flotante: Campo de Pruebas (Studio Sandbox en vivo) -->
      <aside id="studio-drawer" class="studio-drawer" data-open="false" aria-label="Campo de Pruebas">
        <div class="studio-drawer__head">
          <span class="studio-drawer__title">✦ Campo de Pruebas</span>
          <button type="button" class="studio-chip" id="btn-studio-close" aria-label="Cerrar Campo de Pruebas">✕</button>
        </div>

        <div class="studio-group">
          <span class="studio-group__label">Cambiar Héroe en vivo</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" data-dbg-hero="vaelen">Vaelen</button>
            <button type="button" class="studio-chip" data-dbg-hero="lyra">Lyra</button>
            <button type="button" class="studio-chip" data-dbg-hero="kael">Kael</button>
            <button type="button" class="studio-chip" data-dbg-hero="tsuki">Tsuki</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label" id="studio-skins-label">Skins de Vaelen</span>
          <div class="studio-grid studio-grid--3" id="studio-skins-grid"></div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label">Probar Animaciones</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-roll">Probar Roll</button>
            <button type="button" class="studio-chip" id="btn-dbg-attack">Probar Ataque</button>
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

        <div class="studio-group">
          <span class="studio-group__label">Herramientas</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-god">Invencible: OFF</button>
            <button type="button" class="studio-chip" id="btn-dbg-clear">Limpiar Arena</button>
            <button type="button" class="studio-chip" id="btn-dbg-ult">Cargar Ultimate [Q]</button>
            <button type="button" class="studio-chip" id="btn-dbg-altar">Invocar Altar</button>
            <button type="button" class="studio-chip" id="btn-dbg-lowhp" style="grid-column: span 2;">Vida Crítica (Viñeteado)</button>
          </div>
        </div>

        <div class="studio-group">
          <span class="studio-group__label">Eventos de Jefe y Rituales</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-ritual">3 Pilares (V·M·R)</button>
            <button type="button" class="studio-chip" id="btn-dbg-portal">Portal en Llamas</button>
            <button type="button" class="studio-chip" id="btn-dbg-bossintro">Intro + Zona Jefe</button>
            <button type="button" class="studio-chip" id="btn-dbg-bossphase2">Jefe Fase II</button>
          </div>
        </div>

        <div class="studio-group" style="margin-bottom:0;">
          <span class="studio-group__label">Ver Pantallas y Eventos</span>
          <div class="studio-grid">
            <button type="button" class="studio-chip" id="btn-dbg-lvl">Subir Nivel</button>
            <button type="button" class="studio-chip" id="btn-dbg-chest">Cofre / Botín</button>
            <button type="button" class="studio-chip" id="btn-dbg-pause">Ver Pausa</button>
            <button type="button" class="studio-chip" id="btn-dbg-death">Ver Muerte</button>
            <button type="button" class="studio-chip" id="btn-dbg-victory" style="grid-column: span 2;">✦ Ver Victoria (Solsticio)</button>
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
          <span class="title-stage__edition">Catedral de Ceniza · Acto I</span>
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
            <span class="title-enter-btn__text">✦ Pulsa cualquier tecla o haz clic para entrar ✦</span>
            <span class="title-enter-btn__line title-enter-btn__line--right" aria-hidden="true"></span>
          </button>
        </div>
      </section>

      <!-- Pantalla de Inicio Full-Bleed (Estética Editorial Metaphor × DS3) -->
      <div id="screen-start" class="start-stage" data-char="none" role="dialog" aria-modal="true" aria-labelledby="game-title" hidden>
        <div class="start-backdrop" aria-hidden="true">
          <div class="start-backdrop__slash"></div>
          <svg class="start-backdrop__svg" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" fill="none">
            <circle cx="720" cy="40" r="190" stroke="rgba(230,222,200,0.16)" stroke-width="1"/>
            <circle class="start-backdrop__orbit" cx="1180" cy="240" r="280" stroke-width="1.2"/>
            <circle cx="1180" cy="240" r="220" stroke="rgba(230,222,200,0.08)" stroke-width="1" stroke-dasharray="6 8"/>
            <path d="M0 820V510l26-72 26 72v-50l18-92 18 92v32l24-138 24 138v45l22-64 22 64v110l30-42 30 42v175H0Z" fill="#070709" opacity="0.88"/>
            <path d="M1440 820V540l-28-88-28 88v-36l-22-118-22 118v44l-26-74-26 74v102l-32-52-32 52v170h242Z" fill="#070709" opacity="0.82"/>
            <path class="start-backdrop__wedge" d="M0 640L190 820H90L0 730V640Z"/>
          </svg>
        </div>

        <div class="start-inner">
          <div class="title-topbar">
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-start-studio">✦ Campo de Pruebas</button>
            </div>
            <div class="audio-menu-wrap">
              <button type="button" class="ds-btn ds-btn--quiet ds-btn--fs" id="btn-start-fullscreen" aria-label="Pantalla completa" aria-pressed="false" title="Pantalla completa">
                ${renderIcon('fullscreen', 15)}
              </button>
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-start-audio" aria-expanded="false" aria-controls="start-audio-popover">
                Ajustes
              </button>
              <button type="button" class="ds-btn ds-btn--quiet" id="btn-start-mute"></button>
              <div id="start-audio-popover" class="audio-popover" hidden>
                <div class="audio-slider-row">
                  <label class="audio-slider-label" for="vol-start-music">
                    <span>Música</span>
                    <strong class="tabular" id="vol-start-music-val">45%</strong>
                  </label>
                  <input type="range" id="vol-start-music" class="ds-range" min="0" max="100" value="45" />
                </div>
                <div class="audio-slider-row">
                  <label class="audio-slider-label" for="vol-start-sfx">
                    <span>Efectos (SFX)</span>
                    <strong class="tabular" id="vol-start-sfx-val">75%</strong>
                  </label>
                  <input type="range" id="vol-start-sfx" class="ds-range" min="0" max="100" value="75" />
                </div>
                <div class="quality-group">
                  <div class="audio-slider-label">
                    <span>Gráficos</span>
                    <strong class="quality-hint" data-gfx-hint>Bloom · Sombras HD</strong>
                  </div>
                  <div class="quality-seg" role="group" aria-label="Calidad gráfica">
                    <button type="button" class="quality-seg__btn" data-gfx-quality="low" aria-pressed="false">Bajos</button>
                    <button type="button" class="quality-seg__btn" data-gfx-quality="medium" aria-pressed="false">Medios</button>
                    <button type="button" class="quality-seg__btn" data-gfx-quality="high" aria-pressed="true">Altos</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <header class="title-hero title-hero--compact">
            <div class="choreo-lead title-hero__head">
              <span class="title-hero__eyebrow">✦ Solsticio ✦</span>
              <h1 id="game-title" class="title-display title-display--compact">Elige tu Arquetipo</h1>
            </div>
            <div class="choreo-support">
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
                <div class="sanctuary-scope__title">Bendiciones Globales · Se aplican a todos los arquetipos (Vaelen · Lyra · Kael · Tsuki)</div>
                <div class="sanctuary-scope__preview" id="sanctuary-active-preview"></div>
              </div>
              <span class="hud-stat hud-stat--gold tabular" id="start-gold-pill"></span>
            </div>
            <div class="card-grid card-grid--two" id="meta-grid"></div>
          </section>

          <footer class="start-footer choreo-cta">
            <div class="start-footer__grid">
              <div class="quiet-records tabular" id="start-records" aria-label="Récords del Santuario"></div>

              <div class="start-footer__cta">
                <span class="ds-btn--parchment-wrap">
                  <button type="button" class="ds-btn--parchment" id="btn-play">✦ Iniciar Expedición ✦</button>
                </span>
              </div>

              <div class="controls-kbd" aria-label="Controles principales">
                <span class="controls-kbd__item"><kbd>WASD</kbd><span>Mover</span></span>
                <span class="controls-kbd__item"><kbd>MOUSE</kbd><span>Apuntar</span></span>
                <span class="controls-kbd__item"><kbd>ESPACIO</kbd><span>Esquive</span></span>
                <span class="controls-kbd__item"><kbd>Q</kbd><span>Ultimate</span></span>
                <span class="controls-kbd__item"><kbd>ESC</kbd><span>Pausa</span></span>
              </div>
            </div>
          </footer>
        </div>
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
            <button type="button" class="ds-btn levelup-hide-btn" id="btn-levelup-hide">
              ✦ Ocultar y seguir combatiendo <kbd>TAB</kbd>
            </button>
          </div>
          <div class="levelup-hints">Clic o teclas [1] [2] [3] para confirmar · [TAB] para ocultar</div>
        </div>
      </div>

      <!-- Cartel Tutorial de Primera Expedición -->
      <div id="screen-tutorial" class="tutorial-stage" data-open="false" data-char="vaelen" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <div class="tutorial-panel">
          <div class="title-crest">${renderIcon('eclipse', 28)}</div>
          <div class="eyebrow" id="tutorial-eyebrow">✦ Primera Vigilia ✦</div>
          <h2 id="tutorial-title" class="tutorial-title">Guía de Expedición</h2>
          <p class="tutorial-lead">Sobreviví a las oleadas del Eclipse, recolectá almas para forjar tu arsenal y encendé los pilares rituales.</p>

          <div class="tutorial-grid">
            <div class="tutorial-item">
              <div class="tutorial-item__keys"><kbd>WASD</kbd> + <kbd>MOUSE</kbd></div>
              <div class="tutorial-item__title">Movimiento y Apuntado</div>
              <p class="tutorial-item__desc">Desplazate con WASD y rotá hacia donde apuntes con el mouse (o joystick en táctil). Tus armas atacan automáticamente hacia esa dirección.</p>
            </div>
            <div class="tutorial-item">
              <div class="tutorial-item__keys"><kbd>ESPACIO</kbd> <span>o ESQ</span></div>
              <div class="tutorial-item__title">Esquive</div>
              <p class="tutorial-item__desc">Rueda con invulnerabilidad breve para cruzar proyectiles y salir de encierros.</p>
            </div>
            <div class="tutorial-item">
              <div class="tutorial-item__keys"><kbd>Q</kbd> <span>o ULT al 100%</span></div>
              <div class="tutorial-item__title">Perihelio (Ultimate)</div>
              <p class="tutorial-item__desc">Abatí enemigos para cargar la barra y desatá el poder definitivo de tu arquetipo.</p>
            </div>
            <div class="tutorial-item">
              <div class="tutorial-item__keys"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> · <kbd>TAB</kbd></div>
              <div class="tutorial-item__title">Subidas de Nivel</div>
              <p class="tutorial-item__desc">Elegí una mejora o pulsá <strong>Ocultar</strong> para seguir moviéndote y reabrirla luego sin perder niveles.</p>
            </div>
          </div>

          <div class="tutorial-cta">
            <span class="ds-btn--parchment-wrap">
              <button type="button" class="ds-btn--parchment" id="btn-tutorial-start">✦ Comenzar Vigilia ✦</button>
            </span>
          </div>
        </div>
      </div>

      <!-- Pantalla de Pausa Editorial Full-Bleed -->
      <div id="screen-pause" class="pause-stage" data-open="false" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div class="pause-panel">
          <div class="title-crest">${renderIcon('eclipse', 30)}</div>
          <div class="eyebrow" style="margin-top:4px;">✦ Vigilia Detenida ✦</div>
          <h2 id="pause-title" class="title-display" style="font-size:2.1rem;margin-top:4px;">Pausa</h2>
          <div class="pause-summary tabular" id="pause-summary"></div>
          <div class="pause-audio-box" aria-label="Control de volumen">
            <div class="audio-slider-row">
              <label class="audio-slider-label" for="vol-pause-music">
                <span>Música</span>
                <strong class="tabular" id="vol-pause-music-val">45%</strong>
              </label>
              <input type="range" id="vol-pause-music" class="ds-range" min="0" max="100" value="45" />
            </div>
            <div class="audio-slider-row">
              <label class="audio-slider-label" for="vol-pause-sfx">
                <span>Efectos (SFX)</span>
                <strong class="tabular" id="vol-pause-sfx-val">75%</strong>
              </label>
              <input type="range" id="vol-pause-sfx" class="ds-range" min="0" max="100" value="75" />
            </div>
            <div class="quality-group">
              <div class="audio-slider-label">
                <span>Gráficos</span>
                <strong class="quality-hint" data-gfx-hint>Bloom · Sombras HD</strong>
              </div>
              <div class="quality-seg" role="group" aria-label="Calidad gráfica">
                <button type="button" class="quality-seg__btn" data-gfx-quality="low" aria-pressed="false">Bajos</button>
                <button type="button" class="quality-seg__btn" data-gfx-quality="medium" aria-pressed="false">Medios</button>
                <button type="button" class="quality-seg__btn" data-gfx-quality="high" aria-pressed="true">Altos</button>
              </div>
            </div>
          </div>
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
}
