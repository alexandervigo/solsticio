# Solsticio *(by inception estudio)*

Videojuego web **roguelike de supervivencia** (*bullet-heaven* estilo *Vampire Survivors*) con estética gótico-alquímica inspirada en *Dark Souls III*, desarrollado en **TypeScript + HTML5 Canvas 2D + Web Audio API**, sin GPU dedicada obligatoria.

## Características
- **3 arquetipos jugables:** Vaelen (*Hoz de Ceniza*), Lyra (*Orbes de Eclipse*) y Kael (*Agujas de Obsidiana*).
- **6 armas + 3 evoluciones:** *Hoz de Ceniza → Guadaña del Eclipse*, *Agujas de Obsidiana → Lluvia de Estrellas Negras*, *Orbes de Eclipse → Anillo del Solsticio*, *Relámpago de Runa*, *Frasco Alquímico* y *Onda de Sello*.
- **6 reliquias pasivas** con sinergias de evolución.
- **Oleadas progresivas, mini-jefes con cofres y Jefe Final** (*Arconte del Solsticio* a los 05:00) + **Modo Infinito** al vencerlo.
- **Santuario de mejoras permanentes** guardado localmente en `localStorage`.
- **Audio procedural** (SFX y música ambiental generados en tiempo real con Web Audio API, con botón de silencio).
- **Rendimiento adaptativo sin GPU:** Canvas 2D nativo con suelo cacheado, degradación automática (Tiers 0/1/2), interruptor manual **Modo ligero / Modo completo** y soporte para `prefers-reduced-motion`.
- **Controles:** `WASD` / `Flechas` en escritorio, joystick virtual táctil en móvil/tablet, teclas `1`/`2`/`3` al subir de nivel y `Esc` para pausar.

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
