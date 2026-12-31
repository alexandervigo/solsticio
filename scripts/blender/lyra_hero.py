"""
Solsticio — Lyra (Tejedora Rúnica) High-Craft PBR Textured Hero (Blender CLI)
=============================================================================
100% free Blender 5.x CLI procedural sculpting + REAL UV-mapped PBR textures
(Albedo + Normal + Roughness) synthesized with NumPy and packed into the GLB!
Faithful to public/portraits/lyra.webp & public/portraits/lyra_selected.webp.

Aligned 1:1 with Lyra's Rig3D pivots in src/game/render/heroes3d.ts:
  Lyra_Torso, Lyra_Head, Lyra_Hair, Lyra_Cape,
  Lyra_ArmL, Lyra_ForearmL, Lyra_ArmR, Lyra_ForearmR,
  Lyra_LegL, Lyra_ShinL, Lyra_LegR, Lyra_ShinR

Usage:
  blender --background --python scripts/blender/lyra_hero.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "lyra_hero.glb")
OUT_TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_TEX_DIR, exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Procedural NumPy PBR Texture Generator (Packed into GLB for WebGL!)
# ---------------------------------------------------------------------------
def height_to_normal_rgba(height_map, strength=2.2):
    """Converts a 2D float height map [0..1] into a tangent-space normal map RGBA."""
    dy = np.roll(height_map, -1, axis=0) - np.roll(height_map, 1, axis=0)
    dx = np.roll(height_map, -1, axis=1) - np.roll(height_map, 1, axis=1)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height_map)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgba = np.ones((*height_map.shape, 4), dtype=np.float32)
    rgba[..., 0] = (nx / ln) * 0.5 + 0.5
    rgba[..., 1] = (ny / ln) * 0.5 + 0.5
    rgba[..., 2] = (nz / ln) * 0.5 + 0.5
    return rgba


def make_blender_image(name, rgba_array, is_data=False):
    h, w, _ = rgba_array.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.pixels.foreach_set(np.clip(rgba_array, 0.0, 1.0).astype(np.float32).ravel())
    img.update()
    png_path = os.path.join(OUT_TEX_DIR, f"{name}.png")
    img.filepath_raw = png_path
    img.file_format = "PNG"
    img.save()
    img.reload()
    img.colorspace_settings.name = "Non-Color" if is_data else "sRGB"
    img.pack()
    return img


def generate_pbr_texture_pack():
    """Synthesizes real UV-mapped Albedo, Roughness, and Normal textures packed into GLB."""
    rng = np.random.default_rng(42)
    N = 256
    u = np.linspace(0.0, 1.0, N, endpoint=False)
    v = np.linspace(0.0, 1.0, N, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    # 1. SLEEK DARK SMOKED LEATHER (Fine micro-pebble grain + subtle corset stitching)
    grain = (
        0.5
        + 0.16 * np.sin(uu * 96.0 * math.pi + np.sin(vv * 54.0 * math.pi))
        + 0.14 * np.cos(vv * 92.0 * math.pi + np.cos(uu * 62.0 * math.pi))
        + 0.12 * rng.uniform(-1.0, 1.0, (N, N))
    )
    grain = np.clip(grain, 0.0, 1.0)
    seam_mask = np.exp(-((np.sin(uu * 4.0 * math.pi)) ** 2) * 320.0)
    leather_h = np.clip(grain * 0.55 + seam_mask * 0.45, 0.0, 1.0)
    leather_col = np.ones((N, N, 4), dtype=np.float32)
    leather_col[..., 0] = 0.048 + 0.022 * grain + 0.055 * seam_mask
    leather_col[..., 1] = 0.044 + 0.020 * grain + 0.042 * seam_mask
    leather_col[..., 2] = 0.046 + 0.020 * grain + 0.020 * seam_mask
    leather_rough = np.ones((N, N, 4), dtype=np.float32)
    r_val = np.clip(0.50 - 0.10 * grain + 0.14 * seam_mask, 0.30, 0.78)
    leather_rough[..., 0] = leather_rough[..., 1] = leather_rough[..., 2] = r_val

    # 2. WEATHERED DARK JADE-FOREST LINEN (Fine linen weave + crisp antique gold embroidered hem)
    weave_u = np.sin(uu * 180.0 * math.pi) * 0.5 + 0.5
    weave_v = np.sin(vv * 180.0 * math.pi) * 0.5 + 0.5
    weave = 0.5 * (weave_u + weave_v)
    mottle = 0.5 + 0.25 * np.sin(uu * 6.0 * math.pi) * np.cos(vv * 5.0 * math.pi) + 0.12 * rng.uniform(-1, 1, (N, N))
    # Crisp continuous antique-gold embroidered hem band near bottom UV (v < 0.045)
    hem_band = np.clip((0.042 - vv) / 0.012, 0.0, 1.0)
    hem_scroll = 0.75 + 0.25 * np.sin(uu * 64.0 * math.pi)
    hem_gold = hem_band * hem_scroll
    cloth_h = np.clip(weave * 0.55 + hem_gold * 0.45, 0.0, 1.0)
    cloth_col = np.ones((N, N, 4), dtype=np.float32)
    base_r = 0.055 + 0.022 * mottle + 0.012 * weave
    base_g = 0.095 + 0.034 * mottle + 0.016 * weave
    base_b = 0.082 + 0.028 * mottle + 0.014 * weave
    cloth_col[..., 0] = base_r * (1.0 - hem_gold) + 0.52 * hem_gold
    cloth_col[..., 1] = base_g * (1.0 - hem_gold) + 0.38 * hem_gold
    cloth_col[..., 2] = base_b * (1.0 - hem_gold) + 0.15 * hem_gold
    cloth_rough = np.ones((N, N, 4), dtype=np.float32)
    cr = np.clip(0.92 - 0.42 * hem_gold - 0.03 * weave, 0.32, 0.98)
    cloth_rough[..., 0] = cloth_rough[..., 1] = cloth_rough[..., 2] = cr

    # 3. SILKY SILVER-WHITE HAIR STRANDS (Fine silky waves)
    strands = (
        0.5
        + 0.25 * np.sin(uu * 90.0 * math.pi + 1.8 * np.sin(vv * 5.0 * math.pi))
        + 0.15 * np.cos(uu * 150.0 * math.pi - 1.2 * np.sin(vv * 7.0 * math.pi))
    )
    strands = np.clip(strands, 0.0, 1.0)
    root_ao = np.clip(0.66 + 0.34 * (1.0 - vv), 0.58, 1.0)
    hair_col = np.ones((N, N, 4), dtype=np.float32)
    hair_col[..., 0] = (0.64 + 0.18 * strands) * root_ao
    hair_col[..., 1] = (0.66 + 0.18 * strands) * root_ao
    hair_col[..., 2] = (0.70 + 0.18 * strands) * root_ao
    hair_rough = np.ones((N, N, 4), dtype=np.float32)
    hr = np.clip(0.42 - 0.14 * strands, 0.24, 0.62)
    hair_rough[..., 0] = hair_rough[..., 1] = hair_rough[..., 2] = hr

    # 4. ANTIQUE RUNED BRONZE
    patina = 0.5 + 0.22 * np.sin(uu * 24.0 * math.pi) * np.cos(vv * 24.0 * math.pi) + 0.10 * rng.uniform(-1, 1, (N, N))
    bronze_col = np.ones((N, N, 4), dtype=np.float32)
    bronze_col[..., 0] = np.clip(0.54 + 0.12 * patina, 0.0, 1.0)
    bronze_col[..., 1] = np.clip(0.38 + 0.10 * patina, 0.0, 1.0)
    bronze_col[..., 2] = np.clip(0.15 + 0.05 * patina, 0.0, 1.0)
    bronze_rough = np.ones((N, N, 4), dtype=np.float32)
    br = np.clip(0.30 - 0.08 * patina, 0.18, 0.48)
    bronze_rough[..., 0] = bronze_rough[..., 1] = bronze_rough[..., 2] = br

    # 5. CRISP 512x512 GOTHIC DARK-FANTASY FACE TEXTURE (u=0.5 front, v=0.48 eye line)
    NF = 512
    uf = np.linspace(0.0, 1.0, NF, endpoint=False)
    vf = np.linspace(0.0, 1.0, NF, endpoint=False)
    uuf, vvf = np.meshgrid(uf, vf)
    face_col = np.ones((NF, NF, 4), dtype=np.float32)
    face_col[..., 0] = 0.77
    face_col[..., 1] = 0.63
    face_col[..., 2] = 0.57

    # Atmospheric shadow cast by the wide witch hat brim over upper forehead & temples
    hat_shad = np.clip((vvf - 0.53) / 0.14, 0.0, 1.0) * 0.38
    side_shad = np.clip((np.abs(uuf - 0.50) - 0.11) / 0.14, 0.0, 1.0) * 0.24
    chin_shad = np.clip((0.26 - vvf) / 0.12, 0.0, 1.0) * 0.26
    face_col[..., :3] *= (1.0 - np.clip(hat_shad + side_shad + chin_shad, 0.0, 0.58))[..., None]

    # Subtle nose-bridge highlight + soft side-of-nose & under-nose contour shadow
    nose_hi = np.exp(-(((uuf - 0.50) / 0.009) ** 2 + ((vvf - 0.435) / 0.045) ** 2)) * 0.09
    face_col[..., :3] = np.clip(face_col[..., :3] + nose_hi[..., None], 0.0, 1.0)
    nose_under = np.exp(-(((uuf - 0.50) / 0.018) ** 2 + ((vvf - 0.388) / 0.008) ** 2)) * 0.22
    face_col[..., :3] *= (1.0 - nose_under)[..., None]

    # Soft gothic rosy-peach cheek contour
    for cx in (0.415, 0.585):
        blush = np.exp(-(((uuf - cx) / 0.040) ** 2 + ((vvf - 0.405) / 0.030) ** 2))
        face_col[..., 0] = face_col[..., 0] * (1.0 - 0.16 * blush) + 0.72 * (0.16 * blush)
        face_col[..., 1] = face_col[..., 1] * (1.0 - 0.24 * blush) + 0.38 * (0.24 * blush)
        face_col[..., 2] = face_col[..., 2] * (1.0 - 0.24 * blush) + 0.38 * (0.24 * blush)

    # LARGE EXPRESSIVE SMOKY GOTHIC ALMOND EYES (matching lyra.webp!)
    for s_eye, cx in [(-1.0, 0.440), (1.0, 0.560)]:
        # Soft dark smoky eyeshadow halo around the socket
        smoky = np.exp(-(((uuf - cx) / 0.038) ** 2 + ((vvf - 0.482) / 0.024) ** 2)) * 0.36
        face_col[..., :3] *= (1.0 - smoky)[..., None]
        # Crisp almond sclera (tilted slightly upward at outer corner for alluring gaze)
        tilt_v = 0.478 + 0.006 * s_eye * np.clip((uuf - cx) * s_eye / 0.032, -1.0, 1.0)
        sclera = np.clip(1.0 - (((uuf - cx) / 0.030) ** 2 + ((vvf - tilt_v) / 0.0145) ** 2), 0.0, 1.0)
        sclera_m = np.clip(sclera * 4.0, 0.0, 1.0)
        face_col[..., 0] = face_col[..., 0] * (1.0 - 0.85 * sclera_m) + 0.92 * (0.85 * sclera_m)
        face_col[..., 1] = face_col[..., 1] * (1.0 - 0.85 * sclera_m) + 0.90 * (0.85 * sclera_m)
        face_col[..., 2] = face_col[..., 2] * (1.0 - 0.85 * sclera_m) + 0.91 * (0.85 * sclera_m)
        # Luminous silver-jade iris with dark outer limbal ring
        r_iris = np.sqrt(((uuf - cx) / 0.0175) ** 2 + ((vvf - (tilt_v - 0.001)) / 0.0185) ** 2)
        iris_m = np.clip((1.0 - r_iris) * 5.0, 0.0, 1.0) * sclera_m
        limbal = np.exp(-(((r_iris - 0.82) / 0.14) ** 2)) * iris_m
        face_col[..., 0] = face_col[..., 0] * (1.0 - iris_m) + (0.28 * (1.0 - 0.7 * limbal)) * iris_m
        face_col[..., 1] = face_col[..., 1] * (1.0 - iris_m) + (0.44 * (1.0 - 0.7 * limbal)) * iris_m
        face_col[..., 2] = face_col[..., 2] * (1.0 - iris_m) + (0.42 * (1.0 - 0.7 * limbal)) * iris_m
        # Deep dark pupil
        pupil = np.clip((1.0 - np.sqrt(((uuf - cx) / 0.008) ** 2 + ((vvf - (tilt_v - 0.001)) / 0.009) ** 2)) * 5.0, 0.0, 1.0)
        face_col[..., :3] *= (1.0 - 0.92 * pupil)[..., None]
        # Bold winged upper eyeliner + subtle lower lash line
        upper_curve = tilt_v + 0.011 * np.sqrt(np.clip(1.0 - ((uuf - cx) / 0.036) ** 2, 0.0, 1.0)) + 0.005 * np.clip((uuf - cx) * s_eye / 0.030, 0.0, 1.0)
        lash_up = np.exp(-(((uuf - cx) / 0.034) ** 2 + ((vvf - upper_curve) / 0.0042) ** 2))
        lash_lo = np.exp(-(((uuf - cx) / 0.026) ** 2 + ((vvf - (tilt_v - 0.012)) / 0.0032) ** 2)) * 0.55
        # Refined gracefully arched eyebrow
        brow_arch = 0.525 + 0.007 * np.sin(np.clip((uuf - cx) * s_eye / 0.034 + 0.5, 0.0, 1.0) * math.pi)
        brow = np.exp(-(((uuf - cx) / 0.034) ** 2 + ((vvf - brow_arch) / 0.0038) ** 2)) * 0.82
        dark_m = np.clip(lash_up * 0.98 + lash_lo + brow, 0.0, 0.98)
        face_col[..., :3] *= (1.0 - dark_m * 0.94)[..., None]
        # Crisp bright specular catchlight on iris
        catch = np.exp(-(((uuf - (cx + 0.005)) / 0.0042) ** 2 + ((vvf - (tilt_v + 0.005)) / 0.0045) ** 2))
        face_col[..., :3] = np.clip(face_col[..., :3] + catch[..., None] * 0.95, 0.0, 1.0)

    # Full sculpted dark crimson-rose lips with cupid's bow & lower-lip shadow
    lip_dip = 0.0038 * np.exp(-(((uuf - 0.50) / 0.007) ** 2))
    lip_up = np.exp(-(((uuf - 0.50) / 0.026) ** 2 + ((vvf - (0.346 - lip_dip)) / 0.0072) ** 2))
    lip_lo = np.exp(-(((uuf - 0.50) / 0.023) ** 2 + ((vvf - 0.335) / 0.0082) ** 2))
    lips = np.clip(lip_up * 0.95 + lip_lo * 0.85, 0.0, 1.0)
    face_col[..., 0] = face_col[..., 0] * (1.0 - 0.84 * lips) + 0.46 * (0.84 * lips)
    face_col[..., 1] = face_col[..., 1] * (1.0 - 0.88 * lips) + 0.10 * (0.88 * lips)
    face_col[..., 2] = face_col[..., 2] * (1.0 - 0.88 * lips) + 0.12 * (0.88 * lips)
    # Soft shadow under lower lip
    under_lip = np.exp(-(((uuf - 0.50) / 0.020) ** 2 + ((vvf - 0.320) / 0.007) ** 2)) * 0.24
    face_col[..., :3] *= (1.0 - under_lip)[..., None]

    # 6. ANATOMICAL BODY SKIN SHADING MAP (Clavicle, Choker/Corset Contact AO, Cleavage Shadow & Boot-Top AO)
    skin_col = np.ones((N, N, 4), dtype=np.float32)
    skin_col[..., 0] = 0.77
    skin_col[..., 1] = 0.63
    skin_col[..., 2] = 0.57
    # Top & bottom contact AO (under choker/chin at v > 0.82 and corset/boot seam at v < 0.16)
    top_ao = np.clip((vv - 0.74) / 0.26, 0.0, 1.0) * 0.38
    bot_ao = np.clip((0.20 - vv) / 0.20, 0.0, 1.0) * 0.34
    # Center cleavage & clavicle shadow along front midline (u ~ 0.75 in standard loft where -Y is 3/4 turn!)
    front_u = np.minimum(np.abs(uu - 0.75), 1.0 - np.abs(uu - 0.75))
    cleavage = np.exp(-((front_u / 0.032) ** 2)) * np.clip((0.46 - vv) / 0.32, 0.0, 1.0) * 0.42
    clavicle = np.exp(-(((vv - 0.56) / 0.055) ** 2)) * np.exp(-(((front_u - 0.10) / 0.06) ** 2)) * 0.22
    # Soft warm-rose anatomical subsurface tint in shaded areas
    shad = np.clip(top_ao + bot_ao + cleavage + clavicle, 0.0, 0.62)
    skin_col[..., 0] *= 1.0 - shad * 0.78
    skin_col[..., 1] *= 1.0 - shad * 0.90
    skin_col[..., 2] *= 1.0 - shad * 0.88

    return {
        "leather": (
            make_blender_image("Tex_Lyra_Leather_Col", leather_col, False),
            make_blender_image("Tex_Lyra_Leather_Rough", leather_rough, True),
            make_blender_image("Tex_Lyra_Leather_Norm", height_to_normal_rgba(leather_h, 2.4), True),
        ),
        "cloth": (
            make_blender_image("Tex_Lyra_Cloth_Col", cloth_col, False),
            make_blender_image("Tex_Lyra_Cloth_Rough", cloth_rough, True),
            make_blender_image("Tex_Lyra_Cloth_Norm", height_to_normal_rgba(cloth_h, 2.6), True),
        ),
        "hair": (
            make_blender_image("Tex_Lyra_Hair_Col", hair_col, False),
            make_blender_image("Tex_Lyra_Hair_Rough", hair_rough, True),
            make_blender_image("Tex_Lyra_Hair_Norm", height_to_normal_rgba(strands, 2.0), True),
        ),
        "bronze": (
            make_blender_image("Tex_Lyra_Bronze_Col", bronze_col, False),
            make_blender_image("Tex_Lyra_Bronze_Rough", bronze_rough, True),
            make_blender_image("Tex_Lyra_Bronze_Norm", height_to_normal_rgba(patina, 1.4), True),
        ),
        "face": (
            make_blender_image("Tex_Lyra_Face_Col", face_col, False),
            None,
            None,
        ),
        "skin": (
            make_blender_image("Tex_Lyra_Skin_Col", skin_col, False),
            None,
            None,
        ),
    }


def make_textured_pbr_mat(name, col_img=None, rough_img=None, norm_img=None, base_color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.5, norm_strength=0.65, subsurf=0.0):
    mat = bpy.data.materials.new(name=name)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if subsurf > 0.0 and "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurf
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.015

    if col_img is not None:
        t_col = nodes.new("ShaderNodeTexImage")
        t_col.image = col_img
        links.new(t_col.outputs["Color"], bsdf.inputs["Base Color"])
    if rough_img is not None:
        t_r = nodes.new("ShaderNodeTexImage")
        t_r.image = rough_img
        links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])
    if norm_img is not None:
        t_n = nodes.new("ShaderNodeTexImage")
        t_n.image = norm_img
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = norm_strength
        links.new(t_n.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_materials():
    tex = generate_pbr_texture_pack()
    return {
        "leather": make_textured_pbr_mat("Lyra_SmokedLeather", *tex["leather"], metallic=0.14, norm_strength=0.22),
        "cloth": make_textured_pbr_mat("Lyra_JadeCloak", *tex["cloth"], metallic=0.04, norm_strength=0.28),
        "hair": make_textured_pbr_mat("Lyra_SilverHair", *tex["hair"], metallic=0.06, norm_strength=0.30),
        "bronze": make_textured_pbr_mat("Lyra_AntiqueBronze", *tex["bronze"], metallic=0.74, norm_strength=0.35),
        "face": make_textured_pbr_mat("Lyra_FacePorcelain", *tex["face"], metallic=0.0, roughness=0.44, subsurf=0.14),
        "skin": make_textured_pbr_mat("Lyra_SkinPorcelain", *tex["skin"], metallic=0.0, roughness=0.42, subsurf=0.16),
        "jade_gem": make_textured_pbr_mat("Lyra_JadeGem", base_color=(0.24, 0.68, 0.58), metallic=0.15, roughness=0.18),
    }


# ---------------------------------------------------------------------------
# UV-Aware BMesh Builders
# ---------------------------------------------------------------------------
def make_pivot_empty(name, loc, parent, col):
    empty = bpy.data.objects.new(name, None)
    empty.location = Vector(loc)
    col.objects.link(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def finish_mesh(name, bm, mat, parent, col, sharp_deg=44.0, use_edge_split=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    if isinstance(mat, list):
        for m in mat:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    if use_edge_split:
        mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        mod.split_angle = math.radians(sharp_deg)
        mod.use_edge_angle = True
        mod.use_edge_sharp = True
    return obj


def loft_rings_uv(bm, rings, closed_caps=True, u_repeat=1.0, v_repeat=1.0, mat_idx=0):
    """Lofts rings into clean quad strips WITH normalized UV coordinates."""
    uv_layer = bm.loops.layers.uv.verify()
    vrings = [[bm.verts.new(p) for p in r] for r in rings]
    nr = len(vrings)
    n = len(vrings[0])
    for ri in range(nr - 1):
        v0 = (ri / max(1, nr - 1)) * v_repeat
        v1 = ((ri + 1) / max(1, nr - 1)) * v_repeat
        r0, r1 = vrings[ri], vrings[ri + 1]
        for i in range(n):
            j = (i + 1) % n
            u0 = (i / n) * u_repeat
            u1 = ((i + 1) / n) * u_repeat
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = mat_idx
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv
    if closed_caps:
        f0 = bm.faces.new(list(reversed(vrings[0])))
        f0.material_index = mat_idx
        f1 = bm.faces.new(vrings[-1])
        f1.material_index = mat_idx


def add_filigree_rib_uv(bm, pts, width=0.007, height=0.007, outward_dir=None):
    rings = []
    for i, p in enumerate(pts):
        tang = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else (p - pts[i - 1]).normalized()
        nrm = outward_dir(p) if outward_dir else (Vector((p.x, p.y, 0.0)).normalized() if abs(p.x) + abs(p.y) > 1e-4 else Vector((0, -1, 0)))
        side = tang.cross(nrm)
        side = Vector((1, 0, 0)) if side.length < 1e-5 else side.normalized()
        nrm = side.cross(tang).normalized()
        t = i / max(1, len(pts) - 1)
        taper = 0.55 + 0.45 * math.sin(t * math.pi)
        w, h = width * taper, height * taper
        rings.append([p + side * w, p + nrm * h, p - side * w, p - nrm * (h * 0.45)])
    loft_rings_uv(bm, rings, closed_caps=True)


def add_wavy_hair_lock(bm, path_pts, w_start=0.026, w_end=0.004, thick=0.012):
    """Sculpts a tapered, slightly curved ribbon-volume hair lock with vertical strand UVs."""
    rings = []
    for i, p in enumerate(path_pts):
        t = i / max(1, len(path_pts) - 1)
        tang = (path_pts[i + 1] - p).normalized() if i < len(path_pts) - 1 else (p - path_pts[i - 1]).normalized()
        out = Vector((p.x, p.y, 0.0))
        out = out.normalized() if out.length > 1e-4 else Vector((0, 1, 0))
        side = tang.cross(out)
        side = Vector((1, 0, 0)) if side.length < 1e-5 else side.normalized()
        out = side.cross(tang).normalized()
        w = w_start * (1.0 - t) + w_end * t
        th = thick * (1.0 - 0.72 * t)
        rings.append(
            [
                p + side * w,
                p + side * (w * 0.45) + out * th,
                p - side * (w * 0.45) + out * th,
                p - side * w,
                p - out * (th * 0.4),
            ]
        )
    loft_rings_uv(bm, rings, closed_caps=True, u_repeat=1.0, v_repeat=1.0)


# ---------------------------------------------------------------------------
# 1. HEAD — Sculpted Stylized Face, Wavy Silver Locks & Wide Tilted Witch Hat
# ---------------------------------------------------------------------------
def build_head_and_hair(mats, head_parent, hair_parent, col):
    # A. Sculpted Stylized Head with Spherical UVs mapped to Tex_Lyra_Face_Col (u=0.5 front -Y!)
    bm_face = bmesh.new()
    uv_layer = bm_face.loops.layers.uv.verify()
    n_u, n_v = 28, 20
    grid = []
    for iv in range(n_v + 1):
        v_frac = iv / n_v  # 0 = chin bottom, 1 = crown top
        phi = -math.pi * 0.48 + v_frac * math.pi * 0.96
        cp, sp = math.cos(phi), math.sin(phi)
        row = []
        for iu in range(n_u + 1):
            u_frac = iu / n_u  # 0.5 = front (-Y)
            theta = (u_frac - 0.5) * math.tau - math.pi * 0.5
            ct, st = math.cos(theta), math.sin(theta)
            # Refined heart-shaped jaw + subtle sculpted brow, eye-socket recess, slender nose & lips
            jaw_taper = 0.66 + 0.34 * min(1.0, (v_frac / 0.44) ** 0.85)
            rx = 0.114 * jaw_taper
            ry = 0.122 * (0.82 + 0.18 * min(1.0, v_frac / 0.36))
            rz = 0.144
            front_w = math.exp(-(((u_frac - 0.5) / 0.042) ** 2))
            nose = 0.017 * front_w * math.exp(-(((v_frac - 0.43) / 0.055) ** 2))
            lips_bump = 0.009 * math.exp(-(((u_frac - 0.5) / 0.032) ** 2 + ((v_frac - 0.34) / 0.025) ** 2))
            chin = 0.012 * front_w * math.exp(-(((v_frac - 0.18) / 0.075) ** 2))
            eye_recess = 0.007 * (
                math.exp(-(((u_frac - 0.44) / 0.032) ** 2 + ((v_frac - 0.48) / 0.025) ** 2))
                + math.exp(-(((u_frac - 0.56) / 0.032) ** 2 + ((v_frac - 0.48) / 0.025) ** 2))
            )
            x = ct * cp * rx
            y = st * cp * ry - (nose + lips_bump + chin - eye_recess)
            z = sp * rz + 0.01
            row.append(bm_face.verts.new(Vector((x, y, z))))
        grid.append(row)

    for iv in range(n_v):
        for iu in range(n_u):
            f = bm_face.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
            uvs = [
                (iu / n_u, iv / n_v),
                ((iu + 1) / n_u, iv / n_v),
                ((iu + 1) / n_u, (iv + 1) / n_v),
                (iu / n_u, (iv + 1) / n_v),
            ]
            for lp, uv in zip(f.loops, uvs):
                lp[uv_layer].uv = uv

    finish_mesh("Head_SculptedFace", bm_face, mats["face"], head_parent, col, use_edge_split=False)

    # B. NO BANGS / CENTER-PARTED WAVY SILVER HAIR sweeping from temples behind cheeks & over shoulders (faithful to lyra.webp!)
    bm_hair_head = bmesh.new()
    # Back-and-crown hair base tucked strictly BEHIND the forehead under the hat (zero straight fringe!)
    cap_rings = []
    for z, rx, ry, y_shift in [(0.075, 0.116, 0.118, 0.028), (0.115, 0.118, 0.124, 0.022), (0.145, 0.095, 0.102, 0.016), (0.162, 0.032, 0.036, 0.012)]:
        cap_rings.append([Vector((math.cos((i / 24) * math.tau) * rx, math.sin((i / 24) * math.tau) * ry + y_shift, z)) for i in range(24)])
    loft_rings_uv(bm_hair_head, cap_rings, closed_caps=True, u_repeat=2.0, v_repeat=1.0)

    # Center-parted voluminous wavy side locks sweeping smoothly outward from temples (ZERO forehead bangs!)
    for side in (-1.0, 1.0):
        for li, (x0, y0, spread, length, w_top, wave_p) in enumerate(
            [
                (0.082, -0.048, 0.085, 0.36, 0.046, 0.2),   # Temple framing wave sweeping outward past cheekbone
                (0.102, 0.005, 0.118, 0.44, 0.058, 1.5),    # Mid voluminous shoulder wave
                (0.095, 0.062, 0.128, 0.48, 0.062, 2.7),    # Rear cascading wave
            ]
        ):
            pts = []
            for k in range(10):
                t = k / 9.0
                wx = 0.024 * math.sin(t * math.pi * 2.5 + wave_p)
                wy = 0.018 * math.cos(t * math.pi * 2.1 + wave_p)
                # Starts cleanly tucked inside hat brim at z=0.105 and arches outward around cheek
                pts.append(Vector((side * (x0 + spread * (t ** 1.05) + wx), y0 + 0.025 * t + wy, 0.105 - length * t)))
            add_wavy_hair_lock(bm_hair_head, pts, w_start=w_top, w_end=0.008, thick=0.016)

    finish_mesh("Head_SilverLocks", bm_hair_head, mats["hair"], head_parent, col, use_edge_split=False)

    # Broad multi-wave draped silver hair veil on Lyra_Hair pivot (y=+0.155 back, z=0.04)
    bm_hair_veil = bmesh.new()
    uv_hv = bm_hair_veil.loops.layers.uv.verify()
    nhu, nhv = 20, 16
    hg_o, hg_i = [], []
    for iv in range(nhv + 1):
        v = iv / nhv
        ro, ri = [], []
        w = 0.28 + 0.24 * (v ** 0.9)
        for iu in range(nhu + 1):
            u = -1.0 + 2.0 * (iu / nhu)
            x = u * w * 0.5 + 0.024 * math.sin(v * math.pi * 2.8 + u * 2.2) * v
            feathered = 0.075 * abs(math.sin(u * 9.5 + 0.4)) * (v ** 2.2)
            z = 0.05 - v * (0.54 - feathered)
            wave_y = 0.026 * math.sin(u * math.pi * 3.5 + v * 3.0) * (0.2 + 0.8 * v)
            y = -0.02 + 0.14 * (v ** 1.1) - 0.04 * (u * u) * (1.0 - v * 0.6) + wave_y
            ro.append(bm_hair_veil.verts.new(Vector((x, y + 0.007, z))))
            ri.append(bm_hair_veil.verts.new(Vector((x, y - 0.007, z))))
        hg_o.append(ro)
        hg_i.append(ri)
    for iv in range(nhv):
        for iu in range(nhu):
            f1 = bm_hair_veil.faces.new((hg_o[iv][iu], hg_o[iv][iu + 1], hg_o[iv + 1][iu + 1], hg_o[iv + 1][iu]))
            f2 = bm_hair_veil.faces.new((hg_i[iv][iu], hg_i[iv + 1][iu], hg_i[iv + 1][iu + 1], hg_i[iv][iu + 1]))
            u0, u1 = (iu / nhu) * 2.0, ((iu + 1) / nhu) * 2.0
            v0, v1 = iv / nhv, (iv + 1) / nhv
            for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_hv].uv = uv
            for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                lp[uv_hv].uv = uv
    finish_mesh("Hair_WavyVeil", bm_hair_veil, mats["hair"], hair_parent, col, use_edge_split=False)

    # C. Iconic Wide-Brimmed Sculpted Witch Hat (Tilted, Organic Undulating Brim + Tall Pointed Crown + Diamond Star Buckle!)
    bm_hat = bmesh.new()
    bm_hat_bronze = bmesh.new()

    hat_rot = Matrix.Rotation(math.radians(-5.0), 4, "Y") @ Matrix.Rotation(math.radians(2.0), 4, "X")
    hat_org = Vector((0.0, 0.012, 0.104))

    def to_hat(v):
        return hat_org + (hat_rot @ v)

    # Wide organic undulating leather brim (r = 0.135 out to 0.56 with thickness!)
    brim_segs = 36
    brim_rings_top, brim_rings_bot = [], []
    for ir, (rad, z_base, wave_amp) in enumerate([(0.132, 0.032, 0.002), (0.24, 0.018, 0.010), (0.38, -0.006, 0.022), (0.54, -0.038, 0.034)]):
        rt, rb = [], []
        for i in range(brim_segs):
            ang = (i / brim_segs) * math.tau
            # Classic graceful witch-hat brim wave (dips slightly on left/right, lifts subtly in front!)
            wave = wave_amp * math.cos(ang * 2.0 + 0.4) + wave_amp * 0.45 * math.sin(ang - 0.2)
            p = Vector((math.cos(ang) * rad, math.sin(ang) * rad, z_base + wave))
            rt.append(to_hat(p + Vector((0, 0, 0.007))))
            rb.append(to_hat(p - Vector((0, 0, 0.007))))
        brim_rings_top.append(rt)
        brim_rings_bot.append(rb)
    loft_rings_uv(bm_hat, brim_rings_top, closed_caps=False, u_repeat=3.0, v_repeat=1.5)
    loft_rings_uv(bm_hat, list(reversed(brim_rings_bot)), closed_caps=False, u_repeat=3.0, v_repeat=1.5)
    # Close outer brim edge
    loft_rings_uv(bm_hat, [brim_rings_top[-1], brim_rings_bot[-1]], closed_caps=False, u_repeat=4.0, v_repeat=0.2)

    # Tall Sculpted Pointed Gothic Crown (with subtle organic lean & leather crease)
    crown_prof = [
        (0.025, 0.148, 0.000, 0.000),
        (0.140, 0.124, 0.012, 0.008),
        (0.290, 0.088, 0.032, 0.022),
        (0.450, 0.048, 0.056, 0.040),
        (0.620, 0.006, 0.072, 0.056),
    ]
    c_rings = []
    for z, rad, sx, sy in crown_prof:
        ring = []
        for i in range(24):
            ang = (i / 24) * math.tau
            crease = 1.0 + 0.04 * math.sin(ang * 5.0 + z * 8.0)
            ring.append(to_hat(Vector((sx + math.cos(ang) * rad * crease, sy + math.sin(ang) * rad * crease, z))))
        c_rings.append(ring)
    loft_rings_uv(bm_hat, c_rings, closed_caps=True, u_repeat=2.0, v_repeat=2.0)

    # Sculpted Antique Bronze Hatband + Iconic Diamond Star Buckle at front (-Y)
    band_rings = []
    for zo, rad in [(0.026, 0.154), (0.052, 0.152), (0.074, 0.144)]:
        band_rings.append([to_hat(Vector((math.cos((i / 24) * math.tau) * rad, math.sin((i / 24) * math.tau) * rad, zo))) for i in range(24)])
    loft_rings_uv(bm_hat_bronze, band_rings, closed_caps=False)
    # Diamond Star Buckle on front of hatband
    b_steps = [(0.054, -0.146, 0.054, 0.046), (0.054, -0.166, 0.042, 0.036), (0.054, -0.176, 0.014, 0.012)]
    bk_rings = [[to_hat(Vector((0, y, z + wz))), to_hat(Vector((wx, y, z))), to_hat(Vector((0, y, z - wz))), to_hat(Vector((-wx, y, z)))] for z, y, wx, wz in b_steps]
    loft_rings_uv(bm_hat_bronze, bk_rings, closed_caps=True)

    finish_mesh("Head_WitchHatLeather", bm_hat, mats["leather"], head_parent, col, sharp_deg=42.0, use_edge_split=False)
    finish_mesh("Head_HatBronzeBuckle", bm_hat_bronze, mats["bronze"], head_parent, col, sharp_deg=32.0, use_edge_split=True)


# ---------------------------------------------------------------------------
# 2. TORSO — Hourglass Stitched Leather Corset, Choker Pendant, Diagonal Hip Belt & Jade Mantle
# ---------------------------------------------------------------------------
def build_torso_and_cape(mats, torso_parent, cape_parent, col):
    bm_corset = bmesh.new()
    bm_skin = bmesh.new()
    bm_bronze = bmesh.new()
    bm_mantle = bmesh.new()

    # A. Anatomical Hourglass Stitched Leather Corset + Prominent Sculpted Bust (faithful to lyra.webp!)
    corset_prof = [
        (-0.10, 0.088, 0.095, 0.115),  # High-cut bodysuit bottom
        (0.02, 0.174, 0.136, 0.148),   # Sculpted hips
        (0.14, 0.120, 0.102, 0.110),   # Narrow hourglass waist
        (0.26, 0.156, 0.134, 0.124),   # Under-bust ribcage
        (0.37, 0.198, 0.178, 0.136),   # Bust base
        (0.45, 0.178, 0.150, 0.130),   # Sweetheart corset rim
    ]
    segs = 32
    c_rings = []
    for z, rx, ry_f, ry_b in corset_prof:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            # Prominent twin sculpted bust cups with deep central cleavage valley!
            bust_mod = 1.0
            if sa < -0.20 and 0.27 < z < 0.46:
                bust_w = math.exp(-(((z - 0.375) / 0.068) ** 2))
                lobe = math.exp(-(((abs(ca) - 0.44) / 0.26) ** 2))
                cleave = math.exp(-((ca / 0.15) ** 2))
                bust_mod = 1.0 + 0.34 * bust_w * lobe - 0.14 * bust_w * cleave
            ring.append(Vector((ca * rx, sa * ry * bust_mod, z)))
        c_rings.append(ring)
    loft_rings_uv(bm_corset, c_rings, closed_caps=True, u_repeat=2.0, v_repeat=1.5)

    # Exposed Pale Upper Bust, Cleavage, Clavicle & Neck (tucked cleanly inside corset rim below z=0.45)
    skin_prof = [
        (0.41, 0.168, 0.136, 0.120),
        (0.46, 0.172, 0.142, 0.120),
        (0.54, 0.154, 0.118, 0.108),
        (0.62, 0.098, 0.088, 0.086),
        (0.72, 0.058, 0.058, 0.058),
    ]
    s_rings = []
    for z, rx, ry_f, ry_b in skin_prof:
        ring = []
        for i in range(28):
            ang = (i / 28) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            if sa < -0.20 and 0.43 < z < 0.52:
                uw = math.exp(-(((z - 0.455) / 0.042) ** 2))
                lobe = math.exp(-(((abs(ca) - 0.42) / 0.25) ** 2))
                cleave = math.exp(-((ca / 0.15) ** 2))
                ry *= 1.0 + 0.28 * uw * lobe - 0.16 * uw * cleave
            ring.append(Vector((ca * rx, sa * ry, z)))
        s_rings.append(ring)
    loft_rings_uv(bm_skin, s_rings, closed_caps=True)

    # High Dark Leather Choker clearly visible on the neck + Hanging Bronze Star Pendant on upper sternum
    chok_rings = [[Vector((math.cos((i / 20) * math.tau) * r, math.sin((i / 20) * math.tau) * r, z)) for i in range(20)] for z, r in [(0.625, 0.088), (0.655, 0.082), (0.688, 0.074)]]
    loft_rings_uv(bm_corset, chok_rings, closed_caps=True)
    # Diamond pendant hanging cleanly proud at z = 0.58, y = -0.120
    pend_steps = [(0.585, -0.108, 0.024, 0.032), (0.585, -0.124, 0.018, 0.024), (0.585, -0.132, 0.006, 0.008)]
    loft_rings_uv(bm_bronze, [[Vector((0, y, z + wz)), Vector((wx, y, z)), Vector((0, y, z - wz)), Vector((-wx, y, z))] for z, y, wx, wz in pend_steps], closed_caps=True)

    # Sweetheart Corset Bronze Neckline Trim hugging the prominent twin bust cups + Vertical Boning Ribs
    neck_pts = []
    for k in range(21):
        f = k / 20.0
        ang = -math.pi * 0.82 + f * (math.pi * 0.64)
        ca, sa = math.cos(ang), math.sin(ang)
        lobe = math.exp(-(((abs(ca) - 0.44) / 0.26) ** 2))
        cleave = math.exp(-((ca / 0.15) ** 2))
        ry_n = 0.154 * (1.0 + 0.30 * lobe - 0.14 * cleave)
        dip = -0.044 * cleave + 0.014 * lobe
        neck_pts.append(Vector((ca * 0.184, sa * ry_n, 0.448 + dip)))
    add_filigree_rib_uv(bm_bronze, neck_pts, width=0.006, height=0.0065)
    # Central vertical corset boning filigree
    add_filigree_rib_uv(bm_bronze, [Vector((0.0, -0.142, 0.04)), Vector((0.0, -0.114, 0.15)), Vector((0.0, -0.148, 0.28)), Vector((0.0, -0.148, 0.40))], width=0.0055, height=0.006)

    # Asymmetric Diagonal Hip Belt + Ornate Diamond Buckle + Right-Hip Grimoire Pouch + Chain!
    belt_rings = []
    for i in range(28):
        ang = (i / 28) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        # Asymmetric stylish diagonal tilt matching lyra.webp!
        z_b = 0.075 + 0.042 * ca
        rx, ry = 0.172, 0.142
        belt_rings.append(
            [
                Vector((ca * rx, sa * ry, z_b + 0.022)),
                Vector((ca * (rx + 0.016), sa * (ry + 0.016), z_b + 0.010)),
                Vector((ca * (rx + 0.016), sa * (ry + 0.016), z_b - 0.010)),
                Vector((ca * rx, sa * ry, z_b - 0.022)),
            ]
        )
    vrings = [[bm_corset.verts.new(p) for p in r] for r in belt_rings]
    for ri in range(len(vrings)):
        r0, r1 = vrings[ri], vrings[(ri + 1) % len(vrings)]
        for j in range(4):
            jn = (j + 1) % 4
            bm_corset.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    # Ornate Diamond Belt Buckle
    hb_steps = [(0.075, -0.148, 0.046, 0.042), (0.075, -0.168, 0.036, 0.032), (0.075, -0.178, 0.012, 0.010)]
    loft_rings_uv(bm_bronze, [[Vector((0, y, z + wz)), Vector((wx, y, z)), Vector((0, y, z - wz)), Vector((-wx, y, z))] for z, y, wx, wz in hb_steps], closed_caps=True)
    # Draped golden chain swag across front-left hip
    chain_pts = [Vector((-0.02 + 0.17 * (k / 10.0), -0.155 + 0.03 * ((k / 10.0) ** 2), 0.068 - 0.055 * math.sin((k / 10.0) * math.pi))) for k in range(11)]
    add_filigree_rib_uv(bm_bronze, chain_pts, width=0.005, height=0.005)

    # B. Draped Dark Forest-Jade Shoulder Mantle arching cleanly OVER both shoulder caps (zero arm-top poke!)
    m_nu, m_nv = 28, 12
    m_out, m_in = [], []
    for iv in range(m_nv + 1):
        v = iv / m_nv  # 0 = neck collar (z=0.65), 1 = outer draped shoulder hem (z=0.40)
        ro, ri = [], []
        rx = 0.102 + 0.290 * (v ** 0.65)
        ry = 0.096 + 0.165 * (v ** 0.72)
        for iu in range(m_nu + 1):
            ang = -math.pi * 0.24 + (iu / m_nu) * (math.pi * 1.48)
            ca, sa = math.cos(ang), math.sin(ang)
            fold = 0.012 * math.sin(ang * 5.0 + v * 2.0) * v
            z = 0.655 - 0.245 * (v ** 1.55) + 0.010 * math.sin(ang * 4.0) * v
            ro.append(bm_mantle.verts.new(Vector((ca * (rx + fold), sa * (ry + fold), z))))
            ri.append(bm_mantle.verts.new(Vector((ca * (rx + fold - 0.012), sa * (ry + fold - 0.012), z - 0.004))))
        m_out.append(ro)
        m_in.append(ri)
    uv_m = bm_mantle.loops.layers.uv.verify()
    for iv in range(m_nv):
        for iu in range(m_nu):
            f1 = bm_mantle.faces.new((m_out[iv][iu], m_out[iv][iu + 1], m_out[iv + 1][iu + 1], m_out[iv + 1][iu]))
            f2 = bm_mantle.faces.new((m_in[iv][iu], m_in[iv + 1][iu], m_in[iv + 1][iu + 1], m_in[iv][iu + 1]))
            # Map bottom hem (iv == m_nv) to v=0 so gold hem embroidery appears cleanly along mantle edge!
            v0, v1 = 1.0 - (iv / m_nv), 1.0 - ((iv + 1) / m_nv)
            u0, u1 = iu / m_nu, (iu + 1) / m_nu
            for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_m].uv = uv
            for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                lp[uv_m].uv = uv

    finish_mesh("Torso_CorsetLeather", bm_corset, mats["leather"], torso_parent, col, use_edge_split=False)
    finish_mesh("Torso_SkinUpper", bm_skin, mats["skin"], torso_parent, col, use_edge_split=False)
    finish_mesh("Torso_BronzeOrnaments", bm_bronze, mats["bronze"], torso_parent, col, sharp_deg=32.0, use_edge_split=True)
    finish_mesh("Torso_JadeMantle", bm_mantle, mats["cloth"], torso_parent, col, use_edge_split=False)

    # C. Wide Dramatically Tattered Dark Forest-Jade Cloak (Lyra_Cape pivot at z=0.60, y=+0.09)
    bm_cape = bmesh.new()
    uv_c = bm_cape.loops.layers.uv.verify()
    nu, nv = 32, 26
    w_top, w_bot, length = 0.52, 1.48, 1.44
    g_out, g_in = [], []
    for iv in range(nv + 1):
        v = iv / nv
        ro, ri = [], []
        w = w_top + (w_bot - w_top) * (v ** 1.15)
        for iu in range(nu + 1):
            u = -1.0 + 2.0 * (iu / nu)
            x = u * w * 0.5 + 0.08 * (v ** 1.5)
            tatter = 0.0
            if v > 0.68:
                tf = (v - 0.68) / 0.32
                tatter = (abs(math.sin(u * 9.0 + 0.3)) * 0.11 + abs(math.sin(u * 21.0 - 0.7)) * 0.06) * (tf ** 1.2)
            z = -v * (length - tatter)
            folds = (0.068 * math.sin(u * math.pi * 3.0) + 0.032 * math.sin(u * math.pi * 6.0 + 0.5)) * (0.12 + 0.88 * v)
            y = 0.06 + 0.26 * (v ** 1.2) - 0.05 * (u * u) * (1.0 - v * 0.7) + folds
            ro.append(bm_cape.verts.new(Vector((x, y + 0.005, z))))
            ri.append(bm_cape.verts.new(Vector((x, y - 0.005, z))))
        g_out.append(ro)
        g_in.append(ri)

    for iv in range(nv):
        for iu in range(nu):
            f1 = bm_cape.faces.new((g_out[iv][iu], g_out[iv][iu + 1], g_out[iv + 1][iu + 1], g_out[iv + 1][iu]))
            f2 = bm_cape.faces.new((g_in[iv][iu], g_in[iv + 1][iu], g_in[iv + 1][iu + 1], g_in[iv][iu + 1]))
            # Map bottom hem (v=1) to UV v=0 so gold hem embroidery runs along the tattered bottom!
            v0, v1 = 1.0 - (iv / nv), 1.0 - ((iv + 1) / nv)
            u0, u1 = (iu / nu) * 2.0, ((iu + 1) / nu) * 2.0
            for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_c].uv = uv
            for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                lp[uv_c].uv = uv

    finish_mesh("Cape_JadeTattered", bm_cape, mats["cloth"], cape_parent, col, use_edge_split=False)


# ---------------------------------------------------------------------------
# 3. ARMS & LEGS — Fitted Leather Sleeves/Gloves, Pale Thighs & Thigh-High Gothic Boots
# ---------------------------------------------------------------------------
def build_arm_and_forearm(side, mats, arm_parent, forearm_parent, col):
    tag = "R" if side > 0 else "L"
    bm_a = bmesh.new()
    # Smoothly rounded shoulder dome tucked cleanly under the jade shoulder mantle
    a_rings = [
        [Vector((math.cos((i / 14) * math.tau) * r, math.sin((i / 14) * math.tau) * r, z)) for i in range(14)]
        for z, r in [(0.025, 0.014), (0.010, 0.038), (-0.015, 0.052), (-0.12, 0.048), (-0.27, 0.043)]
    ]
    loft_rings_uv(bm_a, a_rings, closed_caps=True)
    finish_mesh(f"Arm{tag}_LeatherSleeve", bm_a, mats["leather"], arm_parent, col, use_edge_split=False)

    bm_f = bmesh.new()
    bm_fb = bmesh.new()
    f_rings = [[Vector((math.cos((i / 14) * math.tau) * r, math.sin((i / 14) * math.tau) * r, z)) for i in range(14)] for z, r in [(0.01, 0.045), (-0.14, 0.039), (-0.26, 0.032), (-0.31, 0.036), (-0.35, 0.024)]]
    loft_rings_uv(bm_f, f_rings, closed_caps=True)
    # Bronze filigree gauntlet cuff
    cuff_rings = [[Vector((math.cos((i / 14) * math.tau) * r, math.sin((i / 14) * math.tau) * r, -0.23 + zo)) for i in range(14)] for zo, r in [(-0.010, 0.036), (0.0, 0.042), (0.010, 0.036)]]
    loft_rings_uv(bm_fb, cuff_rings, closed_caps=False)
    finish_mesh(f"Forearm{tag}_LeatherGlove", bm_f, mats["leather"], forearm_parent, col, use_edge_split=False)
    finish_mesh(f"Forearm{tag}_BronzeCuff", bm_fb, mats["bronze"], forearm_parent, col, sharp_deg=34.0, use_edge_split=True)


def build_leg_and_shin(side, mats, leg_parent, shin_parent, col):
    tag = "R" if side > 0 else "L"
    bm_l = bmesh.new()
    # Sculpted pale thigh (z = 0.0 down to -0.40)
    l_rings = [
        [Vector((math.cos((i / 18) * math.tau) * rx, math.sin((i / 18) * math.tau) * ry, z)) for i in range(18)]
        for z, rx, ry in [(0.02, 0.098, 0.104), (-0.14, 0.092, 0.098), (-0.28, 0.080, 0.085), (-0.40, 0.068, 0.072)]
    ]
    loft_rings_uv(bm_l, l_rings, closed_caps=True)
    finish_mesh(f"Leg{tag}_ThighSkin", bm_l, mats["skin"], leg_parent, col, use_edge_split=False)

    # Thigh-High Dark Leather Gothic Boot + Pointed V-Bronze Knee Crown (ZERO gap!)
    bm_s = bmesh.new()
    bm_sb = bmesh.new()
    s_rings = []
    for z, rx, ry, peak_mult in [(0.075, 0.076, 0.082, 1.0), (0.035, 0.076, 0.082, 0.65), (-0.02, 0.074, 0.080, 0.25), (-0.14, 0.070, 0.076, 0.0), (-0.30, 0.052, 0.058, 0.0), (-0.42, 0.048, 0.056, 0.0)]:
        ring = []
        for i in range(20):
            ang = (i / 20) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            peak = 0.068 * peak_mult * (max(0.0, -sa) ** 1.6)
            ring.append(Vector((ca * rx, sa * ry, z + peak)))
        s_rings.append(ring)
    loft_rings_uv(bm_s, s_rings, closed_caps=True, u_repeat=1.5, v_repeat=2.0)

    # Sculpted Pointed Gothic Boot Foot (pointing -Y forward)
    foot_steps = [
        (0.04, -0.415, 0.044, 0.036),
        (-0.04, -0.420, 0.048, 0.038),
        (-0.12, -0.432, 0.044, 0.026),
        (-0.20, -0.442, 0.028, 0.014),
        (-0.24, -0.448, 0.008, 0.006),
    ]
    f_rings = [[Vector((math.cos((i / 12) * math.tau) * rx, y, max(-0.455, z + math.sin((i / 12) * math.tau) * rz))) for i in range(12)] for y, z, rx, rz in foot_steps]
    loft_rings_uv(bm_s, f_rings, closed_caps=True)

    # Ornate V-Crown Bronze Filigree Rim flush on the top edge of the thigh-high boot
    crown_pts = []
    for k in range(19):
        f = k / 18.0
        ang = -math.pi * 0.92 + f * (math.pi * 0.84)
        ca, sa = math.cos(ang), math.sin(ang)
        peak = 0.068 * max(0.0, -sa) ** 1.6
        crown_pts.append(Vector((ca * 0.077, sa * 0.083, 0.073 + peak)))
    add_filigree_rib_uv(bm_sb, crown_pts, width=0.0065, height=0.007)
    # Lower V-chevron bronze knee trim
    knee_pts = [Vector((math.cos(-math.pi * 0.82 + (k / 14.0) * math.pi * 0.64) * 0.077, math.sin(-math.pi * 0.82 + (k / 14.0) * math.pi * 0.64) * 0.083, -0.025 - 0.028 * max(0.0, -math.sin(-math.pi * 0.82 + (k / 14.0) * math.pi * 0.64)) ** 1.5)) for k in range(15)]
    add_filigree_rib_uv(bm_sb, knee_pts, width=0.0055, height=0.006)

    finish_mesh(f"Shin{tag}_LeatherBoot", bm_s, mats["leather"], shin_parent, col, use_edge_split=False)
    finish_mesh(f"Shin{tag}_BronzeCrown", bm_sb, mats["bronze"], shin_parent, col, sharp_deg=32.0, use_edge_split=True)


# ---------------------------------------------------------------------------
# Assemble Complete Lyra Hero Rig Hierarchy
# ---------------------------------------------------------------------------
def build_lyra_full(mats, col):
    root = make_pivot_empty("Lyra_Root", (0, 0, 0), None, col)

    # Exact Three.js Rig3D pivots from buildLyraRig in heroes3d.ts mapped to Blender Z-up (-Y front):
    torso = make_pivot_empty("Lyra_Torso", (0.0, 0.0, 0.86), root, col)
    head = make_pivot_empty("Lyra_Head", (0.0, -0.01, 0.82), torso, col)
    hair = make_pivot_empty("Lyra_Hair", (0.0, 0.155, 0.04), head, col)
    cape = make_pivot_empty("Lyra_Cape", (0.0, 0.09, 0.60), torso, col)

    arm_l = make_pivot_empty("Lyra_ArmL", (-0.26, 0.0, 0.52), torso, col)
    forearm_l = make_pivot_empty("Lyra_ForearmL", (0.0, 0.0, -0.27), arm_l, col)
    arm_r = make_pivot_empty("Lyra_ArmR", (0.26, 0.0, 0.52), torso, col)
    forearm_r = make_pivot_empty("Lyra_ForearmR", (0.0, 0.0, -0.27), arm_r, col)

    leg_l = make_pivot_empty("Lyra_LegL", (-0.125, 0.0, 0.86), root, col)
    shin_l = make_pivot_empty("Lyra_ShinL", (0.0, 0.0, -0.40), leg_l, col)
    leg_r = make_pivot_empty("Lyra_LegR", (0.125, 0.0, 0.86), root, col)
    shin_r = make_pivot_empty("Lyra_ShinR", (0.0, 0.0, -0.40), leg_r, col)

    build_head_and_hair(mats, head, hair, col)
    build_torso_and_cape(mats, torso, cape, col)
    build_arm_and_forearm(-1.0, mats, arm_l, forearm_l, col)
    build_arm_and_forearm(1.0, mats, arm_r, forearm_r, col)
    build_leg_and_shin(-1.0, mats, leg_l, shin_l, col)
    build_leg_and_shin(1.0, mats, leg_r, shin_r, col)
    return root


def export_glb(root, filepath):
    bpy.ops.object.select_all(action="DESELECT")

    def select_tree(obj):
        obj.select_set(True)
        for ch in obj.children:
            select_tree(ch)

    select_tree(root)
    bpy.context.view_layer.objects.active = root

    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    for obj in bpy.context.selected_objects:
        if obj.type == "MESH":
            eo = obj.evaluated_get(depsgraph)
            me = eo.to_mesh()
            me.calc_loop_triangles()
            total_tris += len(me.loop_triangles)
            eo.to_mesh_clear()

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOLSTICIO BLENDER CLI] Exported Lyra GLB (with packed PBR textures): {filepath} | Tris: {total_tris} | Size: {kb:.1f} KB")
    return total_tris, kb


def setup_studio_and_render(col):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 44
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.18

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.008, 0.011, 0.014, 1.0)
        bg.inputs["Strength"].default_value = 0.35

    def add_light(name, loc, target, energy, color, size):
        ld = bpy.data.lights.new(name=name, type="AREA")
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        col.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    # Soft warm-parchment key + spectral jade-moon rim + soft face fill
    add_light("Key_Warm", (2.1, -2.6, 2.3), (0.0, 0.0, 1.15), energy=320.0, color=(1.0, 0.90, 0.78), size=1.9)
    add_light("Rim_Jade", (-2.2, 2.5, 2.2), (0.0, 0.0, 1.2), energy=290.0, color=(0.56, 0.92, 0.84), size=2.1)
    add_light("Fill_Face", (-1.1, -2.8, 1.2), (0.0, 0.0, 1.4), energy=105.0, color=(0.92, 0.94, 1.0), size=2.6)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename, loc, target, lens=48.0):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam_data.type = "PERSP"
        cam_data.lens = lens
        out_path = os.path.join(OUT_RENDER_DIR, filename)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[SOLSTICIO BLENDER CLI] Rendered: {out_path}")

    # 1. Full-Body 3/4 Hero (Witch Hat tip to Heeled Boots)
    shoot("lyra_hero_after_34.png", loc=(1.55, -3.55, 1.25), target=(0.0, 0.0, 1.10), lens=42.0)
    # 2. Close-up Bust (Hat, Sculpted Textured Face, Silver Hair, Choker, Corset & Mantle)
    shoot("lyra_hero_after_bust.png", loc=(0.58, -1.75, 1.60), target=(0.0, 0.0, 1.54), lens=50.0)
    # 3. Back 3/4 (Wavy Silver Hair Veil & Tattered Jade Cloak with Gold Hem Embroidery)
    shoot("lyra_hero_after_back.png", loc=(-1.75, 3.35, 1.30), target=(0.0, 0.0, 1.05), lens=44.0)


def main():
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    root = build_lyra_full(mats, col)
    export_glb(root, OUT_GLB)
    setup_studio_and_render(col)


if __name__ == "__main__":
    main()
