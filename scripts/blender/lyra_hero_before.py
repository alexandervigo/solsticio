"""
Solsticio — Faithful BEFORE reconstruction of Lyra in heroes3d.ts (lines 580-780)
for apples-to-apples studio comparison against the new PBR-textured Blender CLI Lyra.
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, col_rgb, metallic=0.0, roughness=0.5, emit=0.0):
    mat = bpy.data.materials.new(name=name)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*col_rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emit > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*col_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_lathe(name, pts, segs, mat, col, loc=(0, 0, 0), scale=(1, 1, 1)):
    bm = bmesh.new()
    rings = [[bm.verts.new(Vector((math.cos((i / segs) * math.tau) * r, math.sin((i / segs) * math.tau) * r, z))) for i in range(segs)] for r, z in pts]
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    col.objects.link(obj)
    obj.location = Vector(loc)
    obj.scale = Vector(scale)
    obj.data.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return obj


def make_sheet(name, w_top, w_bot, h, flare, mat, col, loc=(0, 0, 0)):
    bm = bmesh.new()
    nx, nz = 10, 10
    grid = []
    for iz in range(nz + 1):
        v = iz / nz
        w = w_top + (w_bot - w_top) * v
        grid.append([bm.verts.new(Vector(((-1.0 + 2.0 * (ix / nx)) * w * 0.5, flare * (v ** 1.2) + 0.02 * math.sin((-1.0 + 2.0 * (ix / nx)) * math.pi * 2.0) * v, -v * h))) for ix in range(nx + 1)])
    for iz in range(nz):
        for ix in range(nx):
            bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    col.objects.link(obj)
    obj.location = Vector(loc)
    obj.data.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return obj


def main():
    clear_scene()
    col = bpy.context.scene.collection

    skin = make_mat("Old_Skin", (0.76, 0.62, 0.56), 0.0, 0.45)
    obsidian = make_mat("Old_Obsidian", (0.045, 0.044, 0.050), 0.14, 0.50)
    leather = make_mat("Old_Leather", (0.055, 0.042, 0.036), 0.12, 0.55)
    jade_cloth = make_mat("Old_JadeCloth", (0.075, 0.120, 0.105), 0.04, 0.90)
    bronze = make_mat("Old_Bronze", (0.54, 0.38, 0.15), 0.74, 0.30)
    silver = make_mat("Old_SilverHair", (0.68, 0.70, 0.74), 0.06, 0.45)
    jade_glow = make_mat("Old_JadeGlow", (0.28, 0.82, 0.72), 0.1, 0.2, emit=1.6)

    # Legs (x = ±0.125, z = 0.86)
    for s in (-1.0, 1.0):
        lx = s * 0.125
        make_lathe(f"Old_Thigh_{s}", [(0.068, -0.40), (0.084, -0.20), (0.092, 0.0)], 16, skin, col, loc=(lx, 0, 0.86))
        bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=8, major_radius=0.076, minor_radius=0.012, location=(lx, 0, 0.52))
        bpy.context.active_object.data.materials.append(bronze)
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.078, radius2=0.0, depth=0.14, location=(lx, -0.02, 0.49))
        bpy.context.active_object.data.materials.append(bronze)
        make_lathe(f"Old_Boot_{s}", [(0.048, -0.42), (0.064, -0.22), (0.075, 0.02)], 16, leather, col, loc=(lx, 0, 0.46))
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.056, radius2=0.0, depth=0.19, location=(lx, -0.07, 0.03), rotation=(math.pi * 0.5, 0, 0))
        bpy.context.active_object.scale = (0.95, 0.6, 1.0)
        bpy.context.active_object.data.materials.append(leather)

    # Torso (z = 0.86)
    make_lathe("Old_Corset", [(0.215, -0.06), (0.132, 0.16), (0.21, 0.38), (0.22, 0.48), (0.145, 0.54)], 24, obsidian, col, loc=(0, 0, 0.86), scale=(1.04, 0.82, 1.0))
    make_lathe("Old_UpperSkin", [(0.175, 0.46), (0.115, 0.62), (0.068, 0.72)], 18, skin, col, loc=(0, 0, 0.86))
    make_lathe("Old_Mantle", [(0.31, 0.46), (0.27, 0.58), (0.12, 0.68)], 22, jade_cloth, col, loc=(0, 0, 0.86), scale=(1.12, 0.78, 1.0))
    bpy.ops.mesh.primitive_torus_add(major_segments=22, minor_segments=10, major_radius=0.145, minor_radius=0.018, location=(0, 0, 1.01))
    bpy.context.active_object.data.materials.append(bronze)
    bpy.ops.mesh.primitive_torus_add(major_segments=22, minor_segments=8, major_radius=0.195, minor_radius=0.018, location=(0, 0, 0.87), rotation=(-0.14, 0, 0))
    bpy.context.active_object.data.materials.append(bronze)
    make_sheet("Old_Cloak", 0.54, 0.94, 1.42, 0.16, jade_cloth, col, loc=(0, 0.11, 1.46))

    # Head (z = 1.68, y = -0.01)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=16, radius=0.155, location=(0, -0.01, 1.68))
    bpy.context.active_object.scale = (0.9, 0.94, 1.06)
    bpy.context.active_object.data.materials.append(skin)
    for s in (-1.0, 1.0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=8, radius=0.024, location=(s * 0.052, -0.146, 1.685))
        bpy.context.active_object.data.materials.append(obsidian)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=8, radius=0.015, location=(s * 0.052, -0.156, 1.685))
        bpy.context.active_object.data.materials.append(jade_glow)
    make_sheet("Old_HairVeil", 0.38, 0.48, 0.52, 0.10, silver, col, loc=(0, 0.17, 1.72))

    # Hat
    make_lathe("Old_Brim", [(0.15, 0.04), (0.36, 0.015), (0.56, -0.05)], 28, obsidian, col, loc=(0, 0.01, 1.80))
    make_lathe("Old_Crown", [(0.172, 0.04), (0.135, 0.24), (0.075, 0.44), (0.012, 0.62)], 20, obsidian, col, loc=(0.04, 0.01, 1.80))
    bpy.ops.mesh.primitive_torus_add(major_segments=22, minor_segments=10, major_radius=0.172, minor_radius=0.024, location=(0, 0.01, 1.855))
    bpy.context.active_object.data.materials.append(bronze)

    # Arms
    for s in (-1.0, 1.0):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.046, depth=0.28, location=(s * 0.26, 0, 1.25))
        bpy.context.active_object.data.materials.append(skin)
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.044, depth=0.30, location=(s * 0.26, 0, 0.96))
        bpy.context.active_object.data.materials.append(leather)

    # Same Studio Lighting & Cameras as lyra_hero.py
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
        scene.render.filepath = os.path.join(OUT_RENDER_DIR, filename)
        bpy.ops.render.render(write_still=True)

    shoot("lyra_hero_before_34.png", loc=(1.55, -3.55, 1.25), target=(0.0, 0.0, 1.10), lens=42.0)
    shoot("lyra_hero_before_bust.png", loc=(0.58, -1.75, 1.60), target=(0.0, 0.0, 1.54), lens=50.0)


if __name__ == "__main__":
    main()
