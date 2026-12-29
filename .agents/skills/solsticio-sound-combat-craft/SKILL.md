---
name: solsticio-sound-combat-craft
description: >-
  Use this skill whenever designing, refactoring, layering, or discussing combat
  sound design (SFX), attack choreography, timing/hitstop, or integrating real
  royalty-free samples into Solsticio (`src/game/audio.ts`, `public/audio/sfx/`,
  `refs/sfx_library/`). Includes the natural-language-to-technical translation
  protocol so the agent clarifies intent before coding.
---

# Solsticio — Sound Design & Combat Feel Craft

## 1. Protocolo de Traducción y Alineación (OBLIGATORIO)

El usuario no está obligado a usar terminología técnica de audio o animación. Cuando describa un ataque, movimiento o sonido con palabras cotidianas o sensaciones:

1. **Traducí internamente** sus palabras usando el diccionario de la Sección 2.
2. **Si hay ambigüedad real** (por ejemplo: dirección del golpe, tipo de textura, duración de carga o nivel de peso), **preguntá en 2–4 líneas concretas usando la fórmula:**
   > *"Cuando decís **[palabra del usuario]**, ¿te referís a **[término técnico + descripción concreta]**?"*
3. Confirmá el **timing (4 fases)** y las **capas sonoras (2–4 capas)** antes de editar código si el pedido introduce un ataque o identidad sonora nueva. Si el pedido ya es inequívoco, implementá directo y explicá qué términos técnicos aplicaste para seguir entrenando el vocabulario compartido.

## 2. Diccionario de Traducción (Lenguaje del Usuario ↔ Término Técnico)

| Lo que dice el usuario | Término técnico (Audio / Animación) | Cómo se traduce en Solsticio |
| :--- | :--- | :--- |
| "que raspe / cruja / muerda / filoso" | **Metallic scrape / crunchy foley / high-pass transient** | Capas de foley rasposo (`draw_knife`, `knife_slice`, `scratch`, `impact_tin`), realce 3–8 kHz |
| "que pegue duro / pesado / retumbe" | **Sub-bass drop + punch body + hitstop** | Senoidal descendente `140Hz → 38Hz` + `impact_punch_heavy`/`impact_plate_heavy` + hitstop `45–75ms` |
| "que corte seco / latigazo / limpio" | **Snappy transient (`<15ms`) + band-pass whoosh** | Ataque instantáneo sin cola larga, `knife_slice`/`chop` + barrido rápido de ruido |
| "como sierra / vibrante / girando" | **Rhythmic grinding / AM-modulated metallic loop** | Pulsos rápidos de fricción metálica + chispas agudas sincronizadas al giro |
| "que cargue / avise antes de pegar" | **Anticipation (Windup) + Telegraph Glint + Riser** | Destello en cruz (`150–300ms`) + *reverse whoosh* o `phaserUp` / pitch riser |
| "que brille / cristalino / mágico" | **Harmonic shimmer / crystalline chime** | `glass` + `impact_glass_light` + armónicos en escala Frigia (`D5, F5, G5, A5, Bb5, D6`) |
| "oscuro / cavernoso / gótico" | **Dark low-pass + cathedral reverb + dissonant bell** | `impact_bell_heavy` con pitch bajo (`0.65–0.85x`) + envío al `reverbBus` |
| "explosión de fuego / volcánico / grieta" | **Eruption layering (sub-drop + rock crack + flame roar)** | `impact_mining` + ruido grave filtrado con envolvente larga + `impact_plate_heavy` |
| "que no suene robótico / repetitivo" | **Multi-sample round-robin + pitch/gain jitter** | Rotar 3–5 variantes del sample con `jitter(1.0, 0.08–0.14)` y leve variación de volumen |

## 3. Referencia Maestra: Estilo `refs/Soundesign1.mp4` y Arquitectura de 6 Capas (*"Six: the hit"*)

El estándar de calidad de combate para Solsticio sigue la arquitectura multipista demostrada en `refs/Soundesign1.mp4` y el modelo cinematográfico de **6 capas con micro-corte**:

### A. Arquitectura Cinematográfica de 6 Capas (Golpes Pesados / Especiales)
Para golpes pesados (como la guadaña de Vaelen, remates de combo o habilidades cargadas), dividir el sonido en **dos bloques separados por un micro-vacío de 10–18ms** (ese silencio breve hace que el impacto explote con presencia cinematográfica):

1. **Bloque de Anticipación / Tensión (3 pistas en crescendo sincronizado que cortan en seco justo antes del impacto):**
   - **1. `Pull`:** succión / vacío de aire (whoosh invertido o ruido bandpass con envolvente ascendente).
   - **2. `Rise`:** elevación tonal (*riser* filtrado ascendente).
   - **3. `Static`:** textura de fricción, crepitar de brasa o tensión eléctrica creciente.
2. **Micro-corte (`10–18ms`):** silencio relativo para maximizar contraste dinámico.
3. **Bloque de Impacto (3 pistas disparadas juntas en el frame de golpe):**
   - **4. `Thunder`:** cuerpo sub-grave profundo (`135Hz → 34Hz` + `soft_heavy`/`bell_heavy` con cola en `reverbBus`).
   - **5. `Crack`:** fractura / chasquido crujiente medio-agudo (`plate_heavy`/`metal_heavy` + burst 1.8–4.5kHz).
   - **6. `Hit`:** transiente físico directo e inmediato (`<15ms`, `punch_heavy`/`chop`).

### B. Principio General (Foley + Layering en 3–4 capas para ataques ligeros)
- Nunca depender de un solo oscilador plano ni de un solo sample crudo.
- **Sincronía visual-sonora:**
  - *Anticipation / Windup* (`65–250ms`) → *Active / Impact* (`60–90ms`, hitstop `32–70ms` en pesados/críticos, *hit-flash* emisivo) → *Follow-through & Tail* (`250–600ms`).

## 4. Estándar VFX de Tajo (5 Pasos) y Peso de Golpe Pesado

### A. Pipeline de Slash Arc Shader (5 Capas)
Todo tajo principal 3D en Solsticio debe seguir esta arquitectura en `ShaderMaterial` (cero alocaciones por frame):
1. **Make the mesh:** malla en arco 3D con **UVs cuadradas** (`UV.x` = recorrido angular `0..1`, `UV.y` = ancho radial `0..1`).
2. **Slide the texture:** desplazar `UV.x` de `1 → 0` en la primera mitad de vida para que el trazo barra el arco.
3. **Erode it with noise:** erosionar la máscara con ruido (`texture * (noise > erosion)`), subiendo `erosion` de `0.3 → 1.0` para desintegración orgánica en filamentos.
4. **Highlight the edge:** capa superior con **color HDR** (`> 1.0` para activar bloom selectivo) sobre el borde líder del corte.
5. **Add wind:** segunda malla/banda envolvente alrededor del tajo (`band * stretched noise * soft edges`) con su propia curva de erosión (`0.45 → 1.0`).

### B. Checklist de Peso en Golpes Pesados (*Greatsword / Scythe Feel*)
Un golpe pesado solo está completo cuando coordina:
- `+ art` (silueta clara y lectura del arma)
- `+ hit reaction` (empuje/stagger y hit-flash en el enemigo)
- `+ screen shake` (sacudida breve calibrada al conectar)
- `+ blood` (salpicadura de sangre seca `#8F2426` / ceniza-brasa direccional)
- `+ slash trail` (el arco erosionado de 5 pasos)
- `+ blade fire` (resplandor/brasa viva sobre el filo del arma durante el ataque)
- `+ light streaks` (trazos de luz HDR direccionales en el impacto)

## 4. Biblioteca Local de Samples CC0 (`refs/sfx_library/`)

Disponibles en local bajo licencia **CC0 (Dominio Público)** para seleccionar, copiar a `public/audio/sfx/` y combinar en capas desde `src/game/audio.ts`:

- **`refs/sfx_library/kenney_impact/` (130 archivos):** `impact_metal_(heavy|medium|light)`, `impact_plate_(heavy|medium|light)`, `impact_bell_heavy`, `impact_glass_(heavy|medium|light)`, `impact_mining`, `impact_punch_(heavy|medium)`, `impact_soft_(heavy|medium)`, `impact_tin_medium`, `impact_wood_*`, `footstep_*`.
- **`refs/sfx_library/kenney_rpg/` (51 archivos):** `draw_knife`, `knife_slice`, `chop`, `metal_click`, `metal_latch`, `metal_pot`, `cloth`, `cloth_belt`, `creak`, `door_*`, `book_*`, `handle_coins`, `footstep`.
- **`refs/sfx_library/kenney_interface/` (100 archivos):** `scratch`, `glass`, `bong`, `glitch`, `pluck`, `drop`, `click`, `select`, `confirmation`, `error`, `maximize`, `minimize`.
- **`refs/sfx_library/kenney_digital/` (63 archivos):** `phaserUp`, `phaserDown`, `zap`, `laser`, `powerUp`, `spaceTrash`, `phaseJump`.
- **`refs/sfx_library/kenney_ui/` (51 archivos):** `click`, `switch`, `rollover` (útiles para micro-transientes secos y UI).

## 5. Reglas Técnicas en `src/game/audio.ts`

- **Cero lag en combate:** Precargar los nuevos samples en `preloadCustomSfx()` o en `AudioBuffer` de Web Audio API.
- **Layering en tiempo real:** Se puede disparar un sample de `Howler` (capa foley/material) **junto** a una capa procedural de Web Audio API (sub-bass drop, whoosh filtrado o shimmer armónico) para lograr sonido multipista tipo DAW con peso mínimo de descarga.
- **Anti-fatiga:** Aplicar siempre `pitchJitter` (`0.06–0.14`) y *cooldown* por canal (`lastPlayed`) para evitar saturación en hordas.
- **Restricciones del usuario (NO USAR):**
  - Nunca usar los samples `knife_slice*` ni `draw_knife*` de `kenney_rpg` (suenan a cuchillo doméstico/tabla de corte).
  - El dash/esquive debe ser siempre un **whoosh** de aire/tela, nunca un sonido de corte de arma.
