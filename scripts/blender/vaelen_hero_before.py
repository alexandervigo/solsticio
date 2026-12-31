"""
Solsticio — Faithful BEFORE reconstruction of Vaelen in heroes3d.ts (lines 206-475)
for apples-to-apples studio comparison against the new Blender CLI Vaelen.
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


def make_mat(name, base_color, metallic=0.0, roughness=0.5):
    mat = bpy.data.materials.new(name=name)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_lathe(name, pts, segs, mat, col, loc=(0, 0, 0), scale=(1, 1, 1), rot_z=0.0):
    bm = bmesh.new()
    rings = []
    for r, z in pts:
        rings.append([bm.verts.new(Vector((math.cos((i / segs) * math.tau) * r, math.sin((i / segs) * math.tau) * r, z))) for i in range(segs)])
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
    obj.rotation_euler = (0, 0, rot_z)
    obj.data.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return obj


def make_sheet(name, w_top, w_bot, h, flare, mat, col, loc=(0, 0, 0), rot_z=0.0, dir_y=1.0):
    bm = bmesh.new()
    nx, nz = 10, 10
    grid = []
    for iz in range(nz + 1):
        v = iz / nz
        w = w_top + (w_bot - w_top) * v
        row = []
        for ix in range(nx + 1):
            u = -1.0 + 2.0 * (ix / nx)
            x = u * w * 0.5
            z = -v * h
            y = dir_y * flare * (v ** 1.2) + 0.02 * math.sin(u * math.pi * 2.0) * v
            row.append(bm.verts.new(Vector((x, y, z))))
        grid.append(row)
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
    obj.rotation_euler = (0, 0, rot_z)
    obj.data.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return obj


def main():
    clear_scene()
    col = bpy.context.scene.collection

    steel_dark = make_mat("Old_SteelDark", (0.095, 0.100, 0.120), 0.72, 0.34)
    steel_bright = make_mat("Old_SteelBright", (0.24, 0.25, 0.28), 0.74, 0.24)
    bronze = make_mat("Old_Bronze", (0.48, 0.32, 0.13), 0.74, 0.28)
    obsidian = make_mat("Old_Obsidian", (0.025, 0.026, 0.032), 0.12, 0.82)
    ochre = make_mat("Old_Ochre", (0.38, 0.27, 0.10), 0.02, 0.90)
    leather = make_mat("Old_Leather", (0.075, 0.042, 0.026), 0.05, 0.68)

    # Legs (x = ±0.145, z = 0.88)
    for s in (-1.0, 1.0):
        lx = s * 0.145
        make_lathe(f"Old_Thigh_{s}", [(0.088, -0.43), (0.105, -0.26), (0.112, -0.08), (0.095, 0.0)], 16, steel_dark, col, loc=(lx, 0, 0.88))
        bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=6, major_radius=0.098, minor_radius=0.01, location=(lx, 0, 0.52))
        bpy.context.active_object.data.materials.append(bronze)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.095, location=(lx, -0.065, 0.45))
        bpy.context.active_object.scale = (0.92, 0.85, 1.12)
        bpy.context.active_object.data.materials.append(steel_bright)
        make_lathe(f"Old_Greave_{s}", [(0.058, -0.40), (0.078, -0.24), (0.094, -0.06), (0.084, 0.02)], 16, steel_dark, col, loc=(lx, 0, 0.45))
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.068, radius2=0.0, depth=0.24, location=(lx, -0.09, 0.04), rotation=(math.pi * 0.5, 0, 0))
        bpy.context.active_object.scale = (1.0, 0.65, 1.0)
        bpy.context.active_object.data.materials.append(steel_bright)

    # Pelvis & Cuirass (torso at z = 0.90)
    make_lathe("Old_Pelvis", [(0.20, 0.78), (0.19, 0.88), (0.165, 0.94)], 18, obsidian, col)
    make_lathe("Old_Cuirass", [(0.155, 0.0), (0.168, 0.14), (0.245, 0.36), (0.295, 0.54), (0.225, 0.66), (0.115, 0.72)], 24, steel_dark, col, loc=(0, 0, 0.90), scale=(1.12, 0.78, 1.0))
    make_lathe("Old_Gorget", [(0.175, 0.62), (0.195, 0.68), (0.145, 0.75)], 20, ochre, col, loc=(0, 0, 0.90), scale=(1.06, 0.94, 1.0))

    # Flat shield-shaped chest plate
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.185, 1.28))
    bpy.context.active_object.scale = (0.30, 0.02, 0.32)
    bpy.context.active_object.rotation_euler = (0.14, 0, 0)
    bpy.context.active_object.data.materials.append(steel_bright)

    # Belt + buckle
    bpy.ops.mesh.primitive_torus_add(major_segments=22, minor_segments=10, major_radius=0.185, minor_radius=0.028, location=(0, 0, 0.94))
    bpy.context.active_object.scale = (1.08, 0.84, 1.0)
    bpy.context.active_object.data.materials.append(leather)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=0, radius=0.052, location=(0, -0.175, 0.94))
    bpy.context.active_object.scale = (1.15, 0.4, 0.95)
    bpy.context.active_object.data.materials.append(bronze)

    # Flat tassets + front tabard + cape
    for s in (-1.0, 1.0):
        make_sheet(f"Old_Tasset_{s}", 0.20, 0.26, 0.42, 0.075, steel_dark, col, loc=(s * 0.18, -0.04, 0.93), rot_z=s * 0.92, dir_y=-1.0)
    make_sheet("Old_Tabard", 0.22, 0.26, 0.58, 0.04, obsidian, col, loc=(0, -0.14, 0.92), dir_y=-1.0)
    make_sheet("Old_Cape", 0.58, 1.32, 1.48, 0.20, ochre, col, loc=(0, 0.16, 1.54), dir_y=1.0)

    # Head (at z = 1.76, y = -0.02)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.08, depth=0.14, location=(0, -0.02, 1.65))
    bpy.context.active_object.data.materials.append(obsidian)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=16, radius=0.165, location=(0, -0.02, 1.76))
    bpy.context.active_object.scale = (0.88, 1.08, 1.12)
    bpy.context.active_object.data.materials.append(steel_dark)
    make_lathe("Old_Visor", [(0.035, -0.19), (0.125, -0.09), (0.155, 0.02), (0.135, 0.09)], 6, steel_dark, col, loc=(0, -0.065, 1.76), rot_z=math.pi / 6)
    # Box T-slits
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.185, 1.77))
    bpy.context.active_object.scale = (0.17, 0.04, 0.022)
    bpy.context.active_object.data.materials.append(obsidian)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.185, 1.70))
    bpy.context.active_object.scale = (0.028, 0.04, 0.14)
    bpy.context.active_object.data.materials.append(obsidian)

    # Arms (at x = ±0.31, z = 1.46)
    for s in (-1.0, 1.0):
        ax = s * 0.31
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=14, radius=0.165, location=(ax + s * 0.02, 0, 1.49))
        bpy.context.active_object.scale = (1.08, 1.15, 0.95)
        bpy.context.active_object.data.materials.append(steel_dark)
        bpy.ops.mesh.primitive_torus_add(major_segments=20, minor_segments=8, major_radius=0.16, minor_radius=0.016, location=(ax + s * 0.02, 0, 1.45), rotation=(0, s * 0.38, 0))
        bpy.context.active_object.data.materials.append(bronze)
        make_lathe(f"Old_Upper_{s}", [(0.068, -0.32), (0.088, -0.18), (0.108, -0.04)], 14, steel_dark, col, loc=(ax, 0, 1.46))
        bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=8, major_radius=0.094, minor_radius=0.016, location=(ax, 0, 1.35))
        bpy.context.active_object.data.materials.append(steel_bright)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.075, location=(ax, 0, 1.14))
        bpy.context.active_object.data.materials.append(steel_bright)
        make_lathe(f"Old_Vambrace_{s}", [(0.052, -0.28), (0.068, -0.14), (0.074, 0.0)], 14, steel_dark, col, loc=(ax, 0, 1.14))
        bpy.ops.mesh.primitive_torus_add(major_segments=14, minor_segments=8, major_radius=0.058, minor_radius=0.012, location=(ax, 0, 0.90))
        bpy.context.active_object.data.materials.append(bronze)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(ax, -0.015, 0.83))
        bpy.context.active_object.scale = (0.068, 0.095, 0.10)
        bpy.context.active_object.data.materials.append(obsidian)

    # Identical Studio Lighting & Cameras as vaelen_hero.py
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 44
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.12

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.008, 0.009, 0.014, 1.0)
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

    add_light("Key_Ember", (2.2, -2.6, 2.5), (0.0, 0.0, 1.1), energy=310.0, color=(1.0, 0.82, 0.58), size=1.8)
    add_light("Rim_Moon", (-2.2, 2.4, 2.3), (0.0, 0.0, 1.2), energy=260.0, color=(0.60, 0.78, 1.0), size=2.0)
    add_light("Fill_Soft", (-1.4, -3.2, 1.0), (0.0, 0.0, 1.0), energy=80.0, color=(0.86, 0.88, 0.96), size=2.8)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename, loc, target, lens=54.0):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam_data.type = "PERSP"
        cam_data.lens = lens
        scene.render.filepath = os.path.join(OUT_RENDER_DIR, filename)
        bpy.ops.render.render(write_still=True)

    shoot("vaelen_hero_before_34.png", loc=(1.85, -3.55, 1.30), target=(0.0, 0.0, 1.02), lens=44.0)
    shoot("vaelen_hero_before_bust.png", loc=(0.68, -1.85, 1.66), target=(0.0, 0.0, 1.56), lens=52.0)


if __name__ == "__main__":
    main()
