"""
Solsticio — Acólito Fanático (Acolyte Common Enemy)
Horde-ready Blender CLI procedural sculpt (~3,500-4,500 tris, packed 512px PBR textures).
Exports modular pivots matching Three.js Rig3D (`enemies3d.ts` acolyte):
  - Acolyte_Body  @ ( 0.00,  0.00, 0.00)
  - Acolyte_LegL  @ (-0.14,  0.00, 0.66)
  - Acolyte_LegR  @ ( 0.14,  0.00, 0.66)
  - Acolyte_ArmL  @ (-0.32, -0.04, 1.28)
  - Acolyte_ArmR  @ ( 0.32, -0.04, 1.28)  (carries curved sacrificial falx/dagger)

Coordinate mapping (Blender Z-up -> Three.js Y-up with export_yup=True):
  Blender (X, Y, Z) -> Three.js (X, Z, -Y)
  Front (+Z in Three.js) = -Y in Blender.
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

ROOT_DIR = r"d:\REVOLUCION"
OUT_GLB = os.path.join(ROOT_DIR, "public", "models", "acolyte_enemy.glb")
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "textures")
RENDER_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "renders")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Procedural 512x512 PBR Textures (Saved -> Reloaded -> Packed)
# ---------------------------------------------------------------------------
def _tile_noise(size: int, freq: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq)).astype(np.float32)
    y = np.linspace(0, freq, size, endpoint=False)
    x = np.linspace(0, freq, size, endpoint=False)
    yi = np.floor(y).astype(int) % freq
    xi = np.floor(x).astype(int) % freq
    yi1 = (yi + 1) % freq
    xi1 = (xi + 1) % freq
    yf = (y - np.floor(y)).astype(np.float32)[:, None]
    xf = (x - np.floor(x)).astype(np.float32)[None, :]
    yf = yf * yf * (3.0 - 2.0 * yf)
    xf = xf * xf * (3.0 - 2.0 * xf)
    c00 = grid[yi[:, None], xi[None, :]]
    c10 = grid[yi[:, None], xi1[None, :]]
    c01 = grid[yi1[:, None], xi[None, :]]
    c11 = grid[yi1[:, None], xi1[None, :]]
    return (c00 * (1 - xf) + c10 * xf) * (1 - yf) + (c01 * (1 - xf) + c11 * xf) * yf


def _fbm(size: int, base_freq: int, octaves: int, seed: int) -> np.ndarray:
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for i in range(octaves):
        acc += amp * _tile_noise(size, base_freq * (2 ** i), seed + i * 37)
        norm += amp
        amp *= 0.5
    return acc / norm


def _save_and_pack(name: str, rgba: np.ndarray, is_non_color: bool = False):
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).ravel())
    filepath = os.path.join(TEX_DIR, f"{name}.png")
    img.filepath_raw = filepath
    img.file_format = "PNG"
    img.save()
    img.reload()
    img.colorspace_settings.name = "Non-Color" if is_non_color else "sRGB"
    img.pack()
    return img


def generate_textures():
    S = 512
    # Woven sackcloth / rough gothic linen
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    weave = 0.5 + 0.25 * np.sin(xx * 0.9) + 0.25 * np.sin(yy * 0.9)
    n_macro = _fbm(S, 6, 4, 501)
    n_fine = _fbm(S, 32, 2, 602)
    cloth_h = np.clip(0.55 * n_macro + 0.25 * n_fine + 0.20 * weave, 0.0, 1.0)

    # 1. Ash-Grey Tattered Mantle Cloth
    ash_col = np.ones((S, S, 4), dtype=np.float32)
    ash_col[:, :, 0] = 0.24 + 0.14 * n_macro + 0.04 * weave
    ash_col[:, :, 1] = 0.225 + 0.13 * n_macro + 0.04 * weave
    ash_col[:, :, 2] = 0.21 + 0.12 * n_macro + 0.035 * weave
    tex_ash_col = _save_and_pack("Tex_Acolyte_Ash_Col", ash_col, False)

    # 2. Dark Soot Tunic Cloth
    soot_col = np.ones((S, S, 4), dtype=np.float32)
    soot_col[:, :, 0] = 0.095 + 0.07 * n_macro + 0.025 * weave
    soot_col[:, :, 1] = 0.092 + 0.068 * n_macro + 0.025 * weave
    soot_col[:, :, 2] = 0.105 + 0.075 * n_macro + 0.025 * weave
    tex_soot_col = _save_and_pack("Tex_Acolyte_Soot_Col", soot_col, False)

    # 3. Dried-Blood Crimson Stole Cloth
    crim_col = np.ones((S, S, 4), dtype=np.float32)
    crim_col[:, :, 0] = 0.36 + 0.18 * n_macro + 0.04 * weave
    crim_col[:, :, 1] = 0.075 + 0.05 * n_macro
    crim_col[:, :, 2] = 0.085 + 0.05 * n_macro
    tex_crim_col = _save_and_pack("Tex_Acolyte_Crim_Col", crim_col, False)

    # Shared cloth roughness & normal
    rough_v = np.clip(0.80 + 0.15 * (1.0 - n_fine), 0.72, 0.96)
    rough_rgba = np.ones((S, S, 4), dtype=np.float32)
    rough_rgba[:, :, 0] = rough_v
    rough_rgba[:, :, 1] = rough_v
    rough_rgba[:, :, 2] = rough_v
    tex_cloth_rough = _save_and_pack("Tex_Acolyte_Cloth_Rough", rough_rgba, True)

    dx = np.roll(cloth_h, -1, axis=1) - np.roll(cloth_h, 1, axis=1)
    dy = np.roll(cloth_h, -1, axis=0) - np.roll(cloth_h, 1, axis=0)
    st = 1.6
    nx, ny, nz = -dx * st, -dy * st, np.ones_like(cloth_h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    norm_rgba = np.ones((S, S, 4), dtype=np.float32)
    norm_rgba[:, :, 0] = nx * inv * 0.5 + 0.5
    norm_rgba[:, :, 1] = ny * inv * 0.5 + 0.5
    norm_rgba[:, :, 2] = nz * inv * 0.5 + 0.5
    tex_cloth_norm = _save_and_pack("Tex_Acolyte_Cloth_Norm", norm_rgba, True)

    return {
        "ash_col": tex_ash_col,
        "soot_col": tex_soot_col,
        "crim_col": tex_crim_col,
        "cloth_rough": tex_cloth_rough,
        "cloth_norm": tex_cloth_norm,
    }


def _make_cloth_mat(name: str, col_img, rough_img, norm_img, uv_scale=2.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.04

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    t_c = nt.nodes.new("ShaderNodeTexImage")
    t_c.image = col_img
    nt.links.new(mp.outputs["Vector"], t_c.inputs["Vector"])
    nt.links.new(t_c.outputs["Color"], bsdf.inputs["Base Color"])

    t_r = nt.nodes.new("ShaderNodeTexImage")
    t_r.image = rough_img
    nt.links.new(mp.outputs["Vector"], t_r.inputs["Vector"])
    nt.links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])

    t_n = nt.nodes.new("ShaderNodeTexImage")
    t_n.image = norm_img
    nt.links.new(mp.outputs["Vector"], t_n.inputs["Vector"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.42
    nt.links.new(t_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_materials(tex):
    mats = {}
    mats["ash"] = _make_cloth_mat("Acolyte_AshCloth", tex["ash_col"], tex["cloth_rough"], tex["cloth_norm"], 2.2)
    mats["soot"] = _make_cloth_mat("Acolyte_SootTunic", tex["soot_col"], tex["cloth_rough"], tex["cloth_norm"], 2.0)
    mats["crimson"] = _make_cloth_mat("Acolyte_CrimsonStole", tex["crim_col"], tex["cloth_rough"], tex["cloth_norm"], 2.4)

    # Aged bone death-mask
    m_bone = bpy.data.materials.new("Acolyte_BoneMask")
    m_bone.use_nodes = True
    bsdf_b = m_bone.node_tree.nodes["Principled BSDF"]
    bsdf_b.inputs["Base Color"].default_value = (0.76, 0.70, 0.58, 1.0)
    bsdf_b.inputs["Metallic"].default_value = 0.06
    bsdf_b.inputs["Roughness"].default_value = 0.58
    mats["bone"] = m_bone

    # Matte pitch-black hood void
    m_void = bpy.data.materials.new("Acolyte_HoodVoid")
    m_void.use_nodes = True
    bsdf_v = m_void.node_tree.nodes["Principled BSDF"]
    bsdf_v.inputs["Base Color"].default_value = (0.015, 0.015, 0.018, 1.0)
    bsdf_v.inputs["Metallic"].default_value = 0.0
    bsdf_v.inputs["Roughness"].default_value = 0.96
    mats["void"] = m_void

    # Aged bronze (reliquary, crossguard, rope clasps)
    m_bronze = bpy.data.materials.new("Acolyte_AgedBronze")
    m_bronze.use_nodes = True
    bsdf_br = m_bronze.node_tree.nodes["Principled BSDF"]
    bsdf_br.inputs["Base Color"].default_value = (0.74, 0.56, 0.30, 1.0)
    bsdf_br.inputs["Metallic"].default_value = 0.72
    bsdf_br.inputs["Roughness"].default_value = 0.34
    mats["bronze"] = m_bronze

    # Forged brushed steel (sacrificial falx blade — bright enough for dark cathedral)
    m_steel = bpy.data.materials.new("Acolyte_ForgedSteel")
    m_steel.use_nodes = True
    bsdf_s = m_steel.node_tree.nodes["Principled BSDF"]
    bsdf_s.inputs["Base Color"].default_value = (0.64, 0.66, 0.72, 1.0)
    bsdf_s.inputs["Metallic"].default_value = 0.72
    bsdf_s.inputs["Roughness"].default_value = 0.28
    mats["steel"] = m_steel

    # Deep crimson glowing fanatic eyes (rich blood-red, never pastel pink under AgX)
    m_eye = bpy.data.materials.new("Acolyte_CrimsonEye")
    m_eye.use_nodes = True
    bsdf_e = m_eye.node_tree.nodes["Principled BSDF"]
    bsdf_e.inputs["Base Color"].default_value = (0.75, 0.02, 0.02, 1.0)
    bsdf_e.inputs["Emission Color"].default_value = (0.90, 0.015, 0.015, 1.0)
    bsdf_e.inputs["Emission Strength"].default_value = 1.65
    mats["eye"] = m_eye

    return mats


# ---------------------------------------------------------------------------
# Geometry Helpers
# ---------------------------------------------------------------------------
def apply_box_uv(bm: bmesh.types.BMesh, scale: float = 1.0):
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x, co.y
            elif ax >= ay and ax >= az:
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            loop[uv_layer].uv = (u * scale, v * scale)


def make_mesh_obj(name: str, bm: bmesh.types.BMesh, mat, parent, smooth: bool = True, uv_scale: float = 1.2):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm, uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def add_loft(
    bm: bmesh.types.BMesh,
    rings,
    segs: int = 16,
    cap_bottom: bool = True,
    cap_top: bool = True,
    pleat_count: int = 0,
    pleat_amp: float = 0.0,
    tatter_amp: float = 0.0,
):
    """rings: list of (z, rx, ry, y_off, x_off)"""
    vert_rings = []
    n_rings = len(rings)
    for idx, (z, rx, ry, y_off, x_off) in enumerate(rings):
        ring_v = []
        # Pleats strongest at bottom hem (idx == 0)
        hem_factor = max(0.0, 1.0 - idx / max(1, n_rings - 1))
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            pleat = 1.0 + pleat_amp * hem_factor * math.sin(a * pleat_count) if pleat_count > 0 else 1.0
            dz = tatter_amp * math.sin(a * 5.0 + 0.7) * math.cos(a * 3.0) if (idx == 0 and tatter_amp > 0) else 0.0
            vx = x_off + math.cos(a) * rx * pleat
            vy = y_off + math.sin(a) * ry * pleat
            ring_v.append(bm.verts.new((vx, vy, z + dz)))
        vert_rings.append(ring_v)

    for i in range(n_rings - 1):
        r0, r1 = vert_rings[i], vert_rings[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))

    if cap_bottom:
        bm.faces.new(list(reversed(vert_rings[0])))
    if cap_top:
        bm.faces.new(vert_rings[-1])


def add_curved_ribbon(bm: bmesh.types.BMesh, pts, widths, thickness: float = 0.018):
    """Sweep a draped cloth ribbon along 3D center points with width & thickness."""
    cross_rings = []
    n = len(pts)
    for i, (p, w) in enumerate(zip(pts, widths)):
        p = Vector(p)
        if i == 0:
            tang = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            tang = (p - Vector(pts[i - 1])).normalized()
        else:
            tang = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        right = Vector((1, 0, 0))
        norm = tang.cross(right).normalized()
        hw = w * 0.5
        ht = thickness * 0.5
        v0 = bm.verts.new(p - right * hw - norm * ht)
        v1 = bm.verts.new(p + right * hw - norm * ht)
        v2 = bm.verts.new(p + right * hw + norm * ht)
        v3 = bm.verts.new(p - right * hw + norm * ht)
        cross_rings.append((v0, v1, v2, v3))

    for i in range(n - 1):
        a, b = cross_rings[i], cross_rings[i + 1]
        for k in range(4):
            k1 = (k + 1) % 4
            bm.faces.new((a[k], a[k1], b[k1], b[k]))
    bm.faces.new(list(reversed(cross_rings[0])))
    bm.faces.new(cross_rings[-1])


def add_torus(bm: bmesh.types.BMesh, major_r, minor_r, maj_segs=18, min_segs=6, center=(0, 0, 0), rot=None):
    rings = []
    for i in range(maj_segs):
        th = (2.0 * math.pi * i) / maj_segs
        ct, st = math.cos(th), math.sin(th)
        ring = []
        for j in range(min_segs):
            ph = (2.0 * math.pi * j) / min_segs
            r = major_r + minor_r * math.cos(ph)
            ring.append(bm.verts.new((r * ct, r * st, minor_r * math.sin(ph))))
        rings.append(ring)
    verts = [v for r in rings for v in r]
    for i in range(maj_segs):
        i1 = (i + 1) % maj_segs
        for j in range(min_segs):
            j1 = (j + 1) % min_segs
            bm.faces.new((rings[i][j], rings[i1][j], rings[i1][j1], rings[i][j1]))
    mat_t = Matrix.Translation(center)
    if rot is not None:
        mat_t = mat_t @ Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat_t, verts=verts)


def add_box(bm: bmesh.types.BMesh, size, center=(0, 0, 0), rot=None, bevel_w=0.0):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    for v in verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel_w > 0:
        edges = list({e for v in verts for e in v.link_edges})
        bev = bmesh.ops.bevel(bm, geom=edges, offset=bevel_w, segments=1, profile=0.5, affect="EDGES")
        verts = [v for v in (set(bev.get("verts", [])) | {v for f in bev.get("faces", []) for v in f.verts} | set(verts)) if v.is_valid]
    mat_t = Matrix.Translation(center)
    if rot is not None:
        mat_t = mat_t @ Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat_t, verts=verts)


def make_pivot_empty(name: str, loc):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.16
    emp.location = loc
    bpy.context.scene.collection.objects.link(emp)
    return emp


# ---------------------------------------------------------------------------
# Build Modular Acolyte Rig
# ---------------------------------------------------------------------------
def build_acolyte(mats):
    p_body = make_pivot_empty("Acolyte_Body", (0.0, 0.0, 0.0))
    p_leg_l = make_pivot_empty("Acolyte_LegL", (-0.14, 0.0, 0.66))
    p_leg_r = make_pivot_empty("Acolyte_LegR", (0.14, 0.0, 0.66))
    p_arm_l = make_pivot_empty("Acolyte_ArmL", (-0.32, -0.04, 1.28))
    p_arm_r = make_pivot_empty("Acolyte_ArmR", (0.32, -0.04, 1.28))

    # =========================================================================
    # 1. BODY (Soot Tunic, Ash Mantle, Crimson Stole, Pointed Capirote Hood, Bone Mask)
    # =========================================================================
    bm_soot = bmesh.new()
    bm_ash = bmesh.new()
    bm_crim = bmesh.new()
    bm_bone = bmesh.new()
    bm_void = bmesh.new()
    bm_bronze = bmesh.new()
    bm_eye = bmesh.new()

    # Long pleated soot tunic (hunched slightly forward toward -Y)
    add_loft(
        bm_soot,
        [
            (0.42, 0.35, 0.30, 0.02, 0.0),
            (0.68, 0.27, 0.23, 0.01, 0.0),
            (0.92, 0.23, 0.20, 0.00, 0.0),
            (1.16, 0.29, 0.23, -0.02, 0.0),
            (1.36, 0.26, 0.21, -0.04, 0.0),
            (1.44, 0.16, 0.15, -0.05, 0.0),
        ],
        segs=18,
        cap_bottom=False,
        cap_top=True,
        pleat_count=7,
        pleat_amp=0.075,
        tatter_amp=0.045,
    )

    # Tattered Ash-Grey Shoulder Mantle / Cowl Cape (hugs shoulders & drapes behind)
    add_loft(
        bm_ash,
        [
            (1.06, 0.38, 0.30, 0.03, 0.0),
            (1.22, 0.36, 0.28, 0.00, 0.0),
            (1.36, 0.33, 0.26, -0.03, 0.0),
            (1.46, 0.22, 0.20, -0.05, 0.0),
        ],
        segs=18,
        cap_bottom=False,
        cap_top=False,
        pleat_count=6,
        pleat_amp=0.08,
        tatter_amp=0.06,
    )
    # Organic curved pleated tattered back cloak (starts cleanly tucked under mantle)
    cape_rows = [
        (1.32, 0.21, 0.16, 0.50),
        (1.10, 0.27, 0.22, 0.66),
        (0.84, 0.31, 0.25, 0.78),
        (0.56, 0.35, 0.28, 0.86),
        (0.36, 0.38, 0.30, 0.90),
    ]
    c_cols = 11
    c_grid = []
    for r_idx, (cz, cy_back, curve_depth, width) in enumerate(cape_rows):
        row_v = []
        hem_f = r_idx / (len(cape_rows) - 1)
        for j in range(c_cols):
            u = j / (c_cols - 1)  # 0..1
            ang = (u - 0.5) * math.pi * 0.78
            pleat = 0.028 * hem_f * math.sin(u * math.pi * 5.0)
            cx = math.sin(ang) * (width * 0.5)
            cy = cy_back + (1.0 - math.cos(ang)) * (-curve_depth * 0.55) + pleat
            dz = -0.08 * (abs(math.sin(u * math.pi * 4.0))) if r_idx == len(cape_rows) - 1 else 0.0
            row_v.append(bm_ash.verts.new((cx, cy, cz + dz)))
        c_grid.append(row_v)
    cape_faces = []
    for r in range(len(c_grid) - 1):
        for j in range(c_cols - 1):
            cape_faces.append(bm_ash.faces.new((c_grid[r][j], c_grid[r][j + 1], c_grid[r + 1][j + 1], c_grid[r + 1][j])))
    # Give cape subtle real thickness via solidify-like extrude
    ext = bmesh.ops.extrude_face_region(bm_ash, geom=cape_faces)
    ext_verts = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm_ash, verts=ext_verts, vec=(0.0, 0.018, 0.0))

    # Open-Front Tall Pointed Gothic Capirote Hood (C-shaped cowl framing the death-mask!)
    # Angles run from front-right (-62 deg from +X -> -Y front opening) around +Y back to front-left (+242 deg)
    hood_rings = [
        (1.36, 0.21, 0.22, -0.04, -0.20, 1.20),
        (1.48, 0.23, 0.25, -0.05, -0.22, 1.22),
        (1.62, 0.22, 0.25, -0.03, -0.28, 1.28),
        (1.74, 0.16, 0.19, 0.03, -0.42, 1.42),
        (1.86, 0.09, 0.11, 0.12, -0.50, 1.50),
        (1.98, 0.02, 0.025, 0.22, -0.50, 1.50),
    ]
    h_segs = 13
    h_grid = []
    for hz, rx, ry, y_off, a_start_pi, a_end_pi in hood_rings:
        ring = []
        for s in range(h_segs):
            t = s / (h_segs - 1)
            a = (a_start_pi + (a_end_pi - a_start_pi) * t) * math.pi
            ring.append(bm_ash.verts.new((math.cos(a) * rx, y_off + math.sin(a) * ry, hz)))
        h_grid.append(ring)
    hood_faces = []
    for i in range(len(h_grid) - 1):
        for s in range(h_segs - 1):
            hood_faces.append(bm_ash.faces.new((h_grid[i][s], h_grid[i][s + 1], h_grid[i + 1][s + 1], h_grid[i + 1][s])))
    # Extrude hood shell outward for crisp thick cloth rim around face opening
    ext_h = bmesh.ops.extrude_face_region(bm_ash, geom=hood_faces)
    ext_hv = [e for e in ext_h["geom"] if isinstance(e, bmesh.types.BMVert)]
    for v in ext_hv:
        v.co.x *= 1.09
        v.co.y = (v.co.y + 0.04) * 1.08 - 0.04
        v.co.z += 0.008

    # Matte black recessed hood void inside front of cowl
    ret_v = bmesh.ops.create_uvsphere(bm_void, u_segments=12, v_segments=8, radius=0.175)
    bmesh.ops.transform(
        bm_void,
        matrix=Matrix.Translation((0.0, -0.07, 1.51)) @ Matrix.Diagonal((0.95, 0.90, 1.12, 1.0)),
        verts=ret_v["verts"],
    )

    # Sculpted Gothic Penitent Bone Death-Mask (slender pointed oval, V-furrowed brow, recessed crimson pinpoints)
    add_loft(
        bm_bone,
        [
            (1.36, 0.036, 0.035, -0.195, 0.0),
            (1.43, 0.078, 0.068, -0.192, 0.0),
            (1.52, 0.106, 0.088, -0.182, 0.0),
            (1.60, 0.098, 0.082, -0.172, 0.0),
            (1.66, 0.048, 0.042, -0.155, 0.0),
        ],
        segs=14,
    )
    # Two stern V-angled brow ridges + slim bronze forehead sigil (no boxy T-bar!)
    for side in (-1, 1):
        add_box(bm_bone, (0.068, 0.026, 0.018), (side * 0.040, -0.258, 1.568), (0.14, side * 0.26, -side * 0.18), 0.005)
    add_box(bm_bronze, (0.014, 0.018, 0.085), (0.0, -0.264, 1.585), (0.18, 0, 0), 0.003)
    # Dark narrow triangular nasal hollow + solemn mouth slit
    add_box(bm_void, (0.014, 0.020, 0.038), (0.0, -0.268, 1.488), (0.10, 0, 0), 0.002)
    add_box(bm_void, (0.042, 0.018, 0.009), (0.0, -0.260, 1.432), (0, 0, 0), 0.001)
    # Deep sunken eye hollows + menacing pinpoint crimson ember eyes
    for side in (-1, 1):
        ret_s = bmesh.ops.create_uvsphere(bm_void, u_segments=10, v_segments=8, radius=0.031)
        bmesh.ops.transform(
            bm_void,
            matrix=Matrix.Translation((side * 0.044, -0.252, 1.530)) @ Matrix.Diagonal((1.12, 0.55, 0.78, 1.0)),
            verts=ret_s["verts"],
        )
        ret_e = bmesh.ops.create_uvsphere(bm_eye, u_segments=8, v_segments=6, radius=0.011)
        bmesh.ops.transform(
            bm_eye,
            matrix=Matrix.Translation((side * 0.044, -0.266, 1.530)),
            verts=ret_e["verts"],
        )

    # Dried-Blood Crimson Liturgical Stole hanging cleanly outside the mantle & tunic (zero clipping!)
    add_curved_ribbon(
        bm_crim,
        [
            (0.0, -0.315, 1.32),
            (0.0, -0.335, 1.12),
            (0.0, -0.275, 0.92),
            (0.0, -0.295, 0.68),
            (0.0, -0.335, 0.44),
        ],
        [0.14, 0.16, 0.15, 0.16, 0.10],
        thickness=0.018,
    )
    # Bronze waist cincture + gothic reliquary pendant buckle
    add_torus(bm_bronze, 0.255, 0.018, 18, 6, (0.0, 0.0, 0.92))
    add_box(bm_bronze, (0.105, 0.042, 0.125), (0.0, -0.285, 0.92), (0, 0, 0), 0.010)
    # Bronze collar clasp anchoring the crimson stole cleanly outside the mantle
    add_box(bm_bronze, (0.135, 0.042, 0.055), (0.0, -0.325, 1.33), (0.12, 0, 0), 0.008)

    make_mesh_obj("Acolyte_Body_Soot", bm_soot, mats["soot"], p_body, True, 1.5)
    make_mesh_obj("Acolyte_Body_Ash", bm_ash, mats["ash"], p_body, True, 1.5)
    make_mesh_obj("Acolyte_Body_Crim", bm_crim, mats["crimson"], p_body, True, 1.8)
    make_mesh_obj("Acolyte_Body_Bone", bm_bone, mats["bone"], p_body, True, 1.5)
    make_mesh_obj("Acolyte_Body_Void", bm_void, mats["void"], p_body, True, 1.0)
    make_mesh_obj("Acolyte_Body_Bronze", bm_bronze, mats["bronze"], p_body, True, 1.5)
    make_mesh_obj("Acolyte_Body_Eyes", bm_eye, mats["eye"], p_body, True, 1.0)

    # =========================================================================
    # 2. LEGS (Wrapped leggings + pointed gothic leather boots)
    # =========================================================================
    for side, p_leg, tag in ((-1, p_leg_l, "L"), (1, p_leg_r, "R")):
        bm_ls = bmesh.new()
        bm_lv = bmesh.new()
        add_loft(
            bm_ls,
            [
                (-0.56, 0.062, 0.068, 0.0, 0.0),
                (-0.30, 0.078, 0.082, 0.0, 0.0),
                (0.02, 0.085, 0.088, 0.0, 0.0),
            ],
            segs=10,
        )
        # Pointed dark boot
        add_box(bm_lv, (0.11, 0.22, 0.11), (0.0, -0.05, -0.60), (0, 0, 0), 0.020)
        make_mesh_obj(f"Acolyte_Leg{tag}_Cloth", bm_ls, mats["soot"], p_leg, True, 1.5)
        make_mesh_obj(f"Acolyte_Leg{tag}_Boot", bm_lv, mats["void"], p_leg, True, 1.5)

    # =========================================================================
    # 3. LEFT ARM (Flared sleeve + wrapped forearm + bronze rosary wrist ring)
    # =========================================================================
    bm_al_ash = bmesh.new()
    bm_al_soot = bmesh.new()
    bm_al_br = bmesh.new()
    add_loft(
        bm_al_ash,
        [
            (-0.32, 0.102, 0.102, 0.0, -0.01),
            (-0.14, 0.082, 0.082, 0.0, 0.0),
            (0.02, 0.055, 0.058, 0.0, 0.04),
        ],
        segs=10,
        cap_bottom=False,
    )
    add_loft(
        bm_al_soot,
        [
            (-0.48, 0.046, 0.050, -0.02, 0.0),
            (-0.28, 0.058, 0.060, 0.0, 0.0),
        ],
        segs=10,
    )
    add_torus(bm_al_br, 0.058, 0.012, 12, 5, (0.0, -0.01, -0.40))
    make_mesh_obj("Acolyte_ArmL_Sleeve", bm_al_ash, mats["ash"], p_arm_l, True, 1.5)
    make_mesh_obj("Acolyte_ArmL_Forearm", bm_al_soot, mats["soot"], p_arm_l, True, 1.5)
    make_mesh_obj("Acolyte_ArmL_Bronze", bm_al_br, mats["bronze"], p_arm_l, True, 1.5)

    # =========================================================================
    # 4. RIGHT ARM + CURVED SACRIFICIAL FALX / RITUAL DAGGER
    # =========================================================================
    bm_ar_ash = bmesh.new()
    bm_ar_soot = bmesh.new()
    bm_ar_br = bmesh.new()
    bm_ar_st = bmesh.new()

    add_loft(
        bm_ar_ash,
        [
            (-0.32, 0.102, 0.102, 0.0, 0.01),
            (-0.14, 0.082, 0.082, 0.0, 0.0),
            (0.02, 0.055, 0.058, 0.0, -0.04),
        ],
        segs=10,
        cap_bottom=False,
    )
    add_loft(
        bm_ar_soot,
        [
            (-0.48, 0.048, 0.052, -0.02, 0.0),
            (-0.28, 0.058, 0.060, 0.0, 0.0),
        ],
        segs=10,
    )

    # Sacrificial curved falx dagger extending forward (-Y) and slightly down from hand at (0, -0.04, -0.45)
    # Grip + bronze pommel + angled gothic crossguard
    add_box(bm_ar_soot, (0.036, 0.16, 0.036), (0.0, -0.04, -0.46), (0.18, 0, 0), 0.006)
    add_box(bm_ar_br, (0.055, 0.045, 0.055), (0.0, 0.04, -0.445), (0.18, 0, 0), 0.008)
    add_box(bm_ar_br, (0.045, 0.036, 0.14), (0.0, -0.13, -0.475), (0.18, 0, 0), 0.006)

    # Curved double-beveled ritual blade (sweeps forward -Y and hooks slightly downward)
    blade_pts = [
        (0.0, -0.14, -0.475, 0.062, 0.016),
        (0.0, -0.28, -0.495, 0.072, 0.015),
        (0.0, -0.42, -0.535, 0.064, 0.013),
        (0.0, -0.55, -0.605, 0.042, 0.010),
        (0.0, -0.65, -0.685, 0.006, 0.004),
    ]
    b_rings = []
    for bx, by, bz, bh, bt in blade_pts:
        # Diamond cross-section (top spine, right bevel, sharp cutting bottom edge, left bevel)
        v_top = bm_ar_st.verts.new((bx, by, bz + bh * 0.55))
        v_r = bm_ar_st.verts.new((bx + bt, by, bz + bh * 0.08))
        v_bot = bm_ar_st.verts.new((bx, by, bz - bh * 0.55))
        v_l = bm_ar_st.verts.new((bx - bt, by, bz + bh * 0.08))
        b_rings.append((v_top, v_r, v_bot, v_l))
    for i in range(len(b_rings) - 1):
        a, b = b_rings[i], b_rings[i + 1]
        for k in range(4):
            k1 = (k + 1) % 4
            bm_ar_st.faces.new((a[k], a[k1], b[k1], b[k]))
    bm_ar_st.faces.new(list(reversed(b_rings[0])))
    bm_ar_st.faces.new(b_rings[-1])

    make_mesh_obj("Acolyte_ArmR_Sleeve", bm_ar_ash, mats["ash"], p_arm_r, True, 1.5)
    make_mesh_obj("Acolyte_ArmR_Forearm", bm_ar_soot, mats["soot"], p_arm_r, True, 1.5)
    make_mesh_obj("Acolyte_ArmR_Bronze", bm_ar_br, mats["bronze"], p_arm_r, True, 1.5)
    make_mesh_obj("Acolyte_ArmR_Blade", bm_ar_st, mats["steel"], p_arm_r, False, 1.5)

    total_tris = 0
    for obj in bpy.context.scene.collection.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            total_tris += len(obj.data.loop_triangles)
    print(f"[Acolyte] Total triangles: {total_tris}")
    return total_tris


def export_glb():
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_apply=True,
    )
    size_kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f"[Acolyte] Exported GLB: {OUT_GLB} ({size_kb:.1f} KB)")


def render_turntable():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    world = bpy.data.worlds.new("SolsticioStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.025, 0.026, 0.035, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    bm_ped = bmesh.new()
    bmesh.ops.create_cone(bm_ped, cap_ends=True, cap_tris=False, segments=32, radius1=1.05, radius2=0.95, depth=0.10)
    bmesh.ops.transform(bm_ped, matrix=Matrix.Translation((0, 0, -0.05)), verts=bm_ped.verts)
    ped_mesh = bpy.data.meshes.new("Pedestal")
    bm_ped.to_mesh(ped_mesh)
    bm_ped.free()
    ped_obj = bpy.data.objects.new("Pedestal", ped_mesh)
    ped_mat = bpy.data.materials.new("PedestalMat")
    ped_mat.use_nodes = True
    ped_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.052, 0.062, 1.0)
    ped_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.72
    ped_obj.data.materials.append(ped_mat)
    scene.collection.objects.link(ped_obj)

    def add_area(name, loc, target, energy, color, size):
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lobj)

    add_area("KeyWarm", (2.2, -2.8, 3.0), (0, 0, 1.0), 220, (1.0, 0.88, 0.74), 2.0)
    add_area("FillCool", (-2.6, -1.8, 2.0), (0, 0, 1.0), 100, (0.62, 0.76, 0.96), 2.4)
    add_area("RimCrim", (-1.2, 2.8, 2.4), (0, 0, 1.1), 210, (1.0, 0.72, 0.45), 1.6)

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    shots = [
        ("acolyte_34_front.png", (1.85, -2.85, 1.58), (0.0, 0.0, 1.02), 50),
        ("acolyte_bust.png", (0.72, -1.60, 1.56), (0.0, -0.08, 1.44), 60),
        ("acolyte_back.png", (-1.75, 2.75, 1.65), (0.0, 0.0, 1.05), 50),
    ]
    for fname, loc, target, lens in shots:
        cam_data.lens = lens
        cam_obj.location = loc
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(RENDER_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[Acolyte] Rendered {fname}")


def main():
    clear_scene()
    tex = generate_textures()
    mats = build_materials(tex)
    build_acolyte(mats)
    export_glb()
    render_turntable()


if __name__ == "__main__":
    main()
