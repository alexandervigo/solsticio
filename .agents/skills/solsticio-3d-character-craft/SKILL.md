---
name: solsticio-3d-character-craft
description: >-
  Use this skill whenever designing, sculpting, refactoring, or reviewing 3D
  procedural characters, bosses, armor, cloth/capes, weapons, or PBR materials
  in Solsticio (`src/game/render/enemies3d.ts`, `heroes3d.ts`, `materials3d.ts`,
  `pbrTextures3d.ts`, `animator3d.ts`), or when turning a 2D concept image into
  a high-craft 5k–9k-face Three.js rigged character without paid AI 3D tools.
---

# Solsticio 3D Character Craft — High-Craft Procedural Sculpting Standard (5k–9k Faces)

This skill replaces paid image-to-3D tools (like Tripo/Meshy) with **100% free, fully rigged, 60 FPS procedural Three.js sculpting** capable of matching 5,000–9,000-face dark-fantasy character silhouettes (layered pleated garments, tattered flowing ribbons, asymmetrical armor, anatomical non-circular forms, and baked vertex AO).

For copy-ready Three.js builders (`buildLoftedAnatomy`, `buildPleatedSkirt`, `buildTatteredRibbon`, `applyFoldVertexAO`), always consult [references/sculpt-recipes.md](references/sculpt-recipes.md).

---

## Concept-Art-to-3D Decomposition Protocol (Mandatory Before Coding)

Whenever building a new character/boss (especially from a reference image), decompose it into **6 sculptural zones** before writing Three.js code:
1. **Silhouette & Proportions:** Primary shape (V-taper, hourglass, conical hat + flared skirt), head-to-body ratio, and **intentional asymmetry** (never 100% mirrored!).
2. **Headgear, Face & Hair:** Sculpted hat/helm with rim curvature, visor/mask, and multi-strand tapered hair/ornaments (`TubeGeometry` / draped locks).
3. **Lofted Anatomy & Core Garment:** Non-circular lofted torso/corset/cuirass (`buildLoftedAnatomy`) with waist pinch, ribcage flare, and spine curve.
4. **Layered Lower Garment:** Multi-tier pleated skirt/hakama, curved lamellar tassets, or split coat tails (`buildPleatedSkirt`) + draped front/back tabards—never flat boxes.
5. **Asymmetric Shoulders, Sleeves & Secondary Motion:** Wide draped sleeves or layered pauldrons, diagonal chest baldric/obi cord with hanging knots, and **3–5 tattered wind-swept ribbons/scarves** (`buildTatteredRibbon`) breaking the silhouette.
6. **Sculpted Hero Weapon & Props:** Curved beveled `ExtrudeGeometry` blade/weapon with fuller/guard/pommel + hanging belt talismans, flasks, or chains.

---

## The 16 Mandatory Modeling Fundamentals

### 1. Strict PBR Material-Surface Separation (Zero Cross-Contamination)
- **Cloth / Capes / Robes / Ribbons:** MUST use `createClothWeaveMaps()`, `metalness: 0.0–0.05`, `roughness: 0.86–0.96`, `side: THREE.DoubleSide`, `flatShading: false`. **NEVER** assign `m.obsidian` or `createCarvedStonePBR()` to cloth (stone normals look like bricks).
- **Leather / Obi / Straps / Gambeson:** `metalness: 0.04–0.08`, `roughness: 0.56–0.72`, warm dark smoked tones.
- **Forged Steel / Plate Armor:** `createForgedSteelPBR()`, `metalness: 0.58–0.75`, `roughness: 0.26–0.42`, albedo `>= 0x262832`.
- **Carved Stone:** Reserve `createCarvedStonePBR()` strictly for architecture (floors, thrones, pillars).

### 2. Non-Circular Lofted Anatomy (Beyond `LatheGeometry` & Banning Raw `BoxGeometry`)
- **Ban raw `BoxGeometry`** on anatomy, tassets, tabards, sleeves, and blades.
- Real anatomy is **elliptical and sculpted, not circular**. Use `buildLoftedAnatomy()` (multi-ring lofted quad meshes with independent `rx`, `rz`, `zOffset`, pectoral/clavicle bulge, and spine indentation) for torsos, corsets, arms, thighs, and calves.
- Use beveled `ExtrudeGeometry` (`bevelEnabled: true, bevelSegments: 2`) for rigid armor plates, crests, guards, and curved blades.

### 3. Pleated Skirts, Layered Coats & Curved Lamellar Tassets
- Lower garments must NEVER be cylinders or boxes.
- For robes/skirts/hakama/coats: use `buildPleatedSkirt()` with `24–36` radial segments, `14–20` vertical rings, deep sinusoidal pleats (`cos(theta * pleats)`), split front/side vents, and an uneven weathered/tattered hem.
- For armored hips: stack **2–3 overlapping curved cylindrical-arc lamellar tassets** with bronze torus rim trims wrapping around the thighs.

### 4. Organic Multi-Fold Capes & Tattered Wind-Swept Ribbons
- Capes: `20×24` subdivided mesh with shoulder pinch, flared hem, multi-frequency tubular folds (`sin(u * 5π)` + `sin(u * 9π)`), crimson/contrasting inner lining, and tattered gothic hem notches. Always clamp `t = Math.max(0, Math.min(1, ...))` before `Math.pow()` to avoid `NaN` normals!
- **Silhouette Breakers:** Add `3–5` thin curved `buildTatteredRibbon()` strips (flowing scarves, torn cloak tails, hanging obi sashes) trailing along `CatmullRomCurve3` paths so the character reads as dynamic and intricate from 360°.

### 5. Intentional Asymmetry (Anti-"Simple Primitive" Rule)
- Pure symmetry makes procedural models look like basic toys. Always introduce **2–3 deliberate asymmetries**:
  - Diagonal baldric / sash cord crossing the chest (`TubeGeometry` + hanging knot/tassel).
  - Asymmetric shoulder silhouette (e.g., armored pauldron on one side, tattered mantle/shawl on the other, or staggered spikes).
  - Uneven tattered hem lengths, off-center belt talismans/flasks/scabbard, or tilted headgear.

### 6. Procedural Baked Vertex Ambient Occlusion (Vertex-Color Depth)
- Enable `vertexColors: true` on sculpted cloth, pleated skirts, and lofted armor, and bake **procedural AO directly into the geometry `color` attribute** at build time (`applyFoldVertexAO()`):
  - Darken concave fold valleys (`0.55–0.72`), brighten outer fold crests (`1.0–1.06`).
  - Darken upper contact zones under belts, collars, hats, and pauldrons (`0.52–0.70` shadow gradient).
  - Add subtle soot/ash weathering darkening near the bottom hem (`v > 0.85`).
- Zero extra draw calls, zero texture memory, immediate ZBrush-like depth!

### 7. Anatomical Proportions & Joint Grounding
- Maintain heroic proportions (`shoulders ≈ 1.45–1.65× waist` for heavy warriors; `1.25–1.4×` sculpted hourglass for agile/arcane archetypes).
- Cover every joint (neck, shoulder, elbow, hip, knee, ankle) with overlapping transition pieces (gorget, layered pauldrons, couters, poleyns, ankle cuffs, sabatons) so extreme walk/dodge/cutscene poses **never** expose bare spheres or gaps.

### 8. Three-Tier Garment & Armor Layering
Every hero or boss must read in 3 physical depth tiers:
1. Dark matte under-layer (gambeson, wrapped cloth, under-robe).
2. Contoured primary structure (forged plates, pleated outer skirt, sculpted coat).
3. Fine secondary ornaments (braided cords, knots, bronze filigree trims, rivets, hanging charms).

### 9. Smooth vs. Creased Shading Discipline
- Smooth vertex normals (`computeVertexNormals()`, `flatShading: false`) on cloth, hair, horns, and organic anatomy.
- Beveled `ExtrudeGeometry` or `BufferGeometryUtils.toCreasedNormals(geo, Math.PI / 4)` (~40°–45°) for chiseled hard-surface armor plates.

### 10. Roughness Hierarchy & Anti-Blowout Albedo
- Separate materials via **roughness contrast** (matte cloth `0.90–0.96` vs. leather `0.60` vs. forged steel `0.28–0.38`), not neon saturation.
- Never place bright white albedos (`> 0xd0d0d0`) on large body surfaces under HDR Bloom.

### 11. Emissive Restraint & Calibrated Cutscene Lighting
- Restrict emissives to `< 5%` surface area (visor slit, core jewel, rune inlay) at `emissiveIntensity: 0.5–1.1`.
- Cap cutscene point lights (`intensity <= 12`) so metallic ridges and cloth folds never blow out.

### 12. Normalized UVs & Uniform Texel Density
- Normalize UV coordinates on every `ExtrudeGeometry` and custom lofted/draped mesh to `[0, 1]` proportional to physical size so brushed steel and cloth weave never stretch into stripes.

### 13. Sculpted Weapons & Zero-Clipping Clearance
- Weapons must have profiled shafts/hilts, grip wraps, guard (`tsuba`/crossguard), pommel, and curved beveled blades (katana, crescent axe, gothic scythe, astrolabe staff).
- Keep weapon pivots outside the torso/pauldron envelope in every pose of `animator3d.ts`.

### 14. Micro-Silhouette Craft (Cords, Knots, Sleeves, Hair Locks)
- Invest 400–800 tris in fine silhouette details: braided waist ropes (`TubeGeometry` with twist), hanging tassels, wide flared sleeves, layered hair locks around the face/neck, and belt accessories. These tiny details are what make a model read as "AAA sculpted" instead of "basic".

### 15. Smart Polygon Budget & Draw-Call Merging (60 FPS WebGL)
- **Target budgets:** Playable heroes `3.5k–6.0k` tris; Boss (cutscene hero) `6.0k–10.0k` tris; Horde enemies `450–950` tris.
- Merge static sub-meshes sharing a material under the same bone/pivot at build time via `BufferGeometryUtils.mergeGeometries()` to keep draw calls minimal, and enforce **zero per-frame allocations** in `animateRig()` and `render()`.

### 16. Three-Distance Visual QA Gate
Before finishing any character/boss, verify in the live browser at all 3 real viewpoints:
1. Isometric combat (`y≈14, z≈12`): instant silhouette & weapon readability over `#0E0F12` floor.
2. Close-up / Menu / Cutscene: zero brick textures on cloth, zero blocky armor, clean vertex AO depth, zero clipping.
3. Motion (walk, dodge, attack, cutscene): grounded joints, flowing secondary motion, 60+ FPS, zero console errors.
