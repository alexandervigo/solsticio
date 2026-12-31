"""
Solsticio — Kael (Alquimista Carmesí / Médico de la Peste) (Blender CLI + Packed PBR)
=====================================================================================
100% free Blender 5.x CLI sculpting + packed PBR textures (Albedo, Roughness, Normal).
Faithful to public/portraits/kael.webp & public/portraits/kael_selected.webp.

Aligned 1:1 with Kael's Rig3D pivots in src/game/render/heroes3d.ts:
  Kael_Torso, Kael_Head, Kael_Cape,
  Kael_ArmL, Kael_ForearmL, Kael_ArmR, Kael_ForearmR,
  Kael_LegL, Kael_ShinL, Kael_LegR, Kael_ShinR

Usage:
  blender --background --python scripts/blender/kael_hero.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "kael_hero.glb")
OUT_TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_TEX_DIR, exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Packed PBR Textures (Weathered Crimson Wool, Smoked Leather, Aged Mask, Bronze)
# ---------------------------------------------------------------------------
def height_to_normal_rgba(height_map, strength=2.0):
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


def generate_kael_textures():
    rng = np.random.default_rng(108)
    N = 256
    u = np.linspace(0.0, 1.0, N, endpoint=False)
    v = np.linspace(0.0, 1.0, N, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    # 1. DEEP DRIED-BLOOD OXBLOOD CRIMSON COAT CLOTH (Bloodborne gothic wool + soot hem)
    weave = 0.5 * (np.sin(uu * 160.0 * math.pi) * 0.5 + 0.5 + np.sin(vv * 160.0 * math.pi) * 0.5 + 0.5)
    mottle = 0.5 + 0.28 * np.sin(uu * 7.0 * math.pi) * np.cos(vv * 6.0 * math.pi) + 0.14 * rng.uniform(-1, 1, (N, N))
    soot_hem = np.clip((0.20 - vv) / 0.20, 0.0, 1.0) * 0.52
    c_col = np.ones((N, N, 4), dtype=np.float32)
    c_col[..., 0] = np.clip((0.115 + 0.055 * mottle + 0.015 * weave) * (1.0 - soot_hem), 0.0, 1.0)
    c_col[..., 1] = np.clip((0.016 + 0.010 * mottle + 0.005 * weave) * (1.0 - soot_hem), 0.0, 1.0)
    c_col[..., 2] = np.clip((0.020 + 0.011 * mottle + 0.006 * weave) * (1.0 - soot_hem), 0.0, 1.0)
    c_rough = np.ones((N, N, 4), dtype=np.float32)
    c_rough[..., 0] = c_rough[..., 1] = c_rough[..., 2] = np.clip(0.92 - 0.05 * weave, 0.80, 0.96)

    # 2. DARK SMOKED HUNTER LEATHER (Belts, gauntlets, harness, boots, hat)
    lg = np.clip(0.5 + 0.16 * np.sin(uu * 90.0 * math.pi + np.sin(vv * 50.0 * math.pi)) + 0.12 * rng.uniform(-1, 1, (N, N)), 0.0, 1.0)
    l_col = np.ones((N, N, 4), dtype=np.float32)
    l_col[..., 0] = 0.042 + 0.018 * lg
    l_col[..., 1] = 0.032 + 0.014 * lg
    l_col[..., 2] = 0.030 + 0.013 * lg
    l_rough = np.ones((N, N, 4), dtype=np.float32)
    l_rough[..., 0] = l_rough[..., 1] = l_rough[..., 2] = np.clip(0.54 - 0.12 * lg, 0.32, 0.74)

    # 3. AGED SMOKED PEWTER-BONE PLAGUE MASK (Darker gothic metal/bone patina)
    mp = np.clip(0.5 + 0.25 * np.sin(uu * 18.0 * math.pi) * np.cos(vv * 14.0 * math.pi) + 0.14 * rng.uniform(-1, 1, (N, N)), 0.0, 1.0)
    m_col = np.ones((N, N, 4), dtype=np.float32)
    m_col[..., 0] = 0.14 + 0.07 * mp
    m_col[..., 1] = 0.12 + 0.06 * mp
    m_col[..., 2] = 0.10 + 0.05 * mp
    m_rough = np.ones((N, N, 4), dtype=np.float32)
    m_rough[..., 0] = m_rough[..., 1] = m_rough[..., 2] = np.clip(0.46 - 0.12 * mp, 0.24, 0.68)

    # 4. ANTIQUE BRONZE (Buckles, goggle rims, vial cages, chest emblem)
    bp = np.clip(0.5 + 0.22 * np.sin(uu * 20.0 * math.pi) * np.cos(vv * 20.0 * math.pi) + 0.10 * rng.uniform(-1, 1, (N, N)), 0.0, 1.0)
    b_col = np.ones((N, N, 4), dtype=np.float32)
    b_col[..., 0] = 0.48 + 0.12 * bp
    b_col[..., 1] = 0.34 + 0.09 * bp
    b_col[..., 2] = 0.14 + 0.05 * bp
    b_rough = np.ones((N, N, 4), dtype=np.float32)
    b_rough[..., 0] = b_rough[..., 1] = b_rough[..., 2] = np.clip(0.32 - 0.08 * bp, 0.18, 0.50)

    return {
        "crimson_cloth": (
            make_blender_image("Tex_Kael_Crimson_Col", c_col, False),
            make_blender_image("Tex_Kael_Crimson_Rough", c_rough, True),
            make_blender_image("Tex_Kael_Crimson_Norm", height_to_normal_rgba(weave, 2.2), True),
        ),
        "leather": (
            make_blender_image("Tex_Kael_Leather_Col", l_col, False),
            make_blender_image("Tex_Kael_Leather_Rough", l_rough, True),
            make_blender_image("Tex_Kael_Leather_Norm", height_to_normal_rgba(lg, 2.0), True),
        ),
        "mask": (
            make_blender_image("Tex_Kael_Mask_Col", m_col, False),
            make_blender_image("Tex_Kael_Mask_Rough", m_rough, True),
            make_blender_image("Tex_Kael_Mask_Norm", height_to_normal_rgba(mp, 2.0), True),
        ),
        "bronze": (
            make_blender_image("Tex_Kael_Bronze_Col", b_col, False),
            make_blender_image("Tex_Kael_Bronze_Rough", b_rough, True),
            make_blender_image("Tex_Kael_Bronze_Norm", height_to_normal_rgba(bp, 1.5), True),
        ),
    }


def make_mat(name, col_img=None, rough_img=None, norm_img=None, base_color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.5, norm_strength=0.30, emit_color=None, emit_strength=0.0, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if emit_color is not None and emit_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emit_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if col_img is not None:
        tc = nodes.new("ShaderNodeTexImage")
        tc.image = col_img
        links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    if rough_img is not None:
        tr = nodes.new("ShaderNodeTexImage")
        tr.image = rough_img
        links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])
    if norm_img is not None:
        tn = nodes.new("ShaderNodeTexImage")
        tn.image = norm_img
        nm = nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = norm_strength
        links.new(tn.outputs["Color"], nm.inputs["Color"])
        links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_materials():
    tex = generate_kael_textures()
    return {
        "crimson": make_mat("Kael_CrimsonCoat", *tex["crimson_cloth"], metallic=0.02, norm_strength=0.28),
        "leather": make_mat("Kael_HunterLeather", *tex["leather"], metallic=0.10, norm_strength=0.25),
        "mask": make_mat("Kael_PlagueMask", *tex["mask"], metallic=0.38, norm_strength=0.35),
        "bronze": make_mat("Kael_AntiqueBronze", *tex["bronze"], metallic=0.74, norm_strength=0.32),
        "dark_glass": make_mat("Kael_GoggleGlass", base_color=(0.012, 0.015, 0.020), metallic=0.15, roughness=0.06, coat=0.8),
        "elixir": make_mat(
            "Kael_CrimsonElixir",
            base_color=(0.42, 0.008, 0.012),
            metallic=0.05,
            roughness=0.08,
            emit_color=(0.82, 0.018, 0.025),
            emit_strength=1.35,
            coat=0.90,
        ),
        "obsidian": make_mat("Kael_ObsidianScarf", base_color=(0.018, 0.018, 0.022), metallic=0.04, roughness=0.88),
    }


def make_empty(name, loc, parent, col):
    e = bpy.data.objects.new(name, None)
    e.location = Vector(loc)
    col.objects.link(e)
    if parent:
        e.parent = parent
    return e


def finish_mesh(name, bm, mat, parent, col, sharp_deg=36.0, use_edge_split=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    col.objects.link(obj)
    if parent:
        obj.parent = parent
    obj.data.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    if use_edge_split:
        mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        mod.split_angle = math.radians(sharp_deg)
        mod.use_edge_angle = True
        mod.use_edge_sharp = True
    return obj


def loft_rings_uv(bm, rings, closed_caps=True, u_rep=1.0, v_rep=1.0):
    uv_layer = bm.loops.layers.uv.verify()
    vrings = [[bm.verts.new(p) for p in r] for r in rings]
    nr = len(vrings)
    n = len(vrings[0])
    for ri in range(nr - 1):
        v0, v1 = (ri / max(1, nr - 1)) * v_rep, ((ri + 1) / max(1, nr - 1)) * v_rep
        r0, r1 = vrings[ri], vrings[ri + 1]
        for i in range(n):
            j = (i + 1) % n
            u0, u1 = (i / n) * u_rep, ((i + 1) / n) * u_rep
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_layer].uv = uv
    if closed_caps:
        bm.faces.new(list(reversed(vrings[0])))
        bm.faces.new(vrings[-1])


def add_strap_rib(bm, pts, w=0.012, h=0.008, outward_dir=None):
    rings = []
    for i, p in enumerate(pts):
        tang = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else (p - pts[i - 1]).normalized()
        nrm = outward_dir(p) if outward_dir else (Vector((p.x, p.y, 0.0)).normalized() if abs(p.x) + abs(p.y) > 1e-4 else Vector((0, -1, 0)))
        side = tang.cross(nrm)
        side = Vector((1, 0, 0)) if side.length < 1e-5 else side.normalized()
        nrm = side.cross(tang).normalized()
        rings.append([p + side * w, p + nrm * h, p - side * w, p - nrm * (h * 0.4)])
    loft_rings_uv(bm, rings, closed_caps=True)


# ---------------------------------------------------------------------------
# 1. HEAD — Curved Raptor Plague Mask, Hood, Goggles & Wide-Brimmed Hunter Hat
# ---------------------------------------------------------------------------
def build_head(mats, parent, col):
    bm_hood = bmesh.new()
    bm_mask = bmesh.new()
    bm_bronze = bmesh.new()
    bm_glass = bmesh.new()
    bm_hat = bmesh.new()
    bm_scarf = bmesh.new()

    # A. Dark wrapped neck scarf & inner shadow hood clearly visible below the plague mask
    sc_rings = [[Vector((math.cos((i / 18) * math.tau) * r, math.sin((i / 18) * math.tau) * r, z)) for i in range(18)] for z, r in [(-0.18, 0.128), (-0.11, 0.118), (-0.04, 0.122), (0.04, 0.132)]]
    loft_rings_uv(bm_scarf, sc_rings, closed_caps=True)

    # B. Draped Crimson Cowl Hood framing back & sides of the Plague Mask (open in front to show dark cowl & mask!)
    h_prof = [
        (-0.12, 0.158, 0.105, 0.175),
        (-0.03, 0.168, 0.118, 0.184),
        (0.06, 0.172, 0.130, 0.188),
        (0.14, 0.142, 0.128, 0.156),
    ]
    h_rings = []
    for z, rx, ry_f, ry_b in h_prof:
        h_rings.append([Vector((math.cos((i / 24) * math.tau) * rx, math.sin((i / 24) * math.tau) * (ry_f if math.sin((i / 24) * math.tau) < 0 else ry_b) + 0.025, z)) for i in range(24)])
    loft_rings_uv(bm_hood, h_rings, closed_caps=True, u_rep=2.0, v_rep=1.5)

    # C. Sculpted Curved Hooked Plague Doctor Beak Mask (front = -Y, curving menacingly downward!)
    # Faceplate hugging front of hood
    face_rings = [
        [Vector((math.cos((i / 16) * math.tau) * 0.115, -0.105 + math.sin((i / 16) * math.tau) * 0.045, -0.02 + math.sin((i / 16) * math.tau) * 0.095)) for i in range(16)],
        [Vector((math.cos((i / 16) * math.tau) * 0.095, -0.148 + math.sin((i / 16) * math.tau) * 0.025, -0.015 + math.sin((i / 16) * math.tau) * 0.082)) for i in range(16)],
    ]
    loft_rings_uv(bm_mask, face_rings, closed_caps=True)

    # True Curved Raptor Beak sweeping forward (-Y) and curving down (-Z) with sharp dorsal ridge!
    beak_stations = [
        # (y, z, wx, hz_top, hz_bot)
        (-0.135, -0.015, 0.088, 0.072, 0.068),
        (-0.195, -0.022, 0.068, 0.056, 0.046),
        (-0.265, -0.042, 0.046, 0.040, 0.030),
        (-0.335, -0.078, 0.026, 0.024, 0.016),
        (-0.395, -0.132, 0.008, 0.009, 0.006),
        (-0.415, -0.158, 0.002, 0.003, 0.002),
    ]
    bk_rings = []
    for y, z, wx, hzt, hzb in beak_stations:
        # 8-point aerodynamic ridged beak cross-section (sharp top keel!)
        bk_rings.append(
            [
                Vector((0.0, y, z + hzt * 1.12)),
                Vector((wx * 0.68, y, z + hzt * 0.65)),
                Vector((wx, y, z)),
                Vector((wx * 0.62, y, z - hzb * 0.75)),
                Vector((0.0, y, z - hzb)),
                Vector((-wx * 0.62, y, z - hzb * 0.75)),
                Vector((-wx, y, z)),
                Vector((-wx * 0.68, y, z + hzt * 0.65)),
            ]
        )
    loft_rings_uv(bm_mask, bk_rings, closed_caps=True, u_rep=1.5, v_rep=1.5)

    # Bronze central beak suture ridge + rivets + circular Hunter Goggles!
    add_strap_rib(bm_bronze, [Vector((0, y, z + hzt * 1.14)) for y, z, wx, hzt, hzb in beak_stations[:-1]], w=0.006, h=0.006, outward_dir=lambda p: Vector((0, -0.4, 0.9)).normalized())
    for s in (-1.0, 1.0):
        # Angled circular bronze goggle rim framing dark reflective lens
        gc = Vector((s * 0.064, -0.148, 0.036))
        g_rot = Matrix.Rotation(s * math.radians(-26.0), 4, "Z") @ Matrix.Rotation(math.radians(8.0), 4, "X")
        g_rings = []
        for yo, rad in [(-0.012, 0.032), (-0.018, 0.038), (-0.008, 0.042), (0.008, 0.038)]:
            g_rings.append([gc + (g_rot @ Vector((math.cos((j / 18) * math.tau) * rad, yo, math.sin((j / 18) * math.tau) * rad))) for j in range(18)])
        loft_rings_uv(bm_bronze, g_rings, closed_caps=False)
        # Convex dark reflective lens glass
        bmesh.ops.create_icosphere(bm_glass, subdivisions=2, radius=0.031, matrix=Matrix.Translation(gc + (g_rot @ Vector((0, -0.008, 0)))) @ g_rot @ Matrix.Diagonal((1.0, 0.45, 1.0, 1.0)))

    # D. Weathered Wide-Brimmed Hunter Hat (Crimson-Leather Brim + Pinched Flat-Top Crown + Buckle Band)
    hat_rot = Matrix.Rotation(math.radians(6.0), 4, "X") @ Matrix.Rotation(math.radians(-3.0), 4, "Y")
    hat_org = Vector((0.0, 0.012, 0.132))

    def to_hat(v):
        return hat_org + (hat_rot @ v)

    # Undulating wide hunter brim (r = 0.155..0.46) with thickness
    b_top, b_bot = [], []
    for rad, zb, wave in [(0.155, 0.015, 0.003), (0.29, 0.004, 0.012), (0.45, -0.022, 0.024)]:
        rt, rb = [], []
        for i in range(32):
            ang = (i / 32) * math.tau
            # Classic Bloodborne hunter brim curl (dips front/back, lifts slightly on sides!)
            w_z = wave * math.cos(ang * 2.0)
            p = Vector((math.cos(ang) * rad, math.sin(ang) * rad, zb + w_z))
            rt.append(to_hat(p + Vector((0, 0, 0.008))))
            rb.append(to_hat(p - Vector((0, 0, 0.008))))
        b_top.append(rt)
        b_bot.append(rb)
    loft_rings_uv(bm_hat, b_top, closed_caps=False, u_rep=3.0, v_rep=1.5)
    loft_rings_uv(bm_hat, list(reversed(b_bot)), closed_caps=False, u_rep=3.0, v_rep=1.5)
    loft_rings_uv(bm_hat, [b_top[-1], b_bot[-1]], closed_caps=False, u_rep=4.0, v_rep=0.2)

    # Tapered flat-top Bloodborne hunter crown (z = 0.01..0.21)
    cr_rings = []
    for z, rx, ry in [(0.01, 0.195, 0.212), (0.11, 0.174, 0.190), (0.20, 0.155, 0.172), (0.215, 0.130, 0.145)]:
        cr_rings.append([to_hat(Vector((math.cos((i / 24) * math.tau) * rx, math.sin((i / 24) * math.tau) * ry, z))) for i in range(24)])
    loft_rings_uv(bm_hat, cr_rings, closed_caps=True, u_rep=2.0, v_rep=1.0)

    # Dark Leather Hatband + Diamond Bronze Clasp at front (-Y)
    hb_rings = [[to_hat(Vector((math.cos((i / 24) * math.tau) * 0.200, math.sin((i / 24) * math.tau) * 0.217, zo))) for i in range(24)] for zo in (0.018, 0.062)]
    loft_rings_uv(bm_scarf, hb_rings, closed_caps=False)
    bc_steps = [(0.042, -0.216, 0.036, 0.030), (0.042, -0.232, 0.026, 0.022), (0.042, -0.240, 0.008, 0.007)]
    loft_rings_uv(bm_bronze, [[to_hat(Vector((0, y, z + wz))), to_hat(Vector((wx, y, z))), to_hat(Vector((0, y, z - wz))), to_hat(Vector((-wx, y, z)))] for z, y, wx, wz in bc_steps], closed_caps=True)

    finish_mesh("Head_CrimsonHood", bm_hood, mats["crimson"], parent, col, use_edge_split=False)
    finish_mesh("Head_PlagueMask", bm_mask, mats["mask"], parent, col, sharp_deg=34.0)
    finish_mesh("Head_BronzeGoggles", bm_bronze, mats["bronze"], parent, col, sharp_deg=32.0)
    finish_mesh("Head_GoggleGlass", bm_glass, mats["dark_glass"], parent, col, use_edge_split=False)
    finish_mesh("Head_HunterHat", bm_hat, mats["crimson"], parent, col, sharp_deg=42.0)
    finish_mesh("Head_NeckScarfBand", bm_scarf, mats["obsidian"], parent, col, use_edge_split=False)


# ---------------------------------------------------------------------------
# 2. TORSO & CAPE — Tailored Crimson Greatcoat, Tattered Mantle, Double Belt & Glowing Vials
# ---------------------------------------------------------------------------
def build_torso_and_cape(mats, torso_parent, cape_parent, col):
    bm_coat = bmesh.new()
    bm_leather = bmesh.new()
    bm_bronze = bmesh.new()
    bm_elixir = bmesh.new()

    # A. Tailored V-Tapered Crimson Hunter Coat Torso (z = -0.06..0.72)
    coat_prof = [
        (-0.06, 0.196, 0.148, 0.142),
        (0.08, 0.172, 0.132, 0.128),  # Narrow belted hunter waist
        (0.24, 0.210, 0.162, 0.144),
        (0.44, 0.264, 0.188, 0.162),  # Broad hunter chest
        (0.60, 0.232, 0.156, 0.144),
        (0.71, 0.132, 0.122, 0.118),
    ]
    c_rings = [[Vector((math.cos((i / 24) * math.tau) * rx, math.sin((i / 24) * math.tau) * (ry_f if math.sin((i / 24) * math.tau) < 0 else ry_b), z)) for i in range(24)] for z, rx, ry_f, ry_b in coat_prof]
    loft_rings_uv(bm_coat, c_rings, closed_caps=True, u_rep=2.0, v_rep=2.0)

    # B. Split Open Tattered Front/Side Coat Skirts (revealing dark leather hunter pants!)
    for side in (-1.0, 1.0):
        nu, nv = 12, 16
        g_o, g_i = [], []
        a0 = -math.pi * 0.44 if side > 0 else math.pi * 0.48
        a1 = math.pi * 0.52 if side > 0 else math.pi * 1.44
        for iv in range(nv + 1):
            v = iv / nv
            ro, ri = [], []
            rx = 0.205 + 0.195 * (v ** 1.15)
            ry = 0.155 + 0.145 * (v ** 1.15)
            for iu in range(nu + 1):
                f = iu / nu
                ang = a0 + f * (a1 - a0)
                ca, sa = math.cos(ang), math.sin(ang)
                fold = 0.022 * math.sin(f * math.pi * 4.0) * v
                tatter = (abs(math.sin(f * 13.0 + side)) * 0.09 + abs(math.cos(f * 23.0)) * 0.045) * (max(0.0, (v - 0.65) / 0.35) ** 1.3)
                z = 0.06 - v * (0.76 - tatter)
                ro.append(bm_coat.verts.new(Vector((ca * (rx + fold), sa * (ry + fold), z))))
                ri.append(bm_coat.verts.new(Vector((ca * (rx + fold - 0.010), sa * (ry + fold - 0.010), z))))
            g_o.append(ro)
            g_i.append(ri)
        uv_l = bm_coat.loops.layers.uv.verify()
        for iv in range(nv):
            for iu in range(nu):
                f1 = bm_coat.faces.new((g_o[iv][iu], g_o[iv][iu + 1], g_o[iv + 1][iu + 1], g_o[iv + 1][iu]))
                f2 = bm_coat.faces.new((g_i[iv][iu], g_i[iv + 1][iu], g_i[iv + 1][iu + 1], g_i[iv][iu + 1]))
                v0, v1 = 1.0 - (iv / nv), 1.0 - ((iv + 1) / nv)
                u0, u1 = iu / nu, (iu + 1) / nu
                for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    lp[uv_l].uv = uv
                for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                    lp[uv_l].uv = uv

    # C. Iconic Tattered Crimson Shoulder Mantle arching cleanly OVER both shoulders (zero arm poke!)
    m_nu, m_nv = 32, 12
    m_o, m_i = [], []
    for iv in range(m_nv + 1):
        v = iv / m_nv
        ro, ri = [], []
        rx = 0.148 + 0.285 * (v ** 0.65)
        ry = 0.132 + 0.155 * (v ** 0.72)
        for iu in range(m_nu + 1):
            ang = -math.pi * 0.34 + (iu / m_nu) * (math.pi * 1.68)
            ca, sa = math.cos(ang), math.sin(ang)
            fold = 0.015 * math.sin(ang * 6.0) * v
            tatter = abs(math.sin(ang * 11.0)) * 0.045 * (max(0.0, (v - 0.65) / 0.35) ** 1.3)
            z = 0.695 - v * (0.285 - tatter)
            ro.append(bm_coat.verts.new(Vector((ca * (rx + fold), sa * (ry + fold), z))))
            ri.append(bm_coat.verts.new(Vector((ca * (rx + fold - 0.012), sa * (ry + fold - 0.012), z - 0.004))))
        m_o.append(ro)
        m_i.append(ri)
    uv_m = bm_coat.loops.layers.uv.verify()
    for iv in range(m_nv):
        for iu in range(m_nu):
            f1 = bm_coat.faces.new((m_o[iv][iu], m_o[iv][iu + 1], m_o[iv + 1][iu + 1], m_o[iv + 1][iu]))
            f2 = bm_coat.faces.new((m_i[iv][iu], m_i[iv + 1][iu], m_i[iv + 1][iu + 1], m_i[iv][iu + 1]))
            v0, v1 = 1.0 - (iv / m_nv), 1.0 - ((iv + 1) / m_nv)
            u0, u1 = (iu / m_nu) * 2.0, ((iu + 1) / m_nu) * 2.0
            for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_m].uv = uv
            for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                lp[uv_m].uv = uv

    # D. Leather Cross-Chest Harness tucked cleanly below mantle + Ornate Gothic Chest Clasp & Double Hunter Belts!
    for s in (-1.0, 1.0):
        h_pts = [Vector((s * 0.08, -0.194, 0.49)), Vector((s * 0.07, -0.188, 0.36)), Vector((s * 0.04, -0.165, 0.16))]
        add_strap_rib(bm_leather, h_pts, w=0.018, h=0.009, outward_dir=lambda p: Vector((0, -1, 0)))
    # Gothic bronze chest emblem at sternum (z = 0.50)
    em_steps = [(0.50, -0.182, 0.052, 0.042), (0.50, -0.200, 0.038, 0.032), (0.50, -0.208, 0.012, 0.010)]
    loft_rings_uv(bm_bronze, [[Vector((0, y, z + wz)), Vector((wx, y, z)), Vector((0, y, z - wz)), Vector((-wx, y, z))] for z, y, wx, wz in em_steps], closed_caps=True)

    # Double Hunter Belts at z = 0.11 and z = 0.045
    for zb, tilt in [(0.11, 0.0), (0.045, 0.028)]:
        b_rings = []
        for i in range(28):
            ang = (i / 28) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            zz = zb + tilt * ca
            rx, ry = 0.192, 0.152
            b_rings.append([Vector((ca * rx, sa * ry, zz + 0.018)), Vector((ca * (rx + 0.016), sa * (ry + 0.016), zz + 0.010)), Vector((ca * (rx + 0.016), sa * (ry + 0.016), zz - 0.010)), Vector((ca * rx, sa * ry, zz - 0.018))])
        vrings = [[bm_leather.verts.new(p) for p in r] for r in b_rings]
        for ri in range(len(vrings)):
            r0, r1 = vrings[ri], vrings[(ri + 1) % len(vrings)]
            for j in range(4):
                bm_leather.faces.new((r0[j], r0[(j + 1) % 4], r1[(j + 1) % 4], r1[j]))
        # Rectangular antique bronze belt buckle
        bk_s = [(zb, -0.160, 0.036, 0.024), (zb, -0.178, 0.032, 0.020)]
        loft_rings_uv(bm_bronze, [[Vector((-wx, y, z + wz)), Vector((wx, y, z + wz)), Vector((wx, y, z - wz)), Vector((-wx, y, z - wz))] for z, y, wx, wz in bk_s], closed_caps=True)

    # Draped Bronze Belt Chain + 3 Glowing Crimson Alchemical Vials slung on hips (iconic in kael.webp!)
    chain_pts = [Vector((-0.14 + 0.28 * (k / 12.0), -0.180 + 0.02 * abs(k - 6) / 6.0, 0.04 - 0.055 * math.sin((k / 12.0) * math.pi))) for k in range(13)]
    add_strap_rib(bm_bronze, chain_pts, w=0.005, h=0.005, outward_dir=lambda p: Vector((0, -1, 0)))

    for vx, vy, vz, vrot in [(-0.19, -0.135, -0.02, 0.22), (0.15, -0.155, -0.03, -0.18), (0.24, -0.075, -0.04, -0.30)]:
        vc = Vector((vx, vy, vz))
        rot_v = Matrix.Rotation(vrot, 4, "Y")
        # Glowing crimson round elixir bulb
        bmesh.ops.create_icosphere(bm_elixir, subdivisions=2, radius=0.042, matrix=Matrix.Translation(vc) @ rot_v @ Matrix.Diagonal((0.95, 0.95, 1.18, 1.0)))
        # Bronze vial neck collar & bottom cage ring
        for zo, rad in [(0.048, 0.020), (0.068, 0.015), (-0.036, 0.042)]:
            nr = [[vc + (rot_v @ Vector((math.cos((j / 12) * math.tau) * rad, math.sin((j / 12) * math.tau) * rad, zo + dzo))) for j in range(12)] for dzo in (-0.008, 0.008)]
            loft_rings_uv(bm_bronze, nr, closed_caps=True)

    finish_mesh("Torso_CrimsonGreatcoat", bm_coat, mats["crimson"], torso_parent, col, use_edge_split=False)
    finish_mesh("Torso_HunterLeather", bm_leather, mats["leather"], torso_parent, col, sharp_deg=42.0)
    finish_mesh("Torso_BronzeFittings", bm_bronze, mats["bronze"], torso_parent, col, sharp_deg=32.0)
    finish_mesh("Torso_CrimsonVials", bm_elixir, mats["elixir"], torso_parent, col, use_edge_split=False)

    # E. Flowing Tattered Crimson Coat-Cape (Kael_Cape pivot at z=0.54, y=+0.14)
    bm_cape = bmesh.new()
    uv_c = bm_cape.loops.layers.uv.verify()
    nu, nv = 28, 24
    w_top, w_bot, length = 0.50, 1.38, 1.34
    g_o, g_i = [], []
    for iv in range(nv + 1):
        v = iv / nv
        ro, ri = [], []
        w = w_top + (w_bot - w_top) * (v ** 1.15)
        for iu in range(nu + 1):
            u = -1.0 + 2.0 * (iu / nu)
            x = u * w * 0.5 - 0.10 * (v ** 1.5)
            tatter = (abs(math.sin(u * 9.5 + 0.5)) * 0.12 + abs(math.sin(u * 21.0)) * 0.06) * (max(0.0, (v - 0.65) / 0.35) ** 1.2)
            z = -v * (length - tatter)
            folds = (0.065 * math.sin(u * math.pi * 3.0) + 0.030 * math.sin(u * math.pi * 5.5)) * (0.12 + 0.88 * v)
            y = 0.06 + 0.25 * (v ** 1.2) - 0.05 * (u * u) * (1.0 - v * 0.7) + folds
            ro.append(bm_cape.verts.new(Vector((x, y + 0.005, z))))
            ri.append(bm_cape.verts.new(Vector((x, y - 0.005, z))))
        g_o.append(ro)
        g_i.append(ri)
    for iv in range(nv):
        for iu in range(nu):
            f1 = bm_cape.faces.new((g_o[iv][iu], g_o[iv][iu + 1], g_o[iv + 1][iu + 1], g_o[iv + 1][iu]))
            f2 = bm_cape.faces.new((g_i[iv][iu], g_i[iv + 1][iu], g_i[iv + 1][iu + 1], g_i[iv][iu + 1]))
            v0, v1 = 1.0 - (iv / nv), 1.0 - ((iv + 1) / nv)
            u0, u1 = (iu / nu) * 2.0, ((iu + 1) / nu) * 2.0
            for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_c].uv = uv
            for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                lp[uv_c].uv = uv
    finish_mesh("Cape_CrimsonTattered", bm_cape, mats["crimson"], cape_parent, col, use_edge_split=False)


# ---------------------------------------------------------------------------
# 3. ARMS & LEGS — Crimson Sleeves, Flared Leather Gauntlets & Strapped Hunter Boots
# ---------------------------------------------------------------------------
def build_arm_and_forearm(side, mats, arm_parent, forearm_parent, col):
    tag = "R" if side > 0 else "L"
    bm_a = bmesh.new()
    # Wrinkled crimson hunter sleeve tucked cleanly under shoulder mantle
    a_rings = [
        [Vector((math.cos((i / 14) * math.tau) * r * (1.0 + 0.06 * math.sin(z * 45.0)), math.sin((i / 14) * math.tau) * r, z)) for i in range(14)]
        for z, r in [(0.00, 0.018), (-0.02, 0.056), (-0.11, 0.064), (-0.20, 0.060), (-0.29, 0.055)]
    ]
    loft_rings_uv(bm_a, a_rings, closed_caps=True)
    finish_mesh(f"Arm{tag}_CrimsonSleeve", bm_a, mats["crimson"], arm_parent, col, use_edge_split=False)

    bm_f = bmesh.new()
    bm_fb = bmesh.new()
    # Flared dark leather hunter gauntlet cuff + vambrace + articulated hand
    f_rings = [
        [Vector((math.cos((i / 14) * math.tau) * r, math.sin((i / 14) * math.tau) * r, z)) for i in range(14)]
        for z, r in [(0.02, 0.072), (-0.06, 0.062), (-0.16, 0.054), (-0.25, 0.044), (-0.31, 0.046), (-0.36, 0.032)]
    ]
    loft_rings_uv(bm_f, f_rings, closed_caps=True)
    # Twin bronze leather strap buckles around forearm
    for zs in (-0.07, -0.19):
        sr = [[Vector((math.cos((i / 14) * math.tau) * r, math.sin((i / 14) * math.tau) * r, zs + zo)) for i in range(14)] for zo, r in [(-0.008, 0.058), (0.0, 0.064), (0.008, 0.058)]]
        loft_rings_uv(bm_fb, sr, closed_caps=False)
    finish_mesh(f"Forearm{tag}_HunterGauntlet", bm_f, mats["leather"], forearm_parent, col, sharp_deg=42.0)
    finish_mesh(f"Forearm{tag}_BronzeStraps", bm_fb, mats["bronze"], forearm_parent, col, sharp_deg=34.0)


def build_leg_and_shin(side, mats, leg_parent, shin_parent, col):
    tag = "R" if side > 0 else "L"
    bm_l = bmesh.new()
    l_rings = [[Vector((math.cos((i / 16) * math.tau) * rx, math.sin((i / 16) * math.tau) * ry, z)) for i in range(16)] for z, rx, ry in [(0.02, 0.098, 0.102), (-0.18, 0.090, 0.094), (-0.40, 0.074, 0.078)]]
    loft_rings_uv(bm_l, l_rings, closed_caps=True)
    finish_mesh(f"Leg{tag}_HunterTrouser", bm_l, mats["obsidian"], leg_parent, col, use_edge_split=False)

    bm_s = bmesh.new()
    bm_sb = bmesh.new()
    # Tall Strapped Dark-Leather Hunter Boot with flared knee cuff & buckled instep
    s_rings = [[Vector((math.cos((i / 16) * math.tau) * rx, math.sin((i / 16) * math.tau) * ry, z)) for i in range(16)] for z, rx, ry in [(0.04, 0.088, 0.092), (-0.04, 0.080, 0.084), (-0.20, 0.072, 0.078), (-0.36, 0.058, 0.064), (-0.42, 0.054, 0.060)]]
    loft_rings_uv(bm_s, s_rings, closed_caps=True, u_rep=1.5, v_rep=2.0)
    foot_steps = [(0.05, -0.415, 0.056, 0.040), (-0.05, -0.420, 0.060, 0.042), (-0.15, -0.432, 0.054, 0.030), (-0.24, -0.442, 0.032, 0.016), (-0.28, -0.446, 0.010, 0.008)]
    loft_rings_uv(bm_s, [[Vector((math.cos((i / 12) * math.tau) * rx, y, max(-0.452, z + math.sin((i / 12) * math.tau) * rz))) for i in range(12)] for y, z, rx, rz in foot_steps], closed_caps=True)
    # 2 Bronze boot straps
    for zs, rad in [(0.01, 0.088), (-0.34, 0.064)]:
        sr = [[Vector((math.cos((i / 14) * math.tau) * rad, math.sin((i / 14) * math.tau) * rad, zs + zo)) for i in range(14)] for zo in (-0.008, 0.008)]
        loft_rings_uv(bm_sb, sr, closed_caps=False)
    finish_mesh(f"Shin{tag}_HunterBoot", bm_s, mats["leather"], shin_parent, col, sharp_deg=42.0)
    finish_mesh(f"Shin{tag}_BronzeBuckles", bm_sb, mats["bronze"], shin_parent, col, sharp_deg=34.0)


# ---------------------------------------------------------------------------
# Assemble Complete Kael Rig Hierarchy
# ---------------------------------------------------------------------------
def build_kael_full(mats, col):
    root = make_empty("Kael_Root", (0, 0, 0), None, col)

    # Exact Three.js Rig3D pivots from buildKaelRig in heroes3d.ts mapped to Blender Z-up (-Y front):
    torso = make_empty("Kael_Torso", (0.0, 0.0, 0.86), root, col)
    head = make_empty("Kael_Head", (0.0, -0.01, 0.84), torso, col)
    cape = make_empty("Kael_Cape", (0.0, 0.14, 0.54), torso, col)

    arm_l = make_empty("Kael_ArmL", (-0.31, 0.0, 0.54), torso, col)
    forearm_l = make_empty("Kael_ForearmL", (0.0, 0.0, -0.29), arm_l, col)
    arm_r = make_empty("Kael_ArmR", (0.31, 0.0, 0.54), torso, col)
    forearm_r = make_empty("Kael_ForearmR", (0.0, 0.0, -0.29), arm_r, col)

    leg_l = make_empty("Kael_LegL", (-0.14, 0.0, 0.84), root, col)
    shin_l = make_empty("Kael_ShinL", (0.0, 0.0, -0.40), leg_l, col)
    leg_r = make_empty("Kael_LegR", (0.14, 0.0, 0.84), root, col)
    shin_r = make_empty("Kael_ShinR", (0.0, 0.0, -0.40), leg_r, col)

    build_head(mats, head, col)
    build_torso_and_cape(mats, torso, cape, col)
    build_arm_and_forearm(-1.0, mats, arm_l, forearm_l, col)
    build_arm_and_forearm(1.0, mats, arm_r, forearm_r, col)
    build_leg_and_shin(-1.0, mats, leg_l, shin_l, col)
    build_leg_and_shin(1.0, mats, leg_r, shin_r, col)
    return root


def export_glb(root, filepath):
    bpy.ops.object.select_all(action="DESELECT")

    def sel(o):
        o.select_set(True)
        for ch in o.children:
            sel(ch)

    sel(root)
    bpy.context.view_layer.objects.active = root
    depsgraph = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for o in bpy.context.selected_objects:
        if o.type == "MESH":
            eo = o.evaluated_get(depsgraph)
            me = eo.to_mesh()
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
            eo.to_mesh_clear()
    bpy.ops.export_scene.gltf(filepath=filepath, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOLSTICIO BLENDER CLI] Exported Kael GLB: {filepath} | Tris: {tris} | Size: {kb:.1f} KB")


def setup_studio(col):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 44
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.06

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.010, 0.008, 0.010, 1.0)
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

    add_light("Key_Warm", (2.1, -2.5, 2.3), (0.0, 0.0, 1.15), energy=360.0, color=(1.0, 0.84, 0.70), size=1.8)
    add_light("Rim_Crimson", (-2.2, 2.4, 2.1), (0.0, 0.0, 1.15), energy=300.0, color=(0.95, 0.38, 0.42), size=2.0)
    add_light("Fill_Cool", (-1.3, -3.0, 1.0), (0.0, 0.0, 1.1), energy=95.0, color=(0.82, 0.86, 0.96), size=2.8)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj, cam_data


def shoot(scene, cam_obj, cam_data, filename, loc, target, lens=48.0):
    cam_obj.location = Vector(loc)
    cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam_data.type = "PERSP"
    cam_data.lens = lens
    out_path = os.path.join(OUT_RENDER_DIR, filename)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[SOLSTICIO BLENDER CLI] Rendered: {out_path}")


def main():
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    root = build_kael_full(mats, col)
    export_glb(root, OUT_GLB)
    scene, cam_obj, cam_data = setup_studio(col)
    shoot(scene, cam_obj, cam_data, "kael_hero_after_34.png", loc=(1.65, -3.45, 1.28), target=(0.0, 0.0, 1.02), lens=44.0)
    shoot(scene, cam_obj, cam_data, "kael_hero_after_bust.png", loc=(0.72, -1.68, 1.62), target=(0.0, -0.05, 1.54), lens=52.0)
    shoot(scene, cam_obj, cam_data, "kael_hero_after_back.png", loc=(-1.75, 3.30, 1.32), target=(0.0, 0.0, 1.02), lens=44.0)


if __name__ == "__main__":
    main()
