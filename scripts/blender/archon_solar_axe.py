"""
Solsticio — Gran Hacha Solar del Arconte del Solsticio (Blender CLI Generator)
==============================================================================
100% free, headless Blender Python (bpy + bmesh) pipeline.
Builds a high-craft Ash & Cinder gothic-alchemical great-axe with:
  - True 3D V-grind / hollow-grind crescent blade (not flat extrusions)
  - Recessed fuller groove, burnished cutting edge, and subtle combat nicks
  - Sculpted riveted socket + gothic rear counter-beak
  - Integrated half-sun medallion + 9 diamond-section sun rays on both faces
  - Octagonal fluted haft, helical leather grip wraps, gothic collars, pommel & crown spike
  - Exports game-ready GLB aligned to Solsticio's weaponPivot (+Y shaft, +X blade)
  - Renders 3 studio QA shots (side orthographic, 3/4 close-up, isometric)

Usage:
  blender --background --python scripts/blender/archon_solar_axe.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "archon_solar_axe.glb")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene Cleanup
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Ash & Cinder PBR Materials (Calibrated for dark cathedral lighting)
# ---------------------------------------------------------------------------
def make_pbr_material(
    name,
    base_color,
    metallic=0.0,
    roughness=0.5,
    bump_scale=45.0,
    bump_strength=0.08,
    emission_color=None,
    emission_strength=0.0,
    coat_weight=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (500, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if "Coat Weight" in bsdf.inputs and coat_weight > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = 0.18

    if emission_color is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Subtle procedural micro-surface variation (renders cleanly in Cycles;
    # glTF exporter preserves the base PBR scalar values cleanly)
    if bump_strength > 0.0:
        tex_coord = nodes.new("ShaderNodeTexCoord")
        tex_coord.location = (-520, -140)
        noise = nodes.new("ShaderNodeTexNoise")
        noise.location = (-300, -140)
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.58

        bump = nodes.new("ShaderNodeBump")
        bump.location = (-60, -180)
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.004

        links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_materials():
    # Paleta Ash & Cinder (hierro oscuro forjado + filo bruñido + bronce envejecido)
    return {
        "forged_iron": make_pbr_material(
            "Mat_ForgedIron",
            base_color=(0.085, 0.092, 0.118),
            metallic=0.73,
            roughness=0.36,
            bump_scale=48.0,
            bump_strength=0.16,
        ),
        "dark_fuller": make_pbr_material(
            "Mat_DarkFuller",
            base_color=(0.032, 0.035, 0.048),
            metallic=0.66,
            roughness=0.50,
            bump_scale=68.0,
            bump_strength=0.18,
        ),
        "honed_edge": make_pbr_material(
            "Mat_HonedEdge",
            base_color=(0.56, 0.54, 0.50),
            metallic=0.75,
            roughness=0.15,
            bump_scale=110.0,
            bump_strength=0.04,
            coat_weight=0.30,
        ),
        "aged_bronze": make_pbr_material(
            "Mat_AgedBronze",
            base_color=(0.46, 0.30, 0.12),
            metallic=0.74,
            roughness=0.27,
            bump_scale=55.0,
            bump_strength=0.09,
        ),
        "leather_grip": make_pbr_material(
            "Mat_LeatherGrip",
            base_color=(0.065, 0.038, 0.026),
            metallic=0.04,
            roughness=0.76,
            bump_scale=90.0,
            bump_strength=0.18,
        ),
        "solar_ember": make_pbr_material(
            "Mat_SolarEmber",
            base_color=(0.88, 0.44, 0.12),
            metallic=0.15,
            roughness=0.20,
            bump_strength=0.0,
            emission_color=(0.95, 0.48, 0.12),
            emission_strength=2.6,
        ),
    }


# ---------------------------------------------------------------------------
# Geometry Helpers
# ---------------------------------------------------------------------------
def finalize_mesh_object(name, bm, mat, collection, smooth=True, sharp_angle_deg=38.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if mat is not None:
        if isinstance(mat, list):
            for m in mat:
                obj.data.materials.append(m)
        else:
            obj.data.materials.append(mat)

    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
        # Edge Split modifier gives crisp chiseled hard-surface edges in both Cycles and glTF
        mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        mod.split_angle = math.radians(sharp_angle_deg)
        mod.use_edge_angle = True
        mod.use_edge_sharp = True

    return obj


def build_lofted_ring_mesh(bm, rings, closed_caps=True):
    """Loft a list of rings (each ring is a list of Vector) into quad strips."""
    vert_rings = []
    for ring in rings:
        vert_rings.append([bm.verts.new(p) for p in ring])

    n_seg = len(vert_rings[0])
    for r in range(len(vert_rings) - 1):
        r0 = vert_rings[r]
        r1 = vert_rings[r + 1]
        for i in range(n_seg):
            j = (i + 1) % n_seg
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))

    if closed_caps:
        bm.faces.new(list(reversed(vert_rings[0])))
        bm.faces.new(vert_rings[-1])


# ---------------------------------------------------------------------------
# 1. Octagonal Fluted Haft (Asta Forjada)
# ---------------------------------------------------------------------------
def build_haft(mats, col):
    bm = bmesh.new()
    # Profile along Z: (z, rx, ry, flute_depth)
    profile = [
        (-0.80, 0.044, 0.044, 0.002),
        (-0.62, 0.050, 0.050, 0.003),
        (-0.20, 0.044, 0.046, 0.003),
        (0.25, 0.046, 0.048, 0.003),
        (0.85, 0.048, 0.052, 0.004),
        (1.12, 0.056, 0.058, 0.002),
        (1.56, 0.062, 0.062, 0.000),
        (2.02, 0.054, 0.056, 0.002),
        (2.12, 0.044, 0.044, 0.000),
    ]
    segs = 16  # 8 primary octagonal flats + 8 fluted mid-vertices
    rings = []
    for z, rx, ry, flute in profile:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau + math.pi / 8.0
            r_mod = 1.0 - (flute / max(rx, 0.001)) if (i % 2 == 1) else 1.0
            ring.append(Vector((math.cos(ang) * rx * r_mod, math.sin(ang) * ry * r_mod, z)))
        rings.append(ring)

    build_lofted_ring_mesh(bm, rings, closed_caps=True)
    return finalize_mesh_object("Axe_Haft", bm, mats["forged_iron"], col, smooth=True, sharp_angle_deg=36.0)


# ---------------------------------------------------------------------------
# 2. Helical Leather Grip Wraps
# ---------------------------------------------------------------------------
def build_leather_grips(mats, col):
    bm = bmesh.new()
    grip_zones = [(-0.56, 0.16, 11), (0.48, 0.96, 8)]
    segs = 16

    for z_start, z_end, turns in grip_zones:
        dz = (z_end - z_start) / turns
        for t in range(turns):
            zc = z_start + (t + 0.5) * dz
            band_h = dz * 0.44
            # Slight diagonal tilt for wrapped leather look
            tilt = 0.011
            sub_rings = [
                (-band_h, 0.046),
                (-band_h * 0.55, 0.055),
                (band_h * 0.55, 0.056),
                (band_h, 0.046),
            ]
            rings = []
            for z_off, rad in sub_rings:
                ring = []
                for i in range(segs):
                    ang = (i / segs) * math.tau
                    # Slight overlap seam bump
                    seam = 0.002 * math.sin(ang + t * 1.1)
                    z_skew = math.sin(ang) * tilt
                    ring.append(
                        Vector(
                            (
                                math.cos(ang) * (rad + seam),
                                math.sin(ang) * (rad + seam),
                                zc + z_off + z_skew,
                            )
                        )
                    )
                rings.append(ring)
            build_lofted_ring_mesh(bm, rings, closed_caps=False)

    return finalize_mesh_object("Axe_LeatherGrips", bm, mats["leather_grip"], col, smooth=True, sharp_angle_deg=48.0)


# ---------------------------------------------------------------------------
# 3. Gothic Sculpted Collars, Pommel & Crown Spear Tip
# ---------------------------------------------------------------------------
def build_bronze_fittings(mats, col):
    bm = bmesh.new()

    # A. Sculpted gothic collars along the shaft
    collar_positions = [-0.62, 0.21, 0.44, 1.01, 1.14, 1.98]
    segs = 16
    for zc in collar_positions:
        is_socket_collar = zc > 1.05
        r_base = 0.068 if is_socket_collar else 0.056
        r_peak = 0.084 if is_socket_collar else 0.069
        h = 0.046 if is_socket_collar else 0.032
        prof = [
            (-h, r_base * 0.88),
            (-h * 0.6, r_base),
            (0.0, r_peak),
            (h * 0.6, r_base),
            (h, r_base * 0.88),
        ]
        rings = []
        for z_off, rad in prof:
            ring = []
            for i in range(segs):
                ang = (i / segs) * math.tau
                # Gothic ribbed ridge on every 2nd vertex
                rib = 1.045 if (i % 2 == 0 and abs(z_off) < 0.005) else 1.0
                ring.append(Vector((math.cos(ang) * rad * rib, math.sin(ang) * rad * rib, zc + z_off)))
            rings.append(ring)
        build_lofted_ring_mesh(bm, rings, closed_caps=True)

    # B. Multi-tiered Gothic Pommel (z = -0.78 down to -1.10)
    pommel_prof = [
        (-0.78, 0.054),
        (-0.84, 0.078),
        (-0.90, 0.092),
        (-0.96, 0.072),
        (-1.02, 0.042),
        (-1.12, 0.004),
    ]
    p_rings = []
    for z, rad in pommel_prof:
        ring = []
        for i in range(8):
            ang = (i / 8.0) * math.tau + math.pi / 8.0
            rib = 1.12 if (i % 2 == 0 and -0.97 < z < -0.83) else 1.0
            ring.append(Vector((math.cos(ang) * rad * rib, math.sin(ang) * rad * rib, z)))
        p_rings.append(ring)
    build_lofted_ring_mesh(bm, p_rings, closed_caps=True)

    # C. Top Crown Finial Spear-Tip (4-sided hollow-ground diamond spire, z = 2.08..2.62)
    spire_prof = [
        (2.06, 0.068, 0.068),
        (2.14, 0.095, 0.082),
        (2.22, 0.062, 0.052),
        (2.38, 0.046, 0.032),
        (2.62, 0.003, 0.003),
    ]
    s_rings = []
    for z, rx, ry in spire_prof:
        ring = []
        for i in range(8):
            ang = (i / 8.0) * math.tau
            # Hollow-ground diamond cross section
            indent = 0.72 if (i % 2 == 1) else 1.08
            ring.append(Vector((math.cos(ang) * rx * indent, math.sin(ang) * ry * indent, z)))
        s_rings.append(ring)
    build_lofted_ring_mesh(bm, s_rings, closed_caps=True)

    return finalize_mesh_object("Axe_BronzeFittings", bm, mats["aged_bronze"], col, smooth=True, sharp_angle_deg=34.0)


# ---------------------------------------------------------------------------
# 4. Monumental Crescent Blade — True 3D V-Grind / Hollow-Grind Profile
# ---------------------------------------------------------------------------
def blade_inner_curve(t):
    """Socket/spine attachment curve (t in [-1, 1], center at z=1.56)."""
    z = 1.56 + t * 0.44
    x = 0.055 + 0.03 * (t * t)
    return x, z


def blade_outer_curve(t, include_nicks=False):
    """Sweeping gothic bearded-axe crescent cutting edge (t in [-1, 1])."""
    # Classic dark-fantasy crescent: widest at center, sweeping into sharp upper/lower horns
    ang = t * math.radians(52.0)
    z = 1.56 + math.sin(ang) * 1.02 + (0.04 * (t ** 3))
    x = 0.24 + math.cos(ang) * 1.08
    # Pull tips slightly forward into wicked gothic points
    if abs(t) > 0.78:
        tip_f = (abs(t) - 0.78) / 0.22
        x += 0.06 * tip_f * tip_f
    # Two subtle authentic battle nicks ONLY on the razor outer edge
    if include_nicks:
        for nick_t, depth in [(0.34, 0.024), (-0.48, 0.020)]:
            d = abs(t - nick_t)
            if d < 0.032:
                x -= depth * (1.0 - d / 0.032)
    return x, z


def build_crescent_blade(mats, col):
    """
    Constructs a true 3D forged blade with 7 cross-sectional stations from socket to edge:
      u=0: Socket root (thickest, y = ±0.046)
      u=1: Inner bevel shoulder (y = ±0.038)
      u=2: Fuller groove inner wall (y = ±0.022)  -> Mat_DarkFuller
      u=3: Fuller groove outer wall (y = ±0.024)  -> Mat_DarkFuller
      u=4: Primary bevel ridge (y = ±0.030)       -> Mat_ForgedIron
      u=5: Honed edge bevel start (y = ±0.017)    -> Mat_HonedEdge
      u=6: Razor cutting edge (y = ±0.0018)       -> Mat_HonedEdge
    """
    bm = bmesh.new()
    n_t = 36

    # (u_frac, half_thickness_center, tip_taper_mult)
    stations = [
        (0.00, 0.048, 0.55),
        (0.18, 0.038, 0.52),
        (0.36, 0.020, 0.55),  # Fuller valley
        (0.56, 0.022, 0.55),  # Fuller valley outer
        (0.72, 0.029, 0.48),  # Primary ridge
        (0.84, 0.017, 0.42),  # Start of honed silver edge
        (1.00, 0.002, 0.40),  # Razor edge
    ]
    n_u = len(stations)

    # Build grid of front (+Y) and back (-Y) vertices
    front_grid = []
    back_grid = []
    for it in range(n_t + 1):
        t = -1.0 + 2.0 * (it / n_t)
        x0, z0 = blade_inner_curve(t)
        x1_clean, z1_clean = blade_outer_curve(t, include_nicks=False)
        x1_nick, z1_nick = blade_outer_curve(t, include_nicks=True)
        # Concave gothic top/bottom neck sweep
        edge_taper = 1.0 - 0.52 * (t * t)

        f_row = []
        b_row = []
        for iu, (u, h_thick, tip_mult) in enumerate(stations):
            x1 = x1_nick if u >= 0.99 else x1_clean
            z1 = z1_nick if u >= 0.99 else z1_clean
            # Non-linear curve from socket to outer horns so top/bottom edges scoop gracefully
            x = x0 + (x1 - x0) * u
            z_scoop = 0.0
            if u > 0.05 and u < 0.98:
                # Subtle gothic concavity on the upper and lower cheeks
                z_scoop = -math.copysign(1.0, t) * (t * t) * 0.14 * math.sin(u * math.pi)
            z = z0 + (z1 - z0) * u + z_scoop

            half_y = h_thick * (tip_mult + (1.0 - tip_mult) * edge_taper)
            f_row.append(bm.verts.new(Vector((x, half_y, z))))
            b_row.append(bm.verts.new(Vector((x, -half_y, z))))
        front_grid.append(f_row)
        back_grid.append(b_row)

    # Material indices: 0 = forged_iron, 1 = dark_fuller, 2 = honed_edge
    def mat_idx_for_strip(iu):
        if iu in (2,):
            return 1  # recessed fuller groove
        if iu >= 5:
            return 2  # honed bright steel cutting edge
        return 0  # forged dark iron body

    # Front (+Y) and Back (-Y) faces
    for it in range(n_t):
        for iu in range(n_u - 1):
            mi = mat_idx_for_strip(iu)
            f1 = bm.faces.new(
                (
                    front_grid[it][iu],
                    front_grid[it][iu + 1],
                    front_grid[it + 1][iu + 1],
                    front_grid[it + 1][iu],
                )
            )
            f1.material_index = mi

            f2 = bm.faces.new(
                (
                    back_grid[it][iu],
                    back_grid[it + 1][iu],
                    back_grid[it + 1][iu + 1],
                    back_grid[it][iu + 1],
                )
            )
            f2.material_index = mi

    # Close cutting edge (iu = n_u - 1) and socket root (iu = 0)
    for it in range(n_t):
        fe = bm.faces.new(
            (
                front_grid[it][-1],
                back_grid[it][-1],
                back_grid[it + 1][-1],
                front_grid[it + 1][-1],
            )
        )
        fe.material_index = 2

        fr = bm.faces.new(
            (
                back_grid[it][0],
                front_grid[it][0],
                front_grid[it + 1][0],
                back_grid[it + 1][0],
            )
        )
        fr.material_index = 0

    # Close top (it = n_t) and bottom (it = 0) gothic cheek rims
    for iu in range(n_u - 1):
        mi = 2 if iu >= 5 else 0
        ft = bm.faces.new(
            (
                front_grid[n_t][iu],
                front_grid[n_t][iu + 1],
                back_grid[n_t][iu + 1],
                back_grid[n_t][iu],
            )
        )
        ft.material_index = mi

        fb = bm.faces.new(
            (
                back_grid[0][iu],
                back_grid[0][iu + 1],
                front_grid[0][iu + 1],
                front_grid[0][iu],
            )
        )
        fb.material_index = mi

    blade_mats = [mats["forged_iron"], mats["dark_fuller"], mats["honed_edge"]]
    return finalize_mesh_object("Axe_CrescentBlade", bm, blade_mats, col, smooth=True, sharp_angle_deg=26.0)


# ---------------------------------------------------------------------------
# 5. Riveted Socket + Gothic Rear Counter-Beak (-X balance spike)
# ---------------------------------------------------------------------------
def build_socket_and_beak(mats, col):
    bm_iron = bmesh.new()
    bm_bronze = bmesh.new()

    # Heavy faceted socket sleeve hugging the shaft (z = 1.15..1.97)
    sock_prof = [
        (1.14, 0.072, 0.068),
        (1.24, 0.082, 0.074),
        (1.56, 0.090, 0.078),
        (1.88, 0.082, 0.074),
        (1.98, 0.072, 0.068),
    ]
    rings = []
    for z, rx, ry in sock_prof:
        ring = []
        for i in range(8):
            ang = (i / 8.0) * math.tau + math.pi / 8.0
            ring.append(Vector((math.cos(ang) * rx, math.sin(ang) * ry, z)))
        rings.append(ring)
    build_lofted_ring_mesh(bm_iron, rings, closed_caps=True)

    # Gothic rear counter-beak (-X side, curving slightly downward like a Lucerne/Dark Souls halberd beak)
    beak_steps = [
        (-0.04, 1.56, 0.054, 0.145),
        (-0.14, 1.55, 0.042, 0.095),
        (-0.26, 1.52, 0.028, 0.055),
        (-0.38, 1.46, 0.015, 0.026),
        (-0.48, 1.37, 0.003, 0.005),
    ]
    beak_rings = []
    for x, z, hy, hz in beak_steps:
        # Diamond-beveled beak cross-section
        beak_rings.append(
            [
                Vector((x, 0.0, z + hz)),
                Vector((x, hy, z)),
                Vector((x, 0.0, z - hz)),
                Vector((x, -hy, z)),
            ]
        )
    build_lofted_ring_mesh(bm_iron, beak_rings, closed_caps=True)

    # 6 Bronze rivets along the socket cheeks (3 on +Y, 3 on -Y)
    for z_riv in (1.28, 1.56, 1.84):
        for y_sign in (-1.0, 1.0):
            m_pos = Matrix.Translation(Vector((-0.02, y_sign * 0.076, z_riv)))
            bmesh.ops.create_icosphere(bm_bronze, subdivisions=2, radius=0.016, matrix=m_pos)

    o_iron = finalize_mesh_object("Axe_SocketBeak", bm_iron, mats["forged_iron"], col, smooth=True, sharp_angle_deg=35.0)
    o_rivets = finalize_mesh_object("Axe_SocketRivets", bm_bronze, mats["aged_bronze"], col, smooth=True, sharp_angle_deg=45.0)
    return o_iron, o_rivets


# ---------------------------------------------------------------------------
# 6. Integrated Solar Medallion, 9 Sculpted Diamond Sun Rays & Filigree Arc
# ---------------------------------------------------------------------------
def build_solar_ornaments(mats, col):
    bm_bronze = bmesh.new()
    bm_ember = bmesh.new()

    cx, cz = 0.09, 1.56

    # A. Stepped Half-Sun Medallion Hub on both sides (±Y)
    for y_sign in (-1.0, 1.0):
        # Concentric beveled half-disk
        n_arc = 16
        r_outer = 0.23
        r_mid = 0.165
        y_base = y_sign * 0.036
        y_step1 = y_sign * 0.068
        y_step2 = y_sign * 0.084

        # Build half-cylinder rings from -90 deg to +90 deg (+X side)
        arc_pts_outer_base = []
        arc_pts_outer_top = []
        arc_pts_mid_top = []
        for i in range(n_arc + 1):
            ang = -math.pi * 0.5 + (i / n_arc) * math.pi
            ca, sa = math.cos(ang), math.sin(ang)
            arc_pts_outer_base.append(bm_bronze.verts.new(Vector((cx + ca * r_outer, y_base, cz + sa * r_outer))))
            arc_pts_outer_top.append(bm_bronze.verts.new(Vector((cx + ca * (r_outer - 0.018), y_step1, cz + sa * (r_outer - 0.018)))))
            arc_pts_mid_top.append(bm_bronze.verts.new(Vector((cx + ca * r_mid, y_step2, cz + sa * r_mid))))

        center_v = bm_bronze.verts.new(Vector((cx, y_step2, cz)))
        for i in range(n_arc):
            if y_sign > 0:
                bm_bronze.faces.new((arc_pts_outer_base[i], arc_pts_outer_base[i + 1], arc_pts_outer_top[i + 1], arc_pts_outer_top[i]))
                bm_bronze.faces.new((arc_pts_outer_top[i], arc_pts_outer_top[i + 1], arc_pts_mid_top[i + 1], arc_pts_mid_top[i]))
                bm_bronze.faces.new((arc_pts_mid_top[i], arc_pts_mid_top[i + 1], center_v))
            else:
                bm_bronze.faces.new((arc_pts_outer_base[i + 1], arc_pts_outer_base[i], arc_pts_outer_top[i], arc_pts_outer_top[i + 1]))
                bm_bronze.faces.new((arc_pts_outer_top[i + 1], arc_pts_outer_top[i], arc_pts_mid_top[i], arc_pts_mid_top[i + 1]))
                bm_bronze.faces.new((arc_pts_mid_top[i + 1], arc_pts_mid_top[i], center_v))

        # Recessed Solar Ember Core jewel with sculpted bronze bezel (< 2% surface area)
        bezel_segs = 16
        bezel_r_in, bezel_r_out = 0.044, 0.068
        bezel_cx = cx + 0.068
        bezel_rings = []
        for rad, y_off in [(bezel_r_out, 0.080), (bezel_r_out * 0.92, 0.098), (bezel_r_in, 0.096), (bezel_r_in, 0.080)]:
            bezel_rings.append(
                [
                    Vector((bezel_cx + math.cos((j / bezel_segs) * math.tau) * rad, y_sign * y_off, cz + math.sin((j / bezel_segs) * math.tau) * rad))
                    for j in range(bezel_segs)
                ]
            )
        build_lofted_ring_mesh(bm_bronze, bezel_rings, closed_caps=False)

        m_core = Matrix.Translation(Vector((bezel_cx, y_sign * 0.088, cz))) @ Matrix.Diagonal((0.046, 0.016, 0.046, 1.0))
        bmesh.ops.create_icosphere(bm_ember, subdivisions=3, radius=1.0, matrix=m_core)

        # B. 9 Sculpted Diamond-Section Tapered Sun Rays cleanly framed inside the blade
        for i in range(9):
            f = i / 8.0
            ang = -math.radians(37.0) + f * math.radians(74.0)
            is_center = i == 4
            is_major = i % 2 == 0
            is_outer = i in (0, 8)
            r_start = 0.19
            r_end = 0.88 if is_center else (0.64 if is_outer else (0.76 if is_major else 0.66))
            w_base = 0.028 if is_center else (0.021 if is_major else 0.016)
            h_base = 0.034 if is_center else (0.026 if is_major else 0.020)

            ca, sa = math.cos(ang), math.sin(ang)
            # Tangent perpendicular to ray direction in XZ plane
            tx, tz = -sa, ca

            # 4 stations along each ray so it sits flush against the blade taper
            ray_stations = [
                (0.0, w_base, h_base, 0.032),
                (0.35, w_base * 0.85, h_base * 0.82, 0.026),
                (0.75, w_base * 0.45, h_base * 0.48, 0.024),
                (1.0, 0.002, 0.004, 0.020),
            ]
            ray_rings = []
            for s, w, h, y_embed in ray_stations:
                r = r_start + (r_end - r_start) * s
                px = cx + ca * r
                pz = cz + sa * r
                yb = y_sign * y_embed
                yp = y_sign * (y_embed + h)
                # 4-point ridged diamond profile flush with blade face
                ray_rings.append(
                    [
                        Vector((px + tx * w, yb, pz + tz * w)),
                        Vector((px, yp, pz)),
                        Vector((px - tx * w, yb, pz - tz * w)),
                        Vector((px, yb - y_sign * 0.008, pz)),
                    ]
                )
            build_lofted_ring_mesh(bm_bronze, ray_rings, closed_caps=True)

        # C. Sculpted Bronze Filigree Arch separating the forged body from the honed cutting edge
        arc_steps = 28
        arc_rings = []
        for k in range(arc_steps + 1):
            t = -0.94 + 1.88 * (k / arc_steps)
            x0, z0 = blade_inner_curve(t)
            x1, z1 = blade_outer_curve(t)
            u = 0.78  # sits right on the bevel ridge
            px = x0 + (x1 - x0) * u
            z_scoop = -math.copysign(1.0, t) * (t * t) * 0.14 * math.sin(u * math.pi)
            pz = z0 + (z1 - z0) * u + z_scoop

            # Local normal roughly along +X
            rw = 0.015 * (1.0 - 0.35 * t * t)
            rh = 0.016 * (1.0 - 0.35 * t * t)
            yb = y_sign * 0.020
            arc_rings.append(
                [
                    Vector((px - rw, yb, pz)),
                    Vector((px, yb + y_sign * rh, pz)),
                    Vector((px + rw, yb, pz)),
                    Vector((px, yb - y_sign * 0.006, pz)),
                ]
            )
        build_lofted_ring_mesh(bm_bronze, arc_rings, closed_caps=True)

    o_bronze = finalize_mesh_object("Axe_SolarOrnaments", bm_bronze, mats["aged_bronze"], col, smooth=True, sharp_angle_deg=30.0)
    o_ember = finalize_mesh_object("Axe_SolarEmber", bm_ember, mats["solar_ember"], col, smooth=True, sharp_angle_deg=60.0)
    return o_bronze, o_ember


# ---------------------------------------------------------------------------
# Export Clean Game-Ready GLB
# ---------------------------------------------------------------------------
def export_glb(weapon_objects, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in weapon_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = weapon_objects[0]

    # Count final triangles after modifiers
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    for obj in weapon_objects:
        eval_obj = obj.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        me.calc_loop_triangles()
        total_tris += len(me.loop_triangles)
        eval_obj.to_mesh_clear()

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOLSTICIO BLENDER CLI] Exported GLB: {filepath}")
    print(f"[SOLSTICIO BLENDER CLI] Total triangles: {total_tris} | Size: {size_kb:.1f} KB")
    return total_tris, size_kb


# ---------------------------------------------------------------------------
# Headless Cycles Studio QA Renders (Ash & Cinder Lighting)
# ---------------------------------------------------------------------------
def setup_studio_and_render(col):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    # AgX / Filmic tone mapping for crisp metallic highlights
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.05

    # Dark Ash & Cinder cathedral studio world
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
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    # 3-Point Dark Fantasy Studio Rig (Dramatic Ember Key + Cool Moonlight Rim + Subtle Front Fill)
    add_area_light("Key_Ember", (2.8, -2.2, 2.9), (0.4, 0.0, 1.45), energy=340.0, color=(1.0, 0.80, 0.56), size=1.8)
    add_area_light("Rim_Moon", (-2.2, 2.4, 2.5), (0.4, 0.0, 1.5), energy=260.0, color=(0.58, 0.76, 1.0), size=1.9)
    add_area_light("Fill_Soft", (0.6, -3.6, 0.2), (0.3, 0.0, 1.0), energy=65.0, color=(0.82, 0.86, 0.96), size=3.2)

    # Camera helper
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename, loc, target, ortho=False, ortho_scale=4.2, lens=55.0):
        cam_obj.location = Vector(loc)
        direction = Vector(target) - Vector(loc)
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        if ortho:
            cam_data.type = "ORTHO"
            cam_data.ortho_scale = ortho_scale
        else:
            cam_data.type = "PERSP"
            cam_data.lens = lens
        out_path = os.path.join(OUT_RENDER_DIR, filename)
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[SOLSTICIO BLENDER CLI] Rendered: {out_path}")

    # 1. Orthographic Side Profile (Full Axe Silhouette — Pommel to Spear Tip)
    shoot("archon_axe_blender_side.png", loc=(0.42, -5.0, 0.76), target=(0.42, 0.0, 0.76), ortho=True, ortho_scale=4.95)

    # 2. Dramatic 3/4 Close-Up of the Solar Blade, V-Grind Edge, Socket & Counter-Beak
    shoot("archon_axe_blender_closeup.png", loc=(1.50, -2.25, 1.85), target=(0.46, 0.0, 1.56), ortho=False, lens=54.0)

    # 3. Isometric Combat Readability View
    shoot("archon_axe_blender_iso.png", loc=(3.4, -3.6, 3.8), target=(0.35, 0.0, 0.88), ortho=False, lens=46.0)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()

    weapon_objs = []
    weapon_objs.append(build_haft(mats, col))
    weapon_objs.append(build_leather_grips(mats, col))
    weapon_objs.append(build_bronze_fittings(mats, col))
    weapon_objs.append(build_crescent_blade(mats, col))
    weapon_objs.extend(build_socket_and_beak(mats, col))
    weapon_objs.extend(build_solar_ornaments(mats, col))

    export_glb(weapon_objs, OUT_GLB)
    setup_studio_and_render(col)


if __name__ == "__main__":
    main()
