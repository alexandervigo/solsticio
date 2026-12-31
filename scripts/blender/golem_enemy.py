"""
Solsticio — Centinela de Ceniza y Obsidiana (Golem Common Enemy)
Horde-ready Blender CLI procedural sculpt (~3,500-4,500 tris, packed 512px PBR textures).
Exports modular pivots matching Three.js Rig3D (`enemies3d.ts` golem):
  - Golem_Body  @ (0.00, 0.00, 0.00)
  - Golem_LegL  @ (-0.30, 0.00, 0.82)
  - Golem_LegR  @ ( 0.30, 0.00, 0.82)
  - Golem_ArmL  @ (-0.74, 0.00, 1.54)
  - Golem_ArmR  @ ( 0.74, 0.00, 1.54)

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

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
ROOT_DIR = r"d:\REVOLUCION"
OUT_GLB = os.path.join(ROOT_DIR, "public", "models", "golem_enemy.glb")
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "textures")
RENDER_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "renders")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Procedural 512x512 PBR Textures (Saved -> Reloaded -> Packed to avoid Blender 5.x black-pack bug)
# ---------------------------------------------------------------------------
def _tile_noise(size: int, freq: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq)).astype(np.float32)
    # Bilinear upsample with wrap-around for seamless tiling
    y = np.linspace(0, freq, size, endpoint=False)
    x = np.linspace(0, freq, size, endpoint=False)
    yi = np.floor(y).astype(int) % freq
    xi = np.floor(x).astype(int) % freq
    yi1 = (yi + 1) % freq
    xi1 = (xi + 1) % freq
    yf = (y - np.floor(y)).astype(np.float32)[:, None]
    xf = (x - np.floor(x)).astype(np.float32)[None, :]
    # Smoothstep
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
        acc += amp * _tile_noise(size, base_freq * (2 ** i), seed + i * 31)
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
    # --- 1. Basalt / Ash Cathedral Stone ---
    n_macro = _fbm(S, 4, 4, 101)
    n_micro = _fbm(S, 24, 3, 202)
    # Chiseled cracks via ridged noise
    r1 = np.abs(_fbm(S, 6, 3, 303) * 2.0 - 1.0)
    cracks = np.clip(1.0 - r1 * 8.5, 0.0, 1.0) ** 2.2

    height = np.clip(0.55 * n_macro + 0.35 * n_micro - 0.35 * cracks, 0.0, 1.0)

    # Albedo: dark gothic cathedral basalt-slate (#1B1D23..#3B3E48) with subtle ash dust
    col = np.ones((S, S, 4), dtype=np.float32)
    base_r = 0.14 + 0.11 * n_macro + 0.05 * n_micro - 0.08 * cracks
    base_g = 0.145 + 0.11 * n_macro + 0.05 * n_micro - 0.08 * cracks
    base_b = 0.165 + 0.12 * n_macro + 0.05 * n_micro - 0.07 * cracks
    # Subtle warm ash-parchment dust on raised ridges
    dust = np.clip((n_macro - 0.60) * 2.5, 0.0, 1.0) * 0.08
    col[:, :, 0] = base_r + dust * 1.15
    col[:, :, 1] = base_g + dust * 1.05
    col[:, :, 2] = base_b + dust * 0.90
    basalt_col = _save_and_pack("Tex_Golem_Basalt_Col", col, False)

    # Roughness: matte stone (0.72..0.92), smoother slightly on chiseled edges
    rough_v = np.clip(0.76 + 0.16 * (1.0 - n_micro) + 0.08 * cracks, 0.58, 0.96)
    rough_rgba = np.ones((S, S, 4), dtype=np.float32)
    rough_rgba[:, :, 0] = rough_v
    rough_rgba[:, :, 1] = rough_v
    rough_rgba[:, :, 2] = rough_v
    basalt_rough = _save_and_pack("Tex_Golem_Basalt_Rough", rough_rgba, True)

    # Normal map from height
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    strength = 2.2
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    norm_rgba = np.ones((S, S, 4), dtype=np.float32)
    norm_rgba[:, :, 0] = nx * inv_len * 0.5 + 0.5
    norm_rgba[:, :, 1] = ny * inv_len * 0.5 + 0.5
    norm_rgba[:, :, 2] = nz * inv_len * 0.5 + 0.5
    basalt_norm = _save_and_pack("Tex_Golem_Basalt_Norm", norm_rgba, True)

    # --- 2. Aged Forged Bronze ---
    b_n = _fbm(S, 8, 4, 404)
    b_col = np.ones((S, S, 4), dtype=np.float32)
    b_col[:, :, 0] = 0.62 + 0.22 * b_n
    b_col[:, :, 1] = 0.45 + 0.18 * b_n
    b_col[:, :, 2] = 0.22 + 0.11 * b_n
    bronze_col = _save_and_pack("Tex_Golem_Bronze_Col", b_col, False)

    b_r = np.clip(0.28 + 0.24 * (1.0 - b_n), 0.22, 0.58)
    b_rough_rgba = np.ones((S, S, 4), dtype=np.float32)
    b_rough_rgba[:, :, 0] = b_r
    b_rough_rgba[:, :, 1] = b_r
    b_rough_rgba[:, :, 2] = b_r
    bronze_rough = _save_and_pack("Tex_Golem_Bronze_Rough", b_rough_rgba, True)

    return {
        "basalt_col": basalt_col,
        "basalt_rough": basalt_rough,
        "basalt_norm": basalt_norm,
        "bronze_col": bronze_col,
        "bronze_rough": bronze_rough,
    }


def build_materials(tex):
    mats = {}

    # 1. Basalt Cathedral Stone
    m_stone = bpy.data.materials.new("Golem_BasaltStone")
    m_stone.use_nodes = True
    nt = m_stone.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.10

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.6, 1.6, 1.6)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    t_col = nt.nodes.new("ShaderNodeTexImage")
    t_col.image = tex["basalt_col"]
    nt.links.new(mp.outputs["Vector"], t_col.inputs["Vector"])
    nt.links.new(t_col.outputs["Color"], bsdf.inputs["Base Color"])

    t_rough = nt.nodes.new("ShaderNodeTexImage")
    t_rough.image = tex["basalt_rough"]
    nt.links.new(mp.outputs["Vector"], t_rough.inputs["Vector"])
    nt.links.new(t_rough.outputs["Color"], bsdf.inputs["Roughness"])

    t_norm = nt.nodes.new("ShaderNodeTexImage")
    t_norm.image = tex["basalt_norm"]
    nt.links.new(mp.outputs["Vector"], t_norm.inputs["Vector"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.55
    nt.links.new(t_norm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    mats["stone"] = m_stone

    # 2. Dark Obsidian Core Stone (recesses, joints, under-plates)
    m_obs = bpy.data.materials.new("Golem_ObsidianStone")
    m_obs.use_nodes = True
    bsdf_o = m_obs.node_tree.nodes["Principled BSDF"]
    bsdf_o.inputs["Base Color"].default_value = (0.09, 0.095, 0.115, 1.0)
    bsdf_o.inputs["Metallic"].default_value = 0.28
    bsdf_o.inputs["Roughness"].default_value = 0.48
    mats["obsidian"] = m_obs

    # 3. Aged Forged Bronze (cage rings, brackets, buckles)
    m_bronze = bpy.data.materials.new("Golem_AgedBronze")
    m_bronze.use_nodes = True
    nt_b = m_bronze.node_tree
    bsdf_b = nt_b.nodes["Principled BSDF"]
    bsdf_b.inputs["Metallic"].default_value = 0.72

    tc_b = nt_b.nodes.new("ShaderNodeTexCoord")
    t_bc = nt_b.nodes.new("ShaderNodeTexImage")
    t_bc.image = tex["bronze_col"]
    nt_b.links.new(tc_b.outputs["UV"], t_bc.inputs["Vector"])
    nt_b.links.new(t_bc.outputs["Color"], bsdf_b.inputs["Base Color"])

    t_br = nt_b.nodes.new("ShaderNodeTexImage")
    t_br.image = tex["bronze_rough"]
    nt_b.links.new(tc_b.outputs["UV"], t_br.inputs["Vector"])
    nt_b.links.new(t_br.outputs["Color"], bsdf_b.inputs["Roughness"])
    mats["bronze"] = m_bronze

    # 4. Solar Ember Rune Core (rich molten amber-gold, no white blowout under AgX)
    m_ember = bpy.data.materials.new("Golem_EmberRune")
    m_ember.use_nodes = True
    bsdf_e = m_ember.node_tree.nodes["Principled BSDF"]
    bsdf_e.inputs["Base Color"].default_value = (0.95, 0.58, 0.14, 1.0)
    bsdf_e.inputs["Metallic"].default_value = 0.05
    bsdf_e.inputs["Roughness"].default_value = 0.25
    bsdf_e.inputs["Emission Color"].default_value = (0.98, 0.52, 0.08, 1.0)
    bsdf_e.inputs["Emission Strength"].default_value = 1.65
    mats["ember"] = m_ember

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


def make_mesh_obj(name: str, bm: bmesh.types.BMesh, mat, parent, smooth: bool = False, uv_scale: float = 1.0):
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


def add_lofted_monolith(
    bm: bmesh.types.BMesh,
    rings,
    segs: int = 8,
    cap_bottom: bool = True,
    cap_top: bool = True,
    chisel_seed: int = 0,
    chisel_amp: float = 0.0,
):
    """rings: list of (z, rx, ry, y_off, x_off)"""
    rng = np.random.default_rng(chisel_seed) if chisel_amp > 0 else None
    vert_rings = []
    for r_idx, (z, rx, ry, y_off, x_off) in enumerate(rings):
        ring_v = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs + math.pi / segs
            jit = 1.0 + (float(rng.uniform(-chisel_amp, chisel_amp)) if rng is not None else 0.0)
            vx = x_off + math.cos(a) * rx * jit
            vy = y_off + math.sin(a) * ry * jit
            ring_v.append(bm.verts.new((vx, vy, z)))
        vert_rings.append(ring_v)

    for i in range(len(vert_rings) - 1):
        r0 = vert_rings[i]
        r1 = vert_rings[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))

    if cap_bottom:
        bm.faces.new(list(reversed(vert_rings[0])))
    if cap_top:
        bm.faces.new(vert_rings[-1])


def add_beveled_box(
    bm: bmesh.types.BMesh,
    size: Vector,
    center: Vector = Vector((0, 0, 0)),
    rot_euler: Euler = None,
    bevel_w: float = 0.035,
    bevel_segs: int = 1,
    taper_top: float = 1.0,
):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    for v in verts:
        v.co.x *= size.x
        v.co.y *= size.y
        v.co.z *= size.z
        if v.co.z > 0 and taper_top != 1.0:
            v.co.x *= taper_top
            v.co.y *= taper_top
    if bevel_w > 0:
        edges = list({e for v in verts for e in v.link_edges})
        bev = bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel_w,
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
        )
        verts = [v for v in (set(bev.get("verts", [])) | {v for f in bev.get("faces", []) for v in f.verts} | set(verts)) if v.is_valid]
    mat_t = Matrix.Translation(center)
    if rot_euler is not None:
        mat_t = mat_t @ rot_euler.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat_t, verts=verts)


def add_torus_ring(
    bm: bmesh.types.BMesh,
    major_r: float,
    minor_r: float,
    major_segs: int = 20,
    minor_segs: int = 8,
    center: Vector = Vector((0, 0, 0)),
    rot_euler: Euler = None,
):
    rings = []
    for i in range(major_segs):
        theta = (2.0 * math.pi * i) / major_segs
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = (2.0 * math.pi * j) / minor_segs
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            ring.append(bm.verts.new((r * ct, r * st, minor_r * sp)))
        rings.append(ring)
    verts = [v for r in rings for v in r]
    for i in range(major_segs):
        i1 = (i + 1) % major_segs
        for j in range(minor_segs):
            j1 = (j + 1) % minor_segs
            bm.faces.new((rings[i][j], rings[i1][j], rings[i1][j1], rings[i][j1]))
    mat_t = Matrix.Translation(center)
    if rot_euler is not None:
        mat_t = mat_t @ rot_euler.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat_t, verts=verts)


def make_pivot_empty(name: str, loc):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.2
    emp.location = loc
    bpy.context.scene.collection.objects.link(emp)
    return emp


# ---------------------------------------------------------------------------
# Build Modular Golem Rig
# ---------------------------------------------------------------------------
def build_golem(mats):
    # Exact Three.js pivots mapped to Blender Z-up
    p_body = make_pivot_empty("Golem_Body", (0.0, 0.0, 0.0))
    p_leg_l = make_pivot_empty("Golem_LegL", (-0.30, 0.0, 0.82))
    p_leg_r = make_pivot_empty("Golem_LegR", (0.30, 0.0, 0.82))
    p_arm_l = make_pivot_empty("Golem_ArmL", (-0.74, 0.0, 1.54))
    p_arm_r = make_pivot_empty("Golem_ArmR", (0.74, 0.0, 1.54))

    # =========================================================================
    # 1. BODY (Pelvis, Hunched Cathedral Torso, Shoulder Slabs, Core Cage, Head)
    # =========================================================================
    bm_stone = bmesh.new()
    bm_obs = bmesh.new()
    bm_bronze = bmesh.new()
    bm_ember = bmesh.new()

    # Pelvis / waist plinth (obsidian core + basalt loin plates)
    add_lofted_monolith(
        bm_obs,
        [
            (0.68, 0.34, 0.24, 0.0, 0.0),
            (0.84, 0.42, 0.30, 0.0, 0.0),
            (0.98, 0.38, 0.28, 0.0, 0.0),
        ],
        segs=8,
    )
    # Front & back stone loin tassets
    add_beveled_box(bm_stone, Vector((0.32, 0.10, 0.34)), Vector((0.0, -0.30, 0.78)), Euler((-0.14, 0, 0)), 0.025, 1, 0.82)
    add_beveled_box(bm_stone, Vector((0.34, 0.10, 0.32)), Vector((0.0, 0.29, 0.79)), Euler((0.12, 0, 0)), 0.025, 1, 0.86)

    # Massive hunched torso monolith
    add_lofted_monolith(
        bm_stone,
        [
            (0.94, 0.38, 0.28, 0.02, 0.0),
            (1.16, 0.52, 0.38, -0.02, 0.0),
            (1.42, 0.64, 0.46, -0.03, 0.0),
            (1.66, 0.60, 0.44, 0.04, 0.0),
            (1.84, 0.42, 0.34, 0.10, 0.0),
            (1.94, 0.24, 0.22, 0.12, 0.0),
        ],
        segs=10,
        chisel_seed=17,
        chisel_amp=0.045,
    )

    # Chiseled chest armor plates flanking the core cavity
    for side in (-1, 1):
        add_beveled_box(
            bm_stone,
            Vector((0.28, 0.16, 0.42)),
            Vector((side * 0.28, -0.40, 1.38)),
            Euler((-0.08, 0.0, -side * 0.26)),
            0.032,
            1,
            0.90,
        )
    # Upper collar stone ledge (framing the sunken head)
    add_beveled_box(bm_stone, Vector((0.58, 0.28, 0.16)), Vector((0.0, 0.18, 1.88)), Euler((0.24, 0, 0)), 0.03, 1, 0.85)
    # Spinal monolith ridge on the back (reads super well in isometric back view)
    for idx, (bz, bw, bd, bh) in enumerate([(1.15, 0.24, 0.14, 0.24), (1.42, 0.30, 0.18, 0.28), (1.68, 0.26, 0.16, 0.26)]):
        add_beveled_box(
            bm_stone,
            Vector((bw, bd, bh)),
            Vector((0.0, 0.44 + idx * 0.02, bz)),
            Euler((0.18, 0, 0)),
            0.025,
            1,
            0.78,
        )
    # Glowing amber rune seam between back spine plates
    add_beveled_box(bm_ember, Vector((0.07, 0.06, 0.56)), Vector((0.0, 0.48, 1.42)), Euler((0.16, 0, 0)), 0.01, 1)

    # Asymmetric Cathedral Shoulder Slabs (signature silhouette!)
    # Left shoulder: taller gothic monolith slab tilted upward
    add_beveled_box(
        bm_stone,
        Vector((0.44, 0.52, 0.42)),
        Vector((-0.58, 0.02, 1.72)),
        Euler((0.06, -0.30, -0.08)),
        0.042,
        1,
        0.78,
    )
    add_beveled_box(
        bm_stone,
        Vector((0.26, 0.36, 0.22)),
        Vector((-0.66, 0.04, 1.94)),
        Euler((0.05, -0.36, -0.08)),
        0.028,
        1,
        0.65,
    )
    # Right shoulder: slightly broader, heavier beveled block with bronze corner clamp
    add_beveled_box(
        bm_stone,
        Vector((0.48, 0.54, 0.36)),
        Vector((0.58, 0.02, 1.68)),
        Euler((0.04, 0.24, 0.08)),
        0.042,
        1,
        0.84,
    )

    # Sleek angular forged bronze shoulder brackets (hugging the beveled stone)
    add_beveled_box(bm_bronze, Vector((0.46, 0.055, 0.045)), Vector((-0.58, -0.24, 1.84)), Euler((0.06, -0.30, -0.08)), 0.008, 1)
    add_beveled_box(bm_bronze, Vector((0.055, 0.54, 0.045)), Vector((-0.78, 0.02, 1.78)), Euler((0.06, -0.30, -0.08)), 0.008, 1)
    add_beveled_box(bm_bronze, Vector((0.50, 0.055, 0.045)), Vector((0.58, -0.25, 1.80)), Euler((0.04, 0.24, 0.08)), 0.008, 1)
    add_beveled_box(bm_bronze, Vector((0.055, 0.56, 0.045)), Vector((0.80, 0.02, 1.74)), Euler((0.04, 0.24, 0.08)), 0.008, 1)

    # Flatter forged bronze waist cincture + gothic diamond buckle
    add_torus_ring(bm_bronze, 0.39, 0.022, 16, 4, Vector((0.0, 0.0, 0.94)))
    add_beveled_box(bm_bronze, Vector((0.16, 0.06, 0.18)), Vector((0.0, -0.36, 0.94)), Euler((0, 0, 0)), 0.015, 1, 0.72)

    # Caged Solar Reliquary Furnace Core in Chest
    # Dark recessed obsidian bezel
    add_torus_ring(bm_obs, 0.185, 0.052, 12, 6, Vector((0.0, -0.42, 1.38)), Euler((math.pi * 0.5, 0, 0)))
    # Glowing faceted molten-amber core crystal (compact, recessed)
    ret_oct = bmesh.ops.create_icosphere(bm_ember, subdivisions=1, radius=0.125)
    bmesh.ops.transform(
        bm_ember,
        matrix=Matrix.Translation((0.0, -0.43, 1.38)) @ Matrix.Diagonal((0.90, 0.55, 1.15, 1.0)),
        verts=ret_oct["verts"],
    )
    # Angular octagonal bronze reliquary frame + gothic cross-grate bars + center rivet caging the ember
    add_torus_ring(bm_bronze, 0.175, 0.022, 12, 4, Vector((0.0, -0.46, 1.38)), Euler((math.pi * 0.5, 0, 0)))
    add_beveled_box(bm_bronze, Vector((0.026, 0.026, 0.35)), Vector((0.0, -0.48, 1.38)), Euler((0, 0, 0)), 0.005, 1)
    add_beveled_box(bm_bronze, Vector((0.33, 0.026, 0.026)), Vector((0.0, -0.476, 1.38)), Euler((0, 0, 0)), 0.005, 1)
    add_beveled_box(bm_bronze, Vector((0.052, 0.042, 0.052)), Vector((0.0, -0.485, 1.38)), Euler((0, math.pi * 0.25, 0)), 0.008, 1)
    for ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
        bx = math.cos(ang) * 0.185
        bz = 1.38 + math.sin(ang) * 0.185
        add_beveled_box(bm_bronze, Vector((0.044, 0.044, 0.044)), Vector((bx, -0.48, bz)), Euler((0, ang, 0)), 0.008, 1)
    # Subtle glowing rune slits radiating into the flanking chest plates
    for side in (-1, 1):
        add_beveled_box(bm_ember, Vector((0.15, 0.022, 0.022)), Vector((side * 0.24, -0.46, 1.38)), Euler((0, side * 0.28, -side * 0.24)), 0.004, 1)

    # Menacing Gothic Cathedral Stone-Helm Head (stern V-brow, sunken amber eye-slit, chiseled chin)
    # Recessed dark obsidian inner head core
    add_lofted_monolith(
        bm_obs,
        [
            (1.74, 0.16, 0.17, -0.05, 0.0),
            (1.90, 0.19, 0.20, -0.08, 0.0),
            (2.08, 0.17, 0.19, -0.06, 0.0),
            (2.20, 0.09, 0.10, -0.04, 0.0),
        ],
        segs=8,
    )
    # Heavy overhanging stone cowl / V-brow hood (two angled stone plates forming a stern V)
    for side in (-1, 1):
        add_beveled_box(
            bm_stone,
            Vector((0.20, 0.24, 0.11)),
            Vector((side * 0.10, -0.14, 2.04)),
            Euler((0.16, side * 0.24, -side * 0.18)),
            0.018,
            1,
            0.88,
        )
        # Sharp cheek/jaw stone flanges framing the visor void
        add_beveled_box(
            bm_stone,
            Vector((0.12, 0.16, 0.20)),
            Vector((side * 0.14, -0.16, 1.84)),
            Euler((-0.08, -side * 0.10, -side * 0.24)),
            0.016,
            1,
            0.82,
        )
    # Central gothic keystone bridging the V-brow cleanly
    add_beveled_box(bm_stone, Vector((0.14, 0.24, 0.12)), Vector((0.0, -0.15, 2.02)), Euler((0.18, 0, 0)), 0.016, 1, 0.80)
    # Chiseled central stone chin-beak / gorget guard
    add_beveled_box(bm_stone, Vector((0.18, 0.16, 0.15)), Vector((0.0, -0.19, 1.79)), Euler((-0.20, 0, 0)), 0.016, 1, 0.72)
    # Gothic bronze sagittal crown fin on top of helm
    add_beveled_box(bm_bronze, Vector((0.048, 0.28, 0.15)), Vector((0.0, -0.06, 2.18)), Euler((0.14, 0, 0)), 0.010, 1, 0.55)
    # Narrow intense molten-amber visor eye-slit recessed strictly inside the shadow under the V-brow
    add_beveled_box(bm_ember, Vector((0.18, 0.04, 0.022)), Vector((0.0, -0.22, 1.93)), Euler((0, 0, 0)), 0.004, 1)

    make_mesh_obj("Golem_Body_Stone", bm_stone, mats["stone"], p_body, smooth=False, uv_scale=1.1)
    make_mesh_obj("Golem_Body_Obsidian", bm_obs, mats["obsidian"], p_body, smooth=False, uv_scale=1.1)
    make_mesh_obj("Golem_Body_Bronze", bm_bronze, mats["bronze"], p_body, smooth=True, uv_scale=1.5)
    make_mesh_obj("Golem_Body_Ember", bm_ember, mats["ember"], p_body, smooth=False, uv_scale=1.0)

    # =========================================================================
    # 2. LEGS (Left & Right — heavy chiseled pillars + knee guard + 3-wedge foot)
    # =========================================================================
    for side, p_leg, tag in ((-1, p_leg_l, "L"), (1, p_leg_r, "R")):
        bm_ls = bmesh.new()
        bm_lo = bmesh.new()
        bm_lb = bmesh.new()

        # Thigh stone pillar (local z: 0 -> -0.40)
        add_lofted_monolith(
            bm_ls,
            [
                (-0.42, 0.15, 0.16, 0.0, 0.0),
                (-0.20, 0.19, 0.20, 0.0, 0.0),
                (0.02, 0.17, 0.18, 0.0, 0.0),
            ],
            segs=8,
            chisel_seed=40 + side,
            chisel_amp=0.04,
        )
        # Knee stone bumper + bronze strap
        add_beveled_box(bm_ls, Vector((0.24, 0.14, 0.18)), Vector((0.0, -0.15, -0.38)), Euler((0.12, 0, 0)), 0.024, 1, 0.85)
        add_torus_ring(bm_lb, 0.17, 0.022, 14, 6, Vector((0.0, 0.0, -0.38)))

        # Heavy flared lower greave (local z: -0.40 -> -0.74)
        add_lofted_monolith(
            bm_ls,
            [
                (-0.74, 0.22, 0.24, -0.03, 0.0),
                (-0.56, 0.17, 0.19, -0.01, 0.0),
                (-0.40, 0.15, 0.16, 0.0, 0.0),
            ],
            segs=8,
            chisel_seed=50 + side,
            chisel_amp=0.04,
        )
        # Grounded obsidian foot plinth + front toe wedge
        add_beveled_box(bm_lo, Vector((0.30, 0.38, 0.14)), Vector((0.0, -0.06, -0.75)), Euler((0, 0, 0)), 0.026, 1, 0.86)
        add_beveled_box(bm_ls, Vector((0.24, 0.16, 0.10)), Vector((0.0, -0.22, -0.77)), Euler((0.22, 0, 0)), 0.018, 1, 0.72)

        make_mesh_obj(f"Golem_Leg{tag}_Stone", bm_ls, mats["stone"], p_leg, smooth=False, uv_scale=1.2)
        make_mesh_obj(f"Golem_Leg{tag}_Obsidian", bm_lo, mats["obsidian"], p_leg, smooth=False, uv_scale=1.2)
        make_mesh_obj(f"Golem_Leg{tag}_Bronze", bm_lb, mats["bronze"], p_leg, smooth=True, uv_scale=1.5)

    # =========================================================================
    # 3. ARMS (Left & Right — stone upper arm + bronze cuff + crushing gauntlet fist)
    # =========================================================================
    for side, p_arm, tag in ((-1, p_arm_l, "L"), (1, p_arm_r, "R")):
        bm_as = bmesh.new()
        bm_ao = bmesh.new()
        bm_ab = bmesh.new()
        bm_ae = bmesh.new()

        # Upper arm stone column (local z: 0.04 -> -0.38)
        add_lofted_monolith(
            bm_as,
            [
                (-0.38, 0.14, 0.15, 0.0, 0.0),
                (-0.18, 0.17, 0.18, 0.0, side * 0.02),
                (0.04, 0.15, 0.16, 0.0, 0.0),
            ],
            segs=8,
            chisel_seed=70 + side,
            chisel_amp=0.045,
        )
        # Sleeker forged bronze elbow & wrist collars + narrow amber rune band
        add_beveled_box(bm_ao, Vector((0.22, 0.22, 0.14)), Vector((0.0, 0.0, -0.40)), Euler((0, 0, 0)), 0.025, 1)
        add_torus_ring(bm_ab, 0.165, 0.016, 10, 4, Vector((0.0, 0.0, -0.42)))

        # Massive beveled stone gauntlet / club-fist (local z: -0.44 -> -0.88)
        add_lofted_monolith(
            bm_as,
            [
                (-0.88, 0.21, 0.23, -0.04, side * 0.02),
                (-0.70, 0.25, 0.26, -0.03, side * 0.03),
                (-0.46, 0.17, 0.18, 0.0, 0.0),
            ],
            segs=8,
            chisel_seed=80 + side,
            chisel_amp=0.05,
        )
        # Knuckle stone ridge & sleek octagonal bronze wrist collar + glowing ember rune band
        add_beveled_box(
            bm_as,
            Vector((0.28, 0.14, 0.20)),
            Vector((side * 0.06, -0.18, -0.76)),
            Euler((0.10, 0, -side * 0.18)),
            0.026,
            1,
            0.84,
        )
        add_torus_ring(bm_ab, 0.215, 0.015, 10, 4, Vector((side * 0.02, -0.02, -0.58)))
        add_torus_ring(bm_ae, 0.222, 0.009, 10, 4, Vector((side * 0.02, -0.02, -0.62)))

        make_mesh_obj(f"Golem_Arm{tag}_Stone", bm_as, mats["stone"], p_arm, smooth=False, uv_scale=1.2)
        make_mesh_obj(f"Golem_Arm{tag}_Obsidian", bm_ao, mats["obsidian"], p_arm, smooth=False, uv_scale=1.2)
        make_mesh_obj(f"Golem_Arm{tag}_Bronze", bm_ab, mats["bronze"], p_arm, smooth=True, uv_scale=1.5)
        make_mesh_obj(f"Golem_Arm{tag}_Ember", bm_ae, mats["ember"], p_arm, smooth=False, uv_scale=1.0)

    # Report polycount
    total_tris = 0
    for obj in bpy.context.scene.collection.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            total_tris += len(obj.data.loop_triangles)
    print(f"[Golem] Total triangles: {total_tris}")
    return total_tris


# ---------------------------------------------------------------------------
# Export GLB
# ---------------------------------------------------------------------------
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
    print(f"[Golem] Exported GLB: {OUT_GLB} ({size_kb:.1f} KB)")


# ---------------------------------------------------------------------------
# Studio Lighting & 3-Angle Cycles Render for QA
# ---------------------------------------------------------------------------
def render_turntable():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    # Dark obsidian studio world
    world = bpy.data.worlds.new("SolsticioStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.025, 0.026, 0.035, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    # Studio pedestal
    bm_ped = bmesh.new()
    bmesh.ops.create_cone(bm_ped, cap_ends=True, cap_tris=False, segments=32, radius1=1.35, radius2=1.25, depth=0.12)
    bmesh.ops.transform(bm_ped, matrix=Matrix.Translation((0, 0, -0.06)), verts=bm_ped.verts)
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

    # 3-point Ash & Cinder lighting
    def add_area(name, loc, target, energy, color, size):
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lobj)

    add_area("KeyWarm", (2.6, -3.2, 3.4), (0, 0, 1.2), 260, (1.0, 0.88, 0.72), 2.2)
    add_area("FillCool", (-3.0, -2.0, 2.2), (0, 0, 1.1), 115, (0.62, 0.76, 0.96), 2.6)
    add_area("RimGold", (-1.4, 3.2, 2.8), (0, 0, 1.3), 240, (1.0, 0.76, 0.42), 1.8)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 50
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    shots = [
        ("golem_34_front.png", (2.2, -3.4, 1.85), (0.0, 0.0, 1.12), 48),
        ("golem_bust.png", (0.85, -1.95, 1.62), (0.0, -0.10, 1.48), 58),
        ("golem_back.png", (-2.1, 3.2, 1.95), (0.0, 0.0, 1.15), 48),
    ]
    for fname, loc, target, lens in shots:
        cam_data.lens = lens
        cam_obj.location = loc
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(RENDER_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[Golem] Rendered {fname}")


def main():
    clear_scene()
    tex = generate_textures()
    mats = build_materials(tex)
    build_golem(mats)
    export_glb()
    render_turntable()


if __name__ == "__main__":
    main()
