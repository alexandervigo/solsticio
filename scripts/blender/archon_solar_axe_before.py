"""
Solsticio — Faithful BEFORE reconstruction of enemies3d.ts (lines 798-889)
for apples-to-apples studio comparison against the new Blender CLI Great-Axe.
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.72, roughness=0.35):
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


def quad_bezier(p0, p1, p2, n=18):
    pts = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1.0 - t
        x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0]
        z = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]
        pts.append((x, z))
    return pts


def extrude_2d_shape(name, pts_2d, half_depth, mat, col, z_offset=1.56):
    """Replicates Three.js ExtrudeGeometry (flat slab in XZ, extruded along ±Y)."""
    bm = bmesh.new()
    front = [bm.verts.new(Vector((x, half_depth, z + z_offset))) for x, z in pts_2d]
    back = [bm.verts.new(Vector((x, -half_depth, z + z_offset))) for x, z in pts_2d]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts_2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    # Bevel matching Three.js bevelSize=0.016, bevelSegments=2
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.016
    bev.segments = 2
    return obj


def main():
    clear_scene()
    col = bpy.context.scene.collection

    # Same Ash & Cinder material values as the AFTER render for a fair geometry/craft comparison
    iron = make_mat("Old_Iron", (0.085, 0.092, 0.118), metallic=0.73, roughness=0.36)
    honed = make_mat("Old_Honed", (0.56, 0.54, 0.50), metallic=0.75, roughness=0.15)
    gold = make_mat("Old_Gold", (0.46, 0.30, 0.12), metallic=0.74, roughness=0.27)

    # 1. CylinderGeometry(0.046, 0.052, 2.86, 12) at y=0.66 (-> z=0.66 in Blender)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.052, radius2=0.046, depth=2.86, location=(0, 0, 0.66))
    bpy.context.active_object.data.materials.append(iron)

    # 2. 6 TorusGeometry(0.062, 0.018, 8, 14) collars
    for gz in (-0.62, -0.18, 0.22, 1.18, 1.54, 1.94):
        bpy.ops.mesh.primitive_torus_add(
            major_segments=14, minor_segments=8, major_radius=0.062, minor_radius=0.018, location=(0, 0, gz)
        )
        bpy.context.active_object.data.materials.append(gold)

    # 3. Octahedron pommel scaled (0.95, 0.95, 1.55) at z=-0.82
    bm_p = bmesh.new()
    bmesh.ops.create_icosphere(bm_p, subdivisions=0, radius=0.095)
    # 6-vertex octahedron
    bm_p.free()
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.095, radius2=0.0, depth=0.15, location=(0, 0, -0.745))
    bpy.context.active_object.data.materials.append(gold)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.095, radius2=0.0, depth=0.15, location=(0, 0, -0.895), rotation=(math.pi, 0, 0))
    bpy.context.active_object.data.materials.append(gold)

    # 4. Top spike ConeGeometry(0.088, 0.42, 4) at z=2.24
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.088, radius2=0.0, depth=0.42, location=(0, 0, 2.24), rotation=(0, 0, math.pi * 0.25))
    bpy.context.active_object.data.materials.append(gold)

    # 5. Flat ExtrudeGeometry bladeBodyShape (enemies3d.ts lines 817-824)
    body_pts = [(0.05, 0.44)]
    body_pts += quad_bezier((0.05, 0.44), (0.46, 0.48), (0.78, 0.76), 14)
    body_pts += quad_bezier((0.78, 0.76), (1.06, 0.36), (1.12, 0.0), 14)
    body_pts += quad_bezier((1.12, 0.0), (1.06, -0.38), (0.76, -0.78), 14)
    body_pts += quad_bezier((0.76, -0.78), (0.46, -0.48), (0.05, -0.44), 14)
    extrude_2d_shape("Old_BladeBody", body_pts[:-1], 0.022, iron, col)

    # 6. Flat ExtrudeGeometry edgeShape (enemies3d.ts lines 839-848)
    edge_pts = [(0.72, 0.72)]
    edge_pts += quad_bezier((0.72, 0.72), (1.06, 0.36), (1.14, 0.0), 14)
    edge_pts += quad_bezier((1.14, 0.0), (1.06, -0.38), (0.70, -0.74), 14)
    edge_pts.append((0.84, -0.86))
    edge_pts += quad_bezier((0.84, -0.86), (1.24, -0.42), (1.32, 0.0), 14)
    edge_pts += quad_bezier((1.32, 0.0), (1.24, 0.42), (0.86, 0.84), 14)
    extrude_2d_shape("Old_CuttingEdge", edge_pts, 0.012, honed, col)

    # 7. Torus arc grooveArc (radius 0.92, tube 0.02)
    bm_arc = bmesh.new()
    segs_a = 22
    tube_s = 6
    rings = []
    for i in range(segs_a + 1):
        ang = -math.pi * 0.34 + (i / segs_a) * (math.pi * 0.68)
        cx = 0.18 + math.cos(ang) * 0.92
        cz = 1.56 + math.sin(ang) * 0.92
        ring = []
        for j in range(tube_s):
            ta = (j / tube_s) * math.tau
            rx = math.cos(ta) * 0.02
            ry = math.sin(ta) * 0.02
            ring.append(bm_arc.verts.new(Vector((cx + math.cos(ang) * rx, ry, cz + math.sin(ang) * rx))))
        rings.append(ring)
    for r in range(len(rings) - 1):
        for j in range(tube_s):
            jn = (j + 1) % tube_s
            bm_arc.faces.new((rings[r][j], rings[r][jn], rings[r + 1][jn], rings[r + 1][j]))
    bmesh.ops.recalc_face_normals(bm_arc, faces=bm_arc.faces)
    m_arc = bpy.data.meshes.new("Old_GrooveArc")
    bm_arc.to_mesh(m_arc)
    bm_arc.free()
    o_arc = bpy.data.objects.new("Old_GrooveArc", m_arc)
    col.objects.link(o_arc)
    o_arc.data.materials.append(gold)

    # 8. Flat CylinderGeometry halfSunHub (radius 0.2, height 0.115, 16)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.20, depth=0.115, location=(0.08, 0, 1.56), rotation=(math.pi * 0.5, 0, 0))
    bpy.context.active_object.data.materials.append(gold)

    # 9. 18 floating 4-sided ConeGeometry(0.036, 0.68, 4) sun rays
    for i in range(9):
        f = i / 8.0
        ang = -math.pi * 0.36 + f * math.pi * 0.72
        is_center = i == 4
        dist = 0.46 + (0.08 if is_center else 0.0)
        for y_side in (-1, 1):
            bpy.ops.mesh.primitive_cone_add(
                vertices=4,
                radius1=0.036,
                radius2=0.0,
                depth=0.68,
                location=(0.08 + math.cos(ang) * dist, y_side * 0.044, 1.56 + math.sin(ang) * dist),
            )
            ray = bpy.context.active_object
            ray.scale = (1.0, 0.52, 1.24 if is_center else 0.96)
            ray.rotation_euler = (0.0, math.pi * 0.5 - ang, 0.0)
            ray.data.materials.append(gold)

    # Identical Studio Lighting & Cameras as archon_solar_axe.py
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.05

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.008, 0.009, 0.014, 1.0)
        bg.inputs["Strength"].default_value = 0.35

    def add_area_light(name, loc, target, energy, color, size):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        col.objects.link(lobj)
        lobj.location = Vector(loc)
        lobj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    add_area_light("Key_Ember", (2.8, -2.2, 2.9), (0.4, 0.0, 1.45), energy=340.0, color=(1.0, 0.80, 0.56), size=1.8)
    add_area_light("Rim_Moon", (-2.2, 2.4, 2.5), (0.4, 0.0, 1.5), energy=260.0, color=(0.58, 0.76, 1.0), size=1.9)
    add_area_light("Fill_Soft", (0.6, -3.6, 0.2), (0.3, 0.0, 1.0), energy=65.0, color=(0.82, 0.86, 0.96), size=3.2)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename, loc, target, ortho=False, ortho_scale=4.95, lens=54.0):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam_data.type = "ORTHO" if ortho else "PERSP"
        if ortho:
            cam_data.ortho_scale = ortho_scale
        else:
            cam_data.lens = lens
        scene.render.filepath = os.path.join(OUT_RENDER_DIR, filename)
        bpy.ops.render.render(write_still=True)

    shoot("archon_axe_before_side.png", loc=(0.42, -5.0, 0.76), target=(0.42, 0.0, 0.76), ortho=True, ortho_scale=4.95)
    shoot("archon_axe_before_closeup.png", loc=(1.50, -2.25, 1.85), target=(0.46, 0.0, 1.56), ortho=False, lens=54.0)


if __name__ == "__main__":
    main()
