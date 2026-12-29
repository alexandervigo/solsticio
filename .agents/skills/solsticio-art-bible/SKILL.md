---
name: solsticio-art-bible
description: >-
  Use this skill when designing, modifying, or reviewing 3D character models,
  hero skins, materials, VFX accent colors, or enemy visuals in Solsticio.
  Enforces the Ash & Cinder gothic-alchemical art direction and hero silhouettes.
---

# Solsticio Art Bible & Silhouette Invariants

Use this guide whenever touching `src/game/models3d.ts`, `src/game/catalog.ts`, `src/game/renderer3d.ts`, or `src/game/preview3d.ts`.

## 1. Core Palette (*Ash & Cinder*)

| Role | Hex | Usage |
| :--- | :--- | :--- |
| Hollín / Fondo | `#0A0A0C` | Fondo, sombras profundas, niebla |
| Obsidiana | `#111115` / `#1C1D27` | Armaduras oscuras, tela base, sombreros |
| Pergamino | `#E6DFD3` | Tipografía, filos iluminados, highlights |
| Ceniza | `#9C9488` | Textos secundarios, telas desgastadas |
| Bronce / Brasa | `#C89B54` / `#F6D38B` | Acento de Vaelen, filigranas, chispas solares |
| Jade Espectral | `#5B9A8B` / `#74DEC8` | Acento de Lyra, magia rúnica, orbes |
| Sangre / Carmesí | `#8F2426` / `#E63C3E` | Acento de Kael, alquimia, frascos |

## 2. Hero Essence & Silhouette Checklist

Never break the recognizable 3/4 isometric silhouette of a hero when editing rigs or adding skins:

1. **Vaelen (`vaelen`) — Inquisidor de Brasa**
   - **Silhouette anchors:** Crested gothic knight helm, domed layered pauldrons, wide flowing cape, oversized crescent scythe.
   - **Physical language:** Heavy, grounded, authoritative, knightly.
   - **Skin freedom:** Armor alloy tint, filigree metal, cape fabric color, scythe edge emissive/finish, subtle helm/pauldron crest ornament.

2. **Lyra (`lyra`) — Tejedora Rúnica**
   - **Silhouette anchors:** Tilted pointed witch hat, flowing hair veil, fitted gothic corset + long rear cloak, spinning astrolabe staff with glowing orb.
   - **Physical language:** Weightless, arcane, poised, gliding.
   - **Skin freedom:** Hat/corset trim, hair sheen, cloak fabric, astrolabe ring & orb glow color, subtle arcane halo or crescent ornament.

3. **Kael (`kael`) — Alquimista Carmesí**
   - **Silhouette anchors:** Curved plague-doctor beak mask, wide-brimmed hat, flared long coat, belt vials, off-hand glowing flask + main-hand dagger.
   - **Physical language:** Predatory, low center of gravity, swift Bloodborne-style hunter.
   - **Skin freedom:** Coat fabric color, beak metallic finish, goggle/vial/flask glow color, dagger blade material, subtle collar/hat ornament.

## 3. PBR Material Rules for Dark Isometric Cathedral Lighting

- **Forged metals:** Always pair `steelTex` (or a procedural brushed map) with `metalness: 0.55–0.75` and `roughness: 0.22–0.42`. Never set dark albedo (`< 0x454550`) with high `metalness` or surfaces turn pitch black.
- **Cloths & capes:** `roughness: 0.72–0.88`, `metalness: 0.05–0.14`, `side: THREE.DoubleSide`.
- **Emissive accents:** Keep `emissiveIntensity` between `0.9` and `1.6` so ACESFilmic tone mapping produces crisp glows without washing out facial/armor detail.
- **Contrast check:** Under isometric camera (`y=13.8, z=11.6`), head/shoulders/weapon/cape must clearly separate from the dark cathedral stone floor (`#0E0F12`).

## 4. Combat VFX & Slash Shader Standard

- **5-Step Slash Arcs:** Use an arc mesh with square UVs (`u` along sweep, `v` radial), slide `UV.x` (`1 → 0`) in the first half of life, erode via noise (`erosion: 0.3 → 1.0`), layer an HDR leading-edge highlight (`> 1.0` for selective bloom), and wrap a secondary wind band (`band × stretched noise × soft edges`, `erosion: 0.45 → 1.0`).
- **Heavy Hit Composition:** Pair heavy weapon swings with **blade fire** along the weapon edge, directional **light streaks**, **blood/ember** bursts (`#8F2426` / `#F6D38B`), enemy **hit reaction**, and calibrated **screen shake**.
- **Palette discipline:** Keep HDR highlights warm parchment (`#FFF4D6`) into ember bronze (`#C89B54` / `#F6B84C`) and dried blood (`#8F2426`) for Vaelen—never saturated neon orange.
