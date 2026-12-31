"""
Solsticio — Jayce, Soberano del Relámpago (Blender CLI Remaster Preview — BEFORE vs AFTER)
PREVIEW ONLY: Does NOT overwrite public/models/jayce.glb or touch src/.
1. Renders BEFORE: current public/models/jayce.glb as-is (3/4 + bust close-up).
2. Remasters in Blender CLI:
   - Generates a high-frequency PBR Normal Map from Jayce_BaseColor (bringing out bronze filigree, leather, & cloth folds).
   - Recalibrates Albedo (Ash & Cinder dark-fantasy contrast, richer navy/bronze separation, cleaner skin tones).
   - Recalibrates Metallic/Roughness (makes golden-bronze armor & dark iron gleam like forged metal while cloth stays matte).
   - Boosts Electric-Sapphire Eye Emissive cleanly.
   - Builds the Monumental Blender-sculpted Thunder Spear (obsidian-steel beveled leaf blade, sapphire lightning core, twin bronze crescent wings, wrapped leather shaft, bronze butt-spike).
3. Renders AFTER: remastered Jayce + Blender Thunder Spear (3/4 + bust/spear close-up).
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

ROOT_DIR = r"d:\REVOLUCION"
SRC_GLB = os.path.join(ROOT_DIR, "public", "models", "jayce.glb")
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "textures")
RENDER_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "renders")
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_studio():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 44
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    world = bpy.data.worlds.new("SolsticioStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.020, 0.024, 0.036, 1.0)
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

    add_area("KeyWarm", (2.0, -2.8, 3.0), (0, 0, 1.15), 250, (1.0, 0.90, 0.78), 2.0)
    add_area("FillElectric", (-2.6, -1.8, 2.2), (0, 0, 1.1), 130, (0.50, 0.78, 1.0), 2.2)
    add_area("RimGold", (-1.0, 2.8, 2.6), (0, 0, 1.2), 250, (0.95, 0.80, 0.55), 1.8)

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_data, cam_obj


def get_mesh_bounds(obj):
    pts = [obj.matrix_world @ Vector(b) for b in obj.bound_box]
    min_z = min(p.z for p in pts)
    max_z = max(p.z for p in pts)
    cx = 0.5 * (min(p.x for p in pts) + max(p.x for p in pts))
    cy = 0.5 * (min(p.y for p in pts) + max(p.y for p in pts))
    return cx, cy, min_z, max_z


def import_and_normalize_jayce():
    bpy.ops.import_scene.gltf(filepath=SRC_GLB)
    mesh_obj = bpy.data.objects.get("textured_mesh.obj")
    arm = bpy.data.objects.get("Armature")
    # Remove helper icosphere if present
    ico = bpy.data.objects.get("Icosphere")
    if ico:
        bpy.data.objects.remove(ico, do_unlink=True)

    bpy.context.view_layer.update()
    cx, cy, min_z, max_z = get_mesh_bounds(mesh_obj)
    height = max(0.01, max_z - min_z)
    scale = 1.82 / height
    root_obj = arm if arm else mesh_obj
    root_obj.scale = (root_obj.scale.x * scale, root_obj.scale.y * scale, root_obj.scale.z * scale)
    bpy.context.view_layer.update()
    cx, cy, min_z, max_z = get_mesh_bounds(mesh_obj)
    root_obj.location.x -= cx
    root_obj.location.y -= cy
    root_obj.location.z -= min_z
    bpy.context.view_layer.update()
    print(f"[Jayce] Normalized height: {get_mesh_bounds(mesh_obj)}")
    return root_obj, mesh_obj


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


def remaster_jayce_pbr():
    """Enhance Jayce's PBR textures: generate crisp normal map, recalibrate bronze/iron metallic & contrast."""
    base_img = bpy.data.images.get("Jayce_BaseColor")
    mat = bpy.data.materials.get("PBR_Material")
    if not base_img or not mat:
        print("[Jayce] Missing base_img or PBR_Material")
        return

    w, h = base_img.size[0], base_img.size[1]
    px = np.array(base_img.pixels[:], dtype=np.float32).reshape((h, w, 4))

    # 1. Compute luminance heightfield for crisp PBR Normal Map (Sobel-like gradient)
    lum = 0.299 * px[:, :, 0] + 0.587 * px[:, :, 1] + 0.114 * px[:, :, 2]
    # Unsharp-mask micro-detail boost on albedo for crisp dark-fantasy readability
    lum_blur = (
        np.roll(lum, 1, 0) + np.roll(lum, -1, 0) + np.roll(lum, 1, 1) + np.roll(lum, -1, 1)
    ) * 0.25
    detail = lum - lum_blur

    rem_col = px.copy()
    # Gentle S-curve contrast + detail sharpening (keeps skin natural, deepens navy/iron, enriches bronze)
    for c in range(3):
        ch = rem_col[:, :, c]
        ch = np.clip((ch - 0.5) * 1.12 + 0.5 + detail * 0.45, 0.0, 1.0)
        rem_col[:, :, c] = ch
    t_col = _save_and_pack("Tex_JayceRem_BaseColor", rem_col, False)

    # 2. Generate crisp Normal Map from luminance
    dx = np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)
    dy = np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)
    strength = 2.6
    nx, ny, nz = -dx * strength, -dy * strength, np.ones_like(lum)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    norm_rgba = np.ones((h, w, 4), dtype=np.float32)
    norm_rgba[:, :, 0] = nx * inv * 0.5 + 0.5
    norm_rgba[:, :, 1] = ny * inv * 0.5 + 0.5
    norm_rgba[:, :, 2] = nz * inv * 0.5 + 0.5
    t_norm = _save_and_pack("Tex_JayceRem_Normal", norm_rgba, True)

    # 3. Synthesize calibrated Metallic & Roughness maps:
    # Detect warm golden/bronze tones (high R>G>B, warm saturation) and dark forged armor
    r, g, b = px[:, :, 0], px[:, :, 1], px[:, :, 2]
    is_bronze = np.clip(((r - b) - 0.09) * 5.0, 0.0, 1.0) * np.clip((r - 0.25) * 3.0, 0.0, 1.0) * np.clip((0.78 - lum) * 3.0, 0.0, 1.0)
    # Dark armor (low lum, low saturation, not pale skin/linen)
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    is_dark_iron = np.clip((0.26 - lum) * 4.5, 0.0, 1.0) * np.clip((0.12 - sat) * 8.0, 0.0, 1.0) * 0.55

    metal_v = np.clip(is_bronze * 0.78 + is_dark_iron * 0.65, 0.02, 0.80)
    rough_v = np.clip(0.80 - is_bronze * 0.48 - is_dark_iron * 0.40, 0.24, 0.88)

    m_rgba = np.ones((h, w, 4), dtype=np.float32)
    m_rgba[:, :, 0] = metal_v
    m_rgba[:, :, 1] = metal_v
    m_rgba[:, :, 2] = metal_v
    t_metal = _save_and_pack("Tex_JayceRem_Metallic", m_rgba, True)

    r_rgba = np.ones((h, w, 4), dtype=np.float32)
    r_rgba[:, :, 0] = rough_v
    r_rgba[:, :, 1] = rough_v
    r_rgba[:, :, 2] = rough_v
    t_rough = _save_and_pack("Tex_JayceRem_Roughness", r_rgba, True)

    # Wire remastered PBR nodes cleanly
    nt = mat.node_tree
    bsdf = None
    for n in nt.nodes:
        if n.type == "BSDF_PRINCIPLED":
            bsdf = n
            break
    if not bsdf:
        return

    tc = nt.nodes.new("ShaderNodeTexCoord")

    n_col = nt.nodes.new("ShaderNodeTexImage")
    n_col.image = t_col
    nt.links.new(tc.outputs["UV"], n_col.inputs["Vector"])
    nt.links.new(n_col.outputs["Color"], bsdf.inputs["Base Color"])

    n_met = nt.nodes.new("ShaderNodeTexImage")
    n_met.image = t_metal
    nt.links.new(tc.outputs["UV"], n_met.inputs["Vector"])
    nt.links.new(n_met.outputs["Color"], bsdf.inputs["Metallic"])

    n_rgh = nt.nodes.new("ShaderNodeTexImage")
    n_rgh.image = t_rough
    nt.links.new(tc.outputs["UV"], n_rgh.inputs["Vector"])
    nt.links.new(n_rgh.outputs["Color"], bsdf.inputs["Roughness"])

    n_nrm = nt.nodes.new("ShaderNodeTexImage")
    n_nrm.image = t_norm
    nt.links.new(tc.outputs["UV"], n_nrm.inputs["Vector"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.55
    nt.links.new(n_nrm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    # Boost sapphire eye emission cleanly
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 3.2


def catmull_rom_chain(pts, steps=6):
    pts = [Vector(p) for p in pts]
    ext = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(steps):
            t = k / steps
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(pts[-1])
    return out


def add_tapered_tube(bm, ctrl_pts, r0, r1, segs=8, steps=6):
    pts = catmull_rom_chain(ctrl_pts, steps)
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        f = i / max(1, n - 1)
        r = r0 * (1 - f) + r1 * f
        tang = (pts[1] - p).normalized() if i == 0 else ((p - pts[i - 1]).normalized() if i == n - 1 else (pts[i + 1] - pts[i - 1]).normalized())
        up = Vector((0, 0, 1)) if abs(tang.z) < 0.92 else Vector((1, 0, 0))
        side = tang.cross(up).normalized()
        norm = side.cross(tang).normalized()
        rings.append([bm.verts.new(p + side * math.cos(2 * math.pi * s / segs) * r + norm * math.sin(2 * math.pi * s / segs) * r) for s in range(segs)])
    for i in range(n - 1):
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][s1], rings[i + 1][s1], rings[i + 1][s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def add_torus(bm, major_r, minor_r, maj_segs=18, min_segs=6, center=(0, 0, 0)):
    rings = []
    for i in range(maj_segs):
        th = 2 * math.pi * i / maj_segs
        ct, st = math.cos(th), math.sin(th)
        rings.append([bm.verts.new(((major_r + minor_r * math.cos(2 * math.pi * j / min_segs)) * ct,
                                    (major_r + minor_r * math.cos(2 * math.pi * j / min_segs)) * st,
                                    minor_r * math.sin(2 * math.pi * j / min_segs))) for j in range(min_segs)])
    verts = [v for r in rings for v in r]
    for i in range(maj_segs):
        i1 = (i + 1) % maj_segs
        for j in range(min_segs):
            j1 = (j + 1) % min_segs
            bm.faces.new((rings[i][j], rings[i1][j], rings[i1][j1], rings[i][j1]))
    bmesh.ops.transform(bm, matrix=Matrix.Translation(center), verts=verts)


def add_thunder_spear(sx=-0.56, sy=-0.12):
    """Add Blender-sculpted Monumental Thunder Spear alongside Jayce for the AFTER preview."""
    def mk_mat(name, col, met, rgh, emit=None, emit_st=0.0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*col, 1.0)
        b.inputs["Metallic"].default_value = met
        b.inputs["Roughness"].default_value = rgh
        if emit:
            b.inputs["Emission Color"].default_value = (*emit, 1.0)
            b.inputs["Emission Strength"].default_value = emit_st
        return m

    m_iron = mk_mat("Spear_DarkIron", (0.14, 0.15, 0.19), 0.72, 0.34)
    m_leather = mk_mat("Spear_Leather", (0.12, 0.10, 0.09), 0.06, 0.68)
    m_bronze = mk_mat("Spear_Bronze", (0.76, 0.58, 0.30), 0.78, 0.26)
    m_steel = mk_mat("Spear_Steel", (0.58, 0.64, 0.74), 0.80, 0.20)
    m_volt = mk_mat("Spear_Volt", (0.28, 0.78, 1.0), 0.05, 0.18, (0.20, 0.72, 1.0), 3.2)

    def make_obj(name, bm, mat, smooth=True):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        if smooth:
            for p in mesh.polygons:
                p.use_smooth = True
        o = bpy.data.objects.new(name, mesh)
        o.data.materials.append(mat)
        bpy.context.scene.collection.objects.link(o)
        return o

    bm_ir, bm_le, bm_br, bm_st, bm_vo = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Shaft + grip
    ret = bmesh.ops.create_cone(bm_ir, cap_ends=True, cap_tris=False, segments=14, radius1=0.017, radius2=0.019, depth=1.62)
    bmesh.ops.transform(bm_ir, matrix=Matrix.Translation((sx, sy, 0.99)), verts=ret["verts"])
    ret_g = bmesh.ops.create_cone(bm_le, cap_ends=True, cap_tris=False, segments=14, radius1=0.024, radius2=0.024, depth=0.44)
    bmesh.ops.transform(bm_le, matrix=Matrix.Translation((sx, sy, 0.96)), verts=ret_g["verts"])
    # Butt spike & bronze rings
    ret_b = bmesh.ops.create_cone(bm_br, cap_ends=True, cap_tris=False, segments=6, radius1=0.002, radius2=0.030, depth=0.22)
    bmesh.ops.transform(bm_br, matrix=Matrix.Translation((sx, sy, 0.11)), verts=ret_b["verts"])
    for ry in (0.24, 0.74, 1.18, 1.66, 1.76):
        add_torus(bm_br, 0.026, 0.008, 16, 6, (sx, sy, ry))

    # Twin sweeping bronze crescent wings
    for sw in (-1, 1):
        add_tapered_tube(
            bm_br,
            [(sx + sw * 0.02, sy, 1.80), (sx + sw * 0.12, sy, 1.89), (sx + sw * 0.15, sy, 1.78), (sx + sw * 0.115, sy, 1.65), (sx + sw * 0.07, sy, 1.61)],
            0.015, 0.005, 8, 6,
        )
        add_tapered_tube(
            bm_br,
            [(sx + sw * 0.02, sy, 1.86), (sx + sw * 0.078, sy, 1.95), (sx + sw * 0.055, sy, 2.04)],
            0.011, 0.004, 7, 5,
        )

    # Honed Gothic Leaf Spearhead Blade
    prof = [(1.78, 0.028, 0.016), (1.88, 0.082, 0.022), (1.98, 0.062, 0.019), (2.09, 0.092, 0.022), (2.28, 0.052, 0.015), (2.52, 0.002, 0.002)]
    brings = []
    for bz, bw, bt in prof:
        brings.append((
            bm_st.verts.new((sx - bw, sy, bz)),
            bm_st.verts.new((sx, sy - bt, bz)),
            bm_st.verts.new((sx + bw, sy, bz)),
            bm_st.verts.new((sx, sy + bt, bz)),
        ))
    for i in range(len(brings) - 1):
        for k in range(4):
            k1 = (k + 1) % 4
            bm_st.faces.new((brings[i][k], brings[i][k1], brings[i + 1][k1], brings[i + 1][k]))
    bm_st.faces.new(list(reversed(brings[0])))
    bm_st.faces.new(brings[-1])

    # Sapphire lightning crystal cores
    rc1 = bmesh.ops.create_icosphere(bm_vo, subdivisions=1, radius=0.028)
    bmesh.ops.transform(bm_vo, matrix=Matrix.Translation((sx, sy, 1.89)) @ Matrix.Diagonal((0.72, 0.72, 2.2, 1.0)), verts=rc1["verts"])
    rc2 = bmesh.ops.create_icosphere(bm_vo, subdivisions=1, radius=0.018)
    bmesh.ops.transform(bm_vo, matrix=Matrix.Translation((sx, sy, 1.70)) @ Matrix.Diagonal((0.68, 0.68, 1.8, 1.0)), verts=rc2["verts"])

    make_obj("Spear_Iron", bm_ir, m_iron, True)
    make_obj("Spear_Leather", bm_le, m_leather, True)
    make_obj("Spear_Bronze", bm_br, m_bronze, True)
    make_obj("Spear_Steel", bm_st, m_steel, False)
    make_obj("Spear_Volt", bm_vo, m_volt, False)


def render_pair(tag, scene, cam_data, cam_obj):
    shots = [
        (f"jayce_{tag}_34.png", (0.85, -3.95, 1.48), (-0.12, 0.0, 1.24), 46),
        (f"jayce_{tag}_bust.png", (0.30, -1.65, 1.56), (0.0, -0.02, 1.52), 58),
    ]
    for fname, loc, target, lens in shots:
        cam_data.lens = lens
        cam_obj.location = loc
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(RENDER_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[Jayce] Rendered {fname}")


def main():
    # 1. BEFORE (current jayce.glb untouched)
    clear_scene()
    scene, cam_data, cam_obj = setup_studio()
    import_and_normalize_jayce()
    render_pair("before", scene, cam_data, cam_obj)

    # 2. AFTER (remastered PBR Normal + Metallic/Roughness + Albedo contrast + Blender Thunder Spear)
    remaster_jayce_pbr()
    add_thunder_spear(sx=-0.56, sy=-0.10)
    render_pair("after", scene, cam_data, cam_obj)


if __name__ == "__main__":
    main()
