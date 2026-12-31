"""
Solsticio — Faithful BEFORE reconstruction of Kael in heroes3d.ts (lines 915-1065)
for apples-to-apples studio comparison against the new PBR-textured Blender CLI Kael.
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

    burgundy = make_mat("Old_Burgundy", (0.14, 0.02, 0.025), 0.02, 0.90)
    leather = make_mat("Old_Leather", (0.045, 0.035, 0.032), 0.10, 0.56)
    obsidian = make_mat("Old_Obsidian", (0.018, 0.018, 0.022), 0.08, 0.85)
    steel = make_mat("Old_Steel", (0.18, 0.16, 0.14), 0.40, 0.42)
    bronze = make_mat("Old_Bronze", (0.48, 0.34, 0.14), 0.74, 0.32)
    crimson_glow = make_mat("Old_CrimsonGlow", (0.82, 0.02, 0.03), 0.05, 0.10, emit=1.35)

    # Legs (x = ±0.14, z = 0.84)
    for s in (-1.0, 1.0):
        lx = s * 0.14
        make_lathe(f"Old_Thigh_{s}", [(0.072, -0.40), (0.088, -0.20), (0.096, 0.0)], 14, leather, col, loc=(lx, 0, 0.84))
        make_lathe(f"Old_Calf_{s}", [(0.056, -0.40), (0.072, -0.20), (0.078, 0.0)], 14, leather, col, loc=(lx, 0, 0.44))
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.06, radius2=0.0, depth=0.21, location=(lx, -0.08, 0.03), rotation=(math.pi * 0.5, 0, 0))
        bpy.context.active_object.scale = (1.0, 0.65, 1.0)
        bpy.context.active_object.data.materials.append(obsidian)

    # Torso (z = 0.86)
    make_lathe("Old_Coat", [(0.34, -0.34), (0.195, 0.06), (0.255, 0.42), (0.225, 0.60), (0.155, 0.72)], 22, burgundy, col, loc=(0, 0, 0.86), scale=(1.06, 0.82, 1.0))
    make_lathe("Old_Mantle", [(0.37, 0.42), (0.31, 0.58), (0.16, 0.70)], 22, burgundy, col, loc=(0, 0, 0.86), scale=(1.12, 0.84, 1.0))
    make_sheet("Old_CoatTail", 0.46, 0.92, 1.24, 0.18, burgundy, col, loc=(0, 0.17, 1.40))
    bpy.ops.mesh.primitive_torus_add(major_segments=22, minor_segments=8, major_radius=0.21, minor_radius=0.03, location=(0, 0, 0.94))
    bpy.context.active_object.scale = (1.06, 0.86, 1.0)
    bpy.context.active_object.data.materials.append(leather)
    for vx in (-0.18, 0.0, 0.18):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.034, depth=0.11, location=(vx, -(0.21 - abs(vx) * 0.2), 0.89))
        bpy.context.active_object.data.materials.append(crimson_glow)

    # Head (z = 1.70, y = -0.01)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=16, radius=0.182, location=(0, -0.01, 1.70))
    bpy.context.active_object.scale = (0.95, 1.05, 1.05)
    bpy.context.active_object.data.materials.append(burgundy)
    # Straight cone beak
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.068, radius2=0.0, depth=0.36, location=(0, -0.28, 1.66), rotation=(math.pi * 0.5 + 0.26, 0, 0))
    bpy.context.active_object.data.materials.append(steel)
    for s in (-1.0, 1.0):
        bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=8, major_radius=0.038, minor_radius=0.008, location=(s * 0.068, -0.175, 1.735), rotation=(math.pi * 0.5, 0, -s * 0.28))
        bpy.context.active_object.data.materials.append(bronze)
    # Flat cylinder hat brim + crown
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.46, depth=0.028, location=(0, -0.01, 1.845), rotation=(-0.06, 0, 0))
    bpy.context.active_object.data.materials.append(leather)
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=0.215, radius2=0.175, depth=0.21, location=(0, -0.01, 1.955), rotation=(-0.06, 0, 0))
    bpy.context.active_object.data.materials.append(burgundy)

    # Arms
    for s in (-1.0, 1.0):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.062, depth=0.29, location=(s * 0.31, 0, 1.26))
        bpy.context.active_object.data.materials.append(burgundy)
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.054, depth=0.30, location=(s * 0.31, 0, 0.96))
        bpy.context.active_object.data.materials.append(leather)

    # Identical Studio Lighting & Cameras as kael_hero.py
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

    def shoot(filename, loc, target, lens=48.0):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam_data.type = "PERSP"
        cam_data.lens = lens
        scene.render.filepath = os.path.join(OUT_RENDER_DIR, filename)
        bpy.ops.render.render(write_still=True)

    shoot("kael_hero_before_34.png", loc=(1.65, -3.45, 1.28), target=(0.0, 0.0, 1.02), lens=44.0)
    shoot("kael_hero_before_bust.png", loc=(0.72, -1.68, 1.62), target=(0.0, -0.05, 1.54), lens=52.0)


if __name__ == "__main__":
    main()
