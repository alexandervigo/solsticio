---
name: solsticio-skins-qa
description: >-
  Use this skill when adding or modifying hero skins, integrating optional
  external GLB/GLTF models, or running visual QA verification on Solsticio
  characters and animations in the browser.
---

# Solsticio Skins Architecture, GLB Hook & Visual QA

## 1. Modular Skin System Conventions

Every hero skin must be defined declaratively and flow through one single source of truth:

1. **Types (`src/game/types.ts`):**
   - `SkinId` string union or typed IDs per character (`default` + themed variants).
   - `SkinDef` containing `id`, `characterId`, `name`, `subtitle`, `lore`, `swatchColors` (for UI), `accentColor`, `dodgeColor`, `materialOverrides`, and optional `ornament` tag.
   - Persist `selectedSkins: Record<CharacterId, string>` inside `SaveData` (`src/game/storage.ts`).
2. **Catalog (`src/game/catalog.ts`):**
   - Export `HERO_SKINS` and helper `getHeroSkins(charId)` / `getSkinDef(charId, skinId)`.
   - Every skin must stay within Solsticio's dark gothic-alchemical palette and preserve the hero's iconic silhouette.
3. **3D Builder (`src/game/models3d.ts`):**
   - `buildHeroRig(id, baseMaterials, skinId)` creates a lightweight cloned material set (disposed cleanly when swapping rigs) with skin-specific albedo, metalness, roughness, emissive glow, and subtle 3D ornament (e.g., eclipsed halo crest, lunar brooch, gilded beak trim).
4. **Live Surfaces:**
   - **Start Screen (`src/ui/app.ts` + `src/game/preview3d.ts`):** Live 3D preview with skin switcher pills and animation preview triggers (Idle / Run / Roll / Attack).
   - **Combat (`src/game/engine.ts` + `src/game/renderer3d.ts`):** Uses the equipped skin's 3D rig, ring accent color, and dodge trail/VFX color; supports live switching in *Campo de Pruebas*.

## 2. Optional External `.glb` Model Hook

To support future sculpted/rigged models (for example generated via Tripo 3D or Meshy):
- Place optional `.glb` assets under `public/models/<characterId>_<skinId>.glb` or `public/models/<characterId>.glb`.
- Use `src/game/glbLoader.ts` (`tryLoadExternalHeroRig`) to attempt non-blocking loading with `GLTFLoader` + `THREE.AnimationMixer` when explicitly enabled or when a manifest lists available `.glb` files.
- Always keep the procedural `Rig3D` as the instant zero-latency fallback so gameplay never stalls or breaks if no `.glb` files are present.

## 3. Visual QA Checklist

After any character, animation, or skin edit:
1. Run `npm run build` (`tsc --noEmit && vite build`) and confirm zero errors.
2. Start `npm run dev` and open the app in the browser.
3. On the Start Screen:
   - Verify all 3 heroes render cleanly in 3D with proper lighting (no pitch-black armor).
   - Switch between all skins for Vaelen, Lyra, and Kael and verify color/material/ornament changes.
4. Enter **Campo de Pruebas**:
   - Switch heroes and skins live.
   - Test **Idle**, **Movimiento (WASD)**, **Roll/Esquive (Space)**, and **Ataque** for Vaelen, Lyra, and Kael.
   - Confirm zero uncaught console errors and stable frame pacing.
