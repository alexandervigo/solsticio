# DESIGN_BRIEF — Solsticio *(by inception estudio)*

## 1. Identidad del Proyecto
- **Nombre oficial:** **Solsticio** (*by inception estudio*)
- **Género:** Roguelike de supervivencia (*bullet-heaven* estilo *Vampire Survivors*) con estética gótico-alquímica inspirada en *Dark Souls III*.
- **Plataforma:** Web (Vite + TypeScript + HTML5 Canvas 2D + Web Audio API), 100% jugable en escritorio (teclado) y móvil/tablet (táctil), sin GPU dedicada obligatoria.

## 2. Relevamiento de Fases Reales de Producción de Videojuegos
Para evitar iteraciones desordenadas, el desarrollo de **Solsticio** sigue el pipeline real de producción de un estudio indie:

1. **Fase 1 — Pre-producción & GDD (Completada):**
   - Definición del núcleo jugable (*core loop*), 3 arquetipos, 6 armas + 3 evoluciones, 6 reliquias pasivas, oleadas, mini-jefes, Jefe Final (*Arconte del Solsticio*) y Modo Infinito.
   - Dirección de arte gótico-alquímica (*Ash & Cinder*, tipografía serif `Cinzel` + `EB Garamond`, sigilos SVG monocromos).
2. **Fase 2 — Vertical Slice / Prototipo Jugable (Completada):**
   - Motor Canvas 2D a 60+ FPS, física de colisiones, spawn director, sistema de XP/level-up, guardado local (`localStorage`), degradación sin GPU (Tier 0/1/2).
3. **Fase 3 — Producción de Arte, Personajes y Entorno (En curso — Upgrade v2):**
   - Reemplazo de matrices pixel-art diminutas por **ilustraciones dark-fantasy de alta resolución (`256×256` WebP con transparencia real)** pintadas en un estilo unificado estilo *Dark Souls III* / *Hades*, renderizadas a **escala heroica legible (`76–150 px`)** con animación orgánica de respiración/paso (*bobbing + squash & stretch*), sombras proyectadas y destellos de impacto.
   - Retratos reales de cada héroe integrados en las cartas de selección del menú.
4. **Fase 4 — Diseño Sonoro Real (Pendiente / Siguiente iteración):**
   - Reemplazo del sintetizador procedural actual por **samples reales grabados (CC0 / foley)** de corte de acero, impactos metálicos/orgánicos, magia arcana, campanas de catedral y música ambiental orquestal oscura.
5. **Fase 5 — Game Feel, Balanceo y Contenido (Siguiente):**
   - Ajuste fino de curvas de dificultad, *hit-stop*, telegrafiado de ataques de jefe, más escenarios/biomas y progresión meta ampliada.
6. **Fase 6 — QA, Optimización y Release:**
   - Pruebas cross-browser/móvil, auditoría de rendimiento sin GPU, empaquetado final y despliegue (itch.io / Vercel / web).

## 3. Dirección de Arte y Sistema de Diseño
- **Paleta:** Hollín `#0A0A0C`, Obsidiana `#111115`, Pergamino `#E6DFD3`, Ceniza `#9C9488`, Bronce/Brasa `#C89B54`, Sangre Seca `#8F2426`, Jade Espectral `#5B9A8B`.
- **Tipografías:** `Cinzel` (títulos, botones, HUD) + `EB Garamond` (descripciones y lore), autoalojadas WOFF2.
- **Tokens y Componentes:** `src/styles/tokens.css`, `src/styles/components.css`, `src/ui/icons.ts`.
- **Assets de Personajes:** `public/sprites/*.webp` (`vaelen`, `lyra`, `kael`, `wisp`, `acolyte`, `golem`, `cultist`, `boss`).

## 4. Pantalla Principal — Dirección de Arte Aprobada (Remake Fase 1)
- **Alternativa elegida:** **Alternativa A — "Catedral del Eclipse"** (Dark Souls III / Elden Ring, Monumental & Atmosférica).
- **Key Art:** `public/art/title_cathedral_eclipse.webp` (1344×756 WebP optimizado, 166 KB).
- **Composición y movimiento:** Key Art 16:9 a pantalla completa con respiración lenta (*Ken Burns*), brasas y cenizas en vivo sobre Canvas 2D (`#title-embers-canvas`, Tier 0 sin WebGL), titular esculpido en pergamino/oro anclado en el tercio inferior-central dejando el Eclipse y las bóvedas libres arriba, prompt limpio sin caja y alternativa estática bajo `prefers-reduced-motion`.
- **Audio:** `/audio/music/menu.mp3` vía instancia única `HTMLAudioElement` con fade-in sincronizado al primer gesto sin cortes al pasar al selector.

## 5. Selector de Personaje — Dirección de Arte Aprobada (Fase 1)
- **Alternativa elegida:** **Alternativa A — "Pilares del Santuario"** (Verticalidad Monumental).
- **Jerarquía:** Encabezado editorial compacto en una franja superior (sin repetir el logo gigante ni el lore largo de la pantalla de título) para devolver ~180 px verticales a los 3 pilares (`clamp(460px, 64vh, 650px)` en escritorio).
- **Contenido de cada pilar:** Numeral romano (`I`, `II`, `III`), retrato vertical dominante (`object-position: center 10%`), Nombre (`Cinzel`), Epíteto (`EB Garamond` itálica) y firma mínima del arma inicial. **Sin bloque de stats numéricas.**
- **Foco y accesibilidad:** El pilar seleccionado se expande (`flex-grow: 1.45`), enciende doble marco pergamino + halo superior en su color de acento (`#C89B54` / `#5B9A8B` / `#8F2426`) y atenúa a los demás. En `prefers-reduced-motion: reduce`, cambio instantáneo sin zoom ni desplazamiento.

## 6. Cromatismo Reactivo por Héroe, Zócalo de 3 Columnas y HUD Temático (Fase 1 Aprobada)
- **Alternativa elegida:** **Alternativa A — "Zócalo Editorial de 3 Columnas"**.
- **Fondo dinámico del selector (`#screen-start[data-char]`):** el brochazo diagonal izquierdo, la cuña geométrica inferior, el anillo orbital derecho y el marco del CTA transicionan suavemente (`450 ms`) a **Dorado** (`#C89B54` — Vaelen), **Verde Jade** (`#3DA388` — Lyra) o **Rojo Carmesí** (`#A61F26` — Kael).
- **Redistribución del pie:** franja horizontal de 3 columnas (`1fr auto 1fr`) alineada al tríptico: Izquierda = 4 KPIs con jerarquía etiqueta/valor tabular (`Tiempo`, `Bajas`, `Victorias`, `Oro`); Centro = CTA `✦ Iniciar Expedición ✦` con aire lateral; Derecha = 4 cápsulas `kbd` escaneables (`WASD`, `ESPACIO`, `Q`, `ESC`).
- **HUD in-game temático (`#hud[data-char]`):** barra de XP superior, barra de estamina, badge `NV`, línea del cronómetro, bordes de armas/reliquias y foco de controles adoptan el color del héroe activo (manteniendo la barra de HP en rojo vital legible).

## 7. Transición Portada → Selector ("Portones del Eclipse") y Estado Sin Preselección (Fase 1 Aprobada)
- **Alternativa elegida:** **Alternativa A — "Portones del Eclipse"**.
- **Mecánica:** al pulsar cualquier tecla o clic en la portada, `#screen-start` se monta inmediatamente detrás mientras la portada se parte verticalmente en 2 hojas de catedral (`.title-gate--left` / `.title-gate--right`) con filo de luz pergamino y un anillo de Eclipse expansivo (`.title-gate__seal`) en el centro (`720 ms`), revelando los 3 pilares elevándose escalonados (`I` → `II` → `III`).
- **Sin preselección:** al entrar al selector (`data-char="none"`), ninguno de los 3 héroes está seleccionado, el fondo arranca en ceniza neutra y el CTA muestra `✦ Elige un Arquetipo ✦` deshabilitado hasta el primer clic en un héroe. En `prefers-reduced-motion: reduce`, crossfade directo sin portones.

## 8. Tutorial de Primera Expedición y Selector de Mejoras Diferible (Defaults Aprobados)
- **Tutorial inicial (`#screen-tutorial`):** placa editorial compacta de una sola vista sobre fondo velado, mostrada automáticamente solo en la primera expedición (`save.tutorialSeen = false`, omitida en Campo de Pruebas) con el juego pausado. Resume Movimiento (`WASD`/Joystick), Esquive (`Espacio`/`ESQ`), Perihelio (`Q`/`ULT`) y Mejoras (`1`/`2`/`3`/`Tab`), con CTA pergamino `✦ Comenzar Vigilia ✦`.
- **Ocultar y reabrir mejoras (`#btn-levelup-hide` + `#btn-hud-pending-upgrade`):** botón dentro del selector de subida de nivel para ocultarlo y reanudar el combate sin perder las cartas sorteadas ni el nivel ganado. Mientras está oculto, las nuevas subidas de nivel o cofres se acumulan en un contador sin interrumpir el movimiento, y un botón destacado en la zona superior-central del HUD (`✦ Mejora lista (N) [Tab] ✦`, teñido con el color del héroe) permite reabrir el menú en cualquier momento y reclamar todas las mejoras en cadena.

## 9. Diálogo Cinematográfico del Jefe Final (Fase 1 Aprobada)
- **Alternativa elegida:** **Alternativa A — "Subtítulo Litúrgico Cinematográfico"**.
- **Composición:** dentro de las bandas letterbox 2.39:1, el nombre `ARCONTE DEL SOLSTICIO` (`Cinzel`) y las 4 frases del monólogo en `EB Garamond` itálica (`#E6DFD3`, `max-width: 54ch`) hacen crossfade suave (`420 ms`, `opacity` + `translateY(6px)`, estático en `prefers-reduced-motion`) sobre un degradado hollín sutil sin caja dura, con botón discreto `Omitir [Espacio]` en esquina inferior derecha.
- **Audio y sincronización:** voz solemne en español (`public/audio/sfx/boss_intro_voice.wav`) reproducida vía Web Audio con reverb de catedral y *ducking* automático de `boss1.mp3` mientras habla; la duración de la cinemática 3D multi-ángulo acompaña todo el monólogo.

## 10. Relicario de Sangre, Pantalla Completa, Cursor Inmersivo y Epílogo de Victoria (Fase 0 + Fase 1 Alternativa A Aprobada)
- **Cursor inmersivo:** `cursor: none` sobre el lienzo exclusivamente durante combate activo con mouse (cuando se dibuja la retícula gótica), devolviendo el cursor del sistema en menús, pausa, mejoras, cinemáticas y Campo de Pruebas.
- **Botón Pantalla Completa (PC + Móvil):** accesible en portada, selector y HUD in-game junto a Sonido/Pausa; en Android/Chrome dispara `requestFullscreen()` + intento de `screen.orientation.lock('landscape')`, y en iOS Safari guía brevemente hacia *Agregar a inicio* manteniendo `100dvh`.
- **Vida en Corazones (*Relicario de Sangre*):** corazones góticos facetados en SVG dinámicos por bloques de `20 HP` (lleno en sangre seca esmaltada con brillo superior, medio partido vertical con filo dorado, vacío en obsidiana agrietada), micro-sacudón al recibir daño (`180 ms`, solo `transform`), latido crítico bajo `1.5` corazones y cifra tabular discreta al lado.
- **Cinemática y Cartel de Victoria (*Epílogo Cinematográfico*):** al caer el Arconte, su cuerpo 3D colapsa y permanece tendido en el suelo exhalando brasas; la cámara 3D gira suavemente (~`2.5 s`) a un plano heroico 3/4 mirando al héroe en primer plano con el Arconte caído al fondo; luego aparece sutilmente el cartel rediseñado en composición asimétrica lateral con velo degradado (`hollín → transparente`) que deja visible el cuadro 3D vivo, con fallback estático en `prefers-reduced-motion`.

## 11. Hub Dashboard Interactivo — "Mesa de Planeación Medieval" (Fase 1 Aprobada)
- **Concepto:** Al entrar al Hub, el jugador llega primero a una **Mesa de Planeación Medieval** gótico-alquímica (vista raíz `table`) con los módulos repartidos sobre el tablero — los 4 pilares de arquetipos **no** se despliegan de entrada, sino al hacer clic en el módulo **Arquetipos** de la mesa.
- **Elementos repartidos sobre la mesa:**
  1. **Arquetipos (Carta protagonista izquierda):** muestra el sello vacío (*«Ningún arquetipo juramentado»*) al entrar, o el retrato y resumen del héroe elegido; al hacer clic abre el selector completo de 4 pilares mejorados.
  2. **Santuario (Módulo superior derecho):** resumen de bendiciones activas y oro; al hacer clic abre el altar de mejoras permanentes.
  3. **Ajustes (Módulo inferior derecho):** estado de audio y perfil gráfico; al hacer clic abre el panel integrado de Música, SFX, Silencio y Calidad Gráfica.
- **Cabecera y navegación:** franja única con `✦ Solsticio`, navegación directa (`Mesa` · `Arquetipos` · `Santuario` · `Ajustes`), Oro, `Pruebas` y `Pantalla completa`.
- **Banda inferior estructurada (siempre visible):** izquierda **Estadísticas** (Tiempo, Bajas, Victorias, Oro), centro **CTA `✦ Comenzar Expedición ✦`** (deshabilitado sin héroe con disclaimer explícito *«Primero debés elegir un personaje»*), derecha **Controles** (`WASD`, `Mouse`, `Espacio`, `Q`, `Esc`).

## 12. Carrusel de Arquetipos («Galería del Panteón») y Nuevo Héroe: Jayce (Fase 1 Aprobada)
- **Alternativa elegida:** **Alternativa A — «Galería del Panteón»** (Carrusel de Pilares Monumentales).
- **Mecánica del carrusel:** pista horizontal con foco centrado en el arquetipo activo (hasta 3 pilares monumentales visibles con aire en escritorio, 1 pilar protagonista en móvil), flechas laterales góticas (`‹` / `›`), navegación por teclado (`←`/`→`), arrastre/swipe y franja inferior de sellos romanos (`I · II · III · IV · V`) para salto directo. En `prefers-reduced-motion: reduce`, cambio instantáneo sin desplazamiento animado.
- **Nuevo Arquetipo — Jayce (*Soberano del Relámpago*):** guerrero ateniense con lanza monumental y poder eléctrico, acento Azul Eléctrico Cenizo (`#5FA8E8` / `#9BD4FF`) + Bronce Ateniense (`#C49A52`), retratos `public/portraits/jayce.webp` y `public/portraits/jayce_selected.webp`, dash de embestida eléctrica (*Acometida Fulminante*), 5 armas exclusivas y definitiva *EXCELSIOR*.

## 13. Sección de Ajustes Gráficos — «Códice de Calibración» (Fase 1 Alternativa A Aprobada)
- **Alternativa elegida:** **Alternativa A — «Códice de Calibración»**.
- **Estructura (2 columnas equilibradas en `#panel-settings`):**
  - **Columna izquierda:** *Audio de la Vigilia* (sliders Música/SFX + Silenciar) + *Perfil Gráfico* (`Bajos · Medios · Altos` + estado automático `Personalizado` y botón *Restaurar perfil*).
  - **Columna derecha:** *Preferencias Visuales Individuales* — 6 interruptores góticos (`role="switch"`) con sello de bronce, descripción de 1 línea en `EB Garamond` y píldora de costo (`Bajo / Medio / Alto`): *Sombras suaves*, *Resplandor emisivo (Bloom)*, *Etalonaje cinematográfico*, *Niebla atmosférica*, *Modelos HD*, *Desenfoque de movimiento* (OFF por defecto y bloqueado con `prefers-reduced-motion`).
- **Ajustes acoplados al perfil (`Bajos / Medios / Altos`):** Ruido procedural, Mapas de normales y rugosidad (PBR), Oclusión ambiental de contacto y Barniz transparente (`clearcoat`) selectivo en vidrio/gemas en Altos. Reflejo planar descartado en favor de IBL PBR (`environmentMap`).
- **Sincronización y degradación:** sincronización en vivo con `Renderer3D` (combate), `HubTable3D` (Mesa 3D) y menú de Pausa compacto (Audio + Perfil + 3 toggles rápidos: *Sombras*, *Bloom*, *Etalonaje*). En Tier 0 (sin WebGL acelerado), controles 3D bloqueados con aviso explícito manteniendo Audio y accesibilidad 100 % funcionales.

## 14. Refinamiento Mobile, Santuario Sin Cards y Códice de Carga «Perihelio» (Alternativa A — «Folio del Astrónomo» Aprobada)
- **Mesa 3D en móvil:** se ocultan los 3 carteles flotantes redundantes (`.table-pins-layer`) en dispositivos táctiles y viewports compactos para mantener solo la topbar limpia y la Mesa 3D despejada.
- **Selector de Arquetipos limpio:** sin card contenedora de fondo ni barra de encabezado (*«Galería del Panteón»*), mostrando únicamente el carrusel de héroes y los sellos de paginación a máxima altura vertical.
- **Santuario modular sin cards (`.sanctuary-ledger`):** grilla editorial de 2×2 (1 columna en vertical) separada únicamente por filetes de `1px`, mostrando por fila: icono, título + efecto breve, nivel `0/5` con 5 rombos rúnicos y botón compacto de coste en oro (`◈`).
- **Pantalla de carga manuscrita (`#screen-loading` — Alternativa B «Pergamino Iluminado»):** lámina de pergamino envejecido (`#EDE2CD` → `#CCB893`) enmarcada en hollín obsidiana (`#0A0A0C`), con grabado astronómico SVG en tinta oscura y lacre carmesí (`#8F2426`) mostrando la órbita elíptica, el Solsticio eclipsado, Afelio y el punto ardiente del **Perihelio**; capitular `P` iluminada y texto de lore centrado en los **Portadores de Ceniza** capaces de canalizar ese instante solar como su arte definitivo. Sincronizada con la inicialización real de `Renderer3D`, con fallback estático en `prefers-reduced-motion` y 100% SVG/CSS (Tier 0).
