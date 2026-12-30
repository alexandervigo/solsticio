---
name: solsticio-engineering-qa
description: >-
  Use this skill whenever auditing code quality, refactoring modules, adding
  new heroes/weapons/systems, or preparing a Pull Request in Solsticio. Enforces
  modularity, clean layering, zero-GC per-frame discipline, WebGL resource
  disposal, audio bus isolation, state-reset completeness, bundle hygiene, and
  i18n/CSS standards.
---

# Solsticio — Auditoría de Calidad de Software, Modularidad e Ingeniería

Usa esta skill antes de abrir una PR, al cerrar una feature grande (nuevo héroe, arena, jefe, refactor 3D o UI) o cuando el usuario pida auditar y pulir el proyecto.

---

## 1. Arquitectura y Modularidad (SOLID / Capas / DRY)

1. **Dependencias unidireccionales (cero ciclos, cero violaciones de capa):**
   - `types.ts` / `catalog.ts` / `core/*` → **NO** importan `systems/`, `render/`, `ui/` ni DOM/WebGL (`storage.ts`, `perf.ts`).
   - `systems/*` → solo importan `types`, `catalog`, `core/*`, `audio`, `i18n` y otros `systems/*` (nunca `render/*` ni `ui/*`).
   - `render/*` → consume `RenderState3D` y assets 3D; no muta `WorldState` ni importa `ui/*`.
   - `ui/*` → orquesta vistas DOM a través de la API pública de `GameEngine` y `SoundEngine`, sin acoplarse a internals de Three.js.
2. **Principio de Responsabilidad Única (SRP) y techo de tamaño:**
   - Evitar monolitos por encima de **600–800 líneas**; al agregar un nuevo héroe o subsistema VFX/animación, crear su módulo dedicado en lugar de apilar cientos de líneas en archivos compartidos (`vfxPools3d.ts`, `animator3d.ts`, `heroes3d.ts`, `audio.ts`, `components.css`).
   - No mezclar código de varios héroes dentro de un archivo nombrado por uno solo (ej. shaders de Kael/Lyra/Tsuki dentro de `vaelenVfx3d.ts`).
3. **Principio Abierto/Cerrado (OCP):**
   - Centralizar variaciones por héroe/arma en registros tipados (`Record<CharacterId, ...>`, mapas de armas/comportamientos) en lugar de replicar cadenas `if (characterId === ...)` en múltiples archivos.
4. **DRY sin sobre-abstracción:**
   - Compartir chunks GLSL comunes (noise/FBM), geometrías de armas compartidas (ej. rig procedural + `.glb`), y helpers PBR (normal/roughness) desde un único módulo fuente.
5. **Cero código muerto y cero archivos huérfanos:**
   - Todo archivo `.ts` (salvo `src/main.ts`) debe tener al menos un importador activo; ninguna dependencia en `package.json` sin uso; ningún asset de referencia de desarrollo dentro de `public/`.

---

## 2. Reglas de Simulación, Ciclo de Vida y Resets

1. **Seguridad en bucles mutables:**
   - Si un callback dentro de un bucle de entidades (`enemies`, `projectiles`, `pickups`) puede vaciar o mutar la colección (ej. victoria al morir el Jefe), revalidar inmediatamente `world.paused || world.victoryCinematic?.active` y `i < arr.length` antes de continuar iterando.
2. **Resets determinísticos y centralizados:**
   - Toda transición (`resetWorldForRun`, `enterBossZone`, `finishRun(true)`, `debugSwitchCharacter`) debe reutilizar helpers únicos (`clearCombatVfxAndHazards`, `resetPlayerCombatState`) y jamás dejar timers de buffs, `godMode`, overlays cinematográficos ni voces activas colgando.
   - `world.saveSnapshot` debe ser `structuredClone(save)` para evitar aliasing mutado en vivo.
   - En Modo Infinito, llevar registro incremental (`bankedRunGold`) para no acreditar oro duplicado.
3. **Integridad de tiempo (`dt`) y entrada (`InputController`):**
   - Siempre proteger `dt = Math.max(0, Math.min(rawDt, 0.05))`.
   - Bloquear acciones de combate (`Space`, `Q`, joystick táctil) y Pausa durante cinemáticas (`bossIntro`, `victoryCinematic`), ignorar `e.repeat` en teclas discretas, y cachear `getBoundingClientRect()` (nunca llamarlo en cada `pointermove`/`touchmove`).
   - En pantallas móviles de 90/120 Hz, no usar umbrales de frame-skip que degraden 90 Hz (`11.11 ms`) a 45 FPS ni disparen falsos positivos en `PerfGovernor`.
4. **Persistencia defensiva (`storage.ts`, `perf.ts`):**
   - Validar `JSON.parse` como objeto plano no-nulo y pasar **todos** los campos numéricos por `Number.isFinite(...)` para bloquear `NaN`/`Infinity`.
   - Liberar siempre contextos WebGL de sonda con `gl.getExtension('WEBGL_lose_context')?.loseContext()`.

---

## 3. Reglas de Renderizado 3D, Cero-GC y WebGL Disposal

1. **Cero alocaciones por frame en rutas calientes (`AGENTS.md`):**
   - Prohibido instanciar `new THREE.Vector3()`, `new THREE.Color()`, literales `{}`/`[]`, closures `() => ...`, `.forEach()`, `.map()`, `.filter()` o `Color.set('#hex')` (regex CSS) dentro de `RenderStateBuilder.build()`, `Renderer3D.render()`, `EntitySync3D.sync()`, `VfxPools3D.sync()`, `animateRig()`, `HubTable3D.loop()` o `resolveCathedralCollisions()`.
   - Reutilizar pools in-place, scratch objects, loops indexados `for (let i = 0; ...)` y caché numérico de colores hex.
2. **Aislamiento de GPU buffers y `.dispose()` total:**
   - **Geometrías compartidas por pool:** nunca instanciar `new THREE.*Geometry()` por cada slot del pool cuando el tamaño se puede controlar con `mesh.scale`.
   - **Protección de recursos compartidos:** al destruir un rig `.glb` o skin, solo llamar `.dispose()` sobre texturas propias del GLB — jamás destruir texturas referenciadas de `SharedMaterials`.
   - Todo `WebGLRenderTarget` (incluido el de `PMREMGenerator.fromScene`), `ShaderPass`/`UnrealBloomPass`/`OutputPass`, `InstancedMesh`, luz con `shadow.map` y `ResizeObserver` debe liberarse en `dispose()`.
   - Toda carga asíncrona (`import('./renderer3d')`, `tryLoadExternalHeroRig`, `import('./hubTable3d')`) debe verificar bandera `disposed` + token de secuencia tras cada `await`.
3. **Integridad de shaders, capas y PBR (`AGENTS.md`):**
   - El depth pre-pass (SSAO/DOF) debe aislar solo geometría opaca mediante `THREE.Layers` / ocultación de `vfxRoot`; nunca incluir niebla, haces volumétricos, skydome ni partículas aditivas en `tDepth`.
   - No mutar `THREE.ShaderChunk` globales si afecta a otras escenas WebGL activas (como `HubTable3D`).
   - Excluir mallas VFX aditivas de `castShadow` y `hitFlash`.
   - Mantener `metalness <= 0.75` en materiales metálicos y no renderizar a 60 FPS mientras el juego está en pausa.

---

## 4. Audio, Bundle, UI, CSS e i18n

1. **Audio robusto y cross-browser:**
   - Usar manifiesto estático de assets en disco (cero tormentas de `HEAD` probes y **0 errores 404** en consola), nombres de archivo estrictamente en **minúsculas** (compatibilidad Linux/Hostinger) y sin `cache: 'no-store'`.
   - Aislar buses (`musicBus`, `sfxBus`, `sfxDuckGain`, `voiceBus` bajo `muteGain`), cancelar automatizaciones en `setMuted`/`setSfxVolume`, hacer ducking real de `bossAudio`, desconectar nodos en `onended`, aplicar tope de voces simultáneas y recuperar `ctx.state === 'interrupted'` en iOS/Safari.
   - No descargar capas foley duplicadas ni intentar decodificar `.ogg` en navegadores sin `canPlayType('audio/ogg; codecs="vorbis"')`.
2. **Bundle y rendimiento de arranque:**
   - Mantener `three` fuera del bundle inicial mediante `import()` dinámico (tanto en `GameEngine` como en `StartView`/`HubTable3D`) y configurar `manualChunks` en `vite.config.ts`.
   - No precargar sprites 2D heredados ni incluir imágenes de referencia de desarrollo en `public/`.
3. **CSS, tokens e i18n:**
   - Verificar que todo `var(--token)` exista en `tokens.css` (un token indefinido invalida toda la propiedad CSS).
   - Respetar la escala cerrada de `z-index` (modales como Pausa siempre por encima de overlays/cinemáticas).
   - Evitar textos hardcodeados fuera de `i18n.ts` y mantener paridad 100% entre `es` y `en`.

---

## 5. Gate Obligatorio Antes de Cerrar una Tarea o PR

1. **Chequeo estático:**
   - `npm run build` (`tsc --noEmit && vite build`) con **0 errores** y revisando que `dist/assets/index-*.js` no absorba `three`.
   - Confirmar **0 ciclos de dependencias**, **0 `any`**, **0 `@ts-ignore`**, **0 archivos `.ts` huérfanos**.
2. **Validación en navegador (`http://localhost:5173`):**
   - Abrir Consola y Red: confirmar **0 errores JS/WebGL** y **0 peticiones HTTP 404**.
   - Probar ciclo completo: Portada → Mesa 3D Hub → Campo de Pruebas → cambio de héroe/skin (incluido Jayce `.glb` → otro héroe para verificar que `SharedMaterials` siga intacto) → Pausa → Definitiva → Reinicio / Volver al Menú.
