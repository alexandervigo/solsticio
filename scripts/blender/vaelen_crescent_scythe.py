"""
Solsticio — Guadaña Monumental de Vaelen (Inquisidor de Brasa)
==============================================================
100% free Blender 5.x CLI generator + studio Before/After QA renderer.
Aligned 1:1 with Vaelen's weaponPivot in src/game/render/heroes3d.ts:
  - Shaft along +X (-0.84 to +0.86), 2-hand IK grips at x=-0.22 and x=+0.24
  - Crescent blade sweeping from (-0.82, 0, 0) down to (-0.48, 0, -0.78) in Blender XZ
    (exports as Three.js XY via export_yup=True, matching bladeFireMesh natively!)

Usage:
  blender --background --python scripts/blender/vaelen_crescent_scythe.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "vaelen_crescent_scythe.glb")
OUT_RENDER_DIR = os.path.join(REPO_ROOT, "docs", "devlog", "screenshots")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(OUT_RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(
    name,
    base_color,
    metallic=0.0,
    roughness=0.5,
    bump_scale=55.0,
    bump_strength=0.10,
    emission_color=None,
    emission_strength=0.0,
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

    if "Coat Weight" in bsdf.inputs and coat_weight > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = 0.16

    if emission_color is not None and emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if bump_strength > 0.0:
        tc = nodes.new("ShaderNodeTexCoord")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.58
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.003
        links.new(tc.outputs["Object"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_materials():
    return {
        "forged_iron": make_pbr_material(
            "Vaelen_ForgedIron",
            base_color=(0.082, 0.088, 0.112),
            metallic=0.73,
            roughness=0.35,
            bump_scale=52.0,
            bump_strength=0.14,
        ),
        "dark_fuller": make_pbr_material(
            "Vaelen_DarkFuller",
            base_color=(0.032, 0.034, 0.046),
            metallic=0.66,
            roughness=0.48,
            bump_scale=72.0,
            bump_strength=0.16,
        ),
        "honed_edge": make_pbr_material(
            "Vaelen_HonedEdge",
            base_color=(0.60, 0.58, 0.54),
            metallic=0.75,
            roughness=0.14,
            bump_scale=115.0,
            bump_strength=0.03,
            coat_weight=0.30,
        ),
        "aged_bronze": make_pbr_material(
            "Vaelen_AgedBronze",
            base_color=(0.48, 0.31, 0.13),
            metallic=0.74,
            roughness=0.26,
            bump_scale=58.0,
            bump_strength=0.08,
        ),
        "leather_grip": make_pbr_material(
            "Vaelen_LeatherGrip",
            base_color=(0.062, 0.036, 0.025),
            metallic=0.04,
            roughness=0.76,
            bump_scale=95.0,
            bump_strength=0.16,
        ),
        "ember_core": make_pbr_material(
            "Vaelen_EmberCore",
            base_color=(0.92, 0.48, 0.12),
            metallic=0.15,
            roughness=0.18,
            bump_strength=0.0,
            emission_color=(0.96, 0.52, 0.14),
            emission_strength=2.8,
        ),
    }


def finalize_mesh(name, bm, mats, col, sharp_deg=34.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if isinstance(mats, list):
        for m in mats:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(mats)
    for p in mesh.polygons:
        p.use_smooth = True
    mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
    mod.split_angle = math.radians(sharp_deg)
    mod.use_edge_angle = True
    mod.use_edge_sharp = True
    return obj


def loft_rings(bm, rings, closed_caps=True):
    vrings = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(vrings[0])
    for ri in range(len(vrings) - 1):
        r0, r1 = vrings[ri], vrings[ri + 1]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    if closed_caps:
        bm.faces.new(list(reversed(vrings[0])))
        bm.faces.new(vrings[-1])


def cubic_bezier_2d(p0, p1, p2, p3, t):
    mt = 1.0 - t
    x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
    z = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
    return x, z


# ---------------------------------------------------------------------------
# AFTER — High-Craft Blender CLI Vaelen Crescent Scythe
# ---------------------------------------------------------------------------
def build_after_scythe(mats, col):
    objs = []

    # 1. Octagonal Fluted Iron Haft along X (-0.84 to +0.82)
    bm_haft = bmesh.new()
    haft_prof = [
        (-0.84, 0.032, 0.002),
        (-0.68, 0.028, 0.003),
        (-0.36, 0.025, 0.003),
        (0.00, 0.027, 0.003),
        (0.38, 0.025, 0.003),
        (0.76, 0.029, 0.002),
        (0.82, 0.034, 0.000),
    ]
    segs = 16
    rings = []
    for x, r, flute in haft_prof:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau + math.pi / 8.0
            rm = 1.0 - (flute / r) if (i % 2 == 1) else 1.0
            ring.append(Vector((x, math.cos(ang) * r * rm, math.sin(ang) * r * rm)))
        rings.append(ring)
    loft_rings(bm_haft, rings, closed_caps=True)
    objs.append(finalize_mesh("Scythe_Haft", bm_haft, mats["forged_iron"], col, sharp_deg=36.0))

    # 2. Helical Leather Grips at Vaelen's exact 2-hand IK zones (x=-0.22 and x=+0.24)
    bm_grip = bmesh.new()
    for x_start, x_end, turns in [(-0.34, -0.10, 7), (0.12, 0.36, 7)]:
        dx = (x_end - x_start) / turns
        for t in range(turns):
            xc = x_start + (t + 0.5) * dx
            bh = dx * 0.44
            tilt = 0.007
            sub = [(-bh, 0.026), (-bh * 0.55, 0.0335), (bh * 0.55, 0.034), (bh, 0.026)]
            g_rings = []
            for x_off, rad in sub:
                ring = []
                for i in range(14):
                    ang = (i / 14.0) * math.tau
                    seam = 0.0014 * math.sin(ang + t * 1.2)
                    x_skew = math.sin(ang) * tilt
                    ring.append(Vector((xc + x_off + x_skew, math.cos(ang) * (rad + seam), math.sin(ang) * (rad + seam))))
                g_rings.append(ring)
            loft_rings(bm_grip, g_rings, closed_caps=False)
    objs.append(finalize_mesh("Scythe_LeatherGrips", bm_grip, mats["leather_grip"], col, sharp_deg=48.0))

    # 3. Sculpted Bronze Collars, Inquisitor Reliquary Pommel & Socket Ribs
    bm_bronze = bmesh.new()
    for xc, r_base, r_peak, h in [
        (-0.68, 0.035, 0.044, 0.024),
        (-0.36, 0.032, 0.040, 0.018),
        (-0.08, 0.032, 0.040, 0.018),
        (0.10, 0.032, 0.040, 0.018),
        (0.38, 0.032, 0.040, 0.018),
        (0.76, 0.035, 0.045, 0.024),
    ]:
        c_rings = []
        for xo, rad in [(-h, r_base * 0.88), (-h * 0.55, r_base), (0.0, r_peak), (h * 0.55, r_base), (h, r_base * 0.88)]:
            ring = []
            for i in range(16):
                ang = (i / 16.0) * math.tau
                rib = 1.05 if (i % 2 == 0 and abs(xo) < 0.004) else 1.0
                ring.append(Vector((xc + xo, math.cos(ang) * rad * rib, math.sin(ang) * rad * rib)))
            c_rings.append(ring)
        loft_rings(bm_bronze, c_rings, closed_caps=True)

    # Reliquary Pommel (x = +0.80 to +1.00)
    pom_prof = [
        (0.80, 0.036),
        (0.84, 0.052),
        (0.88, 0.058),
        (0.92, 0.042),
        (0.96, 0.022),
        (1.02, 0.003),
    ]
    p_rings = []
    for x, rad in pom_prof:
        ring = []
        for i in range(8):
            ang = (i / 8.0) * math.tau + math.pi / 8.0
            rib = 1.12 if (i % 2 == 0 and 0.83 < x < 0.93) else 1.0
            ring.append(Vector((x, math.cos(ang) * rad * rib, math.sin(ang) * rad * rib)))
        p_rings.append(ring)
    loft_rings(bm_bronze, p_rings, closed_caps=True)

    # 4. Sculpted Gothic Inquisitor Socket + Upward Counter-Spur (x = -0.94..-0.68)
    bm_sock = bmesh.new()
    sock_prof = [
        (-0.68, 0.038, 0.040),
        (-0.75, 0.046, 0.052),
        (-0.84, 0.050, 0.062),
        (-0.91, 0.042, 0.052),
        (-0.95, 0.024, 0.030),
    ]
    s_rings = []
    for x, ry, rz in sock_prof:
        ring = []
        for i in range(8):
            ang = (i / 8.0) * math.tau + math.pi / 8.0
            ring.append(Vector((x, math.cos(ang) * ry, math.sin(ang) * rz)))
        s_rings.append(ring)
    loft_rings(bm_sock, s_rings, closed_caps=True)

    # Gothic upward/forward war-spur crowning the scythe socket
    spur_steps = [
        (-0.82, 0.035, 0.024, 0.046),
        (-0.90, 0.075, 0.018, 0.032),
        (-0.98, 0.135, 0.012, 0.020),
        (-1.05, 0.205, 0.006, 0.010),
        (-1.09, 0.265, 0.002, 0.003),
    ]
    sp_rings = []
    for x, z, hy, hx in spur_steps:
        sp_rings.append(
            [
                Vector((x - hx, 0.0, z)),
                Vector((x, hy, z)),
                Vector((x + hx, 0.0, z)),
                Vector((x, -hy, z)),
            ]
        )
    loft_rings(bm_sock, sp_rings, closed_caps=True)
    objs.append(finalize_mesh("Scythe_SocketSpur", bm_sock, mats["forged_iron"], col, sharp_deg=34.0))

    # Rivets + Ember Brazier Jewel on both sides of the socket (±Y)
    bm_ember = bmesh.new()
    for y_sign in (-1.0, 1.0):
        # 2 bronze rivets on socket
        for xr in (-0.74, -0.89):
            bmesh.ops.create_icosphere(bm_bronze, subdivisions=2, radius=0.010, matrix=Matrix.Translation(Vector((xr, y_sign * 0.045, 0.0))))
        # Bezel ring + Ember cabochon at socket center (-0.82, ±0.052, 0.0)
        bsegs = 14
        b_rings = []
        for rad, yo in [(0.038, 0.046), (0.034, 0.058), (0.024, 0.056), (0.024, 0.046)]:
            b_rings.append([Vector((-0.82 + math.cos((j / bsegs) * math.tau) * rad, y_sign * yo, math.sin((j / bsegs) * math.tau) * rad)) for j in range(bsegs)])
        loft_rings(bm_bronze, b_rings, closed_caps=False)
        m_jewel = Matrix.Translation(Vector((-0.82, y_sign * 0.052, 0.0))) @ Matrix.Diagonal((0.025, 0.010, 0.025, 1.0))
        bmesh.ops.create_icosphere(bm_ember, subdivisions=3, radius=1.0, matrix=m_jewel)

    # 5. True 3D Hollow-Ground Crescent Scythe Blade
    # Exact curve matching heroes3d.ts (offset by x = -0.82)
    def outer_spine(t):
        x, z = cubic_bezier_2d((0.04, 0.05), (-0.28, -0.18), (-0.20, -0.60), (0.34, -0.78), t)
        return x - 0.82, z

    def inner_edge(t, include_nick=False):
        x, z = cubic_bezier_2d((0.06, -0.05), (-0.04, -0.25), (0.03, -0.53), (0.34, -0.78), t)
        x -= 0.82
        if include_nick:
            d = abs(t - 0.56)
            if d < 0.032:
                # Subtle battle nick into the inner cutting edge
                x -= 0.012 * (1.0 - d / 0.032)
        return x, z

    bm_blade = bmesh.new()
    n_t = 38
    # Cross-section stations u from outer spine (0.0) to razor inner edge (1.0):
    # (u, base_half_thickness)
    stations = [
        (0.00, 0.022),  # Reinforced outer spine
        (0.16, 0.024),  # Spine ridge
        (0.32, 0.011),  # Recessed fuller groove
        (0.50, 0.012),  # Fuller outer wall
        (0.68, 0.017),  # Primary bevel ridge
        (0.82, 0.010),  # Start of honed silver edge
        (1.00, 0.0012), # Razor cutting edge
    ]
    n_u = len(stations)

    f_grid = []
    b_grid = []
    for it in range(n_t + 1):
        t = it / n_t
        # Thickness tapers smoothly toward the lethal tip
        taper = 1.0 - 0.78 * (t ** 1.35)
        ox, oz = outer_spine(t)
        ix_c, iz_c = inner_edge(t, include_nick=False)
        ix_n, iz_n = inner_edge(t, include_nick=True)

        f_row = []
        b_row = []
        for iu, (u, h_base) in enumerate(stations):
            ix = ix_n if u >= 0.99 else ix_c
            iz = iz_n if u >= 0.99 else iz_c
            px = ox + (ix - ox) * u
            pz = oz + (iz - oz) * u
            hy = max(0.0008, h_base * taper)
            f_row.append(bm_blade.verts.new(Vector((px, hy, pz))))
            b_row.append(bm_blade.verts.new(Vector((px, -hy, pz))))
        f_grid.append(f_row)
        b_grid.append(b_row)

    def blade_mat_idx(iu):
        if iu in (2,):
            return 1  # dark fuller
        if iu >= 5:
            return 2  # honed bright steel edge
        return 0  # forged iron body

    for it in range(n_t):
        for iu in range(n_u - 1):
            mi = blade_mat_idx(iu)
            f1 = bm_blade.faces.new((f_grid[it][iu], f_grid[it][iu + 1], f_grid[it + 1][iu + 1], f_grid[it + 1][iu]))
            f1.material_index = mi
            f2 = bm_blade.faces.new((b_grid[it][iu], b_grid[it + 1][iu], b_grid[it + 1][iu + 1], b_grid[it][iu + 1]))
            f2.material_index = mi

    # Close outer spine (iu=0) and razor inner edge (iu=-1)
    for it in range(n_t):
        fs = bm_blade.faces.new((b_grid[it][0], f_grid[it][0], f_grid[it + 1][0], b_grid[it + 1][0]))
        fs.material_index = 0
        fe = bm_blade.faces.new((f_grid[it][-1], b_grid[it][-1], b_grid[it + 1][-1], f_grid[it + 1][-1]))
        fe.material_index = 2

    # Close root cap (it=0) and tip cap (it=n_t)
    for iu in range(n_u - 1):
        mi = 2 if iu >= 5 else 0
        fr = bm_blade.faces.new((b_grid[0][iu], b_grid[0][iu + 1], f_grid[0][iu + 1], f_grid[0][iu]))
        fr.material_index = mi
        ft = bm_blade.faces.new((f_grid[n_t][iu], f_grid[n_t][iu + 1], b_grid[n_t][iu + 1], b_grid[n_t][iu]))
        ft.material_index = mi

    objs.append(
        finalize_mesh(
            "Scythe_CrescentBlade",
            bm_blade,
            [mats["forged_iron"], mats["dark_fuller"], mats["honed_edge"]],
            col,
            sharp_deg=26.0,
        )
    )

    # 6. Sculpted Bronze Filigree Spine Rib + Gothic Fin-Teeth along the outer spine
    fil_rings = []
    n_fil = 32
    for k in range(n_fil + 1):
        t = 0.02 + 0.84 * (k / n_fil)
        taper = 1.0 - 0.68 * (t ** 1.2)
        ox, oz = outer_spine(t)
        ox2, oz2 = outer_spine(min(1.0, t + 0.01))
        dx, dz = ox2 - ox, oz2 - oz
        ln = max(1e-5, math.hypot(dx, dz))
        # Outward normal in XZ plane
        nx, nz = -dz / ln, dx / ln
        # Ensure normal points outward (negative X / positive Z near root)
        ix, iz = inner_edge(t)
        if (ox - ix) * nx + (oz - iz) * nz < 0:
            nx, nz = -nx, -nz

        rw = 0.017 * taper
        rh = 0.025 * taper
        # Subtle gothic serration notch every few steps
        crest = 1.38 if (k in (6, 12, 18)) else 1.0
        fil_rings.append(
            [
                Vector((ox + nx * (rw * 1.15 * crest), 0.0, oz + nz * (rw * 1.15 * crest))),
                Vector((ox - nx * (rw * 0.4), rh, oz - nz * (rw * 0.4))),
                Vector((ox - nx * (rw * 1.2), 0.0, oz - nz * (rw * 1.2))),
                Vector((ox - nx * (rw * 0.4), -rh, oz - nz * (rw * 0.4))),
            ]
        )
    loft_rings(bm_bronze, fil_rings, closed_caps=True)

    # Secondary inner bronze filigree trim tracing the bevel ridge on both faces (±Y)
    for y_sign in (-1.0, 1.0):
        trim_rings = []
        for k in range(26):
            t = 0.06 + 0.78 * (k / 25.0)
            taper = 1.0 - 0.72 * (t ** 1.3)
            ox, oz = outer_spine(t)
            ix, iz = inner_edge(t)
            u = 0.68
            px = ox + (ix - ox) * u
            pz = oz + (iz - oz) * u
            yb = y_sign * max(0.002, 0.015 * taper)
            rw = 0.007 * taper
            rh = 0.008 * taper
            trim_rings.append(
                [
                    Vector((px - rw, yb, pz)),
                    Vector((px, yb + y_sign * rh, pz)),
                    Vector((px + rw, yb, pz)),
                    Vector((px, yb - y_sign * 0.003, pz)),
                ]
            )
        loft_rings(bm_bronze, trim_rings, closed_caps=True)

    objs.append(finalize_mesh("Scythe_BronzeFiligree", bm_bronze, mats["aged_bronze"], col, sharp_deg=32.0))
    objs.append(finalize_mesh("Scythe_EmberCore", bm_ember, mats["ember_core"], col, sharp_deg=60.0))
    return objs


# ---------------------------------------------------------------------------
# BEFORE — Faithful Reconstruction of heroes3d.ts (lines 479-520)
# ---------------------------------------------------------------------------
def build_before_scythe(mats, col):
    objs = []
    # CylinderGeometry(0.024, 0.028, 1.66, 12) along X at x=-0.02
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.028, radius2=0.024, depth=1.66, location=(-0.02, 0, 0), rotation=(0, math.pi * 0.5, 0))
    bpy.context.active_object.data.materials.append(mats["forged_iron"])
    objs.append(bpy.context.active_object)

    # Pommel ConeGeometry(0.038, 0.13, 8) at x=0.84
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.038, radius2=0.0, depth=0.13, location=(0.84, 0, 0), rotation=(0, math.pi * 0.5, 0))
    bpy.context.active_object.data.materials.append(mats["aged_bronze"])
    objs.append(bpy.context.active_object)

    # 2 smooth CylinderGeometry grips at x=-0.22 and x=0.24
    for gx in (-0.22, 0.24):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.033, depth=0.22, location=(gx, 0, 0), rotation=(0, math.pi * 0.5, 0))
        bpy.context.active_object.data.materials.append(mats["leather_grip"])
        objs.append(bpy.context.active_object)

    # Collar CylinderGeometry(0.056, 0.042, 0.18, 12) at x=-0.80
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.042, radius2=0.056, depth=0.18, location=(-0.80, 0, 0), rotation=(0, math.pi * 0.5, 0))
    bpy.context.active_object.data.materials.append(mats["aged_bronze"])
    objs.append(bpy.context.active_object)

    # Flat ExtrudeGeometry bladeShape
    pts = []
    for i in range(18):
        t = i / 17.0
        x, z = cubic_bezier_2d((0.04, 0.05), (-0.24, -0.18), (-0.18, -0.58), (0.34, -0.78), t)
        pts.append((x - 0.82, z))
    for i in range(1, 18):
        t = i / 17.0
        x, z = cubic_bezier_2d((0.34, -0.78), (0.04, -0.52), (-0.02, -0.24), (0.06, -0.04), t)
        pts.append((x - 0.82, z))

    bm = bmesh.new()
    front = [bm.verts.new(Vector((x, 0.012, z))) for x, z in pts]
    back = [bm.verts.new(Vector((x, -0.012, z))) for x, z in pts]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_b = bpy.data.meshes.new("Old_ScytheBlade")
    bm.to_mesh(m_b)
    bm.free()
    o_b = bpy.data.objects.new("Old_ScytheBlade", m_b)
    col.objects.link(o_b)
    o_b.data.materials.append(mats["honed_edge"])
    bev = o_b.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.008
    bev.segments = 2
    objs.append(o_b)

    # Single TubeGeometry bronze wire filigree
    c_pts = [Vector((-0.80, 0, 0.03)), Vector((-0.98, 0, -0.20)), Vector((-0.88, 0, -0.50)), Vector((-0.54, 0, -0.72))]
    curve_data = bpy.data.curves.new("Old_Filigree", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.016
    curve_data.bevel_resolution = 3
    sp = curve_data.splines.new("POLY")
    sp.points.add(len(c_pts) - 1)
    for idx, p in enumerate(c_pts):
        sp.points[idx].co = (p.x, p.y, p.z, 1.0)
    o_c = bpy.data.objects.new("Old_Filigree", curve_data)
    col.objects.link(o_c)
    o_c.data.materials.append(mats["aged_bronze"])
    objs.append(o_c)
    return objs


# ---------------------------------------------------------------------------
# Studio Renderer & GLB Export
# ---------------------------------------------------------------------------
def setup_studio(col):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.08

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

    add_light("Key_Ember", (-1.8, -2.0, 1.6), (-0.2, 0.0, -0.2), energy=260.0, color=(1.0, 0.80, 0.56), size=1.6)
    add_light("Rim_Moon", (1.8, 2.2, 1.4), (-0.2, 0.0, -0.2), energy=210.0, color=(0.58, 0.76, 1.0), size=1.8)
    add_light("Fill_Soft", (0.0, -3.2, -0.8), (-0.1, 0.0, -0.2), energy=55.0, color=(0.82, 0.86, 0.96), size=3.0)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj, cam_data


def shoot(scene, cam_obj, cam_data, filename, loc, target, ortho=False, ortho_scale=2.55, lens=55.0):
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


def export_glb(objs, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    depsgraph = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for o in objs:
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
    print(f"[SOLSTICIO BLENDER CLI] Exported GLB: {filepath} | Tris: {tris} | Size: {kb:.1f} KB")


def main():
    # --- PASS 1: AFTER (Build + Export GLB + Render 2 views) ---
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    after_objs = build_after_scythe(mats, col)
    export_glb(after_objs, OUT_GLB)
    scene, cam_obj, cam_data = setup_studio(col)
    shoot(scene, cam_obj, cam_data, "vaelen_scythe_after_side.png", loc=(-0.06, -3.5, -0.26), target=(-0.06, 0.0, -0.26), ortho=True, ortho_scale=2.45)
    shoot(scene, cam_obj, cam_data, "vaelen_scythe_after_closeup.png", loc=(-1.35, -1.25, 0.18), target=(-0.74, 0.0, -0.28), ortho=False, lens=54.0)

    # --- PASS 2: BEFORE (Exact heroes3d.ts reconstruction + Same 2 views) ---
    clear_scene()
    col = bpy.context.scene.collection
    mats = create_materials()
    build_before_scythe(mats, col)
    scene, cam_obj, cam_data = setup_studio(col)
    shoot(scene, cam_obj, cam_data, "vaelen_scythe_before_side.png", loc=(-0.06, -3.5, -0.26), target=(-0.06, 0.0, -0.26), ortho=True, ortho_scale=2.45)
    shoot(scene, cam_obj, cam_data, "vaelen_scythe_before_closeup.png", loc=(-1.35, -1.25, 0.18), target=(-0.74, 0.0, -0.28), ortho=False, lens=54.0)


if __name__ == "__main__":
    main()
