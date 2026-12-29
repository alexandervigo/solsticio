---
name: solsticio-before-after-evidence
description: >-
  Use this skill whenever making notable visual changes in Solsticio (VFX,
  shaders, 3D models, materials, lighting, animations, or UI polish). Enforces
  capturing BEFORE and AFTER screenshots in the browser, composing a single
  side-by-side comparison image, and saving it in `docs/devlog/screenshots/`.
---

# Solsticio — Evidencia Visual Antes y Después (Side-by-Side)

Siempre que realices un cambio visual notorio en Solsticio (nuevos VFX, shaders, modelos 3D, animaciones, iluminación o rediseños visuales), debés documentar el paralelismo **Antes vs Después** en **una sola imagen comparativa lado a lado** guardada en `docs/devlog/screenshots/`.

## 1. Flujo Obligatorio

1. **Capturar el ANTES primero (siempre que sea posible, antes de editar código):**
   - Abrir el juego en el navegador (`http://localhost:5173`) con el personaje/escena objetivo.
   - Capturar una toma limpia y sin oclusiones del estado actual (`ANTES`), idealmente en pleno ataque/animación o pose representativa.
2. **Implementar los cambios y validar `npm run build`.**
3. **Capturar el DESPUÉS en el mismo encuadre/arena:**
   - Recargar el navegador y capturar la misma acción/pose con los cambios aplicados (`DESPUÉS`).
4. **Componer la imagen única lado a lado con `scripts/compose-before-after.mjs`:**
   - Consultar la numeración más alta en `docs/devlog/screenshots/` (ej. `32_v21_...`, `33_v21_...`) para asignar el siguiente número correlativo.
   - Ejecutar:
     ```powershell
     node scripts/compose-before-after.mjs `
       --before "<ruta_antes.png>" `
       --after "<ruta_despues.png>" `
       --out "docs/devlog/screenshots/<NN>_v<XX>_<tema>_antes_despues.png" `
       --title "SOLSTICIO — <TÍTULO EN MAYÚSCULAS>" `
       --left "ANTES — <breve descripción>" `
       --right "DESPUÉS — <breve descripción>"
     ```
5. **Presentar la evidencia al usuario:**
   - Copiar la imagen compuesta a la carpeta de artifacts si la vas a incrustar en un markdown artifact, y linkear siempre el archivo definitivo en `docs/devlog/screenshots/` en tu respuesta.

## 2. Reglas de Calidad de la Comparativa

- **Mismo contexto:** ambos paneles deben mostrar el mismo personaje, arena y fase del movimiento/ataque para que el paralelismo sea inmediato.
- **Sin UI tapando el sujeto:** evitar popups de subida de nivel o columnas ocluyendo al personaje en el frame elegido.
- **Estética coherente:** el script mantiene el marco *Ash & Cinder* (obsidiana `#0A0A0C`, separador bronce `#C89B54`, tipografía serif en pergamino `#E6DFD3` y brasa `#F6D38B`).
- **Nunca usar `git stash`** si el working tree ya tiene otros archivos modificados sin commitear.
