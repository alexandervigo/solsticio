"""
Solsticio — Jayce, Soberano del Relámpago (Blender CLI Preview Rework)
PREVIEW ONLY: Does NOT overwrite public/models/jayce.glb.
Exports preview GLB to scripts/blender/renders/jayce_rework_preview.glb and renders:
  - jayce_34_front.png  (full body 3/4 hero showcase with Thunder Spear)
  - jayce_bust.png      (close-up of face, silver hair, sapphire eyes, brooch & layered pauldron)
  - jayce_back.png      (back view: tattered navy cape, pauldron, hair & greaves)

Faithful to public/portraits/jayce.webp and public/models/jayce_apose_ref.jpg:
  - Facing -Y in Blender (+Z in Three.js)
  - +X = Character's LEFT (viewer's right): massive 3-tier Athenian pauldron + spoked-wheel brooch
  - -X = Character's RIGHT (viewer's left): light shoulder cap + Thunder Spear in right hand
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

ROOT_DIR = r"d:\REVOLUCION"
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "textures")
RENDER_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "renders")
OUT_PREVIEW_GLB = os.path.join(RENDER_DIR, "jayce_rework_preview.glb")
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
        acc += amp * _tile_noise(size, base_freq * (2 ** i), seed + i * 29)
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
    u = xx / S  # 0..1 left-to-right
    v = yy / S  # 0..1 bottom-to-top in Blender images

    # 1. Jayce Face Texture (512x512 planar front UV: u=0.5 center, v=0.56 eyes, v=0.38 lips)
    skin_n = _fbm(S, 16, 3, 901)
    face = np.ones((S, S, 4), dtype=np.float32)
    # Natural warm-pale Mediterranean/Athenian skin tone with subtle variation
    face[:, :, 0] = 0.78 + 0.05 * skin_n
    face[:, :, 1] = 0.62 + 0.045 * skin_n
    face[:, :, 2] = 0.53 + 0.04 * skin_n

    # Sculpted shading: hollow cheeks, temples, jaw contour, under-brow shadow
    dx_c = (u - 0.5) * 2.0
    jaw_sh = np.clip((np.abs(dx_c) - 0.35) * 1.4, 0.0, 1.0) * 0.22
    cheek_l = np.exp(-(((u - 0.30) / 0.10) ** 2 + ((v - 0.40) / 0.13) ** 2)) * 0.14
    cheek_r = np.exp(-(((u - 0.70) / 0.10) ** 2 + ((v - 0.40) / 0.13) ** 2)) * 0.14
    under_brow = np.exp(-(((u - 0.50) / 0.30) ** 2 + ((v - 0.56) / 0.055) ** 2)) * 0.16
    nose_side_l = np.exp(-(((u - 0.455) / 0.022) ** 2 + ((v - 0.49) / 0.085) ** 2)) * 0.15
    nose_side_r = np.exp(-(((u - 0.545) / 0.022) ** 2 + ((v - 0.49) / 0.085) ** 2)) * 0.15
    nose_hi = np.exp(-(((u - 0.50) / 0.018) ** 2 + ((v - 0.50) / 0.085) ** 2)) * 0.10
    chin_sh = np.exp(-(((u - 0.50) / 0.16) ** 2 + ((v - 0.26) / 0.06) ** 2)) * 0.12

    shade = jaw_sh + cheek_l + cheek_r + under_brow + nose_side_l + nose_side_r + chin_sh - nose_hi
    face[:, :, 0] *= np.clip(1.0 - shade, 0.55, 1.10)
    face[:, :, 1] *= np.clip(1.0 - shade * 1.08, 0.50, 1.08)
    face[:, :, 2] *= np.clip(1.0 - shade * 1.05, 0.50, 1.08)

    # Stern furrowed dark-silver eyebrows (sloping slightly inward toward center)
    for side in (-1, 1):
        cx = 0.5 + side * 0.135
        brow_y = 0.628 + (u - cx) * side * 0.10
        brow_m = np.exp(-(((u - cx) / 0.075) ** 2 + ((v - brow_y) / 0.016) ** 2))
        brow_m = np.clip((brow_m - 0.25) * 1.8, 0.0, 1.0)
        face[:, :, 0] = face[:, :, 0] * (1 - brow_m) + 0.28 * brow_m
        face[:, :, 1] = face[:, :, 1] * (1 - brow_m) + 0.27 * brow_m
        face[:, :, 2] = face[:, :, 2] * (1 - brow_m) + 0.29 * brow_m

    # Dark upper eyelashes + piercing electric-sapphire eyes (exact to jayce_apose_ref.jpg)
    face_emit = np.zeros((S, S, 4), dtype=np.float32)
    face_emit[:, :, 3] = 1.0
    for side in (-1, 1):
        ex = 0.5 + side * 0.125
        ey = 0.555
        # Eye socket liner
        liner = np.exp(-(((u - ex) / 0.056) ** 2 + ((v - ey) / 0.024) ** 2))
        liner = np.clip((liner - 0.30) * 2.2, 0.0, 1.0)
        face[:, :, 0] = face[:, :, 0] * (1 - liner) + 0.08 * liner
        face[:, :, 1] = face[:, :, 1] * (1 - liner) + 0.07 * liner
        face[:, :, 2] = face[:, :, 2] * (1 - liner) + 0.09 * liner
        # Sclera + glowing electric-sapphire iris
        iris = np.exp(-(((u - ex) / 0.036) ** 2 + ((v - ey) / 0.017) ** 2))
        iris = np.clip((iris - 0.35) * 2.4, 0.0, 1.0)
        core = np.exp(-(((u - ex) / 0.018) ** 2 + ((v - ey) / 0.011) ** 2))
        face[:, :, 0] = face[:, :, 0] * (1 - iris) + (0.20 + 0.55 * core) * iris
        face[:, :, 1] = face[:, :, 1] * (1 - iris) + (0.68 + 0.28 * core) * iris
        face[:, :, 2] = face[:, :, 2] * (1 - iris) + (0.98) * iris
        face_emit[:, :, 0] += (0.12 + 0.45 * core) * iris
        face_emit[:, :, 1] += (0.58 + 0.35 * core) * iris
        face_emit[:, :, 2] += 1.0 * iris

    # Subtle masculine lips (neutral warm rose-brown, firm expression)
    lip_m = np.exp(-(((u - 0.50) / 0.068) ** 2 + ((v - 0.365) / 0.016) ** 2))
    lip_m = np.clip((lip_m - 0.30) * 1.6, 0.0, 1.0) * 0.55
    lip_line = np.exp(-(((u - 0.50) / 0.062) ** 2 + ((v - 0.366) / 0.004) ** 2)) * 0.45
    face[:, :, 0] = face[:, :, 0] * (1 - lip_m) + 0.56 * lip_m
    face[:, :, 1] = face[:, :, 1] * (1 - lip_m) + 0.36 * lip_m
    face[:, :, 2] = face[:, :, 2] * (1 - lip_m) + 0.33 * lip_m
    face[:, :, :3] *= (1.0 - lip_line[:, :, None] * 0.45)

    t_face_col = _save_and_pack("Tex_Jayce_Face_Col", face, False)
    t_face_emit = _save_and_pack("Tex_Jayce_Face_Emit", face_emit, False)

    # 2. Body Skin (warm muscular tone with subtle subsurface & pore variation)
    body_skin = np.ones((S, S, 4), dtype=np.float32)
    body_skin[:, :, 0] = 0.74 + 0.07 * skin_n
    body_skin[:, :, 1] = 0.57 + 0.06 * skin_n
    body_skin[:, :, 2] = 0.48 + 0.05 * skin_n
    t_skin_col = _save_and_pack("Tex_Jayce_Skin_Col", body_skin, False)

    # 3. Athenian Dark-Navy Cloth (chlamys, cape, outer skirt) + woven normal
    n_macro = _fbm(S, 6, 4, 902)
    n_fine = _fbm(S, 32, 2, 903)
    weave = 0.5 + 0.25 * np.sin(xx * 1.0) + 0.25 * np.sin(yy * 1.0)
    cloth_h = np.clip(0.55 * n_macro + 0.25 * n_fine + 0.20 * weave, 0.0, 1.0)

    navy = np.ones((S, S, 4), dtype=np.float32)
    navy[:, :, 0] = 0.085 + 0.065 * n_macro + 0.02 * weave
    navy[:, :, 1] = 0.105 + 0.075 * n_macro + 0.02 * weave
    navy[:, :, 2] = 0.155 + 0.095 * n_macro + 0.025 * weave
    t_navy_col = _save_and_pack("Tex_Jayce_Navy_Col", navy, False)

    # 4. Weathered Cream-Parchment Linen Chiton
    linen = np.ones((S, S, 4), dtype=np.float32)
    linen[:, :, 0] = 0.58 + 0.16 * n_macro + 0.03 * weave
    linen[:, :, 1] = 0.54 + 0.15 * n_macro + 0.03 * weave
    linen[:, :, 2] = 0.47 + 0.13 * n_macro + 0.025 * weave
    t_linen_col = _save_and_pack("Tex_Jayce_Linen_Col", linen, False)

    # Shared cloth normal & roughness
    rough_v = np.clip(0.76 + 0.16 * (1.0 - n_fine), 0.68, 0.94)
    r_rgba = np.ones((S, S, 4), dtype=np.float32)
    r_rgba[:, :, 0] = rough_v
    r_rgba[:, :, 1] = rough_v
    r_rgba[:, :, 2] = rough_v
    t_cloth_rough = _save_and_pack("Tex_Jayce_Cloth_Rough", r_rgba, True)

    dx = np.roll(cloth_h, -1, axis=1) - np.roll(cloth_h, 1, axis=1)
    dy = np.roll(cloth_h, -1, axis=0) - np.roll(cloth_h, 1, axis=0)
    st = 1.5
    nx, ny, nz = -dx * st, -dy * st, np.ones_like(cloth_h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    n_rgba = np.ones((S, S, 4), dtype=np.float32)
    n_rgba[:, :, 0] = nx * inv * 0.5 + 0.5
    n_rgba[:, :, 1] = ny * inv * 0.5 + 0.5
    n_rgba[:, :, 2] = nz * inv * 0.5 + 0.5
    t_cloth_norm = _save_and_pack("Tex_Jayce_Cloth_Norm", n_rgba, True)

    # 5. Dark-Iron Brushed Armor & Antique Bronze
    metal_n = _fbm(S, 10, 4, 904)
    iron = np.ones((S, S, 4), dtype=np.float32)
    iron[:, :, 0] = 0.16 + 0.10 * metal_n
    iron[:, :, 1] = 0.17 + 0.10 * metal_n
    iron[:, :, 2] = 0.20 + 0.11 * metal_n
    t_iron_col = _save_and_pack("Tex_Jayce_Iron_Col", iron, False)

    bronze = np.ones((S, S, 4), dtype=np.float32)
    bronze[:, :, 0] = 0.68 + 0.20 * metal_n
    bronze[:, :, 1] = 0.51 + 0.16 * metal_n
    bronze[:, :, 2] = 0.26 + 0.10 * metal_n
    t_bronze_col = _save_and_pack("Tex_Jayce_Bronze_Col", bronze, False)

    return {
        "face_col": t_face_col,
        "face_emit": t_face_emit,
        "skin_col": t_skin_col,
        "navy_col": t_navy_col,
        "linen_col": t_linen_col,
        "cloth_rough": t_cloth_rough,
        "cloth_norm": t_cloth_norm,
        "iron_col": t_iron_col,
        "bronze_col": t_bronze_col,
    }


def _make_tex_mat(name, col_img, rough_img=None, norm_img=None, metallic=0.04, roughness=0.75, uv_scale=2.0, norm_st=0.40):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    t_c = nt.nodes.new("ShaderNodeTexImage")
    t_c.image = col_img
    nt.links.new(mp.outputs["Vector"], t_c.inputs["Vector"])
    nt.links.new(t_c.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None:
        t_r = nt.nodes.new("ShaderNodeTexImage")
        t_r.image = rough_img
        nt.links.new(mp.outputs["Vector"], t_r.inputs["Vector"])
        nt.links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])

    if norm_img is not None:
        t_n = nt.nodes.new("ShaderNodeTexImage")
        t_n.image = norm_img
        nt.links.new(mp.outputs["Vector"], t_n.inputs["Vector"])
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = norm_st
        nt.links.new(t_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_materials(tex):
    mats = {}

    # Face with glowing sapphire eyes emission map
    m_face = bpy.data.materials.new("Jayce_Face")
    m_face.use_nodes = True
    nt = m_face.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.54
    bsdf.inputs["Metallic"].default_value = 0.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc_img = nt.nodes.new("ShaderNodeTexImage")
    tc_img.image = tex["face_col"]
    nt.links.new(tc.outputs["UV"], tc_img.inputs["Vector"])
    nt.links.new(tc_img.outputs["Color"], bsdf.inputs["Base Color"])
    te_img = nt.nodes.new("ShaderNodeTexImage")
    te_img.image = tex["face_emit"]
    nt.links.new(tc.outputs["UV"], te_img.inputs["Vector"])
    nt.links.new(te_img.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 2.4
    mats["face"] = m_face

    mats["skin"] = _make_tex_mat("Jayce_Skin", tex["skin_col"], None, None, 0.0, 0.56, 1.5)
    mats["navy"] = _make_tex_mat("Jayce_NavyCloth", tex["navy_col"], tex["cloth_rough"], tex["cloth_norm"], 0.05, 0.82, 2.4, 0.38)
    mats["linen"] = _make_tex_mat("Jayce_LinenChiton", tex["linen_col"], tex["cloth_rough"], tex["cloth_norm"], 0.03, 0.84, 2.4, 0.35)
    mats["iron"] = _make_tex_mat("Jayce_DarkIron", tex["iron_col"], None, tex["cloth_norm"], 0.72, 0.30, 1.8, 0.14)
    mats["bronze"] = _make_tex_mat("Jayce_AgedBronze", tex["bronze_col"], None, None, 0.76, 0.28, 1.8)

    # Silver-white windswept hair
    m_hair = bpy.data.materials.new("Jayce_SilverHair")
    m_hair.use_nodes = True
    bh = m_hair.node_tree.nodes["Principled BSDF"]
    bh.inputs["Base Color"].default_value = (0.76, 0.78, 0.82, 1.0)
    bh.inputs["Roughness"].default_value = 0.44
    bh.inputs["Metallic"].default_value = 0.12
    mats["hair"] = m_hair

    # Dark leather straps & gloves
    m_leather = bpy.data.materials.new("Jayce_Leather")
    m_leather.use_nodes = True
    bl = m_leather.node_tree.nodes["Principled BSDF"]
    bl.inputs["Base Color"].default_value = (0.14, 0.11, 0.10, 1.0)
    bl.inputs["Roughness"].default_value = 0.58
    bl.inputs["Metallic"].default_value = 0.08
    mats["leather"] = m_leather

    # Honed spearhead steel
    m_steel = bpy.data.materials.new("Jayce_SpearSteel")
    m_steel.use_nodes = True
    bs = m_steel.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (0.58, 0.63, 0.72, 1.0)
    bs.inputs["Metallic"].default_value = 0.78
    bs.inputs["Roughness"].default_value = 0.22
    mats["steel"] = m_steel

    # Electric sapphire lightning core
    m_volt = bpy.data.materials.new("Jayce_VoltSapphire")
    m_volt.use_nodes = True
    bv = m_volt.node_tree.nodes["Principled BSDF"]
    bv.inputs["Base Color"].default_value = (0.30, 0.78, 1.0, 1.0)
    bv.inputs["Emission Color"].default_value = (0.20, 0.72, 1.0, 1.0)
    bv.inputs["Emission Strength"].default_value = 2.8
    mats["volt"] = m_volt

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


def apply_face_planar_uv(bm: bmesh.types.BMesh, cx=0.0, cz=1.675, w=0.22, h=0.25):
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            # Front is -Y; +X is character's left (viewer's right -> u > 0.5)
            u = 0.5 + (co.x - cx) / w
            v = 0.5 + (co.z - cz) / h
            loop[uv_layer].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, v)))


def make_mesh_obj(name: str, bm: bmesh.types.BMesh, mat, parent=None, smooth=True, uv_scale=1.2, custom_uv=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not custom_uv:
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
    if parent:
        obj.parent = parent
    return obj


def add_loft(bm, rings, segs=18, cap_bot=True, cap_top=True, pleat_n=0, pleat_amp=0.0, tatter=0.0):
    vr = []
    n = len(rings)
    for idx, (z, rx, ry, y_off, x_off) in enumerate(rings):
        hem = 1.0 - idx / max(1, n - 1)
        row = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            pl = 1.0 + pleat_amp * hem * math.sin(a * pleat_n) if pleat_n > 0 else 1.0
            dz = -tatter * abs(math.sin(a * 5.0 + 0.4)) if (idx == 0 and tatter > 0) else 0.0
            row.append(bm.verts.new((x_off + math.cos(a) * rx * pl, y_off + math.sin(a) * ry * pl, z + dz)))
        vr.append(row)
    for i in range(n - 1):
        r0, r1 = vr[i], vr[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
    if cap_bot:
        bm.faces.new(list(reversed(vr[0])))
    if cap_top:
        bm.faces.new(vr[-1])


def catmull_rom_chain(pts, steps_per_seg=6):
    pts = [Vector(p) for p in pts]
    ext = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(steps_per_seg):
            t = k / steps_per_seg
            t2, t3 = t * t, t * t * t
            pos = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pos)
    out.append(pts[-1])
    return out


def add_tapered_tube(bm, ctrl_pts, r_start, r_end, segs=8, steps=6, flat_y=1.0):
    pts = catmull_rom_chain(ctrl_pts, steps)
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        f = i / max(1, n - 1)
        r = r_start * (1.0 - f) + r_end * f
        if i == 0:
            tang = (pts[1] - p).normalized()
        elif i == n - 1:
            tang = (p - pts[i - 1]).normalized()
        else:
            tang = (pts[i + 1] - pts[i - 1]).normalized()
        up = Vector((0, 0, 1)) if abs(tang.z) < 0.92 else Vector((1, 0, 0))
        side = tang.cross(up).normalized()
        norm = side.cross(tang).normalized()
        row = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            v = p + side * (math.cos(a) * r) + norm * (math.sin(a) * r * flat_y)
            row.append(bm.verts.new(v))
        rings.append(row)
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def add_torus(bm, major_r, minor_r, maj_segs=18, min_segs=6, center=(0, 0, 0), rot=None, scale=(1, 1, 1)):
    rings = []
    for i in range(maj_segs):
        th = (2.0 * math.pi * i) / maj_segs
        ct, st = math.cos(th), math.sin(th)
        ring = []
        for j in range(min_segs):
            ph = (2.0 * math.pi * j) / min_segs
            r = major_r + minor_r * math.cos(ph)
            ring.append(bm.verts.new((r * ct * scale[0], r * st * scale[1], minor_r * math.sin(ph) * scale[2])))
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


def add_box(bm, size, center=(0, 0, 0), rot=None, bevel_w=0.0):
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


# ---------------------------------------------------------------------------
# Build Jayce Full Hero Preview + Monumental Thunder Spear
# ---------------------------------------------------------------------------
def build_jayce(mats):
    root = bpy.data.objects.new("Jayce_PreviewRoot", None)
    bpy.context.scene.collection.objects.link(root)

    bm_face = bmesh.new()
    bm_skin = bmesh.new()
    bm_hair = bmesh.new()
    bm_navy = bmesh.new()
    bm_linen = bmesh.new()
    bm_iron = bmesh.new()
    bm_bronze = bmesh.new()
    bm_leather = bmesh.new()
    bm_steel = bmesh.new()
    bm_volt = bmesh.new()

    # =========================================================================
    # 1. HEAD, NECK & WINDSWEPT SILVER HAIR (z = 1.50 -> 1.88)
    # =========================================================================
    # Muscular neck + clavicle base
    add_loft(
        bm_skin,
        [
            (1.42, 0.145, 0.105, -0.01, 0.0),
            (1.49, 0.072, 0.072, -0.005, 0.0),
            (1.57, 0.062, 0.066, -0.005, 0.0),
        ],
        segs=16,
    )
    # Sculpted Athenian male head (chiseled jaw, prominent cheekbones, forehead)
    add_loft(
        bm_face,
        [
            (1.555, 0.042, 0.048, -0.032, 0.0),
            (1.585, 0.070, 0.078, -0.025, 0.0),
            (1.635, 0.088, 0.098, -0.015, 0.0),
            (1.685, 0.094, 0.108, -0.008, 0.0),
            (1.745, 0.092, 0.108, -0.002, 0.0),
            (1.790, 0.072, 0.088, 0.006, 0.0),
            (1.815, 0.035, 0.045, 0.012, 0.0),
        ],
        segs=20,
    )
    # Subtle sculpted nose bridge on face
    add_box(bm_face, (0.018, 0.034, 0.048), (0.0, -0.108, 1.665), (0.20, 0, 0), 0.006)
    apply_face_planar_uv(bm_face, cx=0.0, cz=1.672, w=0.20, h=0.23)

    # Tousled layered silver-white hair (base volume + 18 sculpted sweeping locks matching jayce_apose_ref.jpg)
    # Inner hair cap covering crown & back of skull
    add_loft(
        bm_hair,
        [
            (1.62, 0.088, 0.095, 0.028, 0.0),
            (1.70, 0.104, 0.112, 0.015, 0.0),
            (1.77, 0.102, 0.112, 0.005, 0.0),
            (1.825, 0.076, 0.088, 0.005, 0.0),
            (1.845, 0.028, 0.034, 0.008, 0.0),
        ],
        segs=16,
    )
    # Sweeping tousled curtain locks framing forehead & temples (never blocking eyes!)
    hair_locks = [
        # Left & right front curtain bangs parted off center
        [(0.01, -0.07, 1.81), (0.065, -0.115, 1.78), (0.115, -0.10, 1.71), (0.13, -0.06, 1.64)],
        [(-0.01, -0.07, 1.81), (-0.065, -0.115, 1.78), (-0.115, -0.10, 1.71), (-0.13, -0.06, 1.64)],
        [(0.03, -0.04, 1.83), (0.095, -0.09, 1.80), (0.145, -0.05, 1.73), (0.155, -0.01, 1.66)],
        [(-0.03, -0.04, 1.83), (-0.095, -0.09, 1.80), (-0.145, -0.05, 1.73), (-0.155, -0.01, 1.66)],
        # Spiky crown tufts swept dynamically
        [(0.0, 0.0, 1.83), (0.05, -0.04, 1.87), (0.12, -0.02, 1.85), (0.17, 0.02, 1.78)],
        [(0.0, 0.0, 1.83), (-0.06, -0.03, 1.87), (-0.13, 0.0, 1.84), (-0.17, 0.04, 1.76)],
        [(0.0, 0.03, 1.83), (0.02, 0.09, 1.85), (0.04, 0.14, 1.76), (0.03, 0.15, 1.64)],
        [(0.0, 0.03, 1.83), (-0.04, 0.09, 1.84), (-0.08, 0.13, 1.74), (-0.09, 0.14, 1.62)],
        # Side & nape layered locks
        [(0.07, 0.04, 1.79), (0.12, 0.05, 1.71), (0.12, 0.06, 1.61), (0.09, 0.07, 1.56)],
        [(-0.07, 0.04, 1.79), (-0.12, 0.05, 1.71), (-0.12, 0.06, 1.61), (-0.09, 0.07, 1.56)],
        [(0.05, 0.08, 1.76), (0.07, 0.13, 1.67), (0.06, 0.12, 1.57)],
        [(-0.05, 0.08, 1.76), (-0.07, 0.13, 1.67), (-0.06, 0.12, 1.57)],
    ]
    for lk in hair_locks:
        add_tapered_tube(bm_hair, lk, 0.030, 0.005, segs=6, steps=5, flat_y=0.58)

    # =========================================================================
    # 2. TORSO: CREAM LINEN CHITON + DIAGONAL NAVY CHLAMYS + WHEEL BROOCH
    # =========================================================================
    # Cream linen chiton torso underneath
    add_loft(
        bm_linen,
        [
            (0.96, 0.165, 0.128, 0.0, 0.0),
            (1.12, 0.185, 0.142, -0.005, 0.0),
            (1.30, 0.228, 0.158, -0.012, 0.0),
            (1.43, 0.215, 0.142, -0.008, 0.0),
            (1.49, 0.115, 0.095, 0.0, 0.0),
        ],
        segs=20,
        pleat_n=6,
        pleat_amp=0.025,
    )

    # Asymmetric Diagonal Dark-Navy Chlamys Draped Scarf (sweeps from LEFT shoulder +X across chest to RIGHT waist -X!)
    scarf_folds = [
        [(0.18, -0.10, 1.44), (0.05, -0.165, 1.38), (-0.10, -0.17, 1.29), (-0.19, -0.12, 1.18), (-0.19, 0.06, 1.14)],
        [(0.19, -0.12, 1.41), (0.03, -0.182, 1.31), (-0.12, -0.175, 1.21), (-0.20, -0.10, 1.09), (-0.18, 0.08, 1.06)],
        [(0.16, -0.13, 1.47), (0.00, -0.165, 1.46), (-0.14, -0.145, 1.43), (-0.19, -0.04, 1.40)],
        [(0.14, 0.08, 1.46), (0.00, 0.135, 1.44), (-0.14, 0.11, 1.41), (-0.19, 0.02, 1.38)],
    ]
    for sf in scarf_folds:
        add_tapered_tube(bm_navy, sf, 0.046, 0.038, segs=10, steps=6, flat_y=0.52)

    # Bronze Spoked-Wheel Brooch pinning the chlamys on LEFT shoulder (+X = +0.13, y=-0.16, z=1.41)
    add_torus(bm_bronze, 0.048, 0.010, 18, 6, (0.125, -0.165, 1.41), (math.pi * 0.45, 0.15, -0.25))
    add_torus(bm_bronze, 0.018, 0.008, 12, 5, (0.125, -0.172, 1.41), (math.pi * 0.45, 0.15, -0.25))
    for k in range(4):
        ang = k * math.pi * 0.25
        add_box(bm_bronze, (0.086, 0.008, 0.008), (0.125, -0.168, 1.41), (0.15, ang, -0.25), 0.002)

    # =========================================================================
    # 3. ASYMMETRIC PAULDRONS (Massive 3-tier Athenian Left Pauldron + Light Right Cap)
    # =========================================================================
    # LEFT SHOULDER (+X): 3 tiered curved dark-iron plates with raised bronze filigree trim!
    for tier, (ox, oz, rad, tilt) in enumerate([
        (0.245, 1.435, 0.125, -0.32),
        (0.285, 1.365, 0.132, -0.42),
        (0.315, 1.295, 0.126, -0.50),
    ]):
        # Curved shell plate
        ret = bmesh.ops.create_uvsphere(bm_iron, u_segments=14, v_segments=10, radius=rad)
        bmesh.ops.transform(
            bm_iron,
            matrix=Matrix.Translation((ox, 0.0, oz))
            @ Euler((0.0, tilt, 0.0)).to_matrix().to_4x4()
            @ Matrix.Diagonal((1.05, 1.12, 0.42, 1.0)),
            verts=ret["verts"],
        )
        # Bronze filigree rim hugging lower edge of each tier
        add_torus(bm_bronze, rad * 0.98, 0.011, 16, 6, (ox + 0.015, 0.0, oz - 0.018), (0.0, tilt, 0.0), (1.02, 1.08, 1.0))

    # RIGHT SHOULDER (-X): Lighter contoured leather/iron shoulder cap
    ret_rs = bmesh.ops.create_uvsphere(bm_iron, u_segments=12, v_segments=8, radius=0.095)
    bmesh.ops.transform(
        bm_iron,
        matrix=Matrix.Translation((-0.235, 0.0, 1.425))
        @ Euler((0.0, 0.36, 0.0)).to_matrix().to_4x4()
        @ Matrix.Diagonal((1.05, 1.08, 0.38, 1.0)),
        verts=ret_rs["verts"],
    )
    add_torus(bm_bronze, 0.094, 0.009, 14, 5, (-0.242, 0.0, 1.41), (0.0, 0.36, 0.0))

    # =========================================================================
    # 4. WIDE BELT, COMPASS-STAR BUCKLE, CHAINS & ASYMMETRIC LAYERED SKIRT
    # =========================================================================
    # Double-strapped leather waist belt + bronze trim
    add_loft(
        bm_leather,
        [
            (0.92, 0.192, 0.150, 0.0, 0.0),
            (0.99, 0.188, 0.146, 0.0, 0.0),
            (1.06, 0.192, 0.150, 0.0, 0.0),
        ],
        segs=20,
    )
    for bz in (0.935, 1.045):
        add_torus(bm_bronze, 0.188, 0.009, 22, 6, (0.0, 0.0, bz), None, (1.03, 0.80, 1.0))

    # Central Compass-Star Bronze Medallion Buckle
    add_torus(bm_bronze, 0.062, 0.012, 18, 6, (0.0, -0.155, 0.99), (math.pi * 0.5, 0, 0))
    add_box(bm_bronze, (0.022, 0.024, 0.125), (0.0, -0.160, 0.99), (0, 0, 0), 0.004)
    add_box(bm_bronze, (0.115, 0.024, 0.022), (0.0, -0.160, 0.99), (0, 0, 0), 0.004)

    # Hanging bronze chain & ring on RIGHT hip (-X)
    add_torus(bm_bronze, 0.036, 0.008, 14, 5, (-0.12, -0.165, 0.86), (math.pi * 0.45, 0.2, 0.2))
    add_tapered_tube(
        bm_bronze,
        [(-0.10, -0.162, 0.92), (-0.04, -0.178, 0.85), (0.04, -0.178, 0.86), (0.11, -0.160, 0.93)],
        0.007,
        0.007,
        segs=6,
        steps=5,
    )

    # Asymmetric Layered Battle Skirt:
    # Inner tattered cream-parchment under-skirt (showing on left thigh +X)
    add_loft(
        bm_linen,
        [
            (0.42, 0.28, 0.22, 0.01, 0.04),
            (0.68, 0.24, 0.19, 0.0, 0.02),
            (0.94, 0.19, 0.15, 0.0, 0.0),
        ],
        segs=20,
        cap_bot=False,
        cap_top=False,
        pleat_n=7,
        pleat_amp=0.07,
        tatter=0.08,
    )
    # Outer dark-navy pleated battle skirt panel (sweeping dramatically over right leg -X and back)
    skirt_rows = [
        (0.94, 0.195, 0.155, -0.62, 1.32),
        (0.72, 0.245, 0.195, -0.66, 1.24),
        (0.50, 0.295, 0.235, -0.72, 1.15),
        (0.32, 0.340, 0.270, -0.78, 1.06),
    ]
    sk_segs = 18
    sk_grid = []
    for r_idx, (sz, rx, ry, a0, a1) in enumerate(skirt_rows):
        row = []
        hem_f = r_idx / (len(skirt_rows) - 1)
        for s in range(sk_segs):
            t = s / (sk_segs - 1)
            a = (a0 + (a1 - a0) * t) * math.pi
            pl = 1.0 + 0.07 * hem_f * math.sin(t * math.pi * 6.0)
            dz = -0.05 * abs(math.sin(t * math.pi * 5.0)) if r_idx == len(skirt_rows) - 1 else 0.0
            row.append(bm_navy.verts.new((math.cos(a) * rx * pl, math.sin(a) * ry * pl, sz + dz)))
        sk_grid.append(row)
    sk_faces = []
    for r in range(len(sk_grid) - 1):
        for s in range(sk_segs - 1):
            sk_faces.append(bm_navy.faces.new((sk_grid[r][s], sk_grid[r][s + 1], sk_grid[r + 1][s + 1], sk_grid[r + 1][s])))
    ext_sk = bmesh.ops.extrude_face_region(bm_navy, geom=sk_faces)
    for e in ext_sk["geom"]:
        if isinstance(e, bmesh.types.BMVert):
            e.co.x *= 1.035
            e.co.y *= 1.035

    # Gold Greek-Meander trim strip along the outer skirt hem
    add_torus(bm_bronze, 0.315, 0.009, 24, 5, (-0.04, 0.02, 0.37), (0.06, -0.08, 0), (1.0, 0.82, 1.0))

    # =========================================================================
    # 5. LONG TATTERED DARK-NAVY BACK CAPE (z = 1.44 down to 0.22)
    # =========================================================================
    cape_rows = [
        (1.42, 0.145, 0.12, 0.44),
        (1.12, 0.195, 0.16, 0.56),
        (0.76, 0.245, 0.20, 0.72),
        (0.42, 0.300, 0.24, 0.86),
        (0.20, 0.340, 0.27, 0.94),
    ]
    c_cols = 13
    c_grid = []
    for r_idx, (cz, cy_b, depth, width) in enumerate(cape_rows):
        row = []
        hem_f = r_idx / (len(cape_rows) - 1)
        for j in range(c_cols):
            u = j / (c_cols - 1)
            ang = (u - 0.5) * math.pi * 0.72
            pleat = 0.028 * hem_f * math.sin(u * math.pi * 6.0)
            cx = math.sin(ang) * (width * 0.5)
            cy = cy_b + (1.0 - math.cos(ang)) * (-depth * 0.45) + pleat
            dz = -0.075 * abs(math.sin(u * math.pi * 5.0 + 0.3)) if r_idx == len(cape_rows) - 1 else 0.0
            row.append(bm_navy.verts.new((cx, cy, cz + dz)))
        c_grid.append(row)
    c_faces = []
    for r in range(len(c_grid) - 1):
        for j in range(c_cols - 1):
            c_faces.append(bm_navy.faces.new((c_grid[r][j], c_grid[r][j + 1], c_grid[r + 1][j + 1], c_grid[r + 1][j])))
    ext_c = bmesh.ops.extrude_face_region(bm_navy, geom=c_faces)
    for e in ext_c["geom"]:
        if isinstance(e, bmesh.types.BMVert):
            e.co.y += 0.014

    # =========================================================================
    # 6. MUSCULAR BARE ARMS + BICEP STRAPS + ORNATE DARK-IRON & BRONZE VAMBRACES
    # =========================================================================
    # Left arm (+X): heroic poised stance slightly angled out
    # Right arm (-X): poised gripping the monumental Thunder Spear!
    for side in (-1, 1):
        is_spear_arm = side == -1
        sh = Vector((side * 0.235, 0.0, 1.38))
        elb = Vector((side * (0.31 if is_spear_arm else 0.32), -0.04 if is_spear_arm else 0.01, 1.08))
        wri = Vector((side * (0.36 if is_spear_arm else 0.39), -0.22 if is_spear_arm else -0.05, 0.96 if is_spear_arm else 0.80))

        # Muscular upper arm (deltoid -> bicep -> elbow)
        add_tapered_tube(bm_skin, [sh, sh.lerp(elb, 0.45), elb], 0.068, 0.052, segs=12, steps=5)
        # Leather bicep strap + bronze stud
        bicep_pt = sh.lerp(elb, 0.48)
        add_torus(bm_leather, 0.062, 0.012, 14, 6, bicep_pt, (0.15, -side * 0.25, 0))
        add_torus(bm_bronze, 0.064, 0.006, 14, 5, bicep_pt, (0.15, -side * 0.25, 0))

        # Ornate Dark-Iron & Bronze Vambrace (elbow -> wrist)
        add_tapered_tube(bm_iron, [elb, elb.lerp(wri, 0.5), wri], 0.056, 0.044, segs=12, steps=5)
        add_torus(bm_bronze, 0.058, 0.008, 14, 5, elb.lerp(wri, 0.08), (0.35 if is_spear_arm else 0.15, -side * 0.2, 0))
        add_torus(bm_bronze, 0.046, 0.008, 14, 5, elb.lerp(wri, 0.92), (0.35 if is_spear_arm else 0.15, -side * 0.2, 0))

        # Fingerless leather glove + hand
        hand_pt = wri + (wri - elb).normalized() * 0.065
        add_tapered_tube(bm_leather, [wri, hand_pt], 0.044, 0.036, segs=10, steps=3, flat_y=0.72)
        finger_pt = hand_pt + (wri - elb).normalized() * 0.045
        add_tapered_tube(bm_skin, [hand_pt, finger_pt], 0.034, 0.022, segs=8, steps=3, flat_y=0.68)

    # =========================================================================
    # 7. ORNATE GOTHIC-ATHENIAN GREAVES, POINTED KNEE-GUARDS & SABATONS
    # =========================================================================
    for side in (-1, 1):
        lx = side * 0.125
        # Dark leather thigh under skirt
        add_loft(
            bm_leather,
            [
                (0.50, 0.072, 0.076, 0.0, lx),
                (0.72, 0.092, 0.096, 0.0, lx),
                (0.92, 0.105, 0.105, 0.0, lx * 0.92),
            ],
            segs=14,
        )
        # Sculpted Dark-Iron Greave (knee z=0.52 down to ankle z=0.10)
        add_loft(
            bm_iron,
            [
                (0.08, 0.056, 0.064, -0.005, lx),
                (0.24, 0.068, 0.078, 0.005, lx),
                (0.42, 0.076, 0.084, 0.0, lx),
                (0.54, 0.072, 0.078, -0.005, lx),
            ],
            segs=16,
        )
        # Pointed Gothic-Athenian Knee-Guard + Bronze V-Chevron Filigree
        add_box(bm_iron, (0.095, 0.065, 0.125), (lx, -0.075, 0.50), (0.12, 0, 0), 0.014)
        add_tapered_tube(
            bm_bronze,
            [(lx - 0.052, -0.082, 0.45), (lx, -0.105, 0.56), (lx + 0.052, -0.082, 0.45)],
            0.009,
            0.009,
            segs=6,
            steps=4,
        )
        add_tapered_tube(
            bm_bronze,
            [(lx - 0.048, -0.075, 0.34), (lx, -0.094, 0.44), (lx + 0.048, -0.075, 0.34)],
            0.008,
            0.008,
            segs=6,
            steps=4,
        )
        # Armored Sabaton boot
        add_box(bm_iron, (0.095, 0.215, 0.088), (lx, -0.052, 0.046), (0, 0, 0), 0.018)
        add_torus(bm_bronze, 0.054, 0.008, 14, 5, (lx, -0.075, 0.072), (0.35, 0, 0))

    # =========================================================================
    # 8. MONUMENTAL THUNDER SPEAR (in Jayce's RIGHT hand, -X = -0.37, y = -0.24)
    # =========================================================================
    sx, sy = -0.375, -0.245
    # Dark iron shaft (z = 0.04 -> 1.92) + leather grip
    add_loft(
        bm_iron,
        [(0.18, 0.016, 0.016, sy, sx), (1.76, 0.018, 0.018, sy, sx)],
        segs=12,
    )
    add_loft(
        bm_leather,
        [(0.72, 0.023, 0.023, sy, sx), (1.16, 0.023, 0.023, sy, sx)],
        segs=12,
    )
    # Bronze butt-spike & shaft collars
    add_loft(bm_bronze, [(0.02, 0.003, 0.003, sy, sx), (0.18, 0.028, 0.028, sy, sx), (0.24, 0.019, 0.019, sy, sx)], segs=8)
    for ry in (0.26, 0.72, 1.16, 1.66, 1.76):
        add_torus(bm_bronze, 0.025, 0.008, 14, 5, (sx, sy, ry))

    # Twin Sweeping Bronze Crescent Wings / Crossguard (iconic jayce.webp spearhead!)
    for s_wing in (-1, 1):
        add_tapered_tube(
            bm_bronze,
            [
                (sx + s_wing * 0.02, sy, 1.80),
                (sx + s_wing * 0.115, sy, 1.88),
                (sx + s_wing * 0.145, sy, 1.78),
                (sx + s_wing * 0.110, sy, 1.66),
                (sx + s_wing * 0.070, sy, 1.62),
            ],
            0.014,
            0.005,
            segs=7,
            steps=6,
        )
        add_tapered_tube(
            bm_bronze,
            [
                (sx + s_wing * 0.02, sy, 1.86),
                (sx + s_wing * 0.075, sy, 1.94),
                (sx + s_wing * 0.055, sy, 2.02),
            ],
            0.011,
            0.004,
            segs=6,
            steps=5,
        )

    # Honed Gothic Leaf Spearhead Blade (beveled diamond cross-section, z = 1.78 -> 2.48)
    blade_profile = [
        (1.78, 0.028, 0.016),
        (1.88, 0.078, 0.020),
        (1.98, 0.062, 0.018),
        (2.08, 0.088, 0.020),
        (2.26, 0.052, 0.014),
        (2.48, 0.003, 0.003),
    ]
    b_rings = []
    for bz, bw, bt in blade_profile:
        v_l = bm_steel.verts.new((sx - bw, sy, bz))
        v_f = bm_steel.verts.new((sx, sy - bt, bz))
        v_r = bm_steel.verts.new((sx + bw, sy, bz))
        v_b = bm_steel.verts.new((sx, sy + bt, bz))
        b_rings.append((v_l, v_f, v_r, v_b))
    for i in range(len(b_rings) - 1):
        a, b = b_rings[i], b_rings[i + 1]
        for k in range(4):
            k1 = (k + 1) % 4
            bm_steel.faces.new((a[k], a[k1], b[k1], b[k]))
    bm_steel.faces.new(list(reversed(b_rings[0])))
    bm_steel.faces.new(b_rings[-1])

    # Glowing Electric-Sapphire Crystal Core in spear socket
    ret_c1 = bmesh.ops.create_icosphere(bm_volt, subdivisions=1, radius=0.028)
    bmesh.ops.transform(
        bm_volt,
        matrix=Matrix.Translation((sx, sy, 1.88)) @ Matrix.Diagonal((0.75, 0.75, 2.1, 1.0)),
        verts=ret_c1["verts"],
    )
    ret_c2 = bmesh.ops.create_icosphere(bm_volt, subdivisions=1, radius=0.018)
    bmesh.ops.transform(
        bm_volt,
        matrix=Matrix.Translation((sx, sy, 1.70)) @ Matrix.Diagonal((0.70, 0.70, 1.8, 1.0)),
        verts=ret_c2["verts"],
    )

    make_mesh_obj("Jayce_FaceMesh", bm_face, mats["face"], root, True, 1.0, custom_uv=True)
    make_mesh_obj("Jayce_SkinMesh", bm_skin, mats["skin"], root, True, 1.4)
    make_mesh_obj("Jayce_HairMesh", bm_hair, mats["hair"], root, True, 1.5)
    make_mesh_obj("Jayce_NavyMesh", bm_navy, mats["navy"], root, True, 1.6)
    make_mesh_obj("Jayce_LinenMesh", bm_linen, mats["linen"], root, True, 1.6)
    make_mesh_obj("Jayce_IronMesh", bm_iron, mats["iron"], root, True, 1.5)
    make_mesh_obj("Jayce_BronzeMesh", bm_bronze, mats["bronze"], root, True, 1.6)
    make_mesh_obj("Jayce_LeatherMesh", bm_leather, mats["leather"], root, True, 1.6)
    make_mesh_obj("Jayce_SpearSteelMesh", bm_steel, mats["steel"], root, False, 1.4)
    make_mesh_obj("Jayce_VoltMesh", bm_volt, mats["volt"], root, False, 1.0)

    total_tris = 0
    for obj in bpy.context.scene.collection.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            total_tris += len(obj.data.loop_triangles)
    print(f"[Jayce Preview] Total triangles: {total_tris}")
    return total_tris


def export_preview_glb():
    bpy.ops.export_scene.gltf(
        filepath=OUT_PREVIEW_GLB,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_apply=True,
    )
    size_kb = os.path.getsize(OUT_PREVIEW_GLB) / 1024.0
    print(f"[Jayce Preview] Exported preview GLB: {OUT_PREVIEW_GLB} ({size_kb:.1f} KB)")


def render_showcase():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 768
    scene.render.resolution_y = 896
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    world = bpy.data.worlds.new("SolsticioStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.022, 0.025, 0.036, 1.0)
    bg.inputs["Strength"].default_value = 0.90

    # Pedestal
    bm_ped = bmesh.new()
    bmesh.ops.create_cone(bm_ped, cap_ends=True, cap_tris=False, segments=36, radius1=0.95, radius2=0.88, depth=0.08)
    bmesh.ops.transform(bm_ped, matrix=Matrix.Translation((0, 0, -0.04)), verts=bm_ped.verts)
    ped_mesh = bpy.data.meshes.new("Pedestal")
    bm_ped.to_mesh(ped_mesh)
    bm_ped.free()
    ped_obj = bpy.data.objects.new("Pedestal", ped_mesh)
    ped_mat = bpy.data.materials.new("PedestalMat")
    ped_mat.use_nodes = True
    ped_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.045, 0.048, 0.06, 1.0)
    ped_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.68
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

    add_area("KeyWarm", (2.0, -2.8, 3.0), (0, 0, 1.25), 240, (1.0, 0.90, 0.78), 2.0)
    add_area("FillElectric", (-2.6, -1.8, 2.2), (0, 0, 1.2), 125, (0.55, 0.78, 1.0), 2.2)
    add_area("RimGold", (-1.0, 2.8, 2.6), (0, 0, 1.3), 240, (0.85, 0.78, 0.60), 1.8)

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    shots = [
        ("jayce_34_front.png", (0.95, -3.35, 1.48), (-0.06, 0.0, 1.18), 52),
        ("jayce_bust.png", (0.36, -1.35, 1.62), (0.04, -0.02, 1.54), 66),
        ("jayce_back.png", (-1.45, 3.05, 1.55), (0.0, 0.0, 1.15), 50),
    ]
    for fname, loc, target, lens in shots:
        cam_data.lens = lens
        cam_obj.location = loc
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(RENDER_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[Jayce Preview] Rendered {fname}")


def main():
    clear_scene()
    tex = generate_textures()
    mats = build_materials(tex)
    build_jayce(mats)
    export_preview_glb()
    render_showcase()


if __name__ == "__main__":
    main()
