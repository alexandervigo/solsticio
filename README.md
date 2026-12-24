# Solsticio *(by inception estudio)*

Videojuego web **roguelike de supervivencia** (*bullet-heaven* estilo *Vampire Survivors*) con estética gótico-alquímica inspirada en *Dark Souls III* × *Metaphor*, desarrollado en **TypeScript + Three.js (3D PBR con fallback automático a HTML5 Canvas 2D) + Web Audio API**.

## Características
- **3 arquetipos jugables:** Vaelen (*Hoz de Ceniza*), Lyra (*Orbes de Eclipse*) y Kael (*Frasco Carmesí*).
- **12 armas + evoluciones:** *Hoz de Ceniza*, *Onda Áurea*, *Torbellino 360°*, *Cuchillos de Hierro*, *Agujas de Obsidiana*, *Orbes de Eclipse*, *Rayo de Eclipse*, *Vórtice del Eclipse*, *Relámpago de Runa*, *Frasco Carmesí*, *Estallido de Presión* y *Onda de Sello*.
- **6 reliquias pasivas** con sinergias de evolución.
- **Oleadas progresivas, mini-jefes con cofres y Jefe Final** (*Arconte del Solsticio* a los 05:00) + **Modo Infinito** al vencerlo.
- **Santuario de mejoras permanentes** guardado localmente en `localStorage`.
- **Campo de Pruebas en vivo** (Studio Sandbox) para probar héroes, armas, evoluciones y jefes en un clic.
- **Audio procedural** (SFX y música ambiental generados en tiempo real con Web Audio API, con botón de silencio).
- **Renderizado híbrido con detección de GPU real:** WebGL 3D (Three.js, carga diferida y *object pooling* de rigs y VFX) con respaldo automático a Canvas 2D si no hay aceleración por hardware.
- **Controles:** `WASD` / `Flechas` en escritorio, `Espacio` para esquivar, joystick virtual táctil en móvil/tablet, teclas `1`/`2`/`3` al subir de nivel y `Esc` para pausar.

## Arquitectura del proyecto

```text
src/
├── main.ts                  # Punto de entrada y carga de estilos/fuentes
├── game/
│   ├── engine.ts            # Orquestador del game loop, ciclo de vida y fachada pública
│   ├── catalog.ts           # Datos estáticos (héroes, armas, pasivas, mejoras meta)
│   ├── types.ts             # Contratos y DTOs de dominio
│   ├── storage.ts           # Persistencia validada en localStorage
│   ├── audio.ts             # Sintetizador procedural Web Audio API
│   ├── sprites.ts           # Atlas 2D y textura procedural de suelo
│   ├── core/                # Estado puro (WorldState), entidades, matemáticas e InputController
│   ├── systems/             # Sistemas desacoplados (stats, player, combat, weapons/, projectiles, waveDirector, enemies, pickups, progression, hudSnapshot, debugSandbox)
│   └── render/              # Pipeline 2D (Renderer2D) y 3D modular (materials, heroes, enemies, animator, entitySync pooled, vfxPools, Renderer3D)
└── ui/
    ├── app.ts               # Coordinador de vistas y estado de modales
    ├── template.ts          # Maquetado base de la interfaz
    ├── icons.ts / format.ts # Sigilos SVG y formateadores
    └── views/               # Vistas aisladas (StartView, HudView, LevelUpView, PauseView, GameOverView, StudioDrawerView)
```

## Cómo jugar en tu PC

```bash
npm install
npm run dev
```

Abrí la URL que muestra Vite (por defecto `http://localhost:5173`).

## Scripts disponibles
- `npm run dev` — servidor de desarrollo local.
- `npm run build` — verificación estricta de tipos (`tsc --noEmit`) + compilación de producción en `dist/`.
- `npm run preview` — vista previa local del build de producción.
- `npm run typecheck` — verificación de tipos TypeScript.
