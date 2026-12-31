"""
Solsticio — Espectros de Ceniza y Jade (Wisp & Wraith Common Enemies)
Horde-ready Blender CLI procedural sculpt (~2,500-3,200 tris each, packed 512px PBR textures).
Exports two distinct GLBs matching Three.js Rig3D (`enemies3d.ts` wisp/wraith):
  1. public/models/wisp_enemy.glb   (Soot shroud + broken iron chains + crimson ember eyes + bone claws)
     - Wisp_Body  @ ( 0.00,  0.00, 0.00)
     - Wisp_ArmL  @ (-0.34, -0.06, 1.24)
     - Wisp_ArmR  @ ( 0.34, -0.06, 1.24)
  2. public/models/wraith_enemy.glb (Ash shroud + floating runic thorn crown + jade spectral core/eyes + jade-tipped claws)
     - Wraith_Body @ ( 0.00,  0.00, 0.00)
     - Wraith_ArmL @ (-0.34, -0.06, 1.24)
     - Wraith_ArmR @ ( 0.34, -0.06, 1.24)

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
OUT_WISP = os.path.join(ROOT_DIR, "public", "models", "wisp_enemy.glb")
OUT_WRAITH = os.path.join(ROOT_DIR, "public", "models", "wraith_enemy.glb")
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "textures")
RENDER_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "renders")
os.makedirs(os.path.dirname(OUT_WISP), exist_ok=True)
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
        acc += amp * _tile_noise(size, base_freq * (2 ** i), seed + i * 41)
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
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    # Vertical spectral threads + wispy erosion
    streaks = _fbm(S, 8, 4, 701)
    fine = _fbm(S, 32, 2, 702)
    weave = 0.5 + 0.25 * np.sin(xx * 1.1) + 0.25 * np.sin(yy * 0.7)
    h = np.clip(0.55 * streaks + 0.25 * fine + 0.20 * weave, 0.0, 1.0)

    # 1. Wisp Soot-Charcoal Shroud (readable dark obsidian-ash with subtle ember-soot mottling)
    wisp_col = np.ones((S, S, 4), dtype=np.float32)
    wisp_col[:, :, 0] = 0.085 + 0.09 * streaks + 0.03 * weave
    wisp_col[:, :, 1] = 0.080 + 0.08 * streaks + 0.025 * weave
    wisp_col[:, :, 2] = 0.095 + 0.085 * streaks + 0.03 * weave
    t_wisp_col = _save_and_pack("Tex_Wisp_Shroud_Col", wisp_col, False)

    # 2. Wraith Pale Ash-Jade Shroud (weathered spectral parchment-ash with jade tint in folds)
    wraith_col = np.ones((S, S, 4), dtype=np.float32)
    wraith_col[:, :, 0] = 0.24 + 0.16 * streaks + 0.04 * weave
    wraith_col[:, :, 1] = 0.28 + 0.18 * streaks + 0.04 * weave
    wraith_col[:, :, 2] = 0.27 + 0.17 * streaks + 0.04 * weave
    t_wraith_col = _save_and_pack("Tex_Wraith_Shroud_Col", wraith_col, False)

    # Shared cloth roughness & normal
    rough_v = np.clip(0.78 + 0.16 * (1.0 - fine), 0.70, 0.96)
    r_rgba = np.ones((S, S, 4), dtype=np.float32)
    r_rgba[:, :, 0] = rough_v
    r_rgba[:, :, 1] = rough_v
    r_rgba[:, :, 2] = rough_v
    t_rough = _save_and_pack("Tex_Spectral_Rough", r_rgba, True)

    dx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
    dy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    st = 1.8
    nx, ny, nz = -dx * st, -dy * st, np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    n_rgba = np.ones((S, S, 4), dtype=np.float32)
    n_rgba[:, :, 0] = nx * inv * 0.5 + 0.5
    n_rgba[:, :, 1] = ny * inv * 0.5 + 0.5
    n_rgba[:, :, 2] = nz * inv * 0.5 + 0.5
    t_norm = _save_and_pack("Tex_Spectral_Norm", n_rgba, True)

    return {
        "wisp_col": t_wisp_col,
        "wraith_col": t_wraith_col,
        "rough": t_rough,
        "norm": t_norm,
    }


def _make_shroud_mat(name: str, col_img, rough_img, norm_img):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.05

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (2.0, 2.0, 2.0)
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
    nmap.inputs["Strength"].default_value = 0.45
    nt.links.new(t_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_materials(tex, is_wraith: bool):
    mats = {}
    mats["shroud"] = _make_shroud_mat(
        "Wraith_AshShroud" if is_wraith else "Wisp_SootShroud",
        tex["wraith_col"] if is_wraith else tex["wisp_col"],
        tex["rough"],
        tex["norm"],
    )

    m_void = bpy.data.materials.new("Spectral_Void")
    m_void.use_nodes = True
    bsdf_v = m_void.node_tree.nodes["Principled BSDF"]
    bsdf_v.inputs["Base Color"].default_value = (0.012, 0.012, 0.015, 1.0)
    bsdf_v.inputs["Metallic"].default_value = 0.0
    bsdf_v.inputs["Roughness"].default_value = 0.98
    mats["void"] = m_void

    m_bone = bpy.data.materials.new("Spectral_Bone")
    m_bone.use_nodes = True
    bsdf_b = m_bone.node_tree.nodes["Principled BSDF"]
    bsdf_b.inputs["Base Color"].default_value = (0.76, 0.72, 0.62, 1.0) if not is_wraith else (0.70, 0.80, 0.76, 1.0)
    bsdf_b.inputs["Metallic"].default_value = 0.08
    bsdf_b.inputs["Roughness"].default_value = 0.52
    mats["bone"] = m_bone

    m_metal = bpy.data.materials.new("Spectral_Metal")
    m_metal.use_nodes = True
    bsdf_m = m_metal.node_tree.nodes["Principled BSDF"]
    if is_wraith:
        # Aged pale bronze for runic crown shards
        bsdf_m.inputs["Base Color"].default_value = (0.72, 0.60, 0.36, 1.0)
        bsdf_m.inputs["Metallic"].default_value = 0.72
        bsdf_m.inputs["Roughness"].default_value = 0.32
    else:
        # Forged dark iron for broken chains & shackles
        bsdf_m.inputs["Base Color"].default_value = (0.36, 0.38, 0.42, 1.0)
        bsdf_m.inputs["Metallic"].default_value = 0.70
        bsdf_m.inputs["Roughness"].default_value = 0.42
    mats["metal"] = m_metal

    m_glow = bpy.data.materials.new("Wraith_JadeGlow" if is_wraith else "Wisp_CrimsonGlow")
    m_glow.use_nodes = True
    bsdf_g = m_glow.node_tree.nodes["Principled BSDF"]
    if is_wraith:
        # Spectral Jade (#5B9A8B -> #74DEC8)
        bsdf_g.inputs["Base Color"].default_value = (0.36, 0.88, 0.76, 1.0)
        bsdf_g.inputs["Emission Color"].default_value = (0.28, 0.90, 0.74, 1.0)
        bsdf_g.inputs["Emission Strength"].default_value = 2.0
    else:
        # Deep blood-crimson ember (#E63C3E, rich red without AgX pink shift)
        bsdf_g.inputs["Base Color"].default_value = (0.78, 0.03, 0.02, 1.0)
        bsdf_g.inputs["Emission Color"].default_value = (0.92, 0.04, 0.01, 1.0)
        bsdf_g.inputs["Emission Strength"].default_value = 1.65
    mats["glow"] = m_glow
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


def make_mesh_obj(name: str, bm: bmesh.types.BMesh, mat, parent, smooth: bool = True, uv_scale: float = 1.4):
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


def add_swirl_shroud(bm: bmesh.types.BMesh, rings, segs=18, twist_total=0.85, tatter_amp=0.12):
    """Floating tapered spectral shroud with organic spiral folds and jagged tail."""
    vert_rings = []
    n = len(rings)
    for idx, (z, rx, ry, y_off, x_off) in enumerate(rings):
        f = 1.0 - idx / max(1, n - 1)  # 1 at bottom tail, 0 at shoulders
        twist = twist_total * (f ** 1.4)
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs + twist
            fold = 1.0 + 0.14 * f * math.sin(a * 5.0 - twist * 2.0)
            dz = -tatter_amp * abs(math.sin(a * 3.0 + 0.5)) if idx == 0 else 0.0
            vx = x_off + math.cos(a) * rx * fold
            vy = y_off + math.sin(a) * ry * fold
            ring.append(bm.verts.new((vx, vy, z + dz)))
        vert_rings.append(ring)

    for i in range(n - 1):
        r0, r1 = vert_rings[i], vert_rings[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
    bm.faces.new(list(reversed(vert_rings[0])))
    bm.faces.new(vert_rings[-1])


def add_torus(bm: bmesh.types.BMesh, major_r, minor_r, maj_segs=14, min_segs=6, center=(0, 0, 0), rot=None):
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


def add_tapered_spike(bm: bmesh.types.BMesh, base_r, length, segs=6, center=(0, 0, 0), rot=None):
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=base_r, radius2=0.004, depth=length)
    verts = ret["verts"]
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
# Build Spectral Enemy (Wisp or Wraith)
# ---------------------------------------------------------------------------
def build_spectral(mats, is_wraith: bool):
    prefix = "Wraith" if is_wraith else "Wisp"
    p_body = make_pivot_empty(f"{prefix}_Body", (0.0, 0.0, 0.0))
    p_arm_l = make_pivot_empty(f"{prefix}_ArmL", (-0.34, -0.06, 1.24))
    p_arm_r = make_pivot_empty(f"{prefix}_ArmR", (0.34, -0.06, 1.24))

    bm_shroud = bmesh.new()
    bm_void = bmesh.new()
    bm_bone = bmesh.new()
    bm_metal = bmesh.new()
    bm_glow = bmesh.new()

    # 1. Floating Swirling Shroud Body (no legs — ethereal tapered ghostly tail)
    add_swirl_shroud(
        bm_shroud,
        [
            (0.32, 0.03, 0.03, 0.22, 0.03),
            (0.54, 0.14, 0.12, 0.14, 0.01),
            (0.82, 0.25, 0.21, 0.06, 0.0),
            (1.08, 0.30, 0.24, 0.00, 0.0),
            (1.32, 0.34, 0.26, -0.03, 0.0),
            (1.44, 0.21, 0.20, -0.04, 0.0),
        ],
        segs=18,
        twist_total=1.05 if is_wraith else 0.78,
        tatter_amp=0.06,
    )

    # 3 trailing tattered shroud ribbons sweeping back (+Y) for unmistakable floating silhouette
    for side in (-1, 0, 1):
        pts = [
            (side * 0.22, 0.16, 1.36),
            (side * 0.26, 0.28, 1.06),
            (side * 0.22, 0.36, 0.74),
            (side * 0.15, 0.44, 0.44 + abs(side) * 0.10),
        ]
        widths = [0.22, 0.26, 0.18, 0.03]
        c_rings = []
        for idx, (p, w) in enumerate(zip(pts, widths)):
            p = Vector(p)
            right = Vector((1, 0, 0))
            thick = Vector((0, 0.016, 0))
            hw = w * 0.5
            v0 = bm_shroud.verts.new(p - right * hw)
            v1 = bm_shroud.verts.new(p + right * hw)
            v2 = bm_shroud.verts.new(p + right * hw + thick)
            v3 = bm_shroud.verts.new(p - right * hw + thick)
            c_rings.append((v0, v1, v2, v3))
        for i in range(len(c_rings) - 1):
            a, b = c_rings[i], c_rings[i + 1]
            for k in range(4):
                k1 = (k + 1) % 4
                bm_shroud.faces.new((a[k], a[k1], b[k1], b[k]))
        bm_shroud.faces.new(list(reversed(c_rings[0])))
        bm_shroud.faces.new(c_rings[-1])

    # Open-Front Ragged Spectral Hood (C-shaped gothic cowl framing the pitch-black void!)
    hood_rings = [
        (1.38, 0.22, 0.22, -0.04, -0.22, 1.22),
        (1.50, 0.24, 0.26, -0.06, -0.24, 1.24),
        (1.64, 0.22, 0.25, -0.03, -0.32, 1.32),
        (1.78, 0.13, 0.16, 0.05, -0.46, 1.46),
        (1.90, 0.03, 0.04, 0.16, -0.50, 1.50),
    ]
    h_segs = 13
    h_grid = []
    for hz, rx, ry, y_off, a0, a1 in hood_rings:
        ring = []
        for s in range(h_segs):
            t = s / (h_segs - 1)
            a = (a0 + (a1 - a0) * t) * math.pi
            ring.append(bm_shroud.verts.new((math.cos(a) * rx, y_off + math.sin(a) * ry, hz)))
        h_grid.append(ring)
    hood_faces = []
    for i in range(len(h_grid) - 1):
        for s in range(h_segs - 1):
            hood_faces.append(bm_shroud.faces.new((h_grid[i][s], h_grid[i][s + 1], h_grid[i + 1][s + 1], h_grid[i + 1][s])))
    ext_h = bmesh.ops.extrude_face_region(bm_shroud, geom=hood_faces)
    ext_hv = [e for e in ext_h["geom"] if isinstance(e, bmesh.types.BMVert)]
    for v in ext_hv:
        v.co.x *= 1.09
        v.co.y = (v.co.y + 0.04) * 1.08 - 0.04
        v.co.z += 0.008

    # Deep pitch-black void face inside hood
    ret_v = bmesh.ops.create_uvsphere(bm_void, u_segments=12, v_segments=8, radius=0.165)
    bmesh.ops.transform(
        bm_void,
        matrix=Matrix.Translation((0.0, -0.09, 1.51)) @ Matrix.Diagonal((0.92, 0.90, 1.12, 1.0)),
        verts=ret_v["verts"],
    )

    # Slanted menacing glowing eyes inside the hood void
    for side in (-1, 1):
        ret_e = bmesh.ops.create_uvsphere(bm_glow, u_segments=8, v_segments=6, radius=0.026)
        bmesh.ops.transform(
            bm_glow,
            matrix=Matrix.Translation((side * 0.062, -0.235, 1.535))
            @ Euler((0, side * 0.28, -side * 0.20)).to_matrix().to_4x4()
            @ Matrix.Diagonal((1.45, 0.55, 0.72, 1.0)),
            verts=ret_e["verts"],
        )

    # Exposed bony clavicle / ribcage peeking through tattered chest
    for r in range(3):
        add_torus(bm_bone, 0.14 - r * 0.015, 0.016, 12, 5, (0.0, -0.14, 1.24 - r * 0.075), (0.25, 0, 0))

    # --- ARCHETYPE-SPECIFIC SILHOUETTE DIFFERENTIATION ---
    if is_wraith:
        # WRAITH: Floating Runic Crown of 5 Bronze Spires hugging the hood peak + Glowing Jade Halo & Core!
        for i in range(5):
            ang = -0.58 * math.pi + (i / 4.0) * 1.16 * math.pi + math.pi * 0.5
            r_crown = 0.25
            cx = math.cos(ang) * r_crown
            cy = -0.02 + math.sin(ang) * r_crown
            h_len = 0.28 if i == 2 else (0.22 if i in (1, 3) else 0.17)
            add_tapered_spike(
                bm_metal,
                0.025,
                h_len,
                segs=5,
                center=(cx, cy, 1.76 + (0.06 if i == 2 else 0.0)),
                rot=(-0.28 * math.sin(ang), 0.28 * math.cos(ang), 0),
            )
        # Floating spectral jade ring halo behind head
        add_torus(bm_glow, 0.32, 0.012, 20, 5, (0.0, 0.14, 1.62), (math.pi * 0.44, 0, 0))
        # Glowing jade soul-core in ribcage
        ret_core = bmesh.ops.create_icosphere(bm_glow, subdivisions=1, radius=0.095)
        bmesh.ops.transform(
            bm_glow,
            matrix=Matrix.Translation((0.0, -0.22, 1.18)) @ Matrix.Diagonal((0.85, 0.65, 1.25, 1.0)),
            verts=ret_core["verts"],
        )
    else:
        # WISP: Broken Iron Shackles & Hanging Chains + Crimson Chest Ember!
        # Heavy iron collar shackle around neck/shoulders
        add_torus(bm_metal, 0.24, 0.024, 14, 6, (0.0, -0.02, 1.36), (0.12, 0, 0))
        # 2 hanging broken iron chains draping from shoulders
        for side in (-1, 1):
            for k in range(4):
                add_torus(
                    bm_metal,
                    0.042,
                    0.011,
                    10,
                    5,
                    (side * (0.28 + k * 0.015), -0.18 + k * 0.01, 1.26 - k * 0.075),
                    (math.pi * 0.5, 0.0, (k % 2) * math.pi * 0.5),
                )
        # Crimson ember heart inside ribcage
        ret_core = bmesh.ops.create_icosphere(bm_glow, subdivisions=1, radius=0.072)
        bmesh.ops.transform(
            bm_glow,
            matrix=Matrix.Translation((0.0, -0.21, 1.18)) @ Matrix.Diagonal((0.85, 0.65, 1.15, 1.0)),
            verts=ret_core["verts"],
        )

    make_mesh_obj(f"{prefix}_Body_Shroud", bm_shroud, mats["shroud"], p_body, True, 1.6)
    make_mesh_obj(f"{prefix}_Body_Void", bm_void, mats["void"], p_body, True, 1.0)
    make_mesh_obj(f"{prefix}_Body_Bone", bm_bone, mats["bone"], p_body, True, 1.5)
    make_mesh_obj(f"{prefix}_Body_Metal", bm_metal, mats["metal"], p_body, False, 1.5)
    make_mesh_obj(f"{prefix}_Body_Glow", bm_glow, mats["glow"], p_body, True, 1.0)

    # 2. Long Spectral Arms + 3-Taloned Bone/Spectral Claws
    for side, p_arm, tag in ((-1, p_arm_l, "L"), (1, p_arm_r, "R")):
        bm_as = bmesh.new()
        bm_ab = bmesh.new()
        bm_am = bmesh.new()
        bm_ag = bmesh.new()

        # Tattered hanging sleeve tapering cleanly into the shoulder
        add_swirl_shroud(
            bm_as,
            [
                (-0.30, 0.115, 0.115, -0.07, side * 0.02),
                (-0.15, 0.090, 0.090, -0.02, 0.0),
                (0.02, 0.052, 0.055, 0.0, -side * 0.04),
            ],
            segs=10,
            twist_total=0.22,
            tatter_amp=0.05,
        )
        # Skeletal forearm emerging cleanly from the lower sleeve cuff (-Y, z=-0.25)
        add_tapered_spike(bm_ab, 0.028, 0.32, 6, (0.0, -0.15, -0.25), (math.pi * 0.44, 0, 0))
        # Iron wrist shackle (wisp) or bronze cuff (wraith)
        add_torus(bm_am, 0.044, 0.011, 10, 5, (0.0, -0.23, -0.26), (math.pi * 0.44, 0, 0))

        # 3 long razor-sharp spectral talons reaching forward & curving slightly down
        for t_idx, (tx, tz, tlen) in enumerate([(-0.040, 0.010, 0.25), (0.0, 0.020, 0.30), (0.040, 0.008, 0.24)]):
            target_bm = bm_ag if (is_wraith and t_idx == 1) else bm_ab
            add_tapered_spike(
                target_bm,
                0.015,
                tlen,
                5,
                (tx, -0.34 - tlen * 0.35, -0.27 + tz),
                (math.pi * 0.58, 0, -tx * 3.0),
            )

        make_mesh_obj(f"{prefix}_Arm{tag}_Shroud", bm_as, mats["shroud"], p_arm, True, 1.5)
        make_mesh_obj(f"{prefix}_Arm{tag}_Bone", bm_ab, mats["bone"], p_arm, True, 1.5)
        make_mesh_obj(f"{prefix}_Arm{tag}_Metal", bm_am, mats["metal"], p_arm, False, 1.5)
        if len(bm_ag.verts) > 0:
            make_mesh_obj(f"{prefix}_Arm{tag}_Glow", bm_ag, mats["glow"], p_arm, True, 1.0)
        else:
            bm_ag.free()

    total_tris = 0
    for obj in bpy.context.scene.collection.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            total_tris += len(obj.data.loop_triangles)
    print(f"[{prefix}] Total triangles: {total_tris}")
    return total_tris


def export_glb(path: str, label: str):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_apply=True,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"[{label}] Exported GLB: {path} ({size_kb:.1f} KB)")


def render_preview(prefix: str):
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

    def add_area(name, loc, target, energy, color, size):
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lobj)

    add_area("KeyWarm", (2.2, -2.8, 3.0), (0, 0, 1.1), 220, (1.0, 0.88, 0.74), 2.0)
    add_area("FillCool", (-2.6, -1.8, 2.0), (0, 0, 1.1), 115, (0.62, 0.76, 0.96), 2.4)
    add_area("Rim", (-1.2, 2.8, 2.4), (0, 0, 1.2), 230, (0.55, 0.95, 0.85) if prefix == "wraith" else (1.0, 0.65, 0.42), 1.6)

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    cam_data.lens = 50
    cam_obj.location = (1.85, -2.80, 1.62)
    cam_obj.rotation_euler = (Vector((0.0, 0.0, 1.15)) - Vector(cam_obj.location)).to_track_quat("-Z", "Y").to_euler()
    out_img = os.path.join(RENDER_DIR, f"{prefix}_34_front.png")
    scene.render.filepath = out_img
    bpy.ops.render.render(write_still=True)
    print(f"[{prefix}] Rendered {out_img}")


def main():
    # 1. Build & Export WISP
    clear_scene()
    tex = generate_textures()
    mats_wisp = build_materials(tex, is_wraith=False)
    build_spectral(mats_wisp, is_wraith=False)
    export_glb(OUT_WISP, "Wisp")
    render_preview("wisp")

    # 2. Build & Export WRAITH
    clear_scene()
    tex2 = generate_textures()
    mats_wraith = build_materials(tex2, is_wraith=True)
    build_spectral(mats_wraith, is_wraith=True)
    export_glb(OUT_WRAITH, "Wraith")
    render_preview("wraith")


if __name__ == "__main__":
    main()
