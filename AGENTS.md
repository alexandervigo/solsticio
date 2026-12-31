# Solsticio — Reglas del Proyecto (AGENTS.md)

## Identidad y Dirección de Arte
- **Estética obligatoria:** Gótico-alquímica oscura inspirada en *Dark Souls III* y *Metaphor: ReFantazio* (*Ash & Cinder*). Prohibido el look caricaturesco, plastificado o neón saturado.
- **Paleta base:** Hollín `#0A0A0C`, Obsidiana `#111115`, Pergamino `#E6DFD3`, Ceniza `#9C9488`, Bronce/Brasa `#C89B54`, Sangre Seca `#8F2426`, Jade Espectral `#5B9A8B`.
- **Siluetas inviolables de héroes:**
  - **Vaelen (Inquisidor de Brasa):** yelmo gótico con cresta, armadura de acero forjado con filigrana, capa amplia, guadaña creciente monumental. Peso pesado y solemne.
  - **Lyra (Tejedora Rúnica):** sombrero de bruja ladeado, melena sedosa, corsé oscuro + capa fluida, báculo astrolabio con orbe. Movimiento etéreo/grácil.
  - **Kael (Alquimista Carmesí):** máscara de peste picuda, sombrero ancho, abrigo acampanado, cinturón de frascos, frasco en izquierda + daga en derecha. Postura ágil y tensa de cazador.

## Reglas Técnicas Three.js / Rendimiento
- **Cero alocaciones por frame:** Nunca instanciar `new THREE.Vector3()`, geometrías, ni materiales dentro de `animateRig()` o `Renderer3D.render()`. Reutilizar pools y campos prealocados.
- **PBR legible en escenas oscuras:** El metal/acero debe usar mapa cepillado y `environment` PBR calibrado (`metalness` <= 0.75, color base medio-claro) para que nunca se vea negro mate.
- **Validación obligatoria:** Antes de dar una tarea por cerrada, ejecutar `npm run build` (`tsc --noEmit && vite build`) y verificar visualmente los cambios 3D en el navegador.

## Skills del Workspace
Activa los skills en `.agents/skills/` según corresponda:
- `solsticio-art-bible`: al diseñar o modificar héroes, skins, enemigos o materiales PBR.
- `solsticio-3d-character-craft`: al modelar, esculpir o refinar geometría 3D procedural de personajes, jefes, armaduras, capas/telas y armas en Three.js.
- `threejs-procedural-animation`: al crear o ajustar rigs articulados, locomoción, roll/esquive o ataques.
- `solsticio-motion-craft`: al diseñar, mejorar o auditar biomecánica de movimiento de personajes y del Arconte (gait, foot locking, counter-rotation, overlapping action, additive lean, stride warping, anticipation/hang-time/landing-recovery sin saltos, motion warping, inertialization, kinetic chain y active ragdoll).
- `solsticio-skins-qa`: al integrar nuevas skins, modelos `.glb` opcionales o ejecutar pruebas visuales.
- `solsticio-sound-combat-craft`: al diseñar, ajustar o debatir sound design (SFX), capas de audio, timing/hitstop de ataques o integrar samples de `refs/sfx_library/`.
- `solsticio-before-after-evidence`: obligatorio ante cualquier cambio visual notorio (VFX, shaders, 3D, iluminación, UI) para capturar Antes/Después, generar una sola imagen comparativa lado a lado y guardarla en `docs/devlog/screenshots/`.
- `solsticio-engineering-qa`: obligatorio al auditar calidad de software, refactorizar módulos, integrar nuevos sistemas/héroes o antes de abrir una PR (modularidad, capas, Cero-GC, WebGL disposal, audio y bundle).
