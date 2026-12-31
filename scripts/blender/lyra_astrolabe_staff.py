"""
Solsticio — Báculo Astrolabio Rúnico de Lyra (Blender CLI + Packed PBR)
=======================================================================
100% free Blender 5.x CLI generator + studio Before/After QA renderer.
Faithful to public/portraits/lyra.webp & public/portraits/lyra_selected.webp.

Aligned 1:1 with Lyra's weaponPivot in src/game/render/heroes3d.ts:
  - Staff_Body: octagonal engraved bronze shaft along +Z (-1.12 to +1.30 -> +Y in Three.js),
    helical leather grip at z=-0.16..+0.14, gothic finial spike, sculpted chalice neck,
    outer astrolabe ring (z=0.86, r=0.215) with 4 cardinal spikes & tall crown spire.
  - Staff_Spinner: centered at (0, 0, 0.86) so `rig.spinner` keeps rotating live in animator3d.ts!

Usage:
  blender --background --python scripts/blender/lyra_astrolabe_staff.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "lyra_astrolabe_staff.glb")
OUT_TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_TEX_DIR, exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Packed PBR Textures (Engraved Antique Bronze + Dark Iron + Smoked Leather)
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


def generate_staff_textures():
    rng = np.random.default_rng(77)
    N = 256
    u = np.linspace(0.0, 1.0, N, endpoint=False)
    v = np.linspace(0.0, 1.0, N, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    # 1. Engraved Antique Bronze with subtle celestial tick bands & patina
    patina = 0.5 + 0.22 * np.sin(uu * 20.0 * math.pi) * np.cos(vv * 16.0 * math.pi) + 0.12 * rng.uniform(-1, 1, (N, N))
    runes = np.exp(-((np.sin(uu * 24.0 * math.pi)) ** 2) * 140.0) * (0.5 + 0.5 * np.sin(vv * 12.0 * math.pi))
    b_h = np.clip(patina * 0.65 - runes * 0.35, 0.0, 1.0)
    b_col = np.ones((N, N, 4), dtype=np.float32)
    b_col[..., 0] = np.clip(0.50 + 0.14 * patina - 0.18 * runes, 0.0, 1.0)
    b_col[..., 1] = np.clip(0.36 + 0.11 * patina - 0.14 * runes, 0.0, 1.0)
    b_col[..., 2] = np.clip(0.15 + 0.06 * patina - 0.06 * runes, 0.0, 1.0)
    b_rough = np.ones((N, N, 4), dtype=np.float32)
    br = np.clip(0.28 - 0.08 * patina + 0.22 * runes, 0.16, 0.62)
    b_rough[..., 0] = b_rough[..., 1] = b_rough[..., 2] = br

    # 2. Dark Forged Bronze-Iron (shaft body)
    d_h = np.clip(0.5 + 0.18 * np.sin(uu * 40.0 * math.pi) + 0.12 * rng.uniform(-1, 1, (N, N)), 0.0, 1.0)
    d_col = np.ones((N, N, 4), dtype=np.float32)
    d_col[..., 0] = 0.14 + 0.04 * d_h
    d_col[..., 1] = 0.12 + 0.035 * d_h
    d_col[..., 2] = 0.10 + 0.03 * d_h
    d_rough = np.ones((N, N, 4), dtype=np.float32)
    d_rough[..., 0] = d_rough[..., 1] = d_rough[..., 2] = np.clip(0.38 - 0.08 * d_h, 0.24, 0.55)

    # 3. Smoked Leather Grip
    lg = np.clip(0.5 + 0.18 * np.sin(uu * 80.0 * math.pi) * np.cos(vv * 64.0 * math.pi) + 0.12 * rng.uniform(-1, 1, (N, N)), 0.0, 1.0)
    l_col = np.ones((N, N, 4), dtype=np.float32)
    l_col[..., 0] = 0.055 + 0.025 * lg
    l_col[..., 1] = 0.040 + 0.020 * lg
    l_col[..., 2] = 0.035 + 0.018 * lg

    return {
        "bronze": (
            make_blender_image("Tex_Staff_Bronze_Col", b_col, False),
            make_blender_image("Tex_Staff_Bronze_Rough", b_rough, True),
            make_blender_image("Tex_Staff_Bronze_Norm", height_to_normal_rgba(b_h, 1.8), True),
        ),
        "dark_metal": (
            make_blender_image("Tex_Staff_Dark_Col", d_col, False),
            make_blender_image("Tex_Staff_Dark_Rough", d_rough, True),
            make_blender_image("Tex_Staff_Dark_Norm", height_to_normal_rgba(d_h, 1.5), True),
        ),
        "leather": (
            make_blender_image("Tex_Staff_Leather_Col", l_col, False),
            None,
            make_blender_image("Tex_Staff_Leather_Norm", height_to_normal_rgba(lg, 1.6), True),
        ),
    }


def make_mat(name, col_img=None, rough_img=None, norm_img=None, base_color=(0.5, 0.5, 0.5), metallic=0.72, roughness=0.30, norm_strength=0.35, emit_color=None, emit_strength=0.0):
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
    tex = generate_staff_textures()
    return {
        "bronze": make_mat("Staff_AntiqueBronze", *tex["bronze"], metallic=0.75, norm_strength=0.38),
        "dark_metal": make_mat("Staff_DarkIron", *tex["dark_metal"], metallic=0.72, norm_strength=0.30),
        "leather": make_mat("Staff_LeatherGrip", *tex["leather"], metallic=0.05, roughness=0.72, norm_strength=0.25),
        "orb_glow": make_mat(
            "Staff_CelestialOrb",
            base_color=(0.88, 0.94, 0.86),
            metallic=0.05,
            roughness=0.14,
            emit_color=(0.95, 0.90, 0.72),
            emit_strength=3.4,
        ),
        "jade_inlay": make_mat(
            "Staff_JadeInlay",
            base_color=(0.36, 0.78, 0.68),
            metallic=0.12,
            roughness=0.20,
            emit_color=(0.38, 0.84, 0.74),
            emit_strength=1.4,
        ),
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


def add_beveled_ring(bm, center, radius, width_r, thick_y, segs=36, rot_mat=Matrix.Identity(4)):
    """Builds a crisp chamfered rectangular-bevel astrolabe ring (not a round donut!)."""
    # 8-point chamfered profile in (dr, dy)
    hr, hy = width_r * 0.5, thick_y * 0.5
    cham = 0.28
    prof = [
        (-hr, -hy * (1 - cham)),
        (-hr * (1 - cham), -hy),
        (hr * (1 - cham), -hy),
        (hr, -hy * (1 - cham)),
        (hr, hy * (1 - cham)),
        (hr * (1 - cham), hy),
        (-hr * (1 - cham), hy),
        (-hr, hy * (1 - cham)),
    ]
    uv_layer = bm.loops.layers.uv.verify()
    vrings = []
    for i in range(segs):
        ang = (i / segs) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        ring = []
        for dr, dy in prof:
            r = radius + dr
            # Ring lies in XZ plane by default (facing camera -Y/+Y)
            p_local = Vector((ca * r, dy, sa * r))
            ring.append(bm.verts.new(center + (rot_mat @ p_local)))
        vrings.append(ring)

    np_s = len(prof)
    for i in range(segs):
        inext = (i + 1) % segs
        u0, u1 = (i / segs) * 4.0, ((i + 1) / segs) * 4.0
        for j in range(np_s):
            jn = (j + 1) % np_s
            f = bm.faces.new((vrings[i][j], vrings[i][jn], vrings[inext][jn], vrings[inext][j]))
            for lp, uv in zip(f.loops, [(u0, j / np_s), (u0, (j + 1) / np_s), (u1, (j + 1) / np_s), (u1, j / np_s)]):
                lp[uv_layer].uv = uv


def add_diamond_spike(bm, base_pos, direction, length, base_r):
    """Builds a sharp 4-sided hollow-ground gothic compass spike."""
    d = direction.normalized()
    up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
    s1 = d.cross(up).normalized()
    s2 = d.cross(s1).normalized()
    prof = [(0.0, base_r * 0.85), (0.16, base_r * 1.15), (0.45, base_r * 0.72), (1.0, 0.002)]
    rings = []
    for frac, rad in prof:
        c = base_pos + d * (length * frac)
        ring = []
        for i in range(8):
            ang = (i / 8.0) * math.tau
            indent = 0.70 if (i % 2 == 1) else 1.08
            ring.append(c + (s1 * math.cos(ang) + s2 * math.sin(ang)) * (rad * indent))
        rings.append(ring)
    loft_rings_uv(bm, rings, closed_caps=True)


# ---------------------------------------------------------------------------
# AFTER — High-Craft Lyra Astrolabe Staff (Staff_Body + Staff_Spinner)
# ---------------------------------------------------------------------------
def build_after_staff(mats, col):
    root = make_empty("LyraStaff_Root", (0, 0, 0), None, col)
    body = make_empty("Staff_Body", (0, 0, 0), root, col)
    # Spinner pivot at EXACT z = 0.85 (matching `spinner.position.y = 0.85` in heroes3d.ts!)
    spinner = make_empty("Staff_Spinner", (0, 0, 0.85), root, col)

    bm_dark = bmesh.new()
    bm_bronze = bmesh.new()
    bm_grip = bmesh.new()
    bm_orb = bmesh.new()
    bm_jade = bmesh.new()

    # 1. Slender Octagonal Fluted Dark-Bronze Shaft (z = -0.96 to +0.58)
    shaft_prof = [
        (-0.96, 0.020),
        (-0.62, 0.023),
        (-0.20, 0.022),
        (0.18, 0.023),
        (0.42, 0.025),
        (0.56, 0.032),
    ]
    s_rings = []
    for z, r in shaft_prof:
        s_rings.append([Vector((math.cos((i / 16) * math.tau) * r * (0.92 if i % 2 == 1 else 1.0), math.sin((i / 16) * math.tau) * r * (0.92 if i % 2 == 1 else 1.0), z)) for i in range(16)])
    loft_rings_uv(bm_dark, s_rings, closed_caps=True, u_rep=1.0, v_rep=5.0)

    # 2. Helical Dark Leather Grip Wrap around hand position (z = -0.18..+0.14)
    turns = 9
    dz = 0.32 / turns
    for t in range(turns):
        zc = -0.18 + (t + 0.5) * dz
        bh = dz * 0.44
        g_rings = []
        for zo, rad in [(-bh, 0.023), (-bh * 0.5, 0.028), (bh * 0.5, 0.0285), (bh, 0.023)]:
            g_rings.append([Vector((math.cos((i / 14) * math.tau) * rad, math.sin((i / 14) * math.tau) * rad, zc + zo + math.sin((i / 14) * math.tau) * 0.005)) for i in range(14)])
        loft_rings_uv(bm_grip, g_rings, closed_caps=False)

    # 3. Sculpted Bronze Node Collars + Bottom Gothic Sauroter Spike (z = -0.96 down to -1.16)
    for zc, r_b, r_p, h in [
        (-0.92, 0.025, 0.034, 0.024),
        (-0.56, 0.025, 0.032, 0.018),
        (-0.20, 0.026, 0.034, 0.018),
        (0.16, 0.026, 0.035, 0.018),
        (0.44, 0.028, 0.040, 0.024),
    ]:
        c_rings = [[Vector((math.cos((i / 16) * math.tau) * rad * (1.06 if i % 2 == 0 and abs(zo) < 0.004 else 1.0), math.sin((i / 16) * math.tau) * rad * (1.06 if i % 2 == 0 and abs(zo) < 0.004 else 1.0), zc + zo)) for i in range(16)] for zo, rad in [(-h, r_b * 0.88), (-h * 0.5, r_b), (0.0, r_p), (h * 0.5, r_b), (h, r_b * 0.88)]]
        loft_rings_uv(bm_bronze, c_rings, closed_caps=True)
    # Bottom gothic finial spike
    add_diamond_spike(bm_bronze, Vector((0, 0, -0.94)), Vector((0, 0, -1)), 0.22, 0.034)

    # 4. Ornate Gothic Astrolabe Chalice Neck & Scroll Cradle (z = 0.48..0.66)
    chal_prof = [
        (0.48, 0.030),
        (0.53, 0.048),
        (0.57, 0.034),
        (0.61, 0.064),
        (0.64, 0.044),
    ]
    ch_rings = [[Vector((math.cos((i / 8) * math.tau) * r * (1.15 if i % 2 == 0 else 0.88), math.sin((i / 8) * math.tau) * r * (1.15 if i % 2 == 0 else 0.88), z)) for i in range(8)] for z, r in chal_prof]
    loft_rings_uv(bm_bronze, ch_rings, closed_caps=True)
    # Twin curved gothic crocket wings cradling the outer astrolabe ring from z=0.58 to z=0.72
    for s in (-1.0, 1.0):
        wing_pts = [
            Vector((s * 0.032, 0, 0.56)),
            Vector((s * 0.095, 0, 0.61)),
            Vector((s * 0.145, 0, 0.67)),
            Vector((s * 0.132, 0, 0.69)),
        ]
        w_rings = []
        for idx, p in enumerate(wing_pts):
            rad = 0.016 * (1.0 - 0.35 * (idx / 3.0))
            w_rings.append([p + Vector((0, math.cos((j / 6) * math.tau) * rad, math.sin((j / 6) * math.tau) * rad)) for j in range(6)])
        loft_rings_uv(bm_bronze, w_rings, closed_caps=True)
    # Small jade rune inlay on front/back of chalice neck
    for y_s in (-1.0, 1.0):
        bmesh.ops.create_icosphere(bm_jade, subdivisions=2, radius=0.018, matrix=Matrix.Translation(Vector((0, y_s * 0.042, 0.59))) @ Matrix.Diagonal((0.8, 0.45, 1.25, 1.0)))

    # 5. Outer Engraved Astrolabe Ring (z = 0.85, r = 0.215) + Cardinal Spikes + Tall Crown Spire!
    astro_c = Vector((0, 0, 0.85))
    add_beveled_ring(bm_bronze, astro_c, radius=0.215, width_r=0.026, thick_y=0.024, segs=40)
    # Secondary thin concentric filigree ring framing the outer ring
    add_beveled_ring(bm_dark, astro_c, radius=0.194, width_r=0.010, thick_y=0.014, segs=36)

    # 4 Cardinal Compass Spikes + 4 Diagonal Ornate Finial Studs (iconic silhouette from lyra.webp!)
    # Top tall gothic spear finial (z = 1.06..1.32)
    add_diamond_spike(bm_bronze, astro_c + Vector((0, 0, 0.21)), Vector((0, 0, 1)), 0.26, 0.036)
    # Left & Right cardinal astrolabe compass spikes
    for s in (-1.0, 1.0):
        add_diamond_spike(bm_bronze, astro_c + Vector((s * 0.215, 0, 0)), Vector((s, 0, 0)), 0.115, 0.024)
    # 4 Diagonal star-stud spikes at ±45°
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        d = Vector((math.cos(ang), 0, math.sin(ang)))
        add_diamond_spike(bm_bronze, astro_c + d * 0.215, d, 0.058, 0.015)

    # Delicate crosshair meridian rods inside outer ring (connecting cardinal points to inner hub)
    for d in [Vector((1, 0, 0)), Vector((-1, 0, 0)), Vector((0, 0, 1)), Vector((0, 0, -1))]:
        r_pts = [astro_c + d * 0.135, astro_c + d * 0.212]
        perp = Vector((-d.z, 0, d.x))
        rings_r = [[p + perp * (math.cos((j / 6) * math.tau) * 0.008) + Vector((0, math.sin((j / 6) * math.tau) * 0.008, 0)) for j in range(6)] for p in r_pts]
        loft_rings_uv(bm_bronze, rings_r, closed_caps=True)

    finish_mesh("Staff_ShaftDark", bm_dark, mats["dark_metal"], body, col, sharp_deg=34.0)
    finish_mesh("Staff_BronzeAstrolabe", bm_bronze, mats["bronze"], body, col, sharp_deg=30.0)
    finish_mesh("Staff_LeatherGrip", bm_grip, mats["leather"], body, col, sharp_deg=48.0)
    finish_mesh("Staff_JadeInlay", bm_jade, mats["jade_inlay"], body, col, sharp_deg=60.0)

    # 6. STAFF_SPINNER (Local origin (0,0,0) = world (0,0,0.85) — rotates live in Three.js!)
    bm_sp_bronze = bmesh.new()
    # Two nested tilted ecliptic gimbal rings
    rot_a = Euler((math.radians(22), math.radians(18), 0), "XYZ").to_matrix().to_4x4()
    rot_b = Euler((math.radians(-26), math.radians(74), math.radians(14)), "XYZ").to_matrix().to_4x4()
    add_beveled_ring(bm_sp_bronze, Vector((0, 0, 0)), radius=0.148, width_r=0.016, thick_y=0.014, segs=32, rot_mat=rot_a)
    add_beveled_ring(bm_sp_bronze, Vector((0, 0, 0)), radius=0.112, width_r=0.013, thick_y=0.012, segs=28, rot_mat=rot_b)
    # 4 tiny orbital star beads on inner ecliptic ring
    for k in range(4):
        ang = k * math.pi * 0.5
        p_s = rot_a @ Vector((math.cos(ang) * 0.148, 0, math.sin(ang) * 0.148))
        bmesh.ops.create_icosphere(bm_sp_bronze, subdivisions=1, radius=0.014, matrix=Matrix.Translation(p_s))

    # Luminous Celestial Core Orb in the center of the Astrolabe
    bmesh.ops.create_icosphere(bm_orb, subdivisions=3, radius=0.064)

    finish_mesh("Spinner_EclipticRings", bm_sp_bronze, mats["bronze"], spinner, col, sharp_deg=32.0)
    finish_mesh("Spinner_CelestialOrb", bm_orb, mats["orb_glow"], spinner, col, sharp_deg=60.0, use_edge_split=False)

    return root


# ---------------------------------------------------------------------------
# BEFORE — Faithful Reconstruction of heroes3d.ts (lines 784-800)
# ---------------------------------------------------------------------------
def build_before_staff(mats, col):
    # CylinderGeometry(0.022, 0.025, 1.76, 12) at z = -0.08
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.025, radius2=0.022, depth=1.76, location=(0, 0, -0.08))
    bpy.context.active_object.data.materials.append(mats["bronze"])
    # Finial ConeGeometry(0.03, 0.18, 8) at z = 1.12
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.03, radius2=0.0, depth=0.18, location=(0, 0, 1.12))
    bpy.context.active_object.data.materials.append(mats["bronze"])
    # Spinner Torus r1 (0.20, 0.018) + r2 (0.145, 0.015) + Orb (0.082) at z = 0.85
    bpy.ops.mesh.primitive_torus_add(major_segments=24, minor_segments=10, major_radius=0.20, minor_radius=0.018, location=(0, 0, 0.85), rotation=(math.pi * 0.5, 0, 0))
    bpy.context.active_object.data.materials.append(mats["bronze"])
    bpy.ops.mesh.primitive_torus_add(major_segments=20, minor_segments=10, major_radius=0.145, minor_radius=0.015, location=(0, 0, 0.85), rotation=(math.pi * 0.5, 0, math.pi * 0.5))
    bpy.context.active_object.data.materials.append(mats["bronze"])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=14, radius=0.082, location=(0, 0, 0.85))
    bpy.context.active_object.data.materials.append(mats["jade_inlay"])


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

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOLSTICIO BLENDER CLI] Exported Lyra Staff GLB: {filepath} | Tris: {tris} | Size: {kb:.1f} KB")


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
    scene.view_settings.exposure = 0.10

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.007, 0.011, 0.014, 1.0)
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

    add_light("Key_Warm", (1.9, -2.1, 2.0), (0.0, 0.0, 0.4), energy=260.0, color=(1.0, 0.85, 0.62), size=1.6)
    add_light("Rim_Jade", (-1.9, 2.2, 1.9), (0.0, 0.0, 0.5), energy=240.0, color=(0.52, 0.92, 0.84), size=1.8)
    add_light("Fill_Soft", (0.2, -3.0, -0.3), (0.0, 0.0, 0.2), energy=65.0, color=(0.86, 0.90, 0.96), size=2.8)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj, cam_data


def shoot(scene, cam_obj, cam_data, filename, loc, target, ortho=False, ortho_scale=2.95, lens=54.0):
    cam_obj.location = Vector(loc)
    cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam_data.type = "ORTHO" if ortho else "PERSP"
    if ortho:
        cam_data.ortho_scale = ortho_scale
    else:
        cam_data.lens = lens
    out_path = os.path.join(OUT_RENDER_DIR, filename)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[SOLSTICIO BLENDER CLI] Rendered: {out_path}")


def main():
    # PASS 1: AFTER (Build + Export GLB + Render 2 views)
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    root = build_after_staff(mats, col)
    export_glb(root, OUT_GLB)
    scene, cam_obj, cam_data = setup_studio(col)
    shoot(scene, cam_obj, cam_data, "lyra_staff_after_side.png", loc=(0.0, -3.5, 0.12), target=(0.0, 0.0, 0.12), ortho=True, ortho_scale=2.90)
    shoot(scene, cam_obj, cam_data, "lyra_staff_after_closeup.png", loc=(0.55, -1.05, 0.96), target=(0.0, 0.0, 0.85), ortho=False, lens=56.0)

    # PASS 2: BEFORE (Faithful heroes3d.ts primitives + Same 2 views)
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    build_before_staff(mats, col)
    scene, cam_obj, cam_data = setup_studio(col)
    shoot(scene, cam_obj, cam_data, "lyra_staff_before_side.png", loc=(0.0, -3.5, 0.12), target=(0.0, 0.0, 0.12), ortho=True, ortho_scale=2.90)
    shoot(scene, cam_obj, cam_data, "lyra_staff_before_closeup.png", loc=(0.55, -1.05, 0.96), target=(0.0, 0.0, 0.85), ortho=False, lens=56.0)


if __name__ == "__main__":
    main()
