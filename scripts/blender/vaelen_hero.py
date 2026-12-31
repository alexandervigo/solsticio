"""
Solsticio — Vaelen (Inquisidor de Brasa) High-Fidelity Character Armor (Blender CLI)
====================================================================================
100% free Blender 5.x CLI procedural sculpting faithful to:
  - public/portraits/vaelen.webp
  - public/portraits/vaelen_selected.webp

Exports a modular articulated GLB aligned 1:1 with Vaelen's Rig3D pivots in heroes3d.ts:
  Vaelen_Torso, Vaelen_Head, Vaelen_Cape,
  Vaelen_ArmL, Vaelen_ForearmL, Vaelen_ArmR, Vaelen_ForearmR,
  Vaelen_LegL, Vaelen_ShinL, Vaelen_LegR, Vaelen_ShinR

Usage:
  blender --background --python scripts/blender/vaelen_hero.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "vaelen_hero.glb")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(
    name,
    base_color,
    metallic=0.0,
    roughness=0.5,
    bump_scale=55.0,
    bump_strength=0.14,
    coat_weight=0.0,
):
    mat = bpy.data.materials.new(name=name)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs and roughness >= 0.99:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    if "Coat Weight" in bsdf.inputs and coat_weight > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = 0.20
    if bump_strength > 0.0:
        tc = nodes.new("ShaderNodeTexCoord")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 8.0
        noise.inputs["Roughness"].default_value = 0.65
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.004
        links.new(tc.outputs["Object"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_materials():
    # Paleta exacta de public/portraits/vaelen.webp (hierro obsidiana martillado + bronce envejecido + ocre desgastado)
    return {
        "steel_dark": make_pbr_mat(
            "Vaelen_GunmetalIron",
            base_color=(0.046, 0.048, 0.058),
            metallic=0.72,
            roughness=0.36,
            bump_scale=42.0,
            bump_strength=0.22,
        ),
        "steel_edge": make_pbr_mat(
            "Vaelen_ChiseledSteel",
            base_color=(0.088, 0.092, 0.106),
            metallic=0.74,
            roughness=0.26,
            bump_scale=58.0,
            bump_strength=0.14,
            coat_weight=0.16,
        ),
        "bronze": make_pbr_mat(
            "Vaelen_AntiqueBronze",
            base_color=(0.44, 0.29, 0.11),
            metallic=0.74,
            roughness=0.26,
            bump_scale=64.0,
            bump_strength=0.09,
        ),
        "obsidian": make_pbr_mat(
            "Vaelen_UnderArmor",
            base_color=(0.015, 0.016, 0.020),
            metallic=0.10,
            roughness=0.86,
            bump_scale=90.0,
            bump_strength=0.12,
        ),
        "visor_void": make_pbr_mat(
            "Vaelen_VisorVoid",
            base_color=(0.001, 0.001, 0.0015),
            metallic=0.0,
            roughness=1.0,
            bump_strength=0.0,
        ),
        "ochre_cloth": make_pbr_mat(
            "Vaelen_WeatheredOchre",
            base_color=(0.24, 0.165, 0.062),
            metallic=0.02,
            roughness=0.93,
            bump_scale=120.0,
            bump_strength=0.18,
        ),
        "tabard_cloth": make_pbr_mat(
            "Vaelen_SootTabard",
            base_color=(0.018, 0.018, 0.022),
            metallic=0.02,
            roughness=0.94,
            bump_scale=110.0,
            bump_strength=0.16,
        ),
        "leather": make_pbr_mat(
            "Vaelen_DarkLeather",
            base_color=(0.055, 0.030, 0.018),
            metallic=0.05,
            roughness=0.68,
            bump_scale=85.0,
            bump_strength=0.16,
        ),
    }


def make_pivot_empty(name, loc, parent, col):
    empty = bpy.data.objects.new(name, None)
    empty.location = Vector(loc)
    col.objects.link(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def finish_mesh(name, bm, mats, parent, col, sharp_deg=36.0, use_edge_split=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    if isinstance(mats, list):
        for m in mats:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(mats)
    for p in mesh.polygons:
        p.use_smooth = True
    if use_edge_split:
        mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        mod.split_angle = math.radians(sharp_deg)
        mod.use_edge_angle = True
        mod.use_edge_sharp = True
    return obj


def loft_rings(bm, rings, closed_caps=True, mat_idx=0):
    vrings = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(vrings[0])
    for ri in range(len(vrings) - 1):
        r0, r1 = vrings[ri], vrings[ri + 1]
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = mat_idx
    if closed_caps:
        f0 = bm.faces.new(list(reversed(vrings[0])))
        f0.material_index = mat_idx
        f1 = bm.faces.new(vrings[-1])
        f1.material_index = mat_idx


def add_curved_lame(
    bm,
    cx,
    cy,
    cz,
    rx,
    ry,
    height,
    arc_start,
    arc_end,
    thick,
    segs=14,
    point_dip=0.0,
    point_center_frac=0.5,
    mat_idx=0,
):
    """Curved overlapping gothic armor lame with optional pointed chevron dip."""
    ot, ob, it_v, ib_v = [], [], [], []
    center = Vector((cx, cy, cz))
    for i in range(segs + 1):
        f = i / segs
        ang = arc_start + f * (arc_end - arc_start)
        ca, sa = math.cos(ang), math.sin(ang)
        # Gothic chevron dip peaking at point_center_frac
        dist_c = abs(f - point_center_frac) / max(0.01, max(point_center_frac, 1.0 - point_center_frac))
        dip = -point_dip * max(0.0, 1.0 - dist_c) ** 1.4
        ot.append(bm.verts.new(center + Vector((ca * rx * 0.95, sa * ry * 0.95, height * 0.5 + dip * 0.35))))
        ob.append(bm.verts.new(center + Vector((ca * rx * 1.04, sa * ry * 1.04, -height * 0.5 + dip))))
        it_v.append(bm.verts.new(center + Vector((ca * (rx * 0.95 - thick), sa * (ry * 0.95 - thick), height * 0.5 + dip * 0.35))))
        ib_v.append(bm.verts.new(center + Vector((ca * (rx * 1.04 - thick), sa * (ry * 1.04 - thick), -height * 0.5 + dip))))

    for i in range(segs):
        for quad in [
            (ot[i], ob[i], ob[i + 1], ot[i + 1]),
            (it_v[i + 1], ib_v[i + 1], ib_v[i], it_v[i]),
            (it_v[i], ot[i], ot[i + 1], it_v[i + 1]),
            (ob[i], ib_v[i], ib_v[i + 1], ob[i + 1]),
        ]:
            f = bm.faces.new(quad)
            f.material_index = mat_idx
    for quad in [
        (it_v[0], ib_v[0], ob[0], ot[0]),
        (ot[-1], ob[-1], ib_v[-1], it_v[-1]),
    ]:
        f = bm.faces.new(quad)
        f.material_index = mat_idx


def add_filigree_rib(bm, pts, width=0.008, height=0.008, outward_dir=None):
    """Builds a crisp 4-sided raised gothic filigree rib along a 3D polyline."""
    rings = []
    for i, p in enumerate(pts):
        if i < len(pts) - 1:
            tang = (pts[i + 1] - p).normalized()
        else:
            tang = (p - pts[i - 1]).normalized()
        if outward_dir is not None:
            nrm = outward_dir(p)
        else:
            nrm = Vector((p.x, p.y, 0.0)).normalized() if (abs(p.x) + abs(p.y) > 1e-4) else Vector((0, -1, 0))
        side = tang.cross(nrm)
        if side.length < 1e-5:
            side = Vector((1, 0, 0))
        else:
            side.normalize()
        nrm = side.cross(tang).normalized()
        # Taper slightly at ends
        t = i / max(1, len(pts) - 1)
        taper = 0.55 + 0.45 * math.sin(t * math.pi)
        w = width * taper
        h = height * taper
        rings.append(
            [
                p + side * w,
                p + nrm * h,
                p - side * w,
                p - nrm * (h * 0.45),
            ]
        )
    loft_rings(bm, rings, closed_caps=True)


# ---------------------------------------------------------------------------
# 1. HEAD — Fierce Angular Gothic Barbute Helm (faithful to vaelen.webp)
# ---------------------------------------------------------------------------
def build_head(mats, parent, col):
    bm_steel = bmesh.new()
    bm_edge = bmesh.new()
    bm_bronze = bmesh.new()
    bm_dark = bmesh.new()
    bm_void = bmesh.new()

    # Exposed dark armored neck clearly visible between helmet chin and low ochre collar
    neck_rings = []
    for z, r in [(-0.20, 0.092), (-0.12, 0.078), (-0.04, 0.082), (0.04, 0.105)]:
        neck_rings.append([Vector((math.cos((i / 16) * math.tau) * r, math.sin((i / 16) * math.tau) * r, z)) for i in range(16)])
    loft_rings(bm_dark, neck_rings, closed_caps=True)

    # Narrow, Fierce Pointed-Chin Barbute Skull (front = -Y) with subtle flared nape
    helm_prof = [
        (-0.140, 0.078, 0.108, 0.122, 0.24),  # Pointed tapered jaw + flared nape
        (-0.082, 0.114, 0.142, 0.116, 0.16),  # Chiseled cheeks
        (-0.015, 0.132, 0.156, 0.134, 0.10),  # Cheekbone
        (0.036, 0.140, 0.164, 0.146, 0.06),   # Brow ridge
        (0.098, 0.136, 0.154, 0.150, 0.03),   # Upper temple
        (0.156, 0.110, 0.126, 0.134, 0.00),   # Crown slope
        (0.198, 0.056, 0.068, 0.076, 0.00),   # Top dome
        (0.214, 0.010, 0.014, 0.016, 0.00),   # Apex
    ]
    segs = 28
    h_rings = []
    for z, rx, ry_f, ry_b, pinch in helm_prof:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            keel = 1.0 + (0.10 * ((-sa) ** 2.6)) if sa < 0 else 1.0
            x = ca * rx * (1.0 - pinch * max(0.0, -sa))
            y = sa * ry * keel
            ring.append(Vector((x, y, z)))
        h_rings.append(ring)
    loft_rings(bm_steel, h_rings, closed_caps=True)

    # PITCH-BLACK VOID T-VISOR OPENING (zero specular, crisp deep shadow T!)
    # Wide V-angled horizontal eye shadow bar
    add_curved_lame(bm_void, 0.0, -0.009, 0.015, 0.146, 0.180, 0.030, -math.pi * 0.78, -math.pi * 0.22, 0.016, segs=14, point_dip=0.020)
    # Deep vertical T-slit running all the way down to the chin
    add_curved_lame(bm_void, 0.0, -0.012, -0.065, 0.136, 0.182, 0.148, -math.pi * 0.555, -math.pi * 0.445, 0.016, segs=6)

    # Proud Chiseled Cheekplates framing the pitch-black vertical T-slit
    for s in (-1.0, 1.0):
        a0 = -math.pi * 0.442 if s > 0 else -math.pi * 0.80
        a1 = -math.pi * 0.20 if s > 0 else -math.pi * 0.558
        add_curved_lame(
            bm_edge,
            0.0,
            -0.010,
            -0.064,
            0.144,
            0.188,
            0.128,
            a0,
            a1,
            0.016,
            segs=10,
            point_dip=0.022,
            point_center_frac=0.14 if s > 0 else 0.86,
        )
        # Golden-bronze trim tracing the inner vertical edge of each cheekplate (frames the T-slit!)
        t_ang = -math.pi * 0.444 if s > 0 else -math.pi * 0.556
        ca_t, sa_t = math.cos(t_ang), math.sin(t_ang)
        v_trim = [
            Vector((ca_t * 0.148, sa_t * 0.190 - 0.008, -0.006)),
            Vector((ca_t * 0.142, sa_t * 0.188 - 0.008, -0.070)),
            Vector((ca_t * 0.122, sa_t * 0.168 - 0.008, -0.136)),
        ]
        add_filigree_rib(bm_bronze, v_trim, width=0.0048, height=0.0055)
        # Lower eye-slit golden trim rim
        eye_trim = []
        for k in range(7):
            f = k / 6.0
            ang = (-math.pi * 0.444 + f * math.pi * 0.24) if s > 0 else (-math.pi * 0.79 + f * math.pi * 0.234)
            eye_trim.append(Vector((math.cos(ang) * 0.148, math.sin(ang) * 0.190 - 0.008, -0.002 + (0.012 * f if s > 0 else 0.012 * (1.0 - f)))))
        add_filigree_rib(bm_bronze, eye_trim, width=0.0045, height=0.005)
        # Dark recessed breather groove on cheekplate
        cx = s * 0.068
        add_curved_lame(bm_void, cx * 0.25, -0.014, -0.070, 0.145, 0.188, 0.065, (-math.pi * 0.37 if s > 0 else -math.pi * 0.65), (-math.pi * 0.35 if s > 0 else -math.pi * 0.63), 0.008, segs=2)

    # Fierce V-Angled Brow Visor Overhang dipping sharply down over the nose bridge!
    add_curved_lame(bm_edge, 0.0, -0.010, 0.038, 0.150, 0.190, 0.022, -math.pi * 0.82, -math.pi * 0.18, 0.016, segs=16, point_dip=0.026)
    # Matching V-Angled Bronze Brow Filigree Trim
    brow_pts = []
    for i in range(15):
        f = i / 14.0
        ang = -math.pi * 0.80 + f * (math.pi * 0.60)
        ca, sa = math.cos(ang), math.sin(ang)
        dip = -0.026 * (1.0 - abs(f - 0.5) * 2.0) ** 1.3
        brow_pts.append(Vector((ca * 0.153, sa * 0.194 - 0.008, 0.044 + dip)))
    add_filigree_rib(bm_bronze, brow_pts, width=0.006, height=0.0065)

    # Pronounced Sweeping Gothic Dorsal Crest Fin + Bronze Spine Filigree
    crest_pts = [
        Vector((0.0, -0.174, 0.042)),
        Vector((0.0, -0.152, 0.122)),
        Vector((0.0, -0.092, 0.206)),
        Vector((0.0, 0.000, 0.244)),
        Vector((0.0, 0.105, 0.222)),
        Vector((0.0, 0.164, 0.144)),
        Vector((0.0, 0.160, 0.040)),
        Vector((0.0, 0.130, -0.055)),
    ]
    c_rings = []
    for p in crest_pts:
        v_in = (Vector((0.0, 0.0, 0.06)) - p).normalized()
        p_in = p + v_in * 0.042
        c_rings.append([p, p_in + Vector((0.013, 0, 0)), p_in + v_in * 0.010, p_in + Vector((-0.013, 0, 0))])
    loft_rings(bm_edge, c_rings, closed_caps=True)
    add_filigree_rib(bm_bronze, crest_pts[:-1], width=0.005, height=0.006, outward_dir=lambda p: (p - Vector((0, 0, 0.06))).normalized())

    for s in (-1.0, 1.0):
        bmesh.ops.create_icosphere(bm_bronze, subdivisions=2, radius=0.011, matrix=Matrix.Translation(Vector((s * 0.144, -0.025, 0.036))))

    finish_mesh("Head_BarbuteSteel", bm_steel, mats["steel_dark"], parent, col, sharp_deg=34.0)
    finish_mesh("Head_ChiseledPlates", bm_edge, mats["steel_edge"], parent, col, sharp_deg=30.0)
    finish_mesh("Head_BronzeTrim", bm_bronze, mats["bronze"], parent, col, sharp_deg=32.0)
    finish_mesh("Head_NeckArmor", bm_dark, mats["obsidian"], parent, col, sharp_deg=60.0)
    finish_mesh("Head_VisorVoid", bm_void, mats["visor_void"], parent, col, sharp_deg=60.0)


# ---------------------------------------------------------------------------
# 2. TORSO — Dark Hammered Cuirass, Intricate Gothic Filigree, Ochre Mantle, Pointed Tassets
# ---------------------------------------------------------------------------
def build_torso(mats, parent, col):
    bm_steel = bmesh.new()
    bm_edge = bmesh.new()
    bm_bronze = bmesh.new()
    bm_ochre = bmesh.new()
    bm_tabard = bmesh.new()
    bm_leather = bmesh.new()

    # A. Heroic V-Tapered Dark Gunmetal Cuirass with realistic clavicle taper (z = -0.10..0.71)
    cuirass_prof = [
        (-0.10, 0.186, 0.140, 0.136, 0.00),
        (0.02, 0.162, 0.126, 0.122, 0.03),   # Lean narrow knight waist
        (0.16, 0.182, 0.148, 0.134, 0.06),
        (0.32, 0.242, 0.186, 0.160, 0.10),
        (0.48, 0.296, 0.206, 0.176, 0.12),   # Broad sculpted chest
        (0.58, 0.244, 0.160, 0.146, 0.05),   # Clavicle taper (leaves clean seat for cape collar)
        (0.65, 0.168, 0.132, 0.124, 0.00),   # Gorget base
        (0.71, 0.118, 0.112, 0.108, 0.00),   # Neck ring
    ]
    segs = 28
    c_rings = []
    for z, rx, ry_f, ry_b, keel in cuirass_prof:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            k_mod = 1.0 + keel * ((-sa) ** 2.4) if sa < 0 else (1.0 - 0.05 * (sa ** 4))
            ring.append(Vector((ca * rx, sa * ry * k_mod, z)))
        c_rings.append(ring)
    loft_rings(bm_steel, c_rings, closed_caps=True)

    # B. 4 Overlapping Dark Chiseled V-Chevron Faulds with Fine Antique Bronze Edging
    for idx, (zf, rx, ry, h_fauld) in enumerate(
        [
            (0.095, 0.178, 0.150, 0.072),
            (0.175, 0.196, 0.168, 0.078),
            (0.260, 0.224, 0.190, 0.084),
            (0.352, 0.260, 0.214, 0.088),
        ]
    ):
        add_curved_lame(bm_edge, 0.0, -0.004, zf, rx, ry, h_fauld, -math.pi * 0.86, -math.pi * 0.14, 0.014, segs=18, point_dip=0.046)
        # Fine golden filigree border tracing the V-dip bottom edge
        rim_pts = []
        for i in range(17):
            f = i / 16.0
            ang = -math.pi * 0.84 + f * (math.pi * 0.68)
            ca, sa = math.cos(ang), math.sin(ang)
            dip = -0.046 * (1.0 - abs(f - 0.5) * 2.0) ** 1.4
            rim_pts.append(Vector((ca * rx * 1.055, sa * ry * 1.055 - 0.004, zf - h_fauld * 0.48 + dip)))
        add_filigree_rib(bm_bronze, rim_pts, width=0.0055, height=0.006)

    # C. Intricate Gothic Thorny Bronze Sternum Crest (faithful to vaelen.webp!)
    # Central vertical spine
    spine_pts = [
        Vector((0.0, -0.216, 0.26)),
        Vector((0.0, -0.236, 0.36)),
        Vector((0.0, -0.244, 0.46)),
        Vector((0.0, -0.226, 0.56)),
    ]
    add_filigree_rib(bm_bronze, spine_pts, width=0.014, height=0.014, outward_dir=lambda p: Vector((0, -1, 0)))

    # Ornate diamond gothic chest cage + 3 pairs of thorny filigree branches sweeping outward
    for s in (-1.0, 1.0):
        # Upper collar branch
        add_filigree_rib(
            bm_bronze,
            [
                Vector((0.0, -0.236, 0.52)),
                Vector((s * 0.065, -0.234, 0.545)),
                Vector((s * 0.145, -0.205, 0.555)),
                Vector((s * 0.215, -0.155, 0.545)),
            ],
            width=0.009,
            height=0.009,
        )
        # Mid pectoral gothic diamond frame
        add_filigree_rib(
            bm_bronze,
            [
                Vector((0.0, -0.242, 0.51)),
                Vector((s * 0.075, -0.236, 0.44)),
                Vector((s * 0.115, -0.220, 0.46)),
                Vector((s * 0.065, -0.232, 0.37)),
                Vector((0.0, -0.234, 0.31)),
            ],
            width=0.0085,
            height=0.009,
        )
        # Lower diagonal rib flourish
        add_filigree_rib(
            bm_bronze,
            [
                Vector((0.0, -0.238, 0.41)),
                Vector((s * 0.095, -0.224, 0.38)),
                Vector((s * 0.175, -0.185, 0.40)),
            ],
            width=0.007,
            height=0.008,
        )

    # D. Slim, Low Tautly-Wrapped Ochre Collar Scarf sitting 100% OUTSIDE the cuirass clavicle (zero clipping!)
    scarf_segs = 40
    for fold_idx, (zc, rx, ry_f, ry_b, r_rad, r_vert) in enumerate(
        [
            (0.585, 0.272, 0.202, 0.178, 0.014, 0.016),  # Lower fold resting cleanly OVER upper chest
            (0.612, 0.244, 0.184, 0.164, 0.013, 0.015),  # Mid taut fold wrapping collarbone
            (0.638, 0.208, 0.164, 0.150, 0.012, 0.014),  # Upper collar rim (dark neck exposed above!)
        ]
    ):
        coil_rings = []
        for i in range(scarf_segs):
            ang = (i / scarf_segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ry = ry_f if sa < 0 else ry_b
            # Smooth continuous V-drape in front (-Y) toward the central bronze clasp
            drape_z = -0.028 * max(0.0, -sa) ** 1.35 + 0.004 * math.sin(ang * 5.0 + fold_idx * 1.2)
            fold_r = 0.005 * math.sin(ang * 7.0 + fold_idx * 1.6)
            cx = ca * (rx + fold_r)
            cy = sa * (ry + fold_r)
            cz = zc + drape_z
            coil_rings.append(
                [
                    Vector(
                        (
                            cx + ca * math.cos((j / 8.0) * math.tau) * r_rad,
                            cy + sa * math.cos((j / 8.0) * math.tau) * r_rad,
                            cz + math.sin((j / 8.0) * math.tau) * r_vert,
                        )
                    )
                    for j in range(8)
                ]
            )
        vrings = [[bm_ochre.verts.new(p) for p in r] for r in coil_rings]
        nr = len(vrings)
        for ri in range(nr):
            r0 = vrings[ri]
            r1 = vrings[(ri + 1) % nr]
            for j in range(8):
                jn = (j + 1) % 8
                bm_ochre.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    # Small Bronze Diamond Clasp sitting cleanly ON TOP of the ochre collar center
    clasp_steps = [
        (0.578, -0.200, 0.026, 0.022),
        (0.578, -0.218, 0.020, 0.017),
        (0.578, -0.228, 0.008, 0.007),
    ]
    cl_rings = [[Vector((0, y, z + wz)), Vector((wx, y, z)), Vector((0, y, z - wz)), Vector((-wx, y, z))] for z, y, wx, wz in clasp_steps]
    loft_rings(bm_bronze, cl_rings, closed_caps=True)

    # E. Studded Dark Leather Belt + Ornate Gothic Diamond Bronze Buckle
    belt_rings = []
    for z_off, rad_m in [(-0.034, 0.98), (-0.016, 1.03), (0.016, 1.03), (0.034, 0.98)]:
        belt_rings.append(
            [
                Vector((math.cos((i / 28) * math.tau) * 0.184 * rad_m, math.sin((i / 28) * math.tau) * 0.146 * rad_m, 0.025 + z_off))
                for i in range(28)
            ]
        )
    loft_rings(bm_leather, belt_rings, closed_caps=False)
    # Bronze belt studs
    for i in range(10):
        ang = -math.pi * 0.85 + (i / 9.0) * math.pi * 0.70
        if abs(ang + math.pi * 0.5) < 0.22:
            continue
        bmesh.ops.create_icosphere(
            bm_bronze,
            subdivisions=1,
            radius=0.008,
            matrix=Matrix.Translation(Vector((math.cos(ang) * 0.192, math.sin(ang) * 0.153, 0.025))),
        )
    # Ornate Diamond Buckle
    buck_steps = [
        (0.025, -0.140, 0.076, 0.056),
        (0.025, -0.164, 0.064, 0.046),
        (0.025, -0.178, 0.024, 0.018),
    ]
    b_rings = [[Vector((0, y, z + wz)), Vector((wx, y, z)), Vector((0, y, z - wz)), Vector((-wx, y, z))] for z, y, wx, wz in buck_steps]
    loft_rings(bm_bronze, b_rings, closed_caps=True)

    # F. 3-Tier Pointed Gothic Lamellar Hip Tassets (angled outward over thighs like vaelen.webp)
    for side in (-1.0, 1.0):
        a0 = -math.pi * 0.36 if side > 0 else math.pi * 0.66
        a1 = math.pi * 0.34 if side > 0 else math.pi * 1.36
        for tier, (zt, rx, ry, h, dip) in enumerate(
            [
                (-0.055, 0.206, 0.162, 0.110, 0.045),
                (-0.155, 0.236, 0.180, 0.118, 0.058),
                (-0.265, 0.266, 0.198, 0.130, 0.072),
            ]
        ):
            add_curved_lame(bm_steel, 0.0, 0.0, zt, rx, ry, h, a0, a1, 0.015, segs=14, point_dip=dip, point_center_frac=0.5)
            # Crisp bronze gothic rim on every pointed tasset tier
            rim_pts = []
            for k in range(15):
                f = k / 14.0
                ang = a0 + f * (a1 - a0)
                ca, sa = math.cos(ang), math.sin(ang)
                d_v = -dip * max(0.0, 1.0 - abs(f - 0.5) * 2.0) ** 1.4
                rim_pts.append(Vector((ca * rx * 1.05, sa * ry * 1.05, zt - h * 0.48 + d_v)))
            add_filigree_rib(bm_bronze, rim_pts, width=0.006, height=0.0065)

    # G. Deep Soot-Black Pleated Tabard + Twin Ornate Gold-Trimmed Stoles + Tattered Split Hem
    def add_pleated_tabard(bm_t, bm_trim, y_sign, z_top, length, w_top, w_bot):
        nx, nz = 14, 16
        grid = []
        for iz in range(nz + 1):
            v = iz / nz
            row = []
            w = w_top + (w_bot - w_top) * v
            for ix in range(nx + 1):
                u = -1.0 + 2.0 * (ix / nx)
                x = u * w * 0.5
                # Deep tattered gothic swallowtail/pointed hem
                hem_drop = 0.12 * (1.0 - abs(u)) + 0.042 * abs(math.sin(u * 9.5)) * (v ** 2.6)
                z = z_top - v * (length + hem_drop)
                pleat = 0.020 * math.cos(u * math.pi * 3.0) * (0.2 + 0.8 * v)
                flare = 0.060 * (v ** 1.3)
                y = y_sign * (0.142 + flare + pleat)
                row.append(bm_t.verts.new(Vector((x, y, z))))
            grid.append(row)
        for iz in range(nz):
            for ix in range(nx):
                if y_sign < 0:
                    bm_t.faces.new((grid[iz][ix], grid[iz + 1][ix], grid[iz + 1][ix + 1], grid[iz][ix + 1]))
                else:
                    bm_t.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))

        if y_sign < 0:
            for side in (-1.0, 1.0):
                stole_pts = []
                for iz in range(12):
                    v = iz / 11.0
                    w = w_top + (w_bot - w_top) * v
                    xc = side * (w * 0.45)
                    z = z_top - v * (length + 0.04)
                    y = y_sign * (0.150 + 0.060 * (v ** 1.3))
                    stole_pts.append(Vector((xc, y, z)))
                add_filigree_rib(bm_trim, stole_pts, width=0.013, height=0.007, outward_dir=lambda p: Vector((0, -1, 0)))

    add_pleated_tabard(bm_tabard, bm_bronze, -1.0, 0.01, 0.58, 0.21, 0.29)
    add_pleated_tabard(bm_tabard, bm_bronze, 1.0, 0.01, 0.54, 0.23, 0.31)

    finish_mesh("Torso_CuirassSteel", bm_steel, mats["steel_dark"], parent, col, sharp_deg=34.0)
    finish_mesh("Torso_ChevronPlates", bm_edge, mats["steel_edge"], parent, col, sharp_deg=30.0)
    finish_mesh("Torso_BronzeFiligree", bm_bronze, mats["bronze"], parent, col, sharp_deg=32.0)
    finish_mesh("Torso_OchreScarf", bm_ochre, mats["ochre_cloth"], parent, col, sharp_deg=60.0, use_edge_split=False)
    finish_mesh("Torso_Tabard", bm_tabard, mats["tabard_cloth"], parent, col, sharp_deg=60.0, use_edge_split=False)
    finish_mesh("Torso_LeatherBelt", bm_leather, mats["leather"], parent, col, sharp_deg=45.0)


# ---------------------------------------------------------------------------
# 3. CAPE — Heavily Tattered Weathered Ochre Cape with Deep Windswept Folds
# ---------------------------------------------------------------------------
def build_cape(mats, parent, col):
    bm = bmesh.new()
    nu, nv = 32, 26
    w_top = 0.58
    w_bot = 1.56
    length = 1.54
    grid_out, grid_in = [], []
    thick = 0.009

    for iv in range(nv + 1):
        v = iv / nv
        ro, ri = [], []
        w = w_top + (w_bot - w_top) * (v ** 1.12)
        for iu in range(nu + 1):
            u = -1.0 + 2.0 * (iu / nu)
            # Dynamic asymmetric wind sweep toward -X matching vaelen.webp
            wind_x = -0.18 * (v ** 1.65)
            x = u * w * 0.5 + wind_x
            # Deep frayed shredded gothic hem notches (multi-frequency ragged tails)
            tatter = 0.0
            if v > 0.64:
                tf = (v - 0.64) / 0.36
                notch = (
                    abs(math.sin(u * 8.5 + 0.4)) * 0.13
                    + abs(math.sin(u * 19.0 - 0.8)) * 0.075
                    + abs(math.cos(u * 31.0 + 1.1)) * 0.035
                )
                tatter = notch * (tf ** 1.2)
            z = -v * (length - tatter)
            # Deep multi-frequency organic folds
            folds = (
                0.075 * math.sin(u * math.pi * 3.0 + 0.35)
                + 0.036 * math.sin(u * math.pi * 5.5 - 0.6)
                + 0.015 * math.cos(u * math.pi * 9.0)
            ) * (0.10 + 0.90 * (v ** 0.85))
            wrap_y = -0.04 * (u * u) * (1.0 - v * 0.78)
            billow_y = 0.30 * (v ** 1.18)
            y = 0.078 + wrap_y + billow_y + folds
            ro.append(bm.verts.new(Vector((x, y + thick * 0.5, z))))
            ri.append(bm.verts.new(Vector((x, y - thick * 0.5, z))))
        grid_out.append(ro)
        grid_in.append(ri)

    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((grid_out[iv][iu], grid_out[iv][iu + 1], grid_out[iv + 1][iu + 1], grid_out[iv + 1][iu]))
            bm.faces.new((grid_in[iv][iu], grid_in[iv + 1][iu], grid_in[iv + 1][iu + 1], grid_in[iv][iu + 1]))
    for iv in range(nv):
        bm.faces.new((grid_out[iv][0], grid_out[iv + 1][0], grid_in[iv + 1][0], grid_in[iv][0]))
        bm.faces.new((grid_in[iv][-1], grid_in[iv + 1][-1], grid_out[iv + 1][-1], grid_out[iv][-1]))
    for iu in range(nu):
        bm.faces.new((grid_out[-1][iu], grid_out[-1][iu + 1], grid_in[-1][iu + 1], grid_in[-1][iu]))

    finish_mesh("Cape_OchreTattered", bm, mats["ochre_cloth"], parent, col, sharp_deg=65.0, use_edge_split=False)


# ---------------------------------------------------------------------------
# 4. ARMS & FOREARMS — Filigreed Pauldrons, 4 Pointed Lames, Winged Couters & Articulated Gauntlets
# ---------------------------------------------------------------------------
def build_arm_and_forearm(side, mats, arm_parent, forearm_parent, col):
    bm_a_steel = bmesh.new()
    bm_a_bronze = bmesh.new()
    bm_a_dark = bmesh.new()

    # A. Smooth Sculpted Gothic Pauldron Dome
    p_rings = []
    segs = 28
    for z, r, tilt_shift in [
        (-0.072, 0.174, 0.036),
        (-0.012, 0.180, 0.026),
        (0.056, 0.158, 0.012),
        (0.114, 0.106, -0.004),
        (0.148, 0.032, -0.014),
    ]:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            ridge = 1.06 if abs(ca) < 0.22 else 1.0
            x = side * (0.036 + tilt_shift) + ca * r * 0.96
            y = sa * r * 1.12 * ridge
            ring.append(Vector((x, y, z)))
        p_rings.append(ring)
    loft_rings(bm_a_steel, p_rings, closed_caps=True)

    # Raised Gothic Bronze Filigree Ribs arcing cleanly across the pauldron dome (terminating on rim)
    for y_arc in (-0.06, 0.0, 0.06):
        rib_pts = []
        for k in range(11):
            t = k / 10.0
            ang = 0.02 + t * (math.pi * 0.48)
            rx_p = side * (0.048 + math.cos(ang) * 0.178)
            rz_p = -0.058 + math.sin(ang) * 0.204
            ry_p = y_arc * (1.0 - 0.55 * t)
            rib_pts.append(Vector((rx_p, ry_p, rz_p)))
        add_filigree_rib(bm_a_bronze, rib_pts, width=0.0065 if y_arc == 0 else 0.005, height=0.007)

    # Pauldron lower scalloped bronze trim
    a_start = -math.pi * 0.64 if side > 0 else math.pi * 0.36
    a_end = math.pi * 0.64 if side > 0 else math.pi * 1.64
    add_curved_lame(bm_a_bronze, side * 0.062, 0.0, -0.070, 0.178, 0.198, 0.017, a_start, a_end, 0.014, segs=18, point_dip=0.020)

    # B. 4 Pointed Overlapping Gothic Arm Lames cascading down upper arm
    for zl, r in [(-0.115, 0.132), (-0.165, 0.122), (-0.215, 0.112), (-0.265, 0.102)]:
        add_curved_lame(bm_a_steel, side * 0.018, 0.0, zl, r, r * 1.06, 0.052, a_start, a_end, 0.013, segs=16, point_dip=0.022)
        add_curved_lame(bm_a_bronze, side * 0.018, 0.0, zl - 0.023, r * 1.03, r * 1.09, 0.008, a_start, a_end, 0.011, segs=16, point_dip=0.022)

    # Under-sleeve dark gambeson
    u_rings = [[Vector((math.cos((i / 12) * math.tau) * r, math.sin((i / 12) * math.tau) * r, z)) for i in range(12)] for z, r in [(-0.33, 0.064), (-0.18, 0.084), (-0.02, 0.098)]]
    loft_rings(bm_a_dark, u_rings, closed_caps=True)

    tag = "R" if side > 0 else "L"
    finish_mesh(f"Arm{tag}_PauldronSteel", bm_a_steel, mats["steel_dark"], arm_parent, col, sharp_deg=44.0)
    finish_mesh(f"Arm{tag}_BronzeTrim", bm_a_bronze, mats["bronze"], arm_parent, col, sharp_deg=34.0)
    finish_mesh(f"Arm{tag}_Gambeson", bm_a_dark, mats["obsidian"], arm_parent, col, sharp_deg=55.0)

    # --- FOREARM: Winged Diamond Couter + Fluted Vambrace + Articulated Armored Gauntlet ---
    bm_f_steel = bmesh.new()
    bm_f_edge = bmesh.new()
    bm_f_bronze = bmesh.new()
    bm_f_dark = bmesh.new()

    # Winged Gothic Diamond Couter (elbow cop with pointed outer fin)
    couter_steps = [
        (0.00, 0.048, 0.072),
        (0.00, 0.082, 0.066),
        (0.00, 0.116, 0.020),
    ]
    ct_rings = [
        [
            Vector((side * 0.022, yc, zc + rad * 1.25)),
            Vector((side * 0.022 + rad * 0.92, yc * 0.60, zc)),
            Vector((side * 0.022, yc, zc - rad * 1.25)),
            Vector((side * 0.022 - rad * 0.92, yc * 0.60, zc)),
        ]
        for zc, yc, rad in couter_steps
    ]
    loft_rings(bm_f_edge, ct_rings, closed_caps=True)

    # Lean Fluted Vambrace
    v_rings = []
    for z, rx, ry in [(0.01, 0.072, 0.076), (-0.12, 0.064, 0.070), (-0.25, 0.048, 0.054)]:
        v_rings.append(
            [
                Vector((math.cos((i / 14) * math.tau) * rx * (1.07 if i % 7 == 0 else 1.0), math.sin((i / 14) * math.tau) * ry * (1.07 if i % 7 == 0 else 1.0), z))
                for i in range(14)
            ]
        )
    loft_rings(bm_f_steel, v_rings, closed_caps=True)

    # Bronze gothic wrist cuff + forearm trim line
    cuff_rings = [
        [Vector((math.cos((i / 14) * math.tau) * rad, math.sin((i / 14) * math.tau) * rad, -0.245 + zo)) for i in range(14)]
        for zo, rad in [(-0.012, 0.052), (0.0, 0.060), (0.012, 0.052)]
    ]
    loft_rings(bm_f_bronze, cuff_rings, closed_caps=False)

    # Articulated Armored Gauntlet (palm + metacarpal plate + 4 sculpted armored finger lames + thumb)
    palm_rings = [
        [Vector((math.cos((i / 10) * math.tau) * 0.040, math.sin((i / 10) * math.tau) * 0.048 - 0.008, -0.252)) for i in range(10)],
        [Vector((math.cos((i / 10) * math.tau) * 0.044, math.sin((i / 10) * math.tau) * 0.052 - 0.014, -0.312)) for i in range(10)],
        [Vector((math.cos((i / 10) * math.tau) * 0.036, math.sin((i / 10) * math.tau) * 0.040 - 0.018, -0.340)) for i in range(10)],
    ]
    loft_rings(bm_f_dark, palm_rings, closed_caps=True)
    add_curved_lame(bm_f_edge, side * 0.008, -0.014, -0.295, 0.048, 0.056, 0.062, a_start, a_end, 0.010, segs=8, point_dip=0.012)
    # 4 Articulated armored fingers slightly curled in combat readiness
    for fi in range(4):
        fy = -0.038 + fi * 0.020
        f_rings = [
            [Vector((side * 0.016 + math.cos((j / 6) * math.tau) * 0.011, fy + math.sin((j / 6) * math.tau) * 0.009, -0.334)) for j in range(6)],
            [Vector((side * 0.010 + math.cos((j / 6) * math.tau) * 0.010, fy + math.sin((j / 6) * math.tau) * 0.008, -0.368)) for j in range(6)],
            [Vector((-side * 0.004 + math.cos((j / 6) * math.tau) * 0.008, fy + math.sin((j / 6) * math.tau) * 0.007, -0.396)) for j in range(6)],
        ]
        loft_rings(bm_f_edge, f_rings, closed_caps=True)

    finish_mesh(f"Forearm{tag}_VambraceSteel", bm_f_steel, mats["steel_dark"], forearm_parent, col, sharp_deg=34.0)
    finish_mesh(f"Forearm{tag}_CouterGauntlet", bm_f_edge, mats["steel_edge"], forearm_parent, col, sharp_deg=30.0)
    finish_mesh(f"Forearm{tag}_BronzeCuff", bm_f_bronze, mats["bronze"], forearm_parent, col, sharp_deg=35.0)
    finish_mesh(f"Forearm{tag}_Palm", bm_f_dark, mats["obsidian"], forearm_parent, col, sharp_deg=45.0)


# ---------------------------------------------------------------------------
# 5. LEGS & SHINS — Lean Cuisses, Winged Gothic Poleyns, Chiseled Greaves & 3-Lame Sabatons
# ---------------------------------------------------------------------------
def build_leg_and_shin(side, mats, leg_parent, shin_parent, col):
    tag = "R" if side > 0 else "L"
    bm_l_steel = bmesh.new()
    bm_l_bronze = bmesh.new()

    t_rings = []
    for z, rx, ry in [(0.02, 0.102, 0.108), (-0.14, 0.112, 0.118), (-0.30, 0.098, 0.104), (-0.43, 0.086, 0.092)]:
        t_rings.append(
            [
                Vector((math.cos((i / 16) * math.tau) * rx, math.sin((i / 16) * math.tau) * ry * (1.08 if math.sin((i / 16) * math.tau) < -0.75 else 1.0), z))
                for i in range(16)
            ]
        )
    loft_rings(bm_l_steel, t_rings, closed_caps=True)
    add_curved_lame(bm_l_bronze, 0.0, 0.0, -0.37, 0.100, 0.108, 0.015, -math.pi * 0.88, -math.pi * 0.12, 0.011, segs=12, point_dip=0.016)

    finish_mesh(f"Leg{tag}_CuisseSteel", bm_l_steel, mats["steel_dark"], leg_parent, col, sharp_deg=34.0)
    finish_mesh(f"Leg{tag}_BronzeTrim", bm_l_bronze, mats["bronze"], leg_parent, col, sharp_deg=35.0)

    # --- SHIN: Winged Gothic Poleyn + Chiseled Greave + 3-Lame Segmented Sabaton ---
    bm_s_steel = bmesh.new()
    bm_s_edge = bmesh.new()
    bm_s_bronze = bmesh.new()

    # Winged Gothic Diamond Poleyn with bronze border
    pol_steps = [
        (0.00, -0.090, 0.102, 0.126),
        (0.00, -0.132, 0.078, 0.096),
        (0.00, -0.168, 0.014, 0.020),
    ]
    pol_rings = [[Vector((0, yc, zc + wz)), Vector((wx, yc * 0.72, zc)), Vector((0, yc, zc - wz)), Vector((-wx, yc * 0.72, zc))] for zc, yc, wx, wz in pol_steps]
    loft_rings(bm_s_edge, pol_rings, closed_caps=True)
    # Bronze diamond outline on poleyn
    add_filigree_rib(
        bm_s_bronze,
        [Vector((0, -0.105, 0.118)), Vector((0.088, -0.095, 0.0)), Vector((0, -0.105, -0.118)), Vector((-0.088, -0.095, 0.0)), Vector((0, -0.105, 0.118))],
        width=0.006,
        height=0.007,
        outward_dir=lambda p: Vector((0, -1, 0)),
    )

    # Contoured Anatomical Greave with sharp front ridge
    g_rings = []
    for z, rx, ry in [(0.02, 0.084, 0.090), (-0.12, 0.092, 0.100), (-0.28, 0.074, 0.082), (-0.41, 0.060, 0.068)]:
        g_rings.append(
            [
                Vector((math.cos((i / 16) * math.tau) * rx, math.sin((i / 16) * math.tau) * ry * (1.14 if math.sin((i / 16) * math.tau) < -0.82 else 1.0), z))
                for i in range(16)
            ]
        )
    loft_rings(bm_s_steel, g_rings, closed_caps=True)

    # 3-Lame Segmented Armored Sabaton (overlapping gothic boot plates like vaelen.webp!)
    sab_steps = [
        (0.06, -0.410, 0.064, 0.044),
        (-0.04, -0.414, 0.070, 0.046),
        (-0.13, -0.425, 0.065, 0.036),
        (-0.22, -0.436, 0.046, 0.022),
        (-0.29, -0.445, 0.010, 0.008),
    ]
    sab_rings = []
    for y, z, rx, rz in sab_steps:
        sab_rings.append([Vector((math.cos((i / 12) * math.tau) * rx, y, max(-0.452, z + math.sin((i / 12) * math.tau) * rz))) for i in range(12)])
    loft_rings(bm_s_edge, sab_rings, closed_caps=True)
    # 3 Overlapping Bronze-Edged Toe Ribs across the sabaton instep
    for y_rib, z_rib, w_rib in [(-0.07, -0.376, 0.068), (-0.14, -0.392, 0.062), (-0.21, -0.414, 0.046)]:
        rib_pts = [Vector((-w_rib, y_rib + 0.02, -0.44)), Vector((-w_rib * 0.6, y_rib, z_rib)), Vector((0.0, y_rib - 0.012, z_rib + 0.008)), Vector((w_rib * 0.6, y_rib, z_rib)), Vector((w_rib, y_rib + 0.02, -0.44))]
        add_filigree_rib(bm_s_bronze, rib_pts, width=0.0055, height=0.006, outward_dir=lambda p: Vector((0, -0.5, 0.85)).normalized())

    finish_mesh(f"Shin{tag}_GreaveSteel", bm_s_steel, mats["steel_dark"], shin_parent, col, sharp_deg=32.0)
    finish_mesh(f"Shin{tag}_PoleynSabaton", bm_s_edge, mats["steel_edge"], shin_parent, col, sharp_deg=30.0)
    finish_mesh(f"Shin{tag}_BronzeTrim", bm_s_bronze, mats["bronze"], shin_parent, col, sharp_deg=35.0)


def build_vaelen_full(mats, col):
    root = make_pivot_empty("Vaelen_Root", (0, 0, 0), None, col)

    torso = make_pivot_empty("Vaelen_Torso", (0.0, 0.0, 0.90), root, col)
    head = make_pivot_empty("Vaelen_Head", (0.0, -0.02, 0.86), torso, col)
    cape = make_pivot_empty("Vaelen_Cape", (0.0, 0.14, 0.64), torso, col)

    arm_l = make_pivot_empty("Vaelen_ArmL", (-0.31, 0.0, 0.56), torso, col)
    forearm_l = make_pivot_empty("Vaelen_ForearmL", (0.0, 0.0, -0.32), arm_l, col)
    arm_r = make_pivot_empty("Vaelen_ArmR", (0.31, 0.0, 0.56), torso, col)
    forearm_r = make_pivot_empty("Vaelen_ForearmR", (0.0, 0.0, -0.32), arm_r, col)

    leg_l = make_pivot_empty("Vaelen_LegL", (-0.145, 0.0, 0.88), root, col)
    shin_l = make_pivot_empty("Vaelen_ShinL", (0.0, 0.0, -0.43), leg_l, col)
    leg_r = make_pivot_empty("Vaelen_LegR", (0.145, 0.0, 0.88), root, col)
    shin_r = make_pivot_empty("Vaelen_ShinR", (0.0, 0.0, -0.43), leg_r, col)

    build_head(mats, head, col)
    build_torso(mats, torso, col)
    build_cape(mats, cape, col)
    build_arm_and_forearm(-1.0, mats, arm_l, forearm_l, col)
    build_arm_and_forearm(1.0, mats, arm_r, forearm_r, col)
    build_leg_and_shin(-1.0, mats, leg_l, shin_l, col)
    build_leg_and_shin(1.0, mats, leg_r, shin_r, col)

    return root


def export_glb(root, filepath):
    bpy.ops.object.select_all(action="DESELECT")

    def select_tree(obj):
        obj.select_set(True)
        for ch in obj.children:
            select_tree(ch)

    select_tree(root)
    bpy.context.view_layer.objects.active = root

    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    for obj in bpy.context.selected_objects:
        if obj.type == "MESH":
            eo = obj.evaluated_get(depsgraph)
            me = eo.to_mesh()
            me.calc_loop_triangles()
            total_tris += len(me.loop_triangles)
            eo.to_mesh_clear()

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOLSTICIO BLENDER CLI] Exported Vaelen GLB: {filepath} | Tris: {total_tris} | Size: {kb:.1f} KB")
    return total_tris, kb


def setup_studio_and_render(col):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.22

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

    add_light("Key_Ember", (2.2, -2.5, 2.5), (0.0, 0.0, 1.15), energy=380.0, color=(1.0, 0.83, 0.60), size=1.7)
    add_light("Rim_Moon", (-2.2, 2.4, 2.3), (0.0, 0.0, 1.2), energy=310.0, color=(0.60, 0.78, 1.0), size=1.9)
    add_light("Fill_Soft", (-1.4, -3.2, 1.0), (0.0, 0.0, 1.05), energy=95.0, color=(0.86, 0.88, 0.96), size=2.8)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename, loc, target, lens=48.0):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam_data.type = "PERSP"
        cam_data.lens = lens
        out_path = os.path.join(OUT_RENDER_DIR, filename)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[SOLSTICIO BLENDER CLI] Rendered: {out_path}")

    shoot("vaelen_hero_after_34.png", loc=(1.85, -3.55, 1.30), target=(0.0, 0.0, 1.02), lens=44.0)
    shoot("vaelen_hero_after_bust.png", loc=(0.68, -1.85, 1.66), target=(0.0, 0.0, 1.56), lens=52.0)
    shoot("vaelen_hero_after_back.png", loc=(-1.90, 3.45, 1.38), target=(0.0, 0.0, 1.02), lens=44.0)


def main():
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    root = build_vaelen_full(mats, col)
    export_glb(root, OUT_GLB)
    setup_studio_and_render(col)


if __name__ == "__main__":
    main()
