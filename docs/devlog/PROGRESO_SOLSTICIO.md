# Devlog de Producción — Solsticio *(by inception estudio)*

Registro cronológico completo de la evolución visual, técnica y de diseño de **Solsticio**, desde el primer prototipo jugable hasta la versión 3D estilizada actual.

Todas las capturas están organizadas en [`./screenshots/`](./screenshots/).

---

## Resumen de Evolución

| Etapa | Versión | Hito principal | Captura |
| :--- | :--- | :--- | :--- |
| 1 | `v1` | Primera interfaz (MVP con píldoras/tarjetas oscuras y Canvas 2D geométrico) | [01_v1_interfaz_inicial_mvp.png](./screenshots/01_v1_interfaz_inicial_mvp.png) |
| 2 | `v2` | Segunda interfaz: rediseño *Dark Souls III* (100% Serif `Cinzel` + `EB Garamond`, sigilos SVG sin emojis, HUD minimalista) | [02_v2_interfaz_dark_souls_serif.png](./screenshots/02_v2_interfaz_dark_souls_serif.png) |
| 3 | `v3` | Primer pase de sprites pixel-art + suelo de catedral + audio multicapa | [03_v3_sprites_pixel_art.png](./screenshots/03_v3_sprites_pixel_art.png) |
| 4 | `v4` | Rebranding a **Solsticio** (*by inception estudio*) + sprites ilustrados de alta resolución (`256×256` WebP) | [04_v4_sprites_ilustrados_combate.png](./screenshots/04_v4_sprites_ilustrados_combate.png) · [05_v4_selector_retratos_chicos.jpg](./screenshots/05_v4_selector_retratos_chicos.jpg) |
| 5 | `v5` | Poses reales de golpe/ataque 2D + primer tríptico de 3 columnas estilo *Metaphor* | [06_v5_sprites_pose_ataque.png](./screenshots/06_v5_sprites_pose_ataque.png) · [08_v6_selector_3_columnas_metaphor.jpg](./screenshots/08_v6_selector_3_columnas_metaphor.jpg) |
| 6 | `v6` | Salto a **3D Low-Poly en Three.js** (caminata y golpe articulados a 60 FPS + fallback 2D Tier 0) | [07_v6_salto_3d_lowpoly_lyra.png](./screenshots/07_v6_salto_3d_lowpoly_lyra.png) |
| 7 | `v7` | Pantalla editorial full-bleed (*Metaphor × DS3*) + 3D esculpido suave, pilares de catedral y suelo PBR | [09_v7_3d_esculpido_catedral_vaelen.png](./screenshots/09_v7_3d_esculpido_catedral_vaelen.png) |
| 8 | `v8` | Coreografía de animaciones (`emil-design-eng` + `choreograph`), inercia de movimiento y reconstrucción 3D de Vaelen y Lyra | [10_v8_vaelen_armadura_caballero_3d.png](./screenshots/10_v8_vaelen_armadura_caballero_3d.png) |
| 9 | `v9` | Acero gris metálico PBR (`PMREMGenerator`), VFX 3D de doble estela, claridad en Santuario y cartas diferenciadas | [11_v9_acero_pbr_y_vfx_guadana.png](./screenshots/11_v9_acero_pbr_y_vfx_guadana.png) |
| 10 | `v10` | Pantalla de **Subida de Nivel** oblicua (*Metaphor*) con transiciones reales de entrada/salida, indicador deslizante y **Orbes de Lyra con luz dinámica propia** | [12_v10_orbes_lyra_luz_propia_y_subida_nivel.png](./screenshots/12_v10_orbes_lyra_luz_propia_y_subida_nivel.png) |
| 11 | `v11` *(Actual)* | Retratos Concept Art a sangre completa en el selector + modelos 3D alineados (Vaelen con capa ocre-dorada, Lyra con capa verde-bosque y melena a los hombros, Kael con máscara plateada y frascos carmesí) | [14_v11_actual_pantalla_inicio_editorial.png](./screenshots/14_v11_actual_pantalla_inicio_editorial.png) · [13_v11_actual_vaelen_3d_capa_ocre.png](./screenshots/13_v11_actual_vaelen_3d_capa_ocre.png) |

---

## Detalle por Fase

### Fase 1 — Primera Interfaz (`v1`, MVP Inicial)
![Primera interfaz MVP](./screenshots/01_v1_interfaz_inicial_mvp.png)
- **Qué se construyó:** Motor completo roguelike estilo *Vampire Survivors* en Vite + TypeScript + Canvas 2D + Web Audio API (3 arquetipos, 6 armas + 3 evoluciones, 6 reliquias, oleadas, mini-jefes, Jefe Final *Arconte del Solsticio*, Santuario en `localStorage` y degradación sin GPU).
- **Feedback recibido:** La UI se veía "vibecodeada" (píldoras redondeadas, emojis, estética de dashboard SaaS).

---

### Fase 2 — Segunda Interfaz (`v2`, Rediseño *Dark Souls III*)
![Segunda interfaz Dark Souls III](./screenshots/02_v2_interfaz_dark_souls_serif.png)
- **Qué cambió:** Se eliminaron el 100% de los emojis y píldoras SaaS; se creó librería propia de sigilos SVG monocromos (`src/ui/icons.ts`), tipografía 100% serif (`Cinzel` + `EB Garamond`), paleta *Ash & Cinder*, HUD minimalista con barra de vida delgada enmarcada en bronce, barra de jefe monumental inferior y pestañas limpias *Expedición / Santuario*.

---

### Fase 3 — Sprites Pixel-Art → Sprites Ilustrados (`v3`–`v5`)
![Sprites pixel-art](./screenshots/03_v3_sprites_pixel_art.png)
![Selector con retratos chicos](./screenshots/05_v4_selector_retratos_chicos.jpg)
![Combate con sprites ilustrados](./screenshots/04_v4_sprites_ilustrados_combate.png)
![Pose de ataque 2D](./screenshots/06_v5_sprites_pose_ataque.png)
- **Qué cambió:**
  - Primero se probaron sprites pixel-art procedurales (`v3`), que resultaron demasiado pequeños y poco legibles.
  - Se dio el salto a ilustraciones dark-fantasy de alta resolución (`256×256` WebP transparentes) y rebranding oficial a **Solsticio** (*by inception estudio*) (`v4`).
  - Se añadieron poses de ataque 2D y el primer selector de 3 columnas estilo *Metaphor: ReFantazio* (`v5`).
- **Decisión clave:** Para lograr animaciones fluidas de caminata y ataque sin inconsistencias entre frames 2D, se decidió dar el salto a **3D en Three.js**.

---

### Fase 4 — Salto a 3D y Catedral Atmosférica (`v6`–`v8`)
![Selector 3 columnas](./screenshots/08_v6_selector_3_columnas_metaphor.jpg)
![Salto inicial 3D Low-Poly](./screenshots/07_v6_salto_3d_lowpoly_lyra.png)
![3D esculpido y catedral](./screenshots/09_v7_3d_esculpido_catedral_vaelen.png)
![Vaelen armadura de caballero 3D](./screenshots/10_v8_vaelen_armadura_caballero_3d.png)
- **Qué cambió:**
  - **Motor 3D en Three.js** cargado dinámicamente (con fallback automático a 2D en equipos sin GPU).
  - **Salto de calidad 3D:** de low-poly facetado (`v6`) a geometría suave esculpida (`LatheGeometry`, `CapsuleGeometry`, `TubeGeometry`, `ExtrudeGeometry`), pilares góticos de catedral, suelo PBR con `bumpMap` e iluminación de 3 puntos con *rim light* (`v7`).
  - **Fluidez y coreografía (`v8`):** curvas `--ease-out` / `--ease-in-out`, feedback táctil `:active`, inercia de movimiento, giro 360° suavizado, cámara amortiguada con *look-ahead* y reconstrucción 3D de la armadura de caballero de Vaelen y el cabello plateado sedoso + falda abierta de Lyra.

---

### Fase 5 — Acero PBR, VFX Avanzados, Subida de Nivel *Metaphor* y Estado Actual (`v9`–`v11`)
![Acero PBR y VFX guadaña](./screenshots/11_v9_acero_pbr_y_vfx_guadana.png)
![Orbes de Lyra con luz propia y Subida de Nivel](./screenshots/12_v10_orbes_lyra_luz_propia_y_subida_nivel.png)
![Pantalla de inicio actual](./screenshots/14_v11_actual_pantalla_inicio_editorial.png)
![Combate actual Vaelen capa ocre](./screenshots/13_v11_actual_vaelen_3d_capa_ocre.png)
- **Qué cambió:**
  - **Mapa de entorno PBR (`PMREMGenerator`)** para reflejos reales de acero gris y bronce en armaduras y armas (`v9`).
  - **VFX 3D profesionales:** doble estela luminosa de guadaña, vórtices alquímicos, rayos bifurcados y **Orbes de Eclipse de Lyra con núcleo plasmático, doble anillo giroscópico, halo volumétrico y luces dinámicas proyectadas sobre la catedral** (`v9`–`v10`).
  - **Pantalla de Subida de Nivel estilo *Metaphor: ReFantazio*** con cartas oblicuas, banda de pergamino, estrella superior encendida, porcentajes resaltados y transiciones reales de entrada y salida (`v10`).
  - **Retratos Concept Art a sangre completa** en el selector de 3 columnas y **modelos 3D in-game alineados** a la paleta final de cada héroe (`v11`).

---

## Próximos pasos sugeridos (Roadmap)
1. **Fase de Audio Real (Foley / SFX CC0 + Música):** reemplazar el sintetizador Web Audio por samples reales grabados de acero cortando el aire, impactos viscerales, magia arcana y música ambiental orquestal oscura.
2. **Contenido & Game Feel:** *hit-stop* en críticos/jefes, ataques telegrafiados en 3D para el Arconte del Solsticio, nuevos biomas/escenarios y balanceo fino de oleadas.
3. **Empaquetado y Release:** despliegue público web (Vercel / itch.io) y pruebas finales en móvil físico.
