"""Build stylized 3D animated .glb models for The Combat Loop in headless Blender.

Models produced in /workspace/assets/models/:
  - foxtrot1.glb       (Foxtrot 1 matching 04_Foxtrot_1_-_launch.jpg: long white body,
                        blue dome cockpit, red zigzag stripe, yellow wings, blue dragon decal)
  - helios_scout.glb   (Helios Scout matching 05_Helios_scout_ship.jpg: sleek dart-shaped
                        pearl-white hull with glowing gold edges, dark canopy, twin tail fins)
  - props.glb          (Asteroid_0..2, KeronoidCrystal, EnergyCrystal, ShipPart)
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter

MODEL_DIR = "/workspace/assets/models"
TMP_TEX_DIR = "/tmp/combat_loop_tex"
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(TMP_TEX_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# 1. Painterly Stylized 2D Textures (saved to /tmp, packed into GLB as WebP)
# ---------------------------------------------------------------------------
def make_foxtrot_hull_texture() -> str:
    """Painterly weathered white fuselage texture for Foxtrot 1 matching 04_Foxtrot_1_-_launch.jpg:
    warm off-white armor panels, ink panel lines, red nose band, red zigzag flank stripe,
    and small blue dragon decal near the front nose."""
    W, H = 1024, 1024
    img = Image.new("RGBA", (W, H), (236, 234, 226, 255))
    draw = ImageDraw.Draw(img)
    rng = random.Random(401)

    # Soft painterly weathering & subtle brush-stroke variation across panels
    for _ in range(2200):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        rw = rng.randint(6, 28)
        rh = rng.randint(3, 12)
        v = rng.randint(205, 245)
        draw.ellipse([x - rw, y - rh, x + rw, y + rh], fill=(v, v - 2, v - 7, 42))

    # Subtle grime & edge shading along sides
    for x in range(W):
        dx = abs(x - W * 0.5) / (W * 0.5)
        shade = int(34 * (dx ** 1.6))
        draw.line([(x, 0), (x, H)], fill=(236 - shade, 234 - shade, 226 - shade - 4, 48))

    ink = (28, 32, 40, 255)
    seam = (130, 134, 138, 220)
    crimson = (164, 34, 32, 255)
    crimson_dark = (120, 22, 24, 255)
    dragon_blue = (34, 118, 198, 255)
    dragon_dark = (18, 72, 136, 255)
    charcoal = (46, 50, 58, 255)

    # Crisp stylized ink panel seams (PIL y=0 -> V=1 front nose +Y; y=H -> V=0 rear -Y)
    for y in (120, 240, 390, 560, 720, 860):
        draw.line([(0, y), (W, y)], fill=seam, width=3)
    for x in (140, 300, 512, 724, 884):
        draw.line([(x, 0), (x, H)], fill=seam, width=3)

    # Front nose red intake collar & dark intake grille (near top y=0..110)
    draw.rectangle([0, 0, W, 72], fill=charcoal)
    draw.rectangle([0, 72, W, 128], fill=crimson)
    draw.line([(0, 72), (W, 72)], fill=ink, width=4)
    draw.line([(0, 128), (W, 128)], fill=ink, width=4)

    # Red racing stripe with sharp M/W zigzag along BOTH flanks (x~0.16 and x~0.84)
    # and clean red dorsal accent stripes
    for side_x, flip in ((185, 1), (839, -1)):
        # Longitudinal red stripe from nose band to mid-aft
        draw.rectangle([side_x - 24, 128, side_x + 24, 420], fill=crimson)
        draw.rectangle([side_x - 24, 595, side_x + 24, 880], fill=crimson)
        # Signature sharp red zigzag ("W" / lightning jog) at mid-forward flank (y=420..595)
        zz = [
            (side_x - 22, 420),
            (side_x + 22, 420),
            (side_x + 22 + flip * 52, 464),
            (side_x + 22 - flip * 38, 508),
            (side_x + 22 + flip * 52, 552),
            (side_x + 22, 595),
            (side_x - 22, 595),
            (side_x - 22 + flip * 52, 552),
            (side_x - 22 - flip * 38, 508),
            (side_x - 22 + flip * 52, 464),
        ]
        draw.polygon(zz, fill=crimson)
        draw.line(zz + [zz[0]], fill=ink, width=4)

    # Dorsal red stripes framing the centerline
    draw.rectangle([420, 128, 456, 360], fill=crimson)
    draw.rectangle([568, 128, 604, 360], fill=crimson)
    draw.rectangle([420, 680, 456, 910], fill=crimson_dark)
    draw.rectangle([568, 680, 604, 910], fill=crimson_dark)

    # Small blue dragon decal near the front nose on BOTH flanks + top nose!
    def draw_small_dragon(cx: int, cy: int, scale: float = 1.0):
        s = scale
        # Sinuous coiled blue dragon silhouette matching 04_Foxtrot_1_-_launch.jpg
        body = [
            (cx, cy - 36 * s),
            (cx + 16 * s, cy - 26 * s),
            (cx + 8 * s, cy - 12 * s),
            (cx + 22 * s, cy + 4 * s),
            (cx + 12 * s, cy + 26 * s),
            (cx + 28 * s, cy + 40 * s),
            (cx + 6 * s, cy + 46 * s),
            (cx - 12 * s, cy + 28 * s),
            (cx - 20 * s, cy + 6 * s),
            (cx - 8 * s, cy - 12 * s),
            (cx - 18 * s, cy - 24 * s),
        ]
        wing_l = [
            (cx - 6 * s, cy - 8 * s),
            (cx - 42 * s, cy - 28 * s),
            (cx - 48 * s, cy - 6 * s),
            (cx - 28 * s, cy + 8 * s),
        ]
        wing_r = [
            (cx + 6 * s, cy - 8 * s),
            (cx + 42 * s, cy - 28 * s),
            (cx + 48 * s, cy - 6 * s),
            (cx + 28 * s, cy + 8 * s),
        ]
        draw.polygon(wing_l, fill=dragon_blue, outline=ink)
        draw.polygon(wing_r, fill=dragon_blue, outline=ink)
        draw.polygon(body, fill=dragon_dark, outline=ink)
        draw.line(body + [body[0]], fill=ink, width=3)

    draw_small_dragon(185, 225, 0.92)
    draw_small_dragon(839, 225, 0.92)
    draw_small_dragon(512, 235, 1.05)

    # Subtle weathered oil streaks & rivets
    for _ in range(90):
        rx = rng.randint(20, W - 20)
        ry = rng.randint(135, H - 60)
        draw.line([(rx, ry), (rx, ry + rng.randint(18, 55))], fill=(92, 96, 102, 55), width=2)

    # Rear engine collar
    draw.rectangle([0, 935, W, H], fill=charcoal)

    path = os.path.join(TMP_TEX_DIR, "foxtrot_hull.png")
    img.save(path)
    return path


def make_foxtrot_wing_texture() -> str:
    """Painterly yellow swept wing matching 04_Foxtrot_1_-_launch.jpg:
    warm golden-yellow paint, white wing-root transition, weathered scuffs & ink seams."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (236, 186, 44, 255))
    draw = ImageDraw.Draw(img)
    rng = random.Random(402)

    # White armor plating near wing root (u < 0.22)
    draw.rectangle([0, 0, int(W * 0.22), H], fill=(234, 232, 224, 255))
    # Subtle painterly wear
    for _ in range(900):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        r = rng.randint(3, 14)
        col = (246, 206, 72, 40) if x > W * 0.22 else (210, 208, 200, 40)
        draw.ellipse([x - r, y - r, x + r, y + r], fill=col)

    ink = (30, 34, 42, 255)
    dark_trim = (56, 60, 68, 255)
    # Leading edge & wingtip dark trim
    draw.rectangle([0, 0, W, 22], fill=dark_trim)
    draw.rectangle([int(W * 0.92), 0, W, H], fill=(186, 134, 26, 255))
    draw.line([(int(W * 0.22), 0), (int(W * 0.22), H)], fill=ink, width=5)
    draw.line([(int(W * 0.56), 0), (int(W * 0.56), H)], fill=(140, 108, 30, 200), width=3)
    draw.line([(0, int(H * 0.78)), (W, int(H * 0.78))], fill=ink, width=4)

    path = os.path.join(TMP_TEX_DIR, "foxtrot_yellow_wing.png")
    img.save(path)
    return path


def make_helios_pearl_texture() -> str:
    """Pearl-white stylized Helios hull texture with glowing gold edge trim & crisp ink panel lines
    matching 05_Helios_scout_ship.jpg."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (242, 240, 232, 255))
    draw = ImageDraw.Draw(img)
    rng = random.Random(505)

    # Subtle pearlescent painterly sheen
    for _ in range(700):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        r = rng.randint(4, 18)
        v = rng.randint(226, 252)
        draw.ellipse([x - r, y - r, x + r, y + r], fill=(v, v - 1, v - 5, 38))

    gold = (242, 194, 58, 255)
    gold_bright = (255, 230, 128, 255)
    ink = (42, 38, 34, 255)

    # Crisp gold perimeter trim
    draw.rectangle([0, 0, W, 24], fill=gold)
    draw.rectangle([0, H - 24, W, H], fill=gold)
    draw.rectangle([0, 0, 20, H], fill=gold)
    draw.rectangle([W - 20, 0, W, H], fill=gold)
    draw.line([(0, 24), (W, 24)], fill=ink, width=3)
    draw.line([(0, H - 24), (W, H - 24)], fill=ink, width=3)

    # Sleek chevron armor seams & gold filigree lines
    draw.line([(W // 2, 24), (W // 2, H - 24)], fill=(175, 168, 152, 210), width=3)
    for y in (128, 256, 384):
        draw.line([(20, y), (W // 2, y - 34)], fill=ink, width=2)
        draw.line([(W - 20, y), (W // 2, y - 34)], fill=ink, width=2)
        draw.line([(24, y + 6), (W // 2, y - 28)], fill=gold_bright, width=3)
        draw.line([(W - 24, y + 6), (W // 2, y - 28)], fill=gold_bright, width=3)

    path = os.path.join(TMP_TEX_DIR, "helios_pearl.png")
    img.save(path)
    return path


# ---------------------------------------------------------------------------
# 2. Blender helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.45, emission=None, emission_strength=0.0, tex_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if tex_path is not None:
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(tex_path)
        img.pack()
        tex_node.image = img
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def make_vcol_mat(name, roughness=0.78, metallic=0.05):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        for poly in obj.data.polygons:
            poly.use_smooth = True


def ensure_uv_box(obj):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (v.x * 0.4 + 0.5, v.y * 0.4 + 0.5)
            elif ax >= ay:
                uv_layer[li].uv = (v.y * 0.4 + 0.5, v.z * 0.4 + 0.5)
            else:
                uv_layer[li].uv = (v.x * 0.4 + 0.5, v.z * 0.4 + 0.5)


def apply_wrap_uv(obj, y_min, y_max):
    """Cylindrical-like wrap UV around Y axis so top and both flanks map cleanly onto [0..1]x[0..1]."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    dy = max(y_max - y_min, 1e-5)
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            # Map angle around Y so top (+Z) is u=0.5, right (+X) is u~0.82, left (-X) is u~0.18
            ang = math.atan2(v.x, max(v.z, -0.35))
            u = max(0.02, min(0.98, 0.5 + ang / (math.pi * 1.35)))
            vv = max(0.0, min(1.0, (v.y - y_min) / dy))
            uv_layer[li].uv = (u, vv)


def create_mesh_obj(name, bm, mat, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if smooth:
        set_smooth(obj)
    ensure_uv_box(obj)
    return obj


def center_static_origins(skip_prefixes=("FlameExhaust",)):
    bpy.context.view_layer.update()
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and not any(obj.name.startswith(p) for p in skip_prefixes):
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")


def ground_scene_min_z_zero():
    center_static_origins()
    bpy.context.view_layer.update()
    min_z = 1e9
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                if wc.z < min_z:
                    min_z = wc.z
    if min_z < 1e8:
        for obj in bpy.data.objects:
            if obj.parent is None:
                obj.location.z -= min_z
    bpy.context.view_layer.update()


def export_glb(filepath):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_lights=False,
        export_cameras=False,
        export_image_format="WEBP",
        export_image_quality=85,
        export_vertex_color="ACTIVE",
        export_yup=True,
    )
    print("Exported:", filepath)


# ---------------------------------------------------------------------------
# 3. Build Foxtrot 1 (Matching 04_Foxtrot_1_-_launch.jpg)
# ---------------------------------------------------------------------------
def build_foxtrot1():
    clear_scene()
    hull_tex = make_foxtrot_hull_texture()
    wing_tex = make_foxtrot_wing_texture()

    mat_hull = make_mat("FoxtrotHull", (1, 1, 1, 1), metallic=0.18, roughness=0.38, tex_path=hull_tex)
    mat_wing = make_mat("FoxtrotYellowWing", (1, 1, 1, 1), metallic=0.16, roughness=0.40, tex_path=wing_tex)
    mat_cockpit = make_mat(
        "FoxtrotCockpit", (0.14, 0.56, 0.88, 1), metallic=0.12, roughness=0.08,
        emission=(0.10, 0.44, 0.82, 1), emission_strength=0.38,
    )
    mat_dark = make_mat("FoxtrotDarkMetal", (0.16, 0.18, 0.22, 1), metallic=0.72, roughness=0.38)
    mat_red = make_mat("FoxtrotRedTrim", (0.64, 0.13, 0.12, 1), metallic=0.25, roughness=0.38)
    mat_flame_outer = make_mat(
        "FlameOuter", (0.98, 0.42, 0.12, 1), roughness=0.25,
        emission=(1.0, 0.48, 0.14, 1), emission_strength=2.4,
    )
    mat_flame_inner = make_mat(
        "FlameInner", (0.72, 0.92, 1.0, 1), roughness=0.15,
        emission=(0.68, 0.92, 1.0, 1), emission_strength=3.2,
    )

    # 1. Long chamfered rectangular-profile white fuselage (+Y is nose)
    bm = bmesh.new()
    profile = [
        (-2.05, 0.62, 0.34, -0.24),
        (-1.20, 0.66, 0.38, -0.26),
        (-0.20, 0.58, 0.36, -0.26),
        (0.85,  0.48, 0.32, -0.24),
        (1.85,  0.42, 0.28, -0.22),
        (2.35,  0.35, 0.22, -0.18),
    ]
    segs = 12
    rings = []
    for y, rx, zt, zb in profile:
        ring = []
        for i in range(segs):
            a = (i / segs) * 2.0 * math.pi
            ca, sa = math.cos(a), math.sin(a)
            # Crisp chamfered aerospace hull cross-section
            sx = math.copysign(abs(ca) ** 0.58, ca) * rx
            sz = math.copysign(abs(sa) ** 0.62, sa) * (zt if sa >= 0 else -zb)
            ring.append(bm.verts.new((sx, y, sz)))
        rings.append(ring)
    for r in range(len(rings) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((rings[r][i], rings[r][ni], rings[r + 1][ni], rings[r + 1][i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    fuselage = create_mesh_obj("Fuselage", bm, mat_hull, smooth=False)
    apply_wrap_uv(fuselage, -2.05, 2.35)

    # Front dark mechanical intake grille + nose bumper
    bm = bmesh.new()
    bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((0.0, 2.40, 0.0)) @ Matrix.Diagonal((0.56, 0.16, 0.32, 1.0))
    )
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.03, segments=2, affect="EDGES")
    create_mesh_obj("NoseIntake", bm, mat_dark, smooth=True)

    # 2. Prominent rounded bright-blue glass dome cockpit mounted mid-fuselage!
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0)
    for v in bm.verts:
        v.co.x *= 0.44
        v.co.y = v.co.y * 0.72 + 0.08
        v.co.z = max(0.0, v.co.z) * 0.44 + 0.24
    create_mesh_obj("Cockpit", bm, mat_cockpit, smooth=True)

    # Dark canopy collar ring
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=20,
        radius1=0.50, radius2=0.45, depth=0.12,
        matrix=Matrix.Translation((0.0, 0.08, 0.28)) @ Matrix.Diagonal((1.0, 1.55, 1.0, 1.0))
    )
    create_mesh_obj("CockpitCollar", bm, mat_dark, smooth=True)

    # 3. Swept-back golden-yellow wings (matching 04_Foxtrot_1_-_launch.jpg)
    for side, sname in [(-1, "L"), (1, "R")]:
        bm = bmesh.new()
        pts_top = [
            bm.verts.new((side * 0.54, -0.15, 0.10)),
            bm.verts.new((side * 0.54, -1.65, 0.12)),
            bm.verts.new((side * 2.55, -1.95, -0.02)),
            bm.verts.new((side * 2.42, -1.30, -0.01)),
        ]
        pts_bot = [
            bm.verts.new((side * 0.54, -0.15, -0.08)),
            bm.verts.new((side * 0.54, -1.65, -0.08)),
            bm.verts.new((side * 2.55, -1.95, -0.09)),
            bm.verts.new((side * 2.42, -1.30, -0.08)),
        ]
        if side > 0:
            bm.faces.new(pts_top)
            bm.faces.new(list(reversed(pts_bot)))
            for i in range(4):
                ni = (i + 1) % 4
                bm.faces.new((pts_top[i], pts_bot[i], pts_bot[ni], pts_top[ni]))
        else:
            bm.faces.new(list(reversed(pts_top)))
            bm.faces.new(pts_bot)
            for i in range(4):
                ni = (i + 1) % 4
                bm.faces.new((pts_top[ni], pts_bot[ni], pts_bot[i], pts_top[i]))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.025, segments=2, affect="EDGES")
        wing = create_mesh_obj(f"MainWing_{sname}", bm, mat_wing, smooth=True)
        mesh = wing.data
        uv_layer = mesh.uv_layers.active.data
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                u = max(0.0, min(1.0, (abs(v.x) - 0.54) / (2.55 - 0.54)))
                vv = max(0.0, min(1.0, (-0.15 - v.y) / 1.85))
                uv_layer[li].uv = (u, vv)

        # Wingtip laser probe
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=8,
            radius1=0.04, radius2=0.015, depth=0.65,
            matrix=Matrix.Translation((side * 2.52, -1.45, -0.05)) @ Matrix.Rotation(math.radians(90), 4, "X")
        )
        create_mesh_obj(f"WingProbe_{sname}", bm, mat_red, smooth=True)

        # Twin chunky rear engine nacelles flanking the aft hull
        bm = bmesh.new()
        bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=Matrix.Translation((side * 0.96, -1.55, 0.14)) @ Matrix.Diagonal((0.46, 0.96, 0.42, 1.0))
        )
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.07, segments=2, affect="EDGES")
        create_mesh_obj(f"EngineNacelle_{sname}", bm, mat_dark, smooth=True)

        # Engine nozzle ring
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=14,
            radius1=0.20, radius2=0.17, depth=0.26,
            matrix=Matrix.Translation((side * 0.96, -2.08, 0.14)) @ Matrix.Rotation(math.radians(90), 4, "X")
        )
        create_mesh_obj(f"EngineNozzle_{sname}", bm, mat_red, smooth=True)

        # Under-nose twin laser cannons
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=10,
            radius1=0.045, radius2=0.032, depth=0.95,
            matrix=Matrix.Translation((side * 0.34, 1.85, -0.26)) @ Matrix.Rotation(math.radians(90), 4, "X")
        )
        create_mesh_obj(f"NoseCannon_{sname}", bm, mat_dark, smooth=True)

    # Dorsal rear spine cowling + central engine nozzle
    bm = bmesh.new()
    bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((0.0, -1.25, 0.36)) @ Matrix.Diagonal((0.52, 1.25, 0.24, 1.0))
    )
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.05, segments=2, affect="EDGES")
    create_mesh_obj("DorsalSpine", bm, mat_hull, smooth=True)

    # Dual-layer thruster exhaust flames (origin at rear y = -2.18)
    bm = bmesh.new()
    for sx in (-0.96, 0.96):
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=10,
            radius1=0.02, radius2=0.19, depth=1.25,
            matrix=Matrix.Translation((sx, -0.62, 0.14)) @ Matrix.Rotation(math.radians(-90), 4, "X")
        )
    flame_outer = create_mesh_obj("FlameExhaustOuter", bm, mat_flame_outer, smooth=True)
    flame_outer.location = (0.0, -2.16, 0.0)

    bm = bmesh.new()
    for sx in (-0.96, 0.96):
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=8,
            radius1=0.015, radius2=0.11, depth=0.78,
            matrix=Matrix.Translation((sx, -0.39, 0.14)) @ Matrix.Rotation(math.radians(-90), 4, "X")
        )
    flame_inner = create_mesh_obj("FlameExhaustInner", bm, mat_flame_inner, smooth=True)
    flame_inner.location = (0.0, -2.16, 0.0)

    ground_scene_min_z_zero()
    export_glb(os.path.join(MODEL_DIR, "foxtrot1.glb"))


# ---------------------------------------------------------------------------
# 4. Build Helios Scout Ship (Matching 05_Helios_scout_ship.jpg)
# ---------------------------------------------------------------------------
def build_helios_scout():
    clear_scene()
    pearl_tex = make_helios_pearl_texture()

    mat_pearl = make_mat("HeliosPearl", (0.96, 0.95, 0.92, 1), metallic=0.22, roughness=0.28, tex_path=pearl_tex)
    mat_gold_edge = make_mat(
        "HeliosGoldEdge", (1.0, 0.84, 0.34, 1), metallic=0.88, roughness=0.18,
        emission=(1.0, 0.78, 0.24, 1), emission_strength=1.45,
    )
    mat_canopy = make_mat("HeliosCanopy", (0.09, 0.10, 0.14, 1), metallic=0.45, roughness=0.08)
    mat_gunmetal = make_mat("HeliosGunmetal", (0.48, 0.52, 0.58, 1), metallic=0.84, roughness=0.26)
    mat_eye = make_mat(
        "HeliosEye", (1.0, 0.86, 0.32, 1), roughness=0.12,
        emission=(1.0, 0.80, 0.22, 1), emission_strength=2.8,
    )

    # 1. Sleek pointed pearl-white spear fuselage (+Y nose)
    bm = bmesh.new()
    profile = [
        (-1.45, 0.42, 0.24, -0.18),
        (-0.75, 0.62, 0.34, -0.22),
        (0.15,  0.54, 0.32, -0.20),
        (1.05,  0.34, 0.22, -0.14),
        (1.85,  0.16, 0.11, -0.08),
        (2.20,  0.05, 0.05, -0.04),
    ]
    segs = 12
    rings = []
    for y, rx, zt, zb in profile:
        ring = []
        for i in range(segs):
            a = (i / segs) * 2.0 * math.pi
            ca, sa = math.cos(a), math.sin(a)
            sx = math.copysign(abs(ca) ** 0.72, ca) * rx
            sz = math.copysign(abs(sa) ** 0.75, sa) * (zt if sa >= 0 else -zb)
            ring.append(bm.verts.new((sx, y, sz)))
        rings.append(ring)
    for r in range(len(rings) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((rings[r][i], rings[r][ni], rings[r + 1][ni], rings[r + 1][i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    hull = create_mesh_obj("ScoutHull", bm, mat_pearl, smooth=True)
    apply_wrap_uv(hull, -1.45, 2.20)

    # Glowing golden nose prow trim & dorsal gold edge rails
    for side in (-1, 1):
        bm = bmesh.new()
        pts = [
            (side * 0.05, 2.22, 0.0),
            (side * 0.22, 1.50, 0.06),
            (side * 0.56, 0.20, 0.12),
            (side * 0.62, -0.90, 0.12),
        ]
        # Build slender glowing gold edge bar along flank
        for i in range(len(pts) - 1):
            p0, p1 = Vector(pts[i]), Vector(pts[i + 1])
            mid = (p0 + p1) * 0.5
            vec = p1 - p0
            length = vec.length
            quat = vec.normalized().to_track_quat('Z', 'Y')
            mat_x = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
            bmesh.ops.create_cone(
                bm, cap_ends=True, cap_tris=False, segments=8,
                radius1=0.042, radius2=0.036, depth=length, matrix=mat_x
            )
        create_mesh_obj(f"GoldHullEdge_{side}", bm, mat_gold_edge, smooth=True)

    # Glowing golden nose core (named HeliosEye so telegraph & hit-flash work!)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.14)
    for v in bm.verts:
        v.co.y = v.co.y * 1.4 + 2.12
        v.co.z *= 0.65
    create_mesh_obj("HeliosEye", bm, mat_eye, smooth=True)

    # 2. Dark smoked glass teardrop cockpit canopy + glowing gold frame
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=1.0)
    for v in bm.verts:
        v.co.x *= 0.28
        v.co.y = v.co.y * 0.68 + 0.12
        v.co.z = max(0.0, v.co.z) * 0.30 + 0.24
    create_mesh_obj("CockpitCanopy", bm, mat_canopy, smooth=True)

    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=False, cap_tris=False, segments=18,
        radius1=0.33, radius2=0.30, depth=0.08,
        matrix=Matrix.Translation((0.0, 0.12, 0.27)) @ Matrix.Diagonal((1.0, 2.25, 1.0, 1.0))
    )
    create_mesh_obj("CanopyGoldBezel", bm, mat_gold_edge, smooth=True)

    # 3. Swept-back pearl-white delta wings with glowing gold edges & forward wing-root cannons
    for side, sname in [(-1, "L"), (1, "R")]:
        bm = bmesh.new()
        pts_top = [
            bm.verts.new((side * 0.50, 0.18, 0.10)),
            bm.verts.new((side * 0.50, -1.05, 0.10)),
            bm.verts.new((side * 2.05, -1.20, 0.02)),
            bm.verts.new((side * 1.92, -0.78, 0.02)),
        ]
        pts_bot = [
            bm.verts.new((side * 0.50, 0.18, -0.08)),
            bm.verts.new((side * 0.50, -1.05, -0.08)),
            bm.verts.new((side * 2.05, -1.20, -0.05)),
            bm.verts.new((side * 1.92, -0.78, -0.05)),
        ]
        if side > 0:
            bm.faces.new(pts_top)
            bm.faces.new(list(reversed(pts_bot)))
            for i in range(4):
                ni = (i + 1) % 4
                bm.faces.new((pts_top[i], pts_bot[i], pts_bot[ni], pts_top[ni]))
        else:
            bm.faces.new(list(reversed(pts_top)))
            bm.faces.new(pts_bot)
            for i in range(4):
                ni = (i + 1) % 4
                bm.faces.new((pts_top[ni], pts_bot[ni], pts_bot[i], pts_top[i]))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.022, segments=2, affect="EDGES")
        create_mesh_obj(f"ScoutWing_{sname}", bm, mat_pearl, smooth=True)

        # Glowing gold leading & trailing edge bars on each wing
        for (p0, p1) in [
            (Vector((side * 0.52, 0.18, 0.02)), Vector((side * 1.95, -0.78, -0.01))),
            (Vector((side * 0.52, -1.05, 0.02)), Vector((side * 2.05, -1.20, -0.01))),
        ]:
            bm = bmesh.new()
            mid = (p0 + p1) * 0.5
            vec = p1 - p0
            quat = vec.normalized().to_track_quat('Z', 'Y')
            bmesh.ops.create_cone(
                bm, cap_ends=True, cap_tris=False, segments=8,
                radius1=0.04, radius2=0.03, depth=vec.length,
                matrix=Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
            )
            create_mesh_obj(f"WingGoldEdge_{sname}", bm, mat_gold_edge, smooth=True)

        # Twin angled dorsal tail fins with glowing gold edges
        bm = bmesh.new()
        bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=(
                Matrix.Translation((side * 0.44, -0.95, 0.52))
                @ Matrix.Rotation(math.radians(-side * 16), 4, "Y")
                @ Matrix.Rotation(math.radians(-24), 4, "X")
                @ Matrix.Diagonal((0.06, 0.56, 0.72, 1.0))
            )
        )
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.012, segments=2, affect="EDGES")
        create_mesh_obj(f"TailFin_{sname}", bm, mat_pearl, smooth=True)

        bm = bmesh.new()
        bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=(
                Matrix.Translation((side * 0.47, -0.74, 0.58))
                @ Matrix.Rotation(math.radians(-side * 16), 4, "Y")
                @ Matrix.Rotation(math.radians(-24), 4, "X")
                @ Matrix.Diagonal((0.075, 0.08, 0.74, 1.0))
            )
        )
        create_mesh_obj(f"TailFinGold_{sname}", bm, mat_gold_edge, smooth=True)

        # Wing-root forward laser cannon
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=12,
            radius1=0.14, radius2=0.12, depth=0.45,
            matrix=Matrix.Translation((side * 0.72, 0.08, 0.0)) @ Matrix.Rotation(math.radians(90), 4, "X")
        )
        create_mesh_obj(f"CannonPod_{sname}", bm, mat_gunmetal, smooth=True)

        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=10,
            radius1=0.055, radius2=0.042, depth=1.05,
            matrix=Matrix.Translation((side * 0.72, 0.72, 0.0)) @ Matrix.Rotation(math.radians(90), 4, "X")
        )
        create_mesh_obj(f"CannonBarrel_{sname}", bm, mat_gunmetal, smooth=True)

    # Rear glowing gold thruster core
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.22)
    for v in bm.verts:
        v.co.y = v.co.y * 1.4 - 1.52
    create_mesh_obj("ThrusterGlow", bm, mat_eye, smooth=True)

    ground_scene_min_z_zero()
    export_glb(os.path.join(MODEL_DIR, "helios_scout.glb"))


# ---------------------------------------------------------------------------
# 5. Build Props Pack (Asteroids, Keronoid Crystal, Energy Crystal, Ship Part)
# ---------------------------------------------------------------------------
def build_props():
    clear_scene()
    mat_rock = make_vcol_mat("AsteroidRock", roughness=0.82, metallic=0.04)
    mat_keronoid = make_mat(
        "KeronoidMat", (0.27, 0.85, 0.96, 1), metallic=0.1, roughness=0.18,
        emission=(0.24, 0.86, 0.98, 1), emission_strength=1.8
    )
    mat_energy = make_mat(
        "EnergyCrystalMat", (0.86, 0.16, 0.84, 1), metallic=0.12, roughness=0.22,
        emission=(0.90, 0.15, 0.86, 1), emission_strength=1.25
    )
    mat_part_gold = make_mat("ShipPartGold", (0.90, 0.72, 0.24, 1), metallic=0.65, roughness=0.28)

    palettes = [
        ((0.22, 0.30, 0.38), (0.38, 0.50, 0.58)),
        ((0.20, 0.36, 0.42), (0.34, 0.54, 0.60)),
        ((0.32, 0.28, 0.34), (0.50, 0.44, 0.48)),
    ]
    for idx, (col_lo, col_hi) in enumerate(palettes):
        rng = random.Random(101 + idx * 37)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        craters = [Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized() for _ in range(4)]
        sx, sy, sz = rng.uniform(0.85, 1.2), rng.uniform(0.8, 1.15), rng.uniform(0.75, 1.1)
        for v in bm.verts:
            d = v.co.normalized()
            noise = (
                0.14 * math.sin(d.x * 3.2 + idx) * math.cos(d.y * 2.9)
                + 0.10 * math.cos(d.z * 4.1 - idx * 2)
            )
            crater_dip = 0.0
            for c in craters:
                dist = (d - c).length
                if dist < 0.55:
                    crater_dip -= 0.18 * (1.0 - dist / 0.55) ** 2
            r = 1.0 + noise + crater_dip
            v.co = Vector((d.x * r * sx, d.y * r * sy, d.z * r * sz))
        mesh = bpy.data.meshes.new(f"Asteroid_{idx}")
        bm.normal_update()
        bm.to_mesh(mesh)
        bm.free()

        col_attr = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                t = max(0.0, min(1.0, (v.length - 0.72) / 0.45))
                r = col_lo[0] + (col_hi[0] - col_lo[0]) * t
                g = col_lo[1] + (col_hi[1] - col_lo[1]) * t
                b = col_lo[2] + (col_hi[2] - col_lo[2]) * t
                col_attr.data[li].color = (r, g, b, 1.0)
        obj = bpy.data.objects.new(f"Asteroid_{idx}", mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(mat_rock)
        obj.location = (idx * 3.5, 0.0, 0.0)
        ensure_uv_box(obj)

    # Keronoid Crystal
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.45, radius2=0.0, depth=0.75, matrix=Matrix.Translation((0, 0, 0.375)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.0, radius2=0.45, depth=0.65, matrix=Matrix.Translation((0, 0, -0.325)))
    obj = create_mesh_obj("KeronoidCrystal", bm, mat_keronoid, smooth=False)
    obj.location = (11.0, 0.0, 0.0)

    # Energy Crystal
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.58, radius2=0.0, depth=0.95, matrix=Matrix.Translation((0, 0, 0.475)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.0, radius2=0.58, depth=0.85, matrix=Matrix.Translation((0, 0, -0.425)))
    obj = create_mesh_obj("EnergyCrystal", bm, mat_energy, smooth=False)
    obj.location = (14.5, 0.0, 0.0)

    # Ship Part
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=0.85)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.14, segments=2, affect="EDGES")
    obj = create_mesh_obj("ShipPart", bm, mat_part_gold, smooth=True)
    obj.location = (18.0, 0.0, 0.0)

    ground_scene_min_z_zero()
    export_glb(os.path.join(MODEL_DIR, "props.glb"))


if __name__ == "__main__":
    build_foxtrot1()
    build_helios_scout()
    build_props()
    print("All stylized space models built successfully!")
