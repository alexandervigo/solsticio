"""
Solsticio — Arconte del Solsticio (Boss Rework — Blender CLI + Packed PBR)
==========================================================================
100% free Blender 5.x CLI sculpting + packed PBR textures (Albedo, Roughness, Normal).
Aligned 1:1 with the Boss Rig3D pivots in src/game/render/enemies3d.ts:
  Archon_Torso, Archon_Head, Archon_Cape,
  Archon_ArmL, Archon_ForearmL, Archon_ArmR, Archon_ForearmR,
  Archon_LegL, Archon_ShinL, Archon_LegR, Archon_ShinR

Usage:
  blender --background --python scripts/blender/archon_boss.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "archon_boss.glb")
OUT_TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_TEX_DIR, exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Packed PBR Textures (Hammered Obsidian Iron, Antique Solar Gold, Soot Wool)
# ---------------------------------------------------------------------------
def height_to_normal_rgba(height_map, strength=2.2):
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


def generate_archon_textures():
    rng = np.random.default_rng(303)
    N = 256
    u = np.linspace(0.0, 1.0, N, endpoint=False)
    v = np.linspace(0.0, 1.0, N, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    # 1. FINE HAMMERED OBSIDIAN-IRON ARMOR (Sleek forged dark cathedral steel)
    hammer = np.clip(
        0.5
        + 0.16 * np.sin(uu * 68.0 * math.pi + np.sin(vv * 44.0 * math.pi))
        + 0.12 * np.cos(vv * 64.0 * math.pi + np.cos(uu * 52.0 * math.pi))
        + 0.10 * rng.uniform(-1, 1, (N, N)),
        0.0,
        1.0,
    )
    i_col = np.ones((N, N, 4), dtype=np.float32)
    i_col[..., 0] = 0.068 + 0.032 * hammer
    i_col[..., 1] = 0.072 + 0.034 * hammer
    i_col[..., 2] = 0.088 + 0.040 * hammer
    i_rough = np.ones((N, N, 4), dtype=np.float32)
    i_rough[..., 0] = i_rough[..., 1] = i_rough[..., 2] = np.clip(0.38 - 0.10 * hammer, 0.22, 0.56)

    # 2. ANTIQUE SOLAR GOLD-BRONZE (Horns, solar medallion, gothic filigree trims)
    gp = np.clip(0.5 + 0.22 * np.sin(uu * 22.0 * math.pi) * np.cos(vv * 18.0 * math.pi) + 0.10 * rng.uniform(-1, 1, (N, N)), 0.0, 1.0)
    g_col = np.ones((N, N, 4), dtype=np.float32)
    g_col[..., 0] = 0.54 + 0.14 * gp
    g_col[..., 1] = 0.38 + 0.11 * gp
    g_col[..., 2] = 0.15 + 0.06 * gp
    g_rough = np.ones((N, N, 4), dtype=np.float32)
    g_rough[..., 0] = g_rough[..., 1] = g_rough[..., 2] = np.clip(0.28 - 0.08 * gp, 0.16, 0.46)

    # 3. OBSIDIAN CATHEDRAL WOOL CLOAK (Weave + subtle antique gold hem trim)
    weave = 0.5 * (np.sin(uu * 150.0 * math.pi) * 0.5 + 0.5 + np.sin(vv * 150.0 * math.pi) * 0.5 + 0.5)
    mottle = 0.5 + 0.25 * np.sin(uu * 6.0 * math.pi) * np.cos(vv * 5.0 * math.pi) + 0.12 * rng.uniform(-1, 1, (N, N))
    hem_gold = np.clip((0.045 - vv) / 0.015, 0.0, 1.0) * (0.7 + 0.3 * np.sin(uu * 48.0 * math.pi))
    c_col = np.ones((N, N, 4), dtype=np.float32)
    base = 0.028 + 0.014 * mottle + 0.008 * weave
    c_col[..., 0] = base * (1.0 - hem_gold) + 0.50 * hem_gold
    c_col[..., 1] = (base * 0.96) * (1.0 - hem_gold) + 0.36 * hem_gold
    c_col[..., 2] = (base * 1.12) * (1.0 - hem_gold) + 0.14 * hem_gold
    c_rough = np.ones((N, N, 4), dtype=np.float32)
    c_rough[..., 0] = c_rough[..., 1] = c_rough[..., 2] = np.clip(0.93 - 0.45 * hem_gold - 0.04 * weave, 0.30, 0.98)

    return {
        "iron": (
            make_blender_image("Tex_Archon_Iron_Col", i_col, False),
            make_blender_image("Tex_Archon_Iron_Rough", i_rough, True),
            make_blender_image("Tex_Archon_Iron_Norm", height_to_normal_rgba(hammer, 2.0), True),
        ),
        "gold": (
            make_blender_image("Tex_Archon_Gold_Col", g_col, False),
            make_blender_image("Tex_Archon_Gold_Rough", g_rough, True),
            make_blender_image("Tex_Archon_Gold_Norm", height_to_normal_rgba(gp, 1.6), True),
        ),
        "cloak": (
            make_blender_image("Tex_Archon_Cloak_Col", c_col, False),
            make_blender_image("Tex_Archon_Cloak_Rough", c_rough, True),
            make_blender_image("Tex_Archon_Cloak_Norm", height_to_normal_rgba(weave, 2.2), True),
        ),
    }


def make_mat(name, col_img=None, rough_img=None, norm_img=None, base_color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.5, norm_strength=0.35, emit_color=None, emit_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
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
    tex = generate_archon_textures()
    return {
        "iron": make_mat("Archon_ObsidianIron", *tex["iron"], metallic=0.72, norm_strength=0.15),
        "gold": make_mat("Archon_SolarGold", *tex["gold"], metallic=0.75, norm_strength=0.22),
        "cloak": make_mat("Archon_CathedralWool", *tex["cloak"], metallic=0.03, norm_strength=0.26),
        "gambeson": make_mat("Archon_Gambeson", base_color=(0.025, 0.024, 0.030), metallic=0.08, roughness=0.84),
        "ember": make_mat(
            "Archon_SolarEmber",
            base_color=(0.95, 0.62, 0.18),
            metallic=0.15,
            roughness=0.20,
            emit_color=(0.98, 0.64, 0.20),
            emit_strength=2.6,
        ),
        "visor_void": make_mat("Archon_VisorVoid", base_color=(0.001, 0.001, 0.002), metallic=0.0, roughness=1.0),
    }


def make_empty(name, loc, parent, col):
    e = bpy.data.objects.new(name, None)
    e.location = Vector(loc)
    col.objects.link(e)
    if parent:
        e.parent = parent
    return e


def finish_mesh(name, bm, mat, parent, col, sharp_deg=34.0, use_edge_split=True):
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


def add_curved_lame(bm, cx, cy, cz, rx, ry, height, a0, a1, thick, segs=14, point_dip=0.0):
    ot, ob, it_v, ib_v = [], [], [], []
    center = Vector((cx, cy, cz))
    for i in range(segs + 1):
        f = i / segs
        ang = a0 + f * (a1 - a0)
        ca, sa = math.cos(ang), math.sin(ang)
        dip = -point_dip * max(0.0, 1.0 - abs(f - 0.5) * 2.0) ** 1.4
        ot.append(bm.verts.new(center + Vector((ca * rx * 0.95, sa * ry * 0.95, height * 0.5 + dip * 0.35))))
        ob.append(bm.verts.new(center + Vector((ca * rx * 1.04, sa * ry * 1.04, -height * 0.5 + dip))))
        it_v.append(bm.verts.new(center + Vector((ca * (rx * 0.95 - thick), sa * (ry * 0.95 - thick), height * 0.5 + dip * 0.35))))
        ib_v.append(bm.verts.new(center + Vector((ca * (rx * 1.04 - thick), sa * (ry * 1.04 - thick), -height * 0.5 + dip))))
    uv_l = bm.loops.layers.uv.verify()
    for i in range(segs):
        u0, u1 = i / segs, (i + 1) / segs
        for quad in [
            (ot[i], ob[i], ob[i + 1], ot[i + 1]),
            (it_v[i + 1], ib_v[i + 1], ib_v[i], it_v[i]),
            (it_v[i], ot[i], ot[i + 1], it_v[i + 1]),
            (ob[i], ib_v[i], ib_v[i + 1], ob[i + 1]),
        ]:
            f = bm.faces.new(quad)
            for lp, uv in zip(f.loops, [(u0, 0), (u0, 1), (u1, 1), (u1, 0)]):
                lp[uv_l].uv = uv
    bm.faces.new((it_v[0], ib_v[0], ob[0], ot[0]))
    bm.faces.new((ot[-1], ob[-1], ib_v[-1], it_v[-1]))


def sample_catmull_rom(pts, steps=16):
    """Smoothly interpolates a list of 3D Vector control points into `steps` points."""
    if len(pts) < 3:
        return pts
    out = []
    n = len(pts)
    for k in range(steps + 1):
        u = (k / steps) * (n - 1)
        idx = min(n - 2, int(u))
        t = u - idx
        p0 = pts[max(0, idx - 1)]
        p1 = pts[idx]
        p2 = pts[idx + 1]
        p3 = pts[min(n - 1, idx + 2)]
        t2, t3 = t * t, t * t * t
        p = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )
        out.append(p)
    return out


def add_sculpted_horn(bm, ctrl_pts, r_base=0.048, steps=16):
    """Sweeps a silky-smooth ridged 8-sided tapered gothic crown horn along interpolated points."""
    pts = sample_catmull_rom(ctrl_pts, steps=steps)
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        t = i / max(1, n - 1)
        tang = (pts[i + 1] - p).normalized() if i < n - 1 else (p - pts[i - 1]).normalized()
        up = Vector((0, 1, 0)) if abs(tang.y) < 0.9 else Vector((1, 0, 0))
        s1 = tang.cross(up).normalized()
        s2 = tang.cross(s1).normalized()
        rad = r_base * ((1.0 - t) ** 1.15) + 0.003
        ring = []
        for k in range(8):
            ang = (k / 8.0) * math.tau
            ridge = 1.14 if (k % 2 == 0) else 0.84
            ring.append(p + (s1 * math.cos(ang) + s2 * math.sin(ang)) * (rad * ridge))
        rings.append(ring)
    loft_rings_uv(bm, rings, closed_caps=True, u_rep=1.0, v_rep=2.0)


def add_sunburst_medallion(bm_gold, bm_ember, center, radius, ray_count, ray_len, include_core=True):
    """Sculpts a 3D stepped solar medallion with diamond-section rays facing -Y (front)."""
    cx, cy, cz = center.x, center.y, center.z
    # Stepped beveled disk facing -Y
    d_rings = [
        [Vector((cx + math.cos((i / 20) * math.tau) * (radius * 1.10), cy + 0.012, cz + math.sin((i / 20) * math.tau) * (radius * 1.10))) for i in range(20)],
        [Vector((cx + math.cos((i / 20) * math.tau) * (radius * 0.96), cy - 0.022, cz + math.sin((i / 20) * math.tau) * (radius * 0.96))) for i in range(20)],
        [Vector((cx + math.cos((i / 20) * math.tau) * (radius * 0.62), cy - 0.038, cz + math.sin((i / 20) * math.tau) * (radius * 0.62))) for i in range(20)],
    ]
    loft_rings_uv(bm_gold, d_rings, closed_caps=True)
    if include_core and bm_ember is not None:
        bmesh.ops.create_icosphere(bm_ember, subdivisions=2, radius=radius * 0.44, matrix=Matrix.Translation(Vector((cx, cy - 0.038, cz))) @ Matrix.Diagonal((1.0, 0.42, 1.0, 1.0)))

    # Sculpted diamond-section sun rays radiating in XZ plane
    for i in range(ray_count):
        ang = (i / ray_count) * math.tau
        is_card = i % 3 == 0
        rl = ray_len * (1.28 if is_card else 0.88)
        rw = radius * (0.20 if is_card else 0.14)
        ca, sa = math.cos(ang), math.sin(ang)
        tx, tz = -sa, ca
        r_rings = []
        for s, w_m, h_m in [(0.0, 1.0, 0.026), (0.45, 0.68, 0.020), (1.0, 0.06, 0.004)]:
            r = radius * 0.92 + rl * s
            px, pz = cx + ca * r, cz + sa * r
            w = rw * w_m
            r_rings.append(
                [
                    Vector((px + tx * w, cy + 0.005, pz + tz * w)),
                    Vector((px, cy - h_m, pz)),
                    Vector((px - tx * w, cy + 0.005, pz - tz * w)),
                    Vector((px, cy + 0.014, pz)),
                ]
            )
        loft_rings_uv(bm_gold, r_rings, closed_caps=True)


# ---------------------------------------------------------------------------
# 1. HEAD — Sovereign 4-Horned Gothic Crown Helm with Glowing Ember T-Visor
# ---------------------------------------------------------------------------
def build_head(mats, parent, col):
    bm_iron = bmesh.new()
    bm_gold = bmesh.new()
    bm_ember = bmesh.new()
    bm_void = bmesh.new()

    # Pointed Sovereign Gothic Helm (front = -Y)
    h_prof = [
        (-0.18, 0.135, 0.145, 0.135),
        (-0.04, 0.178, 0.198, 0.175),
        (0.10, 0.196, 0.218, 0.195),
        (0.24, 0.158, 0.174, 0.165),
        (0.39, 0.035, 0.042, 0.042),
    ]
    h_rings = []
    for z, rx, ry_f, ry_b in h_prof:
        ring = []
        for i in range(24):
            ang = (i / 24) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            keel = 1.0 + 0.12 * ((-sa) ** 2.6) if sa < 0 else 1.0
            ring.append(Vector((ca * rx, sa * ry * keel, z)))
        h_rings.append(ring)
    loft_rings_uv(bm_iron, h_rings, closed_caps=True, u_rep=2.0, v_rep=2.0)

    # Pitch-black T-visor cavity + subtle glowing solar ember slit inside
    add_curved_lame(bm_void, 0.0, -0.012, 0.042, 0.198, 0.232, 0.038, -math.pi * 0.76, -math.pi * 0.24, 0.018, segs=14, point_dip=0.022)
    add_curved_lame(bm_void, 0.0, -0.014, -0.055, 0.182, 0.230, 0.145, -math.pi * 0.55, -math.pi * 0.45, 0.018, segs=6)
    add_curved_lame(bm_ember, 0.0, -0.015, 0.040, 0.198, 0.234, 0.014, -math.pi * 0.70, -math.pi * 0.30, 0.012, segs=12, point_dip=0.016)

    # Golden V-angled brow crown + vertical nasal spire + cheekplate rims
    add_curved_lame(bm_gold, 0.0, -0.014, 0.078, 0.205, 0.240, 0.028, -math.pi * 0.84, -math.pi * 0.16, 0.020, segs=16, point_dip=0.032)
    # Central nasal spire
    add_sculpted_horn(bm_gold, [Vector((0, -0.228, -0.09)), Vector((0, -0.248, 0.08)), Vector((0, -0.235, 0.26)), Vector((0, -0.175, 0.44))], r_base=0.032)

    # 4 ICONIC MONUMENTAL SOLAR CROWN HORNS (2 towering inner spires + 2 sweeping outer horns!)
    for s in (-1.0, 1.0):
        # Inner tall sovereign horn
        add_sculpted_horn(
            bm_gold,
            [
                Vector((s * 0.09, -0.04, 0.18)),
                Vector((s * 0.14, -0.06, 0.48)),
                Vector((s * 0.18, -0.02, 0.80)),
                Vector((s * 0.14, 0.03, 1.12)),
            ],
            r_base=0.048,
        )
        # Outer wide sweeping gothic horn
        add_sculpted_horn(
            bm_gold,
            [
                Vector((s * 0.15, -0.02, 0.14)),
                Vector((s * 0.35, -0.04, 0.29)),
                Vector((s * 0.50, 0.02, 0.56)),
                Vector((s * 0.52, 0.07, 0.86)),
            ],
            r_base=0.046,
        )

    finish_mesh("Head_SovereignHelm", bm_iron, mats["iron"], parent, col, sharp_deg=34.0)
    finish_mesh("Head_SolarCrownHorns", bm_gold, mats["gold"], parent, col, sharp_deg=30.0)
    finish_mesh("Head_VisorEmber", bm_ember, mats["ember"], parent, col, use_edge_split=False)
    finish_mesh("Head_VisorVoid", bm_void, mats["visor_void"], parent, col, use_edge_split=False)


# ---------------------------------------------------------------------------
# 2. TORSO & CAPE — Towering Cuirass, 12-Ray Solar Medallion, Wing Pauldrons & Battle Skirt
# ---------------------------------------------------------------------------
def build_torso_and_cape(mats, torso_parent, cape_parent, col):
    bm_iron = bmesh.new()
    bm_gold = bmesh.new()
    bm_ember = bmesh.new()
    bm_cloak = bmesh.new()

    # A. Towering V-Tapered Sovereign Boss Cuirass (z = -0.06..1.08)
    c_prof = [
        (-0.06, 0.31, 0.26, 0.25),
        (0.14, 0.34, 0.29, 0.27),
        (0.36, 0.42, 0.34, 0.32),
        (0.60, 0.54, 0.42, 0.38),
        (0.82, 0.59, 0.43, 0.40),
        (0.96, 0.43, 0.33, 0.32),
        (1.07, 0.28, 0.25, 0.24),
    ]
    c_rings = []
    for z, rx, ry_f, ry_b in c_prof:
        ring = []
        for i in range(28):
            ang = (i / 28) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            keel = 1.0 + 0.08 * ((-sa) ** 2.4) if sa < 0 else 1.0
            ring.append(Vector((ca * rx, sa * ry * keel, z)))
        c_rings.append(ring)
    loft_rings_uv(bm_iron, c_rings, closed_caps=True, u_rep=2.0, v_rep=2.0)

    # B. 3 Heavy Layered Gothic V-Chevron Abdominal Faulds with Antique Gold Rims
    for zf, rx, ry, h in [(0.16, 0.37, 0.32, 0.13), (0.31, 0.43, 0.36, 0.14), (0.47, 0.51, 0.41, 0.15)]:
        add_curved_lame(bm_iron, 0.0, -0.01, zf, rx, ry, h, -math.pi * 0.85, -math.pi * 0.15, 0.028, segs=18, point_dip=0.068)
        add_curved_lame(bm_gold, 0.0, -0.016, zf - h * 0.48, rx * 1.03, ry * 1.03, 0.018, -math.pi * 0.83, -math.pi * 0.17, 0.022, segs=18, point_dip=0.068)

    # C. Iconic 12-Ray Sculpted Solar Medallion on Chest (-Y = -0.45)
    add_sunburst_medallion(bm_gold, bm_ember, Vector((0.0, -0.455, 0.72)), radius=0.125, ray_count=12, ray_len=0.18, include_core=True)

    # D. Heavy Armored Boss Belt + Diamond Gold Buckle + Split Pleated Battle Skirt + Narrow Tabard
    add_curved_lame(bm_iron, 0.0, 0.0, 0.02, 0.38, 0.33, 0.14, 0.0, math.tau, 0.032, segs=24)
    add_curved_lame(bm_gold, 0.0, 0.0, 0.088, 0.39, 0.34, 0.022, 0.0, math.tau, 0.022, segs=24)
    add_curved_lame(bm_gold, 0.0, 0.0, -0.048, 0.39, 0.34, 0.022, 0.0, math.tau, 0.022, segs=24)
    # Buckle
    bk_s = [(0.02, -0.33, 0.11, 0.082), (0.02, -0.365, 0.085, 0.065), (0.02, -0.385, 0.025, 0.020)]
    loft_rings_uv(bm_gold, [[Vector((0, y, z + wz)), Vector((wx, y, z)), Vector((0, y, z - wz)), Vector((-wx, y, z))] for z, y, wx, wz in bk_s], closed_caps=True)

    # Split Pleated Battle Skirt (open front/back, flaring dramatically over armored thighs!)
    uv_cl = bm_cloak.loops.layers.uv.verify()
    for side in (-1.0, 1.0):
        nu, nv = 16, 14
        g_o, g_i = [], []
        a0 = -math.pi * 0.36 if side > 0 else math.pi * 0.64
        a1 = math.pi * 0.36 if side > 0 else math.pi * 1.36
        for iv in range(nv + 1):
            v = iv / nv
            ro, ri = [], []
            rx = 0.37 + 0.24 * (v ** 1.15)
            ry = 0.32 + 0.20 * (v ** 1.15)
            for iu in range(nu + 1):
                f = iu / nu
                ang = a0 + f * (a1 - a0)
                ca, sa = math.cos(ang), math.sin(ang)
                pleat = 0.032 * math.cos(f * math.pi * 7.0) * v
                tatter = abs(math.sin(f * 15.0)) * 0.06 * (max(0.0, (v - 0.7) / 0.3) ** 1.2)
                z = -0.02 - v * (0.72 - tatter)
                ro.append(bm_cloak.verts.new(Vector((ca * (rx + pleat), sa * (ry + pleat), z))))
                ri.append(bm_cloak.verts.new(Vector((ca * (rx + pleat - 0.016), sa * (ry + pleat - 0.016), z))))
            g_o.append(ro)
            g_i.append(ri)
        for iv in range(nv):
            for iu in range(nu):
                f1 = bm_cloak.faces.new((g_o[iv][iu], g_o[iv][iu + 1], g_o[iv + 1][iu + 1], g_o[iv + 1][iu]))
                f2 = bm_cloak.faces.new((g_i[iv][iu], g_i[iv + 1][iu], g_i[iv + 1][iu + 1], g_i[iv][iu + 1]))
                v0, v1 = 1.0 - (iv / nv), 1.0 - ((iv + 1) / nv)
                u0, u1 = iu / nu, (iu + 1) / nu
                for lp, uv in zip(f1.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    lp[uv_cl].uv = uv
                for lp, uv in zip(f2.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                    lp[uv_cl].uv = uv

    # Narrow Front Black-and-Gold Tabard with Mini Solar Medallion
    tab_steps = [(0.0, 0.125, -0.34), (-0.36, 0.135, -0.37), (-0.68, 0.130, -0.39), (-0.86, 0.008, -0.40)]
    t_rings = [[Vector((-w, y - 0.014, z)), Vector((w, y - 0.014, z)), Vector((w, y + 0.014, z)), Vector((-w, y + 0.014, z))] for z, w, y in tab_steps]
    loft_rings_uv(bm_iron, t_rings, closed_caps=True)
    # Gold tabard border
    gb_rings = [[Vector((-w - 0.016, y - 0.008, z)), Vector((w + 0.016, y - 0.008, z)), Vector((w + 0.016, y + 0.012, z)), Vector((-w - 0.016, y + 0.012, z))] for z, w, y in tab_steps]
    loft_rings_uv(bm_gold, gb_rings, closed_caps=True)
    add_sunburst_medallion(bm_gold, None, Vector((0.0, -0.392, -0.42)), radius=0.044, ray_count=8, ray_len=0.068, include_core=False)

    # Sculpted High Gothic Gorget Collar framing the Sovereign Helm (eliminates flat neck top!)
    g_rings = [
        [Vector((math.cos((i / 24) * math.tau) * rx, math.sin((i / 24) * math.tau) * ry, z)) for i in range(24)]
        for z, rx, ry in [(0.95, 0.34, 0.29), (1.03, 0.28, 0.25), (1.10, 0.24, 0.22)]
    ]
    loft_rings_uv(bm_iron, g_rings, closed_caps=True)
    add_curved_lame(bm_gold, 0.0, 0.0, 1.09, 0.248, 0.228, 0.024, 0.0, math.tau, 0.018, segs=24)

    # E. ICONIC HIGH UPTURNED GOTHIC WING PAULDRONS (Silky smooth 14-step curved cathedral wings!)
    for s in (-1.0, 1.0):
        base_p = Vector((s * 0.54, -0.02, 0.85))
        wing_ctrl = [
            base_p + Vector((s * 0.00, 0.00, -0.08)),
            base_p + Vector((s * 0.22, 0.02, 0.06)),
            base_p + Vector((s * 0.38, 0.05, 0.28)),
            base_p + Vector((s * 0.42, 0.07, 0.54)),
            base_p + Vector((s * 0.28, 0.09, 0.76)),
        ]
        w_pts = sample_catmull_rom(wing_ctrl, steps=14)
        w_rings = []
        gold_edge = []
        for idx, p in enumerate(w_pts):
            t = idx / (len(w_pts) - 1)
            th = 0.042 * (1.0 - 0.78 * (t ** 1.3))
            cy = 0.26 * (1.0 - 0.82 * (t ** 1.5))
            w_rings.append(
                [
                    p + Vector((0, -cy, 0)),
                    p + Vector((s * th, 0, th * 0.4)),
                    p + Vector((0, cy, 0)),
                    p + Vector((-s * th * 0.7, 0, -th * 0.3)),
                ]
            )
            gold_edge.append(p + Vector((s * (th + 0.018), -cy * 0.65, 0)))
        loft_rings_uv(bm_iron, w_rings, closed_caps=True, u_rep=1.5, v_rep=1.5)
        add_sculpted_horn(bm_gold, gold_edge, r_base=0.026, steps=14)

        # Smooth Domed Lower Shoulder Pauldron Bell covering arm socket cleanly
        dom_rings = []
        for z_d, r_d in [(0.62, 0.29), (0.71, 0.30), (0.79, 0.25), (0.85, 0.14), (0.88, 0.04)]:
            dom_rings.append([Vector((s * 0.67 + math.cos((i / 20) * math.tau) * r_d, -0.02 + math.sin((i / 20) * math.tau) * (r_d * 1.06), z_d)) for i in range(20)])
        loft_rings_uv(bm_iron, dom_rings, closed_caps=True)
        a0 = -math.pi * 0.65 if s > 0 else math.pi * 0.35
        a1 = math.pi * 0.65 if s > 0 else math.pi * 1.65
        add_curved_lame(bm_gold, s * 0.67, -0.02, 0.62, 0.30, 0.32, 0.022, a0, a1, 0.020, segs=16, point_dip=0.04)

    finish_mesh("Torso_BossCuirass", bm_iron, mats["iron"], torso_parent, col, sharp_deg=32.0)
    finish_mesh("Torso_SolarGold", bm_gold, mats["gold"], torso_parent, col, sharp_deg=30.0)
    finish_mesh("Torso_SolarEmber", bm_ember, mats["ember"], torso_parent, col, use_edge_split=False)
    finish_mesh("Torso_BattleSkirt", bm_cloak, mats["cloak"], torso_parent, col, use_edge_split=False)

    # F. Colossal Tattered Cathedral Cloak (Archon_Cape pivot at z=0.98, y=+0.32)
    bm_cape = bmesh.new()
    uv_c = bm_cape.loops.layers.uv.verify()
    nu, nv = 30, 24
    w_top, w_bot, length = 1.18, 2.15, 1.92
    g_o, g_i = [], []
    for iv in range(nv + 1):
        v = iv / nv
        ro, ri = [], []
        w = w_top + (w_bot - w_top) * (v ** 1.12)
        for iu in range(nu + 1):
            u = -1.0 + 2.0 * (iu / nu)
            x = u * w * 0.5 - 0.14 * (v ** 1.6)
            tatter = (abs(math.sin(u * 9.0 + 0.4)) * 0.15 + abs(math.sin(u * 19.0)) * 0.08) * (max(0.0, (v - 0.66) / 0.34) ** 1.2)
            z = -v * (length - tatter)
            folds = (0.095 * math.sin(u * math.pi * 3.0) + 0.045 * math.sin(u * math.pi * 5.5)) * (0.12 + 0.88 * v)
            y = 0.14 + 0.34 * (v ** 1.2) - 0.06 * (u * u) * (1.0 - v * 0.72) + folds
            ro.append(bm_cape.verts.new(Vector((x, y + 0.008, z))))
            ri.append(bm_cape.verts.new(Vector((x, y - 0.008, z))))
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
    finish_mesh("Cape_ColossalTattered", bm_cape, mats["cloak"], cape_parent, col, use_edge_split=False)


# ---------------------------------------------------------------------------
# 3. ARMS & LEGS — Heavy Gauntlets, Iconic Left Diamond Vambrace & Boss Greaves
# ---------------------------------------------------------------------------
def build_arm_and_forearm(side, mats, arm_parent, forearm_parent, col):
    tag = "R" if side > 0 else "L"
    bm_gamb = bmesh.new()
    bm_iron = bmesh.new()
    bm_gold = bmesh.new()

    u_rings = [[Vector((math.cos((i / 14) * math.tau) * rx, math.sin((i / 14) * math.tau) * ry, z)) for i in range(14)] for z, rx, ry in [(0.02, 0.135, 0.140), (-0.24, 0.148, 0.152), (-0.52, 0.118, 0.122)]]
    loft_rings_uv(bm_gamb, u_rings, closed_caps=True)
    # 2 Armored bicep lames
    a0 = -math.pi * 0.60 if side > 0 else math.pi * 0.40
    a1 = math.pi * 0.60 if side > 0 else math.pi * 1.60
    for zl, r in [(-0.18, 0.160), (-0.32, 0.145)]:
        add_curved_lame(bm_iron, 0.0, 0.0, zl, r, r * 1.04, 0.11, a0, a1, 0.020, segs=12, point_dip=0.03)
    # Winged gothic elbow couter
    c_s = [(-0.52, 0.09, 0.11), (-0.52, 0.14, 0.085), (-0.52, 0.19, 0.025)]
    loft_rings_uv(bm_gold, [[Vector((side * 0.04, yc, zc + r)), Vector((side * 0.04 + r * 0.8, yc * 0.6, zc)), Vector((side * 0.04, yc, zc - r)), Vector((side * 0.04 - r * 0.8, yc * 0.6, zc))] for zc, yc, r in c_s], closed_caps=True)

    finish_mesh(f"Arm{tag}_Gambeson", bm_gamb, mats["gambeson"], arm_parent, col, use_edge_split=False)
    finish_mesh(f"Arm{tag}_ArmLames", bm_iron, mats["iron"], arm_parent, col, sharp_deg=34.0)
    finish_mesh(f"Arm{tag}_ElbowCouter", bm_gold, mats["gold"], arm_parent, col, sharp_deg=30.0)

    bm_fi = bmesh.new()
    bm_fg = bmesh.new()
    v_rings = [[Vector((math.cos((i / 14) * math.tau) * rx, math.sin((i / 14) * math.tau) * ry, z)) for i in range(14)] for z, rx, ry in [(0.02, 0.128, 0.132), (-0.22, 0.116, 0.120), (-0.44, 0.094, 0.098), (-0.54, 0.105, 0.110), (-0.62, 0.072, 0.080)]]
    loft_rings_uv(bm_fi, v_rings, closed_caps=True, u_rep=1.5, v_rep=1.5)
    # Wrist cuff
    add_curved_lame(bm_fg, 0.0, 0.0, -0.44, 0.112, 0.116, 0.036, 0.0, math.tau, 0.018, segs=16)

    # ICONIC SCULPTED DIAMOND SHIELD VAMBRACE ON LEFT FOREARM (side < 0, faithful to concept art!)
    if side < 0:
        d_s = [(-0.22, -0.11, 0.09, 0.24), (-0.22, -0.16, 0.075, 0.20), (-0.22, -0.20, 0.018, 0.05)]
        loft_rings_uv(bm_fi, [[Vector((-0.10 - abs(y) * 0.35, 0.0, z + wz)), Vector((-0.10 - abs(y) * 0.2, wy, z)), Vector((-0.10 - abs(y) * 0.35, 0.0, z - wz)), Vector((-0.10 - abs(y) * 0.2, -wy, z))] for z, y, wy, wz in d_s], closed_caps=True)
        add_sculpted_horn(bm_fg, [Vector((-0.165, 0, -0.46)), Vector((-0.185, 0, -0.22)), Vector((-0.165, 0, 0.04))], r_base=0.018)

    finish_mesh(f"Forearm{tag}_GauntletIron", bm_fi, mats["iron"], forearm_parent, col, sharp_deg=32.0)
    finish_mesh(f"Forearm{tag}_GoldCuff", bm_fg, mats["gold"], forearm_parent, col, sharp_deg=30.0)


def build_leg_and_shin(side, mats, leg_parent, shin_parent, col):
    tag = "R" if side > 0 else "L"
    bm_li = bmesh.new()
    bm_lg = bmesh.new()
    t_rings = [[Vector((math.cos((i / 16) * math.tau) * rx, math.sin((i / 16) * math.tau) * ry, z)) for i in range(16)] for z, rx, ry in [(0.02, 0.165, 0.175), (-0.18, 0.185, 0.195), (-0.46, 0.132, 0.142)]]
    loft_rings_uv(bm_li, t_rings, closed_caps=True)
    add_curved_lame(bm_lg, 0.0, 0.0, -0.38, 0.155, 0.165, 0.024, -math.pi * 0.88, -math.pi * 0.12, 0.018, segs=12, point_dip=0.028)
    finish_mesh(f"Leg{tag}_BossCuisse", bm_li, mats["iron"], leg_parent, col, sharp_deg=34.0)
    finish_mesh(f"Leg{tag}_GoldTrim", bm_lg, mats["gold"], leg_parent, col, sharp_deg=32.0)

    bm_si = bmesh.new()
    bm_sg = bmesh.new()
    # Winged Diamond Boss Poleyn (front = -Y)
    p_s = [(0.0, -0.13, 0.145, 0.185), (0.0, -0.185, 0.110, 0.140), (0.0, -0.235, 0.022, 0.032)]
    loft_rings_uv(bm_si, [[Vector((0, yc, zc + wz)), Vector((wx, yc * 0.65, zc)), Vector((0, yc, zc - wz)), Vector((-wx, yc * 0.65, zc))] for zc, yc, wx, wz in p_s], closed_caps=True)
    add_curved_lame(bm_sg, 0.0, -0.02, -0.12, 0.150, 0.162, 0.022, -math.pi * 0.86, -math.pi * 0.14, 0.018, segs=14, point_dip=0.036)
    # Greave
    g_rings = [[Vector((math.cos((i / 16) * math.tau) * rx, math.sin((i / 16) * math.tau) * ry * (1.12 if math.sin((i / 16) * math.tau) < -0.8 else 1.0), z)) for i in range(16)] for z, rx, ry in [(0.02, 0.135, 0.142), (-0.18, 0.142, 0.152), (-0.42, 0.105, 0.115)]]
    loft_rings_uv(bm_si, g_rings, closed_caps=True)
    # Heavy Segmented Boss Sabaton (resting at z = -0.46)
    sab_s = [(0.09, -0.415, 0.102, 0.062), (-0.06, -0.420, 0.112, 0.066), (-0.20, -0.434, 0.102, 0.050), (-0.34, -0.448, 0.066, 0.028), (-0.42, -0.456, 0.016, 0.012)]
    loft_rings_uv(bm_si, [[Vector((math.cos((i / 12) * math.tau) * rx, y, max(-0.462, z + math.sin((i / 12) * math.tau) * rz))) for i in range(12)] for y, z, rx, rz in sab_s], closed_caps=True)
    for y_r, z_r, w_r in [(-0.10, -0.365, 0.108), (-0.22, -0.392, 0.096)]:
        add_sculpted_horn(bm_sg, [Vector((-w_r, y_r + 0.02, -0.45)), Vector((0.0, y_r - 0.015, z_r)), Vector((w_r, y_r + 0.02, -0.45))], r_base=0.016)

    finish_mesh(f"Shin{tag}_BossGreave", bm_si, mats["iron"], shin_parent, col, sharp_deg=32.0)
    finish_mesh(f"Shin{tag}_GoldTrim", bm_sg, mats["gold"], shin_parent, col, sharp_deg=30.0)


def build_archon_full(mats, col):
    root = make_empty("Archon_Root", (0, 0, 0), None, col)

    # Exact Three.js Rig3D pivots from enemies3d.ts (kind === 'boss') mapped to Blender Z-up (-Y front):
    torso = make_empty("Archon_Torso", (0.0, 0.0, 0.92), root, col)
    head = make_empty("Archon_Head", (0.0, -0.05, 1.14), torso, col)
    cape = make_empty("Archon_Cape", (0.0, 0.32, 0.98), torso, col)

    arm_l = make_empty("Archon_ArmL", (-0.72, -0.04, 0.72), torso, col)
    forearm_l = make_empty("Archon_ForearmL", (0.0, 0.0, -0.54), arm_l, col)
    arm_r = make_empty("Archon_ArmR", (0.72, -0.04, 0.72), torso, col)
    forearm_r = make_empty("Archon_ForearmR", (0.0, 0.0, -0.54), arm_r, col)

    leg_l = make_empty("Archon_LegL", (-0.27, 0.0, 0.92), root, col)
    shin_l = make_empty("Archon_ShinL", (0.0, 0.0, -0.46), leg_l, col)
    leg_r = make_empty("Archon_LegR", (0.27, 0.0, 0.92), root, col)
    shin_r = make_empty("Archon_ShinR", (0.0, 0.0, -0.46), leg_r, col)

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
    print(f"[SOLSTICIO BLENDER CLI] Exported Archon Boss GLB: {filepath} | Tris: {tris} | Size: {kb:.1f} KB")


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
    scene.view_settings.exposure = 0.16

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.008, 0.009, 0.013, 1.0)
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

    add_light("Key_Solar", (3.2, -3.6, 3.6), (0.0, 0.0, 1.6), energy=620.0, color=(1.0, 0.82, 0.58), size=2.4)
    add_light("Rim_Eclipse", (-3.2, 3.4, 3.2), (0.0, 0.0, 1.7), energy=520.0, color=(0.56, 0.74, 1.0), size=2.6)
    add_light("Fill_Soft", (-1.8, -4.4, 1.4), (0.0, 0.0, 1.4), energy=150.0, color=(0.86, 0.88, 0.96), size=3.6)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename, loc, target, lens=44.0):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam_data.type = "PERSP"
        cam_data.lens = lens
        out_path = os.path.join(OUT_RENDER_DIR, filename)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[SOLSTICIO BLENDER CLI] Rendered: {out_path}")

    # 1. Monumental Full-Body 3/4 Boss Shot (Horn Tips to Sabatons)
    shoot("archon_boss_after_34.png", loc=(2.4, -5.2, 1.95), target=(0.0, 0.0, 1.55), lens=42.0)
    # 2. Close-up Bust (4-Horned Solar Crown, Glowing Visor, Wing Pauldrons & 12-Ray Medallion)
    shoot("archon_boss_after_bust.png", loc=(0.95, -2.75, 2.35), target=(0.0, 0.0, 2.15), lens=48.0)
    # 3. Back 3/4 (Colossal Tattered Cathedral Cloak & Wing Silhouette)
    shoot("archon_boss_after_back.png", loc=(-2.6, 4.9, 2.0), target=(0.0, 0.0, 1.55), lens=42.0)


def main():
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    root = build_archon_full(mats, col)
    export_glb(root, OUT_GLB)
    setup_studio_and_render(col)


if __name__ == "__main__":
    main()
