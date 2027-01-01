"""Build realistic, sculpted 3D .glb character, creature, enemy, and warship models
for Mission Control, Training 2 (Boarding), and Mission 1 in headless Blender.

Models produced in /workspace/assets/models/:
  - asher.glb           (Asher Sebastopol: sculpted human, reference face, layered blond hair,
                         detailed dark flight suit + Star Command patch, robotic RIGHT arm)
  - ashlyn.glb          (Ashlyn Sebastopol: sculpted human, reference face, blond ponytail,
                         detailed dark flight suit + Star Command patch, robotic LEFT arm)
  - commander.glb       (Veteran Star Command Fleet Commander: short gray hair, beard, tactical coat)
  - crew.glb            (4 distinct realistic Mission Control crew members: Crew_0..Crew_3)
  - pepe.glb            (Cute detailed baby jaguar cub with soft spotted fur, big eyes, rounded ears)
  - helios_guard.glb    (Tall gold-and-white Helios robot guard with sun-ray armor, single golden eye, arm blasters)
  - helios_boss.glb     (Huge gold-and-white Helios boss warship with 4 gun turrets & opening docking bay)
  - boarding_parts.glb  (5 ship upgrade parts + huge golden PowerCore reactor)
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

MODEL_DIR = "/workspace/assets/models"
TMP_TEX_DIR = "/tmp/combat_loop_tex"
PORTRAIT_DIR = "/workspace/assets/portraits"
REF_SHEET_PATH = "/uploads/5722d19f-6e14-4ef5-b809-f6f213704cf5/Asher_and_Ashlyn_-_Character_Reference.png"

os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(TMP_TEX_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# 1. High-Detail PBR Textures & Reference-Matched Face Atlases
# ---------------------------------------------------------------------------
def extract_star_command_patch() -> str:
    """Crop the Star Command winged-star patch from the reference sheet (or draw crisp fallback)."""
    out_path = os.path.join(TMP_TEX_DIR, "star_command_patch.png")
    if os.path.exists(REF_SHEET_PATH):
        ref = Image.open(REF_SHEET_PATH).convert("RGBA")
        w, h = ref.size
        # Bottom-left "PRIMARY PATCH" box on the 2688x1520 reference sheet
        x0 = int(w * 0.029)
        y0 = int(h * 0.842)
        x1 = int(w * 0.098)
        y1 = int(h * 0.960)
        crop = ref.crop((x0, y0, x1, y1)).resize((256, 256), Image.LANCZOS)
        crop = ImageEnhance.Contrast(crop).enhance(1.18)
        crop.save(out_path)
        return out_path

    img = Image.new("RGBA", (256, 256), (22, 26, 34, 255))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([8, 8, 248, 248], radius=16, fill=(24, 28, 36, 255), outline=(185, 195, 210, 255), width=6)
    d.polygon([(128, 56), (148, 120), (214, 120), (160, 158), (180, 220), (128, 182), (76, 220), (96, 158), (42, 120), (108, 120)], fill=(228, 232, 240, 255))
    img.save(out_path)
    return out_path


def make_face_atlas_from_portrait(
    portrait_path: str,
    out_name: str,
    skin_rgb: tuple,
    crop_box: tuple,  # (x0, y0, x1, y1) normalized in portrait
    target_u_span: float = 0.42,
    target_v_range: tuple = (0.12, 0.86),
    brighten: float = 1.12,
) -> str:
    """Build a seamless 512x512 cylindrical head texture with the reference face
    feathered cleanly into the front center (u=0.5) so zero hard seams appear."""
    W, H = 512, 512
    base = Image.new("RGBA", (W, H), (*skin_rgb, 255))
    rng = random.Random(hash(out_name) & 0xFFFF)
    bdraw = ImageDraw.Draw(base)
    # Subtle natural skin pores & warm shading around sides/back of head
    for _ in range(1400):
        px = rng.randint(0, W - 1)
        py = rng.randint(0, H - 1)
        r = rng.randint(1, 5)
        dv = rng.randint(-10, 10)
        c = (
            max(0, min(255, skin_rgb[0] + dv)),
            max(0, min(255, skin_rgb[1] + dv)),
            max(0, min(255, skin_rgb[2] + dv)),
            70,
        )
        bdraw.ellipse([px - r, py - r, px + r, py + r], fill=c)

    if os.path.exists(portrait_path):
        src = Image.open(portrait_path).convert("RGBA")
        sw, sh = src.size
        cx0, cy0, cx1, cy1 = crop_box
        face = src.crop((int(sw * cx0), int(sh * cy0), int(sw * cx1), int(sh * cy1)))
        face = ImageEnhance.Brightness(face).enhance(brighten)
        face = ImageEnhance.Contrast(face).enhance(1.06)

        fw = int(W * target_u_span)
        fh = int(H * (target_v_range[1] - target_v_range[0]))
        face = face.resize((fw, fh), Image.LANCZOS)

        # Create smooth elliptical feathered alpha mask so face blends seamlessly into skin
        mask = Image.new("L", (fw, fh), 0)
        mdraw = ImageDraw.Draw(mask)
        pad_x = int(fw * 0.08)
        pad_y = int(fh * 0.06)
        mdraw.ellipse([pad_x, pad_y, fw - pad_x, fh - pad_y], fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(radius=max(10, fw // 11)))

        px = (W - fw) // 2
        # PIL y=0 is top (v=1.0 in Blender UV!), so top of face is H * (1 - v_max)
        py = int(H * (1.0 - target_v_range[1]))
        base.paste(face, (px, py), mask)

    out_path = os.path.join(TMP_TEX_DIR, out_name)
    base.save(out_path)
    return out_path


def make_procedural_crew_face(
    out_name: str,
    skin_rgb: tuple,
    brow_rgb: tuple,
    iris_rgb: tuple,
    lip_rgb: tuple,
    has_stubble: bool = False,
) -> str:
    """Paint a clean, realistic shaded human face texture for Mission Control crew members."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (*skin_rgb, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(hash(out_name) & 0xFFFF)

    # Subtle natural skin grain
    for _ in range(1200):
        px = rng.randint(0, W - 1)
        py = rng.randint(0, H - 1)
        dv = rng.randint(-8, 8)
        c = tuple(max(0, min(255, skin_rgb[i] + dv)) for i in range(3)) + (65,)
        d.ellipse([px - 2, py - 2, px + 2, py + 2], fill=c)

    # Soft cheek/forehead shading
    shadow = tuple(max(0, int(c * 0.78)) for c in skin_rgb)
    hi = tuple(min(255, int(c * 1.12)) for c in skin_rgb)

    # Nose bridge highlight & nostrils (u=0.5 -> x=256)
    d.rounded_rectangle([248, 224, 264, 286], radius=6, fill=(*hi, 120))
    d.ellipse([240, 276, 254, 290], fill=(*shadow, 140))
    d.ellipse([258, 276, 272, 290], fill=(*shadow, 140))
    d.ellipse([244, 282, 252, 288], fill=(45, 28, 24, 180))
    d.ellipse([260, 282, 268, 288], fill=(45, 28, 24, 180))

    # Eyes (around x=212 and x=300, y=222)
    for ex in (212, 300):
        # Socket shadow
        d.ellipse([ex - 26, 206, ex + 26, 238], fill=(*shadow, 110))
        # Sclera
        d.ellipse([ex - 18, 214, ex + 18, 230], fill=(236, 232, 226, 255))
        # Iris
        d.ellipse([ex - 8, 214, ex + 8, 230], fill=(*iris_rgb, 255))
        # Pupil
        d.ellipse([ex - 4, 218, ex + 4, 226], fill=(16, 16, 20, 255))
        # Catchlight
        d.ellipse([ex - 3, 216, ex + 1, 220], fill=(255, 255, 255, 230))
        # Upper lash line
        d.arc([ex - 19, 212, ex + 19, 232], start=195, end=345, fill=(28, 22, 20, 255), width=4)
        # Eyebrow
        d.rounded_rectangle([ex - 24, 194, ex + 24, 204], radius=4, fill=(*brow_rgb, 235))

    # Lips (y=318..338)
    d.ellipse([230, 316, 282, 336], fill=(*lip_rgb, 230))
    d.line([(230, 325), (282, 325)], fill=(max(0, lip_rgb[0] - 55), max(0, lip_rgb[1] - 45), max(0, lip_rgb[2] - 45), 220), width=3)

    # Optional light jaw stubble
    if has_stubble:
        for _ in range(900):
            sx = rng.randint(185, 327)
            sy = rng.randint(300, 395)
            if (sx - 256) ** 2 / (76 ** 2) + (sy - 348) ** 2 / (56 ** 2) < 1.0:
                if not (224 < sx < 288 and 312 < sy < 340):
                    d.point((sx, sy), fill=(*brow_rgb, 95))

    img = img.filter(ImageFilter.GaussianBlur(radius=0.8))
    out_path = os.path.join(TMP_TEX_DIR, out_name)
    img.save(out_path)
    return out_path


def make_flight_suit_texture() -> str:
    """Weathered navy-blue flight suit texture matching 01_Asher_and_Ashlyn_-_character_sheet.jpg."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (44, 62, 86, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(101)

    # Painterly navy fabric shading & subtle weathered scuffs
    for _ in range(1800):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        r = rng.randint(3, 14)
        v = rng.randint(-12, 16)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(44 + v, 62 + v, 86 + v, 68))

    # Subtle warm dust/wear patches like the character sheet
    for _ in range(65):
        x = rng.randint(20, W - 20)
        y = rng.randint(60, H - 40)
        rx = rng.randint(8, 22)
        ry = rng.randint(6, 16)
        d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=(116, 98, 74, 48))

    # Clean ink zipper & stitched seams
    d.line([(256, 0), (256, H)], fill=(18, 24, 34, 255), width=5)
    for x in (112, 400):
        d.line([(x, 0), (x, H)], fill=(24, 34, 48, 220), width=3)
    for y in (150, 305, 420):
        d.line([(0, y), (W, y)], fill=(24, 34, 48, 220), width=3)

    path = os.path.join(TMP_TEX_DIR, "flight_suit_navy.png")
    img.save(path)
    return path


def make_boarding_armor_texture() -> str:
    """Matte charcoal-black segmented tactical boarding armor texture matching 01_Asher_and_Ashlyn_-_character_sheet.jpg."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (36, 40, 46, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(109)

    for _ in range(1400):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        r = rng.randint(3, 12)
        v = rng.randint(26, 56)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(v, v + 2, v + 5, 65))

    # Crisp dark armor plate seams & metallic edge highlights
    for y in (84, 176, 268, 360, 444):
        d.line([(0, y), (W, y)], fill=(14, 16, 20, 255), width=5)
        d.line([(0, y + 4), (W, y + 4)], fill=(86, 94, 106, 175), width=2)
    for x in (128, 256, 384):
        d.line([(x, 0), (x, H)], fill=(14, 16, 20, 240), width=4)

    path = os.path.join(TMP_TEX_DIR, "boarding_armor_black.png")
    img.save(path)
    return path


def make_robotic_arm_texture() -> str:
    """Stylized white/silver & gunmetal robotic right arm matching 01_Asher_and_Ashlyn_-_character_sheet.jpg."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (212, 218, 226, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(202)

    for _ in range(700):
        y = rng.randint(0, H - 1)
        v = rng.randint(185, 232)
        d.line([(0, y), (W, y)], fill=(v, v + 3, v + 6, 75), width=2)

    for y in range(52, H, 84):
        d.rectangle([0, y, W, y + 14], fill=(38, 42, 50, 255))
        d.line([(0, y), (W, y)], fill=(242, 246, 252, 255), width=2)

    for x in (128, 256, 384):
        d.line([(x, 0), (x, H)], fill=(48, 54, 64, 220), width=4)

    path = os.path.join(TMP_TEX_DIR, "robotic_arm_metal.png")
    img.save(path)
    return path


def make_sleeve_patch() -> str:
    """Dark navy/charcoal shoulder patch with bold gold winged Star Command insignia."""
    out_path = os.path.join(TMP_TEX_DIR, "sleeve_patch_gold.png")
    img = Image.new("RGBA", (256, 256), (26, 34, 46, 255))
    d = ImageDraw.Draw(img)
    d.polygon([(24, 24), (232, 24), (222, 168), (128, 236), (34, 168)], fill=(26, 34, 46, 255), outline=(218, 166, 46, 255))
    d.line([(24, 24), (232, 24), (222, 168), (128, 236), (34, 168), (24, 24)], fill=(218, 166, 46, 255), width=10)
    d.polygon([(46, 108), (108, 96), (96, 134), (58, 138)], fill=(226, 174, 52, 255))
    d.polygon([(210, 108), (148, 96), (160, 134), (198, 138)], fill=(226, 174, 52, 255))
    d.polygon([
        (128, 56), (140, 96), (180, 96), (148, 120), (160, 160),
        (128, 136), (96, 160), (108, 120), (76, 96), (116, 96)
    ], fill=(242, 198, 72, 255))
    img.save(out_path)
    return out_path


def make_name_tape_texture() -> str:
    """Stylized navy/gold wing emblem chest tape matching 01_Asher_and_Ashlyn_-_character_sheet.jpg."""
    out_path = os.path.join(TMP_TEX_DIR, "name_tape_sebastopol.png")
    img = Image.new("RGBA", (256, 64), (28, 36, 48, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([2, 2, 253, 61], outline=(214, 174, 72, 255), width=3)
    d.polygon([(36, 32), (114, 20), (128, 34), (142, 20), (220, 32), (140, 44), (128, 38), (116, 44)], fill=(232, 190, 78, 255))
    img.save(out_path)
    return out_path


def make_hair_texture(out_name: str, base_rgb: tuple, hi_rgb: tuple, lo_rgb: tuple) -> str:
    """Painterly multi-tone stylized blond/silver hair strand texture."""
    W, H = 256, 256
    img = Image.new("RGBA", (W, H), (*base_rgb, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(hash(out_name) & 0xFFFF)
    for _ in range(800):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        length = rng.randint(24, 90)
        pick = rng.random()
        col = hi_rgb if pick > 0.62 else (lo_rgb if pick < 0.34 else base_rgb)
        dv = rng.randint(-10, 10)
        c = tuple(max(0, min(255, col[i] + dv)) for i in range(3)) + (165,)
        d.line([(x, y), (x + rng.randint(-4, 4), min(H - 1, y + length))], fill=c, width=rng.randint(2, 4))
    img = img.filter(ImageFilter.GaussianBlur(radius=0.5))
    out_path = os.path.join(TMP_TEX_DIR, out_name)
    img.save(out_path)
    return out_path


def make_pepe_textures() -> tuple:
    """Painterly baby cheetah cub fur texture matching 03_Pepe_-_elemental_powers.jpg:
    warm golden-tan fur, cream underside, crisp solid dark cheetah spots, and facial tear stripes."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (226, 174, 98, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(303)

    # Warm cream underside gradient
    for y in range(H):
        t = max(0.0, (y - H * 0.64) / (H * 0.36))
        if t > 0:
            r = int(226 + (248 - 226) * t)
            g = int(174 + (236 - 174) * t)
            b = int(98 + (208 - 98) * t)
            d.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # Painterly golden fur brush strokes
    for _ in range(2600):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        dx = rng.randint(6, 16)
        v = rng.randint(-16, 18)
        c = (max(0, min(255, 226 + v)), max(0, min(255, 174 + v)), max(0, min(255, 98 + v // 2)), 85)
        d.line([(x, y), (x + dx, y + rng.randint(-3, 3))], fill=c, width=2)

    # Crisp solid round dark cheetah spots (not rosettes!) matching 03_Pepe_-_elemental_powers.jpg
    for _ in range(220):
        cx = rng.randint(10, W - 10)
        cy = rng.randint(10, int(H * 0.80))
        rx = rng.randint(5, 11)
        ry = rng.randint(5, 10)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(32, 22, 16, 245))

    fur_path = os.path.join(TMP_TEX_DIR, "pepe_fur.png")
    img.save(fur_path)

    # Head texture: warm golden cheetah cub forehead with spots, cream muzzle & iconic black tear stripes!
    head_img = img.copy()
    hd = ImageDraw.Draw(head_img)
    for r in range(80, 18, -8):
        alpha = int(38 * (1.0 - r / 90.0))
        hd.ellipse([256 - r, 294 - int(r * 0.7), 256 + r, 294 + int(r * 0.7)], fill=(248, 238, 214, alpha))
    # Iconic cheetah black tear stripes curving down from inner eye corners to sides of muzzle
    hd.line([(228, 232), (236, 268), (240, 304)], fill=(24, 18, 14, 245), width=7)
    hd.line([(284, 232), (276, 268), (272, 304)], fill=(24, 18, 14, 245), width=7)

    forehead_spots = [
        (234, 142, 7, 6), (278, 142, 7, 6), (214, 168, 8, 6), (298, 168, 8, 6),
        (246, 118, 6, 5), (266, 118, 6, 5), (196, 205, 7, 6), (316, 205, 7, 6),
        (224, 106, 6, 5), (288, 106, 6, 5), (256, 132, 6, 5),
    ]
    for sx, sy, srx, sry in forehead_spots:
        hd.ellipse([sx - srx, sy - sry, sx + srx, sy + sry], fill=(32, 22, 16, 245))

    head_path = os.path.join(TMP_TEX_DIR, "pepe_head_fur.png")
    head_img.save(head_path)
    return fur_path, head_path


def make_helios_armor_texture() -> str:
    """Pearl-white & glowing-gold Helios hull/armor texture matching 05 and 06."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (242, 240, 232, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(404)

    for _ in range(600):
        x = rng.randint(0, W - 1)
        y = rng.randint(0, H - 1)
        r = rng.randint(3, 14)
        v = rng.randint(222, 250)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(v, v - 1, v - 4, 48))

    gold = (242, 194, 58, 255)
    ink = (36, 34, 32, 255)
    d.rectangle([0, 0, W, 28], fill=gold)
    d.rectangle([0, H - 28, W, H], fill=gold)
    d.line([(0, 28), (W, 28)], fill=ink, width=4)
    d.line([(0, H - 28), (W, H - 28)], fill=ink, width=4)

    # Stylized chevron gold filigree seams
    for y in (128, 256, 384):
        d.line([(0, y), (W // 2, y - 42), (W, y)], fill=ink, width=3)
        d.line([(0, y + 6), (W // 2, y - 36), (W, y + 6)], fill=gold, width=4)

    path = os.path.join(TMP_TEX_DIR, "helios_guard_armor.png")
    img.save(path)
    return path


# ---------------------------------------------------------------------------
# 2. Blender Sculpted Mesh & UV Utilities
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.55, emission=None, emission_strength=0.0, tex_path=None):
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


def add_box_uvs(mesh, scale=0.8):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale + 0.5, co.y * scale + 0.5
            elif ax >= ay:
                u, v = co.y * scale + 0.5, co.z * scale + 0.5
            else:
                u, v = co.x * scale + 0.5, co.z * scale + 0.5
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


def add_front_head_uvs(mesh, z_min, z_max):
    """Front-aligned cylindrical UV mapping for sculpted heads facing +Y.
    +X (character's right) maps to u < 0.5 (viewer's left in portrait),
    -X (character's left) maps to u > 0.5 (viewer's right in portrait)."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    z_span = max(1e-4, z_max - z_min)
    for face in bm.faces:
        # Compute mean angle to avoid UV wrap seam tearing on the back of the head
        us = []
        vs = []
        for loop in face.loops:
            co = loop.vert.co
            ang = math.atan2(co.x, co.y)  # 0 at front (+Y), +pi/-pi at back (-Y)
            u = 0.5 - ang / (2.0 * math.pi)
            v = max(0.01, min(0.99, (co.z - z_min) / z_span))
            us.append(u)
            vs.append(v)
        # Fix seam crossing on back faces
        if max(us) - min(us) > 0.5:
            us = [u + 1.0 if u < 0.5 else u for u in us]
        for loop, u, v in zip(face.loops, us, vs):
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


def finalize_mesh(name, bm, mat, parent=None, location=(0, 0, 0), subsurf=0, uv_mode="box", z_range=None):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    if uv_mode == "head" and z_range is not None:
        add_front_head_uvs(mesh, z_range[0], z_range[1])
    elif uv_mode == "box":
        add_box_uvs(mesh)
    # uv_mode == "keep" preserves UVs already written on bm

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    if parent is not None:
        obj.parent = parent
    if subsurf > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
    return obj


def bm_loft(rings, segs=16, cap_bottom=True, cap_top=True, deform_fn=None):
    """Build a smooth organic lofted mesh from anatomical cross-section rings.
    Each ring is (z, rx, ry, x_off, y_off). Optional deform_fn(ring_idx, angle, x, y, z) -> (x, y, z)."""
    bm = bmesh.new()
    vert_rings = []
    for ri, (z, rx, ry, xo, yo) in enumerate(rings):
        ring_verts = []
        for si in range(segs):
            ang = (si / segs) * math.pi * 2.0
            # Start at +Y front so seam is cleanly at -Y back
            x = xo + math.sin(ang) * rx
            y = yo + math.cos(ang) * ry
            vz = z
            if deform_fn is not None:
                x, y, vz = deform_fn(ri, ang, x, y, vz)
            ring_verts.append(bm.verts.new((x, y, vz)))
        vert_rings.append(ring_verts)

    for ri in range(len(vert_rings) - 1):
        r0 = vert_rings[ri]
        r1 = vert_rings[ri + 1]
        for si in range(segs):
            s1 = (si + 1) % segs
            bm.faces.new((r0[si], r0[s1], r1[s1], r1[si]))

    if cap_bottom and len(vert_rings) > 0:
        bm.faces.new(list(reversed(vert_rings[0])))
    if cap_top and len(vert_rings) > 0:
        bm.faces.new(vert_rings[-1])
    return bm


def bm_tube_along_points(pts, radii, segs=10, cap_ends=True):
    """Build a smooth curved tube (hair lock, cable, tail, finger) along 3D centerline points."""
    bm = bmesh.new()
    rings = []
    n = len(pts)
    for i in range(n):
        p = Vector(pts[i])
        if i == 0:
            tangent = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(pts[i - 1])).normalized()
        else:
            tangent = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
        binorm = tangent.cross(ref).normalized()
        norm = binorm.cross(tangent).normalized()
        r = radii[i]
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.pi * 2.0
            v = p + (norm * math.cos(ang) + binorm * math.sin(ang)) * r
            ring.append(bm.verts.new(v))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
    if cap_ends and len(rings) >= 2:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return bm


def bm_box(sx, sy, sz, bevel=0.015, offset=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, verts=bm.verts, vec=Vector((sx, sy, sz)))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(offset))
    return bm


def bm_sphere(rx, ry, rz, segs=14, rings=10, offset=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, verts=bm.verts, vec=Vector((rx, ry, rz)))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(offset))
    return bm


def bm_capsule(radius_top, radius_bot, height, segs=12, offset=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=radius_bot, radius2=radius_top, depth=height,
    )
    bmesh.ops.bevel(
        bm, geom=bm.edges[:], offset=min(radius_top, radius_bot) * 0.25,
        segments=2, affect="EDGES", clamp_overlap=True,
    )
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(offset))
    return bm


def create_patch_quad(name, width, height, mat, parent, location, rot_euler=(0, 0, 0)):
    """Create a crisp UV-mapped patch/badge quad facing +Y."""
    bm = bmesh.new()
    hw, hh = width * 0.5, height * 0.5
    v0 = bm.verts.new((-hw, 0, -hh))
    v1 = bm.verts.new((hw, 0, -hh))
    v2 = bm.verts.new((hw, 0, hh))
    v3 = bm.verts.new((-hw, 0, hh))
    # Face normal toward +Y
    face = bm.faces.new((v1, v0, v3, v2))
    uv_layer = bm.loops.layers.uv.verify()
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    obj = finalize_mesh(name, bm, mat, parent, location=location, uv_mode="keep")
    obj.rotation_euler = rot_euler
    return obj


def create_empty(name, location=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = location
    bpy.context.scene.collection.objects.link(emp)
    if parent is not None:
        emp.parent = parent
    return emp


def ground_scene_to_zero():
    bpy.context.view_layer.update()
    min_z = 1e9
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                if wc.z < min_z:
                    min_z = wc.z
    if min_z < 1e8 and abs(min_z) > 1e-4:
        for obj in bpy.context.scene.objects:
            if obj.parent is None:
                obj.location.z -= min_z


def export_glb(filename):
    ground_scene_to_zero()
    out_path = os.path.join(MODEL_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_lights=False,
        export_image_format="WEBP",
        export_image_quality=85,
        export_apply=True,
    )
    print(f"Exported {out_path}")


# ---------------------------------------------------------------------------
# 3. Realistic Sculpted Humanoid Builder (Asher, Ashlyn, Commander, Crew)
# ---------------------------------------------------------------------------
def build_sculpted_head(head_grp, face_mat, skin_mat, hair_mat, eye_glass_mat, style: str, is_female: bool):
    """Build an anatomically contoured 3D head with brow ridge, eye sockets, nose,
    lips, chin, sculpted ears, and rich layered 3D hair."""
    s = 0.94 if is_female else 1.0
    # 13 anatomical rings from under-chin (z=0.055) to crown (z=0.285)
    head_rings = [
        (0.055, 0.044 * s, 0.046 * s, 0.0, 0.012),  # chin base
        (0.072, 0.068 * s, 0.076 * s, 0.0, 0.022),  # lower jaw / chin
        (0.098, 0.084 * s, 0.096 * s, 0.0, 0.018),  # mouth / jaw angle
        (0.125, 0.092 * s, 0.104 * s, 0.0, 0.012),  # lower cheek / upper lip
        (0.152, 0.098 * s, 0.108 * s, 0.0, 0.008),  # cheekbones / nose
        (0.178, 0.097 * s, 0.109 * s, 0.0, 0.005),  # eye line
        (0.204, 0.099 * s, 0.112 * s, 0.0, 0.002),  # brow ridge
        (0.232, 0.098 * s, 0.112 * s, 0.0, -0.004), # forehead
        (0.258, 0.086 * s, 0.100 * s, 0.0, -0.008), # upper cranium
        (0.278, 0.058 * s, 0.068 * s, 0.0, -0.010), # crown
        (0.288, 0.022 * s, 0.026 * s, 0.0, -0.010), # apex
    ]

    def face_deform(ri, ang, x, y, z):
        # ang=0 is +Y (front center). Wrap to [-pi, pi]
        a = ang if ang <= math.pi else ang - 2.0 * math.pi
        front = max(0.0, math.cos(a))
        # Subtle eye socket depression around ri==5, a ~= ±0.35
        if ri == 5:
            eye_l = math.exp(-((a - 0.34) / 0.18) ** 2)
            eye_r = math.exp(-((a + 0.34) / 0.18) ** 2)
            y -= (eye_l + eye_r) * 0.008 * s
            # Nose bridge protrusion at a=0
            y += math.exp(-(a / 0.13) ** 2) * 0.011 * s
        # Nose tip protrusion at ri==4, a=0
        if ri == 4:
            y += math.exp(-(a / 0.14) ** 2) * 0.020 * s
            # Cheekbone lift at ±0.55
            cb = math.exp(-((abs(a) - 0.55) / 0.22) ** 2)
            y += cb * 0.005 * s
        # Lip contour at ri==2..3
        if ri in (2, 3):
            lip = math.exp(-(a / 0.24) ** 2)
            y += lip * (0.008 if ri == 3 else 0.005) * s
        # Brow ridge at ri==6
        if ri == 6:
            y += (front ** 3) * 0.006 * s
        # Chin taper at ri==1
        if ri == 1:
            x *= (0.86 if is_female else 0.94)
            y += (front ** 4) * 0.007 * s
        return (x, y, z)

    bm_head = bm_loft(head_rings, segs=22, cap_bottom=True, cap_top=True, deform_fn=face_deform)
    finalize_mesh("HeadSkull", bm_head, face_mat, head_grp, subsurf=1, uv_mode="head", z_range=(0.062, 0.268))

    # Sculpted ears on left/right sides
    for side in (-1, 1):
        ear_pts = [
            (side * 0.094 * s, -0.002, 0.132),
            (side * 0.106 * s, -0.012, 0.155),
            (side * 0.104 * s, -0.014, 0.184),
            (side * 0.092 * s, -0.006, 0.186),
        ]
        bm_ear = bm_tube_along_points(ear_pts, [0.009, 0.013, 0.012, 0.008], segs=8)
        finalize_mesh(f"Ear_{'R' if side > 0 else 'L'}", bm_ear, skin_mat, head_grp)

    # Subtle glossy cornea lenses in the eye sockets for realistic specular catchlights
    for ex in (-0.032 * s, 0.032 * s):
        finalize_mesh(
            "EyeCornea",
            bm_sphere(0.011 * s, 0.006 * s, 0.009 * s, 10, 8, (ex, 0.098 * s, 0.176)),
            eye_glass_mat,
            head_grp,
        )

    # Layered 3D Hair by character style
    if style == "asher":
        # Fuller tousled layered golden-blond hair matching title art & reference sheet
        cap_rings = [
            (0.155, 0.103, 0.116, 0.0, -0.012),
            (0.195, 0.109, 0.122, 0.0, -0.008),
            (0.234, 0.112, 0.124, 0.0, -0.005),
            (0.268, 0.098, 0.110, 0.0, -0.007),
            (0.296, 0.066, 0.076, 0.0, -0.009),
            (0.308, 0.022, 0.026, 0.0, -0.009),
        ]
        def asher_cap(ri, ang, x, y, z):
            a = ang if ang <= math.pi else ang - 2.0 * math.pi
            if abs(a) < 0.92 and ri <= 1:
                y = min(y, 0.016)
            return (x, y, z)
        finalize_mesh("HairCrown", bm_loft(cap_rings, segs=18, deform_fn=asher_cap), hair_mat, head_grp, subsurf=1)

        # Layered tousled blond locks: side-parted swept bangs, temple waves & shaggy nape
        locks = [
            # Parted front tousled bangs sweeping left & right across forehead
            ([(0.015, 0.035, 0.302), (0.052, 0.098, 0.274), (0.080, 0.116, 0.232), (0.092, 0.104, 0.194)], [0.026, 0.024, 0.018, 0.006]),
            ([(-0.012, 0.035, 0.302), (-0.054, 0.100, 0.272), (-0.082, 0.114, 0.230), (-0.094, 0.100, 0.192)], [0.026, 0.024, 0.018, 0.006]),
            ([(0.008, 0.052, 0.300), (0.026, 0.110, 0.268), (0.044, 0.120, 0.230), (0.038, 0.114, 0.202)], [0.023, 0.020, 0.015, 0.005]),
            ([(-0.018, 0.052, 0.298), (-0.032, 0.108, 0.264), (-0.048, 0.118, 0.226), (-0.040, 0.112, 0.200)], [0.022, 0.019, 0.014, 0.005]),
            ([(0.0, 0.060, 0.296), (0.004, 0.114, 0.262), (-0.008, 0.120, 0.228), (-0.012, 0.114, 0.208)], [0.019, 0.016, 0.012, 0.004]),
            # Side temple & ear-framing tousled layers
            ([(0.062, 0.005, 0.282), (0.106, 0.045, 0.238), (0.114, 0.044, 0.188), (0.106, 0.026, 0.145)], [0.024, 0.024, 0.018, 0.007]),
            ([(-0.062, 0.005, 0.282), (-0.106, 0.045, 0.238), (-0.114, 0.044, 0.188), (-0.106, 0.026, 0.145)], [0.024, 0.024, 0.018, 0.007]),
            ([(0.070, -0.025, 0.266), (0.104, -0.022, 0.205), (0.102, -0.036, 0.148), (0.092, -0.045, 0.112)], [0.022, 0.020, 0.015, 0.006]),
            ([(-0.070, -0.025, 0.266), (-0.104, -0.022, 0.205), (-0.102, -0.036, 0.148), (-0.092, -0.045, 0.112)], [0.022, 0.020, 0.015, 0.006]),
            # Back / nape layered locks
            ([(0.052, -0.052, 0.258), (0.084, -0.096, 0.195), (0.074, -0.100, 0.132), (0.060, -0.090, 0.098)], [0.025, 0.023, 0.017, 0.006]),
            ([(-0.052, -0.052, 0.258), (-0.084, -0.096, 0.195), (-0.074, -0.100, 0.132), (-0.060, -0.090, 0.098)], [0.025, 0.023, 0.017, 0.006]),
            ([(0.0, -0.062, 0.264), (0.0, -0.116, 0.195), (0.0, -0.112, 0.128), (0.0, -0.096, 0.095)], [0.030, 0.027, 0.019, 0.007]),
        ]
        for idx, (pts, rads) in enumerate(locks):
            finalize_mesh(f"HairLock_{idx}", bm_tube_along_points(pts, rads, segs=8), hair_mat, head_grp)

    elif style == "ashlyn":
        # Swept-back golden-blond hair + messy face-framing wisps + fuller wavy low ponytail
        cap_rings = [
            (0.142, 0.097, 0.110, 0.0, -0.016),
            (0.186, 0.103, 0.115, 0.0, -0.010),
            (0.228, 0.104, 0.117, 0.0, -0.008),
            (0.262, 0.090, 0.102, 0.0, -0.010),
            (0.285, 0.056, 0.066, 0.0, -0.012),
            (0.294, 0.018, 0.022, 0.0, -0.012),
        ]
        def ashlyn_cap(ri, ang, x, y, z):
            a = ang if ang <= math.pi else ang - 2.0 * math.pi
            if abs(a) < 1.02 and ri <= 1:
                y = min(y, 0.012)
            return (x, y, z)
        finalize_mesh("HairCrown", bm_loft(cap_rings, segs=18, deform_fn=ashlyn_cap), hair_mat, head_grp, subsurf=1)

        # Hair tie band at ponytail root
        tie_mat = make_mat("AshlynHairTie", (0.08, 0.08, 0.09, 1.0), roughness=0.75)
        finalize_mesh("HairTie", bm_sphere(0.036, 0.026, 0.036, 10, 8, (0.0, -0.106, 0.132)), tie_mat, head_grp)

        # Swept side-parted volume + wispy face-framing blond strands + full wavy low-mid ponytail
        locks = [
            # Soft wispy face-framing strands curving past cheekbones
            ([(0.022, 0.054, 0.282), (0.072, 0.090, 0.232), (0.094, 0.076, 0.162), (0.082, 0.058, 0.088)], [0.018, 0.014, 0.010, 0.003]),
            ([(-0.022, 0.054, 0.282), (-0.072, 0.090, 0.232), (-0.094, 0.076, 0.162), (-0.082, 0.058, 0.088)], [0.018, 0.014, 0.010, 0.003]),
            ([(0.036, 0.044, 0.276), (0.088, 0.068, 0.215), (0.102, 0.036, 0.146), (0.086, 0.022, 0.084)], [0.014, 0.012, 0.008, 0.003]),
            ([(-0.036, 0.044, 0.276), (-0.088, 0.068, 0.215), (-0.102, 0.036, 0.146), (-0.086, 0.022, 0.084)], [0.014, 0.012, 0.008, 0.003]),
            # Swept temple-to-ponytail gathers
            ([(0.046, 0.022, 0.270), (0.098, 0.032, 0.212), (0.100, -0.026, 0.148), (0.042, -0.102, 0.128)], [0.022, 0.020, 0.017, 0.013]),
            ([(-0.046, 0.022, 0.270), (-0.098, 0.032, 0.212), (-0.100, -0.026, 0.148), (-0.042, -0.102, 0.128)], [0.022, 0.020, 0.017, 0.013]),
            # Full wavy ponytail + layered cascading side strands
            ([(0.0, -0.108, 0.132), (0.0, -0.162, 0.082), (0.010, -0.174, -0.008), (-0.008, -0.156, -0.112), (0.004, -0.144, -0.185)], [0.036, 0.048, 0.042, 0.028, 0.010]),
            ([(0.020, -0.108, 0.128), (0.042, -0.154, 0.068), (0.044, -0.164, -0.024), (0.024, -0.146, -0.135)], [0.020, 0.024, 0.020, 0.007]),
            ([(-0.020, -0.108, 0.128), (-0.042, -0.154, 0.068), (-0.044, -0.164, -0.024), (-0.024, -0.146, -0.135)], [0.020, 0.024, 0.020, 0.007]),
        ]
        for idx, (pts, rads) in enumerate(locks):
            finalize_mesh(f"HairLock_{idx}", bm_tube_along_points(pts, rads, segs=8), hair_mat, head_grp)

    elif style == "commander":
        # Veteran neatly cropped short gray hair (clean sculpted fade & natural top volume)
        cap_rings = [
            (0.185, 0.099, 0.112, 0.0, -0.010),
            (0.222, 0.105, 0.117, 0.0, -0.006),
            (0.258, 0.096, 0.108, 0.0, -0.004),
            (0.286, 0.066, 0.076, 0.0, -0.004),
            (0.298, 0.024, 0.028, 0.0, -0.004),
        ]
        def cmd_cap(ri, ang, x, y, z):
            a = ang if ang <= math.pi else ang - 2.0 * math.pi
            if abs(a) < 0.85 and ri == 0:
                y = min(y, 0.015)
            # Subtle natural side-part wave on top
            if ri in (2, 3):
                z += 0.004 * math.sin(a * 2.0 + 0.5)
            return (x, y, z)
        finalize_mesh("HairCap", bm_loft(cap_rings, segs=20, deform_fn=cmd_cap), hair_mat, head_grp, subsurf=1)

    elif style == "crew_short":
        # Short neatly styled male hair
        cap_rings = [
            (0.180, 0.100, 0.112, 0.0, -0.010),
            (0.220, 0.105, 0.117, 0.0, -0.006),
            (0.260, 0.092, 0.104, 0.0, -0.006),
            (0.288, 0.060, 0.070, 0.0, -0.008),
            (0.296, 0.020, 0.024, 0.0, -0.008),
        ]
        def crew_cap(ri, ang, x, y, z):
            a = ang if ang <= math.pi else ang - 2.0 * math.pi
            if abs(a) < 0.9 and ri == 0:
                y = min(y, 0.02)
            return (x, y, z)
        finalize_mesh("HairCap", bm_loft(cap_rings, segs=16, deform_fn=crew_cap), hair_mat, head_grp, subsurf=1)

    elif style == "crew_bun":
        # Female tactical bun + side bangs
        cap_rings = [
            (0.155, 0.096, 0.108, 0.0, -0.014),
            (0.200, 0.102, 0.114, 0.0, -0.008),
            (0.252, 0.090, 0.102, 0.0, -0.008),
            (0.286, 0.048, 0.056, 0.0, -0.010),
        ]
        def bun_cap(ri, ang, x, y, z):
            a = ang if ang <= math.pi else ang - 2.0 * math.pi
            if abs(a) < 1.0 and ri == 0:
                y = min(y, 0.012)
            return (x, y, z)
        finalize_mesh("HairCap", bm_loft(cap_rings, segs=16, deform_fn=bun_cap), hair_mat, head_grp, subsurf=1)
        finalize_mesh("HairBun", bm_sphere(0.056, 0.052, 0.052, 12, 10, (0, -0.125, 0.195)), hair_mat, head_grp)

    elif style == "crew_wavy":
        # Shoulder-length wavy hair
        cap_rings = [
            (0.060, 0.104, 0.112, 0.0, -0.024),
            (0.130, 0.104, 0.112, 0.0, -0.018),
            (0.195, 0.103, 0.114, 0.0, -0.010),
            (0.255, 0.090, 0.102, 0.0, -0.008),
            (0.288, 0.048, 0.056, 0.0, -0.010),
        ]
        def wavy_cap(ri, ang, x, y, z):
            a = ang if ang <= math.pi else ang - 2.0 * math.pi
            if abs(a) < 1.05 and ri <= 1:
                y = min(y, 0.008)
            return (x, y, z)
        finalize_mesh("HairCap", bm_loft(cap_rings, segs=16, deform_fn=wavy_cap), hair_mat, head_grp, subsurf=1)


def build_sculpted_hand(parent, side_sign: float, mat, scale_h: float, is_robo: bool):
    """Build a realistic sculpted hand with palm, thumb, and 4 curved fingers."""
    hand_z = -0.285 * scale_h
    # Rounded palm
    palm_rings = [
        (hand_z + 0.01, 0.032, 0.022, 0.0, 0.0),
        (hand_z - 0.032, 0.040, 0.020, 0.0, 0.006),
        (hand_z - 0.078, 0.038, 0.016, 0.0, 0.010),
    ]
    finalize_mesh("HandPalm", bm_loft(palm_rings, segs=10), mat, parent, subsurf=0 if is_robo else 1)

    # 4 tapered slightly curled fingers
    finger_offsets = [(-0.024, 0.064), (-0.008, 0.074), (0.009, 0.070), (0.025, 0.058)]
    for fi, (fx, flen) in enumerate(finger_offsets):
        pts = [
            (fx, 0.010, hand_z - 0.076),
            (fx, 0.014, hand_z - 0.076 - flen * 0.55),
            (fx - side_sign * 0.006, 0.004, hand_z - 0.076 - flen),
        ]
        finalize_mesh(f"Finger_{fi}", bm_tube_along_points(pts, [0.0082, 0.0072, 0.0055], segs=6), mat, parent)

    # Opposable thumb
    t_pts = [
        (-side_sign * 0.034, 0.014, hand_z - 0.032),
        (-side_sign * 0.044, 0.034, hand_z - 0.060),
        (-side_sign * 0.036, 0.044, hand_z - 0.084),
    ]
    finalize_mesh("Thumb", bm_tube_along_points(t_pts, [0.010, 0.0085, 0.0065], segs=6), mat, parent)


def build_humanoid_rig(
    root_name: str,
    root_loc: tuple,
    suit_tex: str,
    patch_tex: str,
    robo_tex: str,
    face_tex: str,
    skin_rgba: tuple,
    hair_rgba: tuple,
    hair_style: str,
    is_female: bool = False,
    robotic_side: str = "none",  # "right" | "left" | "none"
    is_commander: bool = False,
    has_pistol: bool = False,
    suit_tint: tuple = (0.94, 0.96, 1.0, 1.0),
    hair_tex: str = None,
    sleeve_patch_tex: str = None,
    name_tape_tex: str = None,
    is_armor: bool = False,
):
    """Build a complete stylized sculpted humanoid character with full limb/forearm/shin rig."""
    root = create_empty(root_name, root_loc)

    scale_h = 0.99 if is_female else 1.03
    sh_w = 0.204 if is_female else 0.252
    hip_w = 0.106 if is_female else 0.112
    waist_w = 0.128 if is_female else 0.160

    # Materials
    suit_mat = make_mat(
        f"{root_name}_Suit", suit_tint,
        metallic=0.38 if is_armor else 0.08,
        roughness=0.44 if is_armor else 0.68,
        tex_path=suit_tex,
    )
    patch_mat = make_mat(f"{root_name}_Patch", (1, 1, 1, 1), metallic=0.15, roughness=0.55, tex_path=patch_tex)
    sleeve_patch_mat = make_mat(f"{root_name}_SleevePatch", (1, 1, 1, 1), metallic=0.18, roughness=0.52, tex_path=sleeve_patch_tex or patch_tex)
    name_tape_mat = make_mat(f"{root_name}_NameTape", (1, 1, 1, 1), metallic=0.08, roughness=0.68, tex_path=name_tape_tex) if name_tape_tex else make_mat(f"{root_name}_NameTape", (0.12, 0.13, 0.15, 1.0), roughness=0.65)
    leather_mat = make_mat(f"{root_name}_Leather", (0.11, 0.095, 0.085, 1.0), metallic=0.14, roughness=0.62)
    tan_pouch_mat = make_mat(f"{root_name}_TanPouch", (0.28, 0.22, 0.15, 1.0), metallic=0.10, roughness=0.72)
    armor_pad_mat = make_mat(f"{root_name}_Pad", (0.13, 0.15, 0.18, 1.0), metallic=0.55, roughness=0.34)
    metal_mat = make_mat(f"{root_name}_Steel", (0.82, 0.85, 0.90, 1.0), metallic=0.72, roughness=0.26, tex_path=robo_tex)
    chrome_mat = make_mat(f"{root_name}_Chrome", (0.88, 0.90, 0.94, 1.0), metallic=0.88, roughness=0.18)
    dark_mech_mat = make_mat(f"{root_name}_DarkMech", (0.10, 0.11, 0.14, 1.0), metallic=0.82, roughness=0.36)
    cable_red_mat = make_mat(f"{root_name}_CableRed", (0.64, 0.13, 0.10, 1.0), metallic=0.24, roughness=0.38)
    cable_copper_mat = make_mat(f"{root_name}_CableCopper", (0.72, 0.44, 0.20, 1.0), metallic=0.78, roughness=0.30)
    gold_mat = make_mat(f"{root_name}_Gold", (0.88, 0.68, 0.22, 1.0), metallic=0.86, roughness=0.24)
    skin_mat = make_mat(f"{root_name}_Skin", skin_rgba, metallic=0.0, roughness=0.58)
    face_mat = make_mat(f"{root_name}_Face", (1.0, 1.0, 1.0, 1.0), metallic=0.0, roughness=0.54, tex_path=face_tex)
    hair_mat = make_mat(f"{root_name}_Hair", (1.0, 1.0, 1.0, 1.0) if hair_tex else hair_rgba, metallic=0.06, roughness=0.62, tex_path=hair_tex)
    eye_glass_mat = make_mat(f"{root_name}_Cornea", (0.18, 0.24, 0.30, 1.0), metallic=0.15, roughness=0.08)
    cyan_glow = make_mat(f"{root_name}_CyanGlow", (0.22, 0.88, 1.0, 1.0), emission=(0.22, 0.88, 1.0, 1.0), emission_strength=2.8)
    gun_mat = make_mat(f"{root_name}_Gun", (0.16, 0.18, 0.22, 1.0), metallic=0.84, roughness=0.30)

    pelvis_z = 0.94 * scale_h

    # --- Body (Pelvis Pivot) ---
    body_grp = create_empty("Body", (0, 0, pelvis_z), root)
    pelvis_rings = [
        (-0.08, hip_w * 1.48, 0.105, 0.0, -0.005),
        (-0.02, hip_w * 1.68, 0.118, 0.0, -0.008),
        (0.05, hip_w * 1.56, 0.110, 0.0, -0.002),
        (0.11, waist_w * 1.02, 0.098, 0.0, 0.002),
    ]
    finalize_mesh("Pelvis", bm_loft(pelvis_rings, segs=16), suit_mat, body_grp, subsurf=1)

    belt_rings = [
        (0.068, waist_w * 1.09, 0.108, 0.0, 0.002),
        (0.126, waist_w * 1.09, 0.108, 0.0, 0.002),
    ]
    finalize_mesh("UtilityBelt", bm_loft(belt_rings, segs=18), leather_mat, body_grp)
    finalize_mesh("BeltBuckle", bm_box(0.072, 0.028, 0.054, 0.006, (0, 0.112, 0.098)), chrome_mat, body_grp)
    pouch_specs = [
        (-waist_w * 1.06, 0.028, leather_mat),
        (waist_w * 1.06, 0.028, leather_mat),
        (-waist_w * 0.72, 0.088, leather_mat),
        (waist_w * 0.72, 0.088, leather_mat),
    ]
    for px, py, pmat in pouch_specs:
        finalize_mesh("BeltPouch", bm_box(0.054, 0.074, 0.088, 0.014, (px, py, 0.076)), pmat, body_grp)

    if is_commander:
        coat_rings = [
            (-0.24, hip_w * 1.92, 0.145, 0.0, -0.010),
            (-0.08, hip_w * 1.78, 0.132, 0.0, -0.006),
            (0.08, waist_w * 1.12, 0.112, 0.0, 0.002),
        ]
        finalize_mesh("OfficerCoatHem", bm_loft(coat_rings, segs=18, cap_bottom=False), suit_mat, body_grp, subsurf=1)

    # --- TorsoUpper ---
    torso_grp = create_empty("TorsoUpper", (0, 0, 0.10 * scale_h), body_grp)
    chest_rx = sh_w * 0.96
    chest_ry = 0.128 if not is_female else 0.118
    torso_rings = [
        (0.00, waist_w * 1.00, 0.098, 0.0, 0.002),
        (0.09 * scale_h, waist_w * 1.06, 0.108, 0.0, 0.004),
        (0.20 * scale_h, chest_rx * 0.88, chest_ry * 0.98, 0.0, 0.006),
        (0.32 * scale_h, chest_rx * 1.02, chest_ry * 1.04, 0.0, 0.008),
        (0.41 * scale_h, chest_rx * 1.04, 0.112, 0.0, 0.002),
        (0.47 * scale_h, 0.138 if not is_female else 0.115, 0.084, 0.0, -0.002),
        (0.50 * scale_h, 0.072, 0.068, 0.0, -0.002),
    ]
    def torso_deform(ri, ang, x, y, z):
        a = ang if ang <= math.pi else ang - 2.0 * math.pi
        if ri == 3 and abs(a) < 1.1:
            chest_bump = math.exp(-((abs(a) - 0.42) / 0.36) ** 2)
            y += chest_bump * (0.022 if is_female else 0.016)
        return (x, y, z)
    finalize_mesh("Torso", bm_loft(torso_rings, segs=18, deform_fn=torso_deform), suit_mat, torso_grp, subsurf=1)

    collar_rings = [
        (0.465 * scale_h, 0.088, 0.086, 0.0, 0.0),
        (0.515 * scale_h, 0.078, 0.078, 0.0, 0.002),
        (0.540 * scale_h if is_commander else 0.522 * scale_h, 0.076, 0.076, 0.0, 0.002),
    ]
    finalize_mesh("FlightCollar", bm_loft(collar_rings, segs=16, cap_top=False), armor_pad_mat if is_armor else suit_mat, torso_grp)

    if is_armor:
        # Segmented matte-black tactical boarding armor chestplate & backplate
        finalize_mesh("ArmorChestUpper", bm_box(chest_rx * 1.85, 0.08, 0.18 * scale_h, 0.022, (0, 0.118, 0.33 * scale_h)), armor_pad_mat, torso_grp)
        finalize_mesh("ArmorChestAb1", bm_box(waist_w * 1.45, 0.06, 0.075 * scale_h, 0.016, (0, 0.112, 0.19 * scale_h)), armor_pad_mat, torso_grp)
        finalize_mesh("ArmorChestAb2", bm_box(waist_w * 1.32, 0.06, 0.070 * scale_h, 0.016, (0, 0.106, 0.10 * scale_h)), armor_pad_mat, torso_grp)
        finalize_mesh("ArmorBackPack", bm_box(chest_rx * 1.55, 0.09, 0.28 * scale_h, 0.024, (0, -0.116, 0.29 * scale_h)), armor_pad_mat, torso_grp)
        for sx in (-sh_w * 0.92, sh_w * 0.92):
            finalize_mesh("ArmorPauldron", bm_sphere(0.095, 0.110, 0.082, 12, 10, (sx, 0.0, 0.43 * scale_h)), armor_pad_mat, torso_grp)
    else:
        # Flight suit chest pockets, patches, or Commander medal rack
        if not is_commander:
            for sx in (-0.085, 0.085):
                finalize_mesh("ChestPocket", bm_box(0.074, 0.020, 0.076, 0.006, (sx, 0.124, 0.20 * scale_h)), suit_mat, torso_grp)
            create_patch_quad(
                "StarCommandPatch", 0.074, 0.074, patch_mat, torso_grp,
                location=(-0.082, 0.139 if not is_female else 0.136, 0.348 * scale_h),
                rot_euler=(-0.12, 0.15, 0.0),
            )
            create_patch_quad(
                "NameTape", 0.084, 0.024, name_tape_mat, torso_grp,
                location=(0.082, 0.138 if not is_female else 0.134, 0.356 * scale_h),
                rot_euler=(-0.10, -0.14, 0.0),
            )
        else:
            # Commander gold medals & wing insignia on left chest
            finalize_mesh("CommanderWingPin", bm_box(0.078, 0.012, 0.022, 0.003, (-0.082, 0.140, 0.365 * scale_h)), gold_mat, torso_grp)
            finalize_mesh("CommanderMedals", bm_box(0.096, 0.014, 0.052, 0.004, (-0.082, 0.142, 0.315 * scale_h)), gold_mat, torso_grp)

        for sx in (-sh_w * 0.86, sh_w * 0.86):
            if is_commander:
                finalize_mesh("RankEpaulette", bm_box(0.092, 0.056, 0.020, 0.004, (sx, 0.0, 0.468 * scale_h)), gold_mat, torso_grp)
            else:
                finalize_mesh("ShoulderPad", bm_box(0.088, 0.092, 0.026, 0.012, (sx, 0.0, 0.455 * scale_h)), suit_mat, torso_grp)

    # --- Head Pivot ---
    head_grp = create_empty("Head", (0, 0, 0.49 * scale_h), torso_grp)
    # Smooth anatomical neck
    neck_rings = [
        (-0.02, 0.056, 0.056, 0.0, 0.0),
        (0.035, 0.050, 0.052, 0.0, 0.004),
        (0.085, 0.052, 0.054, 0.0, 0.006),
    ]
    finalize_mesh("Neck", bm_loft(neck_rings, segs=14), skin_mat, head_grp, subsurf=1)
    build_sculpted_head(head_grp, face_mat, skin_mat, hair_mat, eye_glass_mat, hair_style, is_female)

    # --- Arms (Right = +X, Left = -X when facing +Y) ---
    def build_arm(side: str):
        side_sign = 1.0 if side == "right" else -1.0
        sx = side_sign * sh_w
        is_robo = (robotic_side == side)
        arm_name = "RightArm" if side == "right" else "LeftArm"
        fore_name = "RightForearm" if side == "right" else "LeftForearm"

        arm_grp = create_empty(arm_name, (sx, 0, 0.415 * scale_h), torso_grp)
        fore_grp = create_empty(fore_name, (0, 0, -0.29 * scale_h), arm_grp)

        if is_robo:
            # Realistic Custom-Built Prosthetic Arm matching title art & ref sheet:
            # Brushed steel shoulder pauldron (+ gold stripe on Asher's right shoulder),
            # exposed dark gunmetal skeleton, triple chrome pistons, red & copper braided cables,
            # sculpted steel forearm armor plates, and articulated silver metal hand!
            finalize_mesh(
                f"{arm_name}_Pauldron",
                bm_sphere(0.074, 0.082, 0.070, 14, 10, (side_sign * 0.015, 0, 0.014)),
                metal_mat, arm_grp, subsurf=1,
            )
            if not is_female:
                # Subtle yellow/gold stripe accent on Asher's right robotic pauldron
                finalize_mesh(
                    f"{arm_name}_PauldronTrim",
                    bm_box(0.022, 0.054, 0.048, 0.006, (side_sign * 0.078, 0.01, 0.012)),
                    gold_mat, arm_grp,
                )
            else:
                # Rolled dark fabric sleeve cuff above Ashlyn's left prosthetic arm
                cuff_rings = [
                    (0.03, 0.056, 0.060, 0.0, 0.0),
                    (-0.08 * scale_h, 0.052, 0.056, 0.0, 0.0),
                ]
                finalize_mesh(f"{arm_name}_SleeveCuff", bm_loft(cuff_rings, segs=14), suit_mat, arm_grp)
                create_patch_quad(
                    f"{arm_name}_Patch", 0.054, 0.054, sleeve_patch_mat, arm_grp,
                    location=(side_sign * 0.060, 0.0, -0.025 * scale_h),
                    rot_euler=(0.0, 0.0, -side_sign * math.pi * 0.5),
                )

            # Inner dark mechanical chassis + outer steel bicep plate
            upper_rings = [
                (0.00, 0.040, 0.044, 0.0, 0.0),
                (-0.14 * scale_h, 0.034, 0.038, 0.0, 0.0),
                (-0.28 * scale_h, 0.032, 0.035, 0.0, 0.0),
            ]
            finalize_mesh(f"{arm_name}_Chassis", bm_loft(upper_rings, segs=12), dark_mech_mat, arm_grp)
            finalize_mesh(
                f"{arm_name}_BicepPlate",
                bm_box(0.052, 0.066, 0.16 * scale_h, 0.012, (side_sign * 0.024, 0.0, -0.14 * scale_h)),
                metal_mat, arm_grp,
            )
            # Triple chrome hydraulic pistons on upper arm
            for py, pxo in ((-0.026, 0.044), (0.026, 0.044), (0.0, -0.036)):
                finalize_mesh(
                    f"{arm_name}_PistonUpper",
                    bm_capsule(0.009, 0.009, 0.23 * scale_h, 8, (side_sign * pxo, py, -0.14 * scale_h)),
                    chrome_mat, arm_grp,
                )
            # Exposed red & copper braided hydraulic cables weaving along bicep
            cab_pts_r = [
                (side_sign * 0.026, 0.034, -0.02),
                (side_sign * 0.044, 0.040, -0.13 * scale_h),
                (side_sign * 0.024, 0.030, -0.27 * scale_h),
            ]
            cab_pts_c = [
                (side_sign * 0.022, -0.032, -0.03),
                (side_sign * 0.040, -0.038, -0.15 * scale_h),
                (side_sign * 0.020, -0.028, -0.26 * scale_h),
            ]
            finalize_mesh(f"{arm_name}_CableRed", bm_tube_along_points(cab_pts_r, [0.008, 0.008, 0.007], segs=6), cable_red_mat, arm_grp)
            finalize_mesh(f"{arm_name}_CableCopper", bm_tube_along_points(cab_pts_c, [0.007, 0.007, 0.006], segs=6), cable_copper_mat, arm_grp)

            # Articulated metallic elbow servo + chrome bolt cap
            finalize_mesh(f"{arm_name}_ElbowJoint", bm_sphere(0.042, 0.046, 0.042, 12, 8, (0, 0, 0)), dark_mech_mat, fore_grp)
            finalize_mesh(
                f"{arm_name}_ElbowBolt",
                bm_sphere(0.022, 0.022, 0.022, 10, 8, (side_sign * 0.036, 0.0, 0.0)),
                chrome_mat, fore_grp,
            )

            # Segmented steel forearm armor + chrome pistons + red forearm cable
            fore_rings = [
                (0.00, 0.036, 0.038, 0.0, 0.0),
                (-0.11 * scale_h, 0.044, 0.046, 0.0, 0.008),
                (-0.26 * scale_h, 0.032, 0.034, 0.0, 0.012),
            ]
            finalize_mesh(f"{fore_name}_Armor", bm_loft(fore_rings, segs=12), metal_mat, fore_grp)
            finalize_mesh(
                f"{fore_name}_Piston",
                bm_capsule(0.009, 0.009, 0.22 * scale_h, 8, (side_sign * 0.042, 0.012, -0.13 * scale_h)),
                chrome_mat, fore_grp,
            )
            fcab_pts = [
                (side_sign * 0.034, -0.024, -0.02),
                (side_sign * 0.042, -0.016, -0.13 * scale_h),
                (side_sign * 0.030, 0.008, -0.24 * scale_h),
            ]
            finalize_mesh(f"{fore_name}_Cable", bm_tube_along_points(fcab_pts, [0.007, 0.007, 0.006], segs=6), cable_red_mat, fore_grp)
            build_sculpted_hand(fore_grp, side_sign, chrome_mat, scale_h, is_robo=True)
        else:
            # Organic smooth sculpted arm in dark flight suit sleeve + gold shoulder patch + hand
            arm_r = 0.044 if is_female else 0.054
            upper_rings = [
                (0.02, arm_r * 1.16, arm_r * 1.18, 0.0, 0.0),
                (-0.07 * scale_h, arm_r * 1.06, arm_r * 1.08, 0.0, 0.0),
                (-0.19 * scale_h, arm_r * 0.94, arm_r * 0.96, 0.0, 0.0),
                (-0.29 * scale_h, arm_r * 0.84, arm_r * 0.86, 0.0, 0.0),
            ]
            finalize_mesh(f"{arm_name}_Upper", bm_loft(upper_rings, segs=14), suit_mat, arm_grp, subsurf=1)
            # Bold gold-trimmed Star Command sleeve patch on upper shoulder
            create_patch_quad(
                f"{arm_name}_Patch", 0.056, 0.060, sleeve_patch_mat, arm_grp,
                location=(side_sign * (arm_r * 1.12 + 0.004), 0.0, -0.060 * scale_h),
                rot_euler=(0.0, 0.0, -side_sign * math.pi * 0.5),
            )

            # Ashlyn wears her right sleeve rolled up to mid-forearm (showing bare skin forearm, matching title art!)
            if is_female and side == "right" and not is_commander:
                cuff_rings = [
                    (0.01, arm_r * 0.86, arm_r * 0.88, 0.0, 0.0),
                    (-0.08 * scale_h, arm_r * 0.92, arm_r * 0.94, 0.0, 0.004),
                ]
                finalize_mesh(f"{fore_name}_RolledCuff", bm_loft(cuff_rings, segs=14), suit_mat, fore_grp, subsurf=1)
                bare_rings = [
                    (-0.07 * scale_h, arm_r * 0.78, arm_r * 0.80, 0.0, 0.004),
                    (-0.19 * scale_h, arm_r * 0.64, arm_r * 0.68, 0.0, 0.008),
                    (-0.28 * scale_h, arm_r * 0.55, arm_r * 0.58, 0.0, 0.010),
                ]
                finalize_mesh(f"{fore_name}_Lower", bm_loft(bare_rings, segs=14), skin_mat, fore_grp, subsurf=1)
            else:
                fore_rings = [
                    (0.01, arm_r * 0.84, arm_r * 0.86, 0.0, 0.0),
                    (-0.09 * scale_h, arm_r * 0.88, arm_r * 0.90, 0.0, 0.004),
                    (-0.21 * scale_h, arm_r * 0.68, arm_r * 0.72, 0.0, 0.008),
                    (-0.28 * scale_h, arm_r * 0.58, arm_r * 0.62, 0.0, 0.010),
                ]
                finalize_mesh(f"{fore_name}_Lower", bm_loft(fore_rings, segs=14), suit_mat, fore_grp, subsurf=1)
                finalize_mesh(f"{fore_name}_ElbowPad", bm_box(0.064, 0.044, 0.076, 0.014, (0, -0.026, 0.0)), armor_pad_mat, fore_grp)
            build_sculpted_hand(fore_grp, side_sign, skin_mat, scale_h, is_robo=False)

        # Star Command Pulse Sidearm in Right Hand (for Asher & Ashlyn)
        if has_pistol and side == "right":
            gun_grp = create_empty("PulsePistol", (0, 0.04, -0.345 * scale_h), fore_grp)
            finalize_mesh("GunReceiver", bm_box(0.036, 0.22, 0.064, 0.008, (0, 0.08, 0.01)), gun_mat, gun_grp)
            finalize_mesh("GunGrip", bm_box(0.032, 0.056, 0.095, 0.008, (0, -0.01, -0.045)), leather_mat, gun_grp)
            finalize_mesh("GunCoil", bm_box(0.040, 0.11, 0.018, 0.003, (0, 0.12, 0.038)), cyan_glow, gun_grp)

    build_arm("right")
    build_arm("left")

    # --- Legs (RightLeg -> RightShin, LeftLeg -> LeftShin for smooth run cycle!) ---
    def build_leg(side: str):
        side_sign = 1.0 if side == "right" else -1.0
        sx = side_sign * hip_w
        leg_name = "RightLeg" if side == "right" else "LeftLeg"
        shin_name = "RightShin" if side == "right" else "LeftShin"

        leg_grp = create_empty(leg_name, (sx, 0, pelvis_z - 0.04), root)
        shin_grp = create_empty(shin_name, (0, 0, -0.44 * scale_h), leg_grp)

        th_r = 0.072 if is_female else 0.082
        thigh_rings = [
            (0.03, th_r * 1.12, th_r * 1.15, 0.0, 0.0),
            (-0.14 * scale_h, th_r * 1.04, th_r * 1.08, 0.0, 0.004),
            (-0.30 * scale_h, th_r * 0.86, th_r * 0.90, 0.0, 0.004),
            (-0.44 * scale_h, th_r * 0.74, th_r * 0.78, 0.0, 0.002),
        ]
        finalize_mesh(f"{leg_name}_Thigh", bm_loft(thigh_rings, segs=14), suit_mat, leg_grp, subsurf=1)

        # Tactical thigh harness strap
        strap_rings = [
            (-0.16 * scale_h, th_r * 1.06, th_r * 1.10, 0.0, 0.004),
            (-0.20 * scale_h, th_r * 1.02, th_r * 1.06, 0.0, 0.004),
        ]
        finalize_mesh(f"{leg_name}_Strap", bm_loft(strap_rings, segs=14, cap_bottom=False, cap_top=False), leather_mat, leg_grp)

        # Sculpted beveled metallic knee pad (matching title art & ref sheet!)
        finalize_mesh(f"{shin_name}_KneePad", bm_box(0.098, 0.048, 0.122, 0.018, (0, 0.052, 0.0)), armor_pad_mat, shin_grp)

        # Smooth anatomical calf / shin
        sh_r = 0.054 if is_female else 0.060
        shin_rings = [
            (0.01, th_r * 0.74, th_r * 0.78, 0.0, 0.0),
            (-0.12 * scale_h, sh_r * 1.04, sh_r * 1.10, 0.0, -0.010),
            (-0.26 * scale_h, sh_r * 0.84, sh_r * 0.88, 0.0, -0.006),
            (-0.37 * scale_h, sh_r * 0.72, sh_r * 0.78, 0.0, 0.0),
        ]
        finalize_mesh(f"{shin_name}_Calf", bm_loft(shin_rings, segs=14), suit_mat, shin_grp, subsurf=1)

        # Sculpted tactical combat boot (contoured shaft + toe box + sole)
        boot_rings = [
            (-0.27 * scale_h, sh_r * 0.86, sh_r * 0.90, 0.0, 0.0),
            (-0.37 * scale_h, sh_r * 0.82, sh_r * 0.88, 0.0, 0.006),
            (-0.43 * scale_h, 0.054, 0.096, 0.0, 0.032),
            (-0.47 * scale_h, 0.058, 0.124, 0.0, 0.048),
            (-0.50 * scale_h, 0.056, 0.126, 0.0, 0.048),
        ]
        finalize_mesh(f"{shin_name}_Boot", bm_loft(boot_rings, segs=14), leather_mat, shin_grp, subsurf=1)

    build_leg("right")
    build_leg("left")
    return root


# ---------------------------------------------------------------------------
# 4. Title-Art Accurate Baby Jaguar Cub (Pepe)
# ---------------------------------------------------------------------------
def build_pepe(fur_tex: str, head_tex: str):
    clear_scene()
    root = create_empty("Root", (0, 0, 0))

    fur_mat = make_mat("PepeFur", (1.0, 0.96, 0.90, 1.0), metallic=0.0, roughness=0.78, tex_path=fur_tex)
    head_fur_mat = make_mat("PepeHeadFur", (1.0, 0.98, 0.94, 1.0), metallic=0.0, roughness=0.76, tex_path=head_tex)
    cream_fur = make_mat("PepeCream", (0.94, 0.87, 0.74, 1.0), metallic=0.0, roughness=0.80)
    dark_fur = make_mat("PepeDark", (0.12, 0.08, 0.06, 1.0), metallic=0.0, roughness=0.80)
    inner_ear = make_mat("PepeInnerEar", (0.86, 0.66, 0.58, 1.0), metallic=0.0, roughness=0.72)
    # Bright expressive emerald-green eyes matching 00_Title_background.jpg!
    eye_emerald = make_mat("PepeEyeEmerald", (0.16, 0.88, 0.36, 1.0), roughness=0.06, emission=(0.12, 0.68, 0.28, 1.0), emission_strength=0.75)
    pupil_mat = make_mat("PepePupil", (0.02, 0.02, 0.03, 1.0), roughness=0.04)
    sparkle_mat = make_mat("PepeSparkle", (1.0, 1.0, 1.0, 1.0), emission=(1.0, 1.0, 1.0, 1.0), emission_strength=2.6)
    nose_mat = make_mat("PepeNose", (0.84, 0.48, 0.50, 1.0), roughness=0.32)
    forehead_mark = make_mat("PepeForeheadGlow", (0.24, 0.92, 1.0, 1.0), emission=(0.24, 0.92, 1.0, 1.0), emission_strength=2.4)

    # Plump, compact baby jaguar cub torso (facing +Y)
    body_grp = create_empty("Body", (0, 0, 0.28), root)
    torso_rings = [
        (-0.25, 0.130, 0.118, 0.0, -0.01),  # rump
        (-0.14, 0.168, 0.156, 0.0, 0.00),   # hindquarters
        (0.00, 0.158, 0.152, 0.0, -0.006),  # plump cub belly
        (0.15, 0.166, 0.160, 0.0, 0.014),   # shoulders
        (0.24, 0.124, 0.120, 0.0, 0.034),   # neck base
    ]
    bm_torso = bm_loft(torso_rings, segs=18)
    bmesh.ops.rotate(bm_torso, verts=bm_torso.verts, matrix=Matrix.Rotation(-math.pi * 0.5, 3, "X"))
    finalize_mesh("Torso", bm_torso, fur_mat, body_grp, subsurf=1)
    # Fluffy creamy-white chest ruff & belly
    finalize_mesh("ChestRuff", bm_sphere(0.132, 0.124, 0.122, 14, 10, (0, 0.205, -0.032)), cream_fur, body_grp)
    finalize_mesh("BellyFluff", bm_sphere(0.128, 0.185, 0.092, 12, 8, (0, 0.01, -0.095)), cream_fur, body_grp)

    # Adorable Oversized Rounded Baby Jaguar Cub Head
    head_grp = create_empty("Head", (0, 0.24, 0.12), body_grp)
    head_rings = [
        (-0.082, 0.104, 0.114, 0.0, 0.068),  # chin / jaw
        (-0.028, 0.168, 0.158, 0.0, 0.062),  # extra puffy cub cheeks!
        (0.038, 0.170, 0.166, 0.0, 0.056),   # mid face / big eyes
        (0.106, 0.154, 0.156, 0.0, 0.048),   # rounded forehead
        (0.160, 0.110, 0.116, 0.0, 0.042),   # crown
        (0.184, 0.042, 0.046, 0.0, 0.040),   # top
    ]
    finalize_mesh("Skull", bm_loft(head_rings, segs=22), head_fur_mat, head_grp, subsurf=1, uv_mode="head", z_range=(-0.085, 0.182))

    # Signature glowing cyan/teal forehead crest marking (from 00_Title_background.jpg!)
    mark_pts = [(0.0, 0.194, 0.128), (0.0, 0.205, 0.102), (0.0, 0.204, 0.078)]
    finalize_mesh("PepeForeheadMark", bm_tube_along_points(mark_pts, [0.008, 0.014, 0.006], segs=8), forehead_mark, head_grp)

    # Soft creamy-white rounded muzzle + plump whisker pads + cute pink nose
    finalize_mesh("Muzzle", bm_sphere(0.076, 0.084, 0.056, 14, 10, (0, 0.198, 0.002)), cream_fur, head_grp)
    for wx in (-0.036, 0.036):
        finalize_mesh("WhiskerPad", bm_sphere(0.042, 0.038, 0.032, 10, 8, (wx, 0.232, -0.010)), cream_fur, head_grp)
    finalize_mesh("Chin", bm_sphere(0.042, 0.042, 0.026, 10, 8, (0, 0.222, -0.042)), cream_fur, head_grp)
    finalize_mesh("Nose", bm_sphere(0.028, 0.022, 0.019, 12, 10, (0, 0.266, 0.020)), nose_mat, head_grp)

    # Big expressive bright emerald-green cub eyes with dark feline liner, large pupil & twin white catchlights!
    for ex in (-0.068, 0.068):
        finalize_mesh("EyeRim", bm_sphere(0.049, 0.028, 0.049, 14, 10, (ex, 0.188, 0.060)), dark_fur, head_grp)
        finalize_mesh("EyeIris", bm_sphere(0.043, 0.026, 0.043, 14, 10, (ex, 0.198, 0.060)), eye_emerald, head_grp)
        finalize_mesh("EyePupil", bm_sphere(0.025, 0.020, 0.030, 12, 8, (ex, 0.214, 0.060)), pupil_mat, head_grp)
        finalize_mesh("EyeCatchlight1", bm_sphere(0.010, 0.009, 0.010, 8, 6, (ex - 0.013, 0.229, 0.074)), sparkle_mat, head_grp)
        finalize_mesh("EyeCatchlight2", bm_sphere(0.005, 0.005, 0.005, 6, 6, (ex + 0.012, 0.228, 0.048)), sparkle_mat, head_grp)

    # Rounded adorable jaguar cub ears (dark outer shell + soft cream-pink inner ear)
    for side in (-1, 1):
        ex = side * 0.122
        ear_outer = bm_sphere(0.062, 0.034, 0.064, 12, 10)
        bmesh.ops.rotate(ear_outer, verts=ear_outer.verts, matrix=Matrix.Rotation(side * -0.46, 3, "Y"))
        bmesh.ops.rotate(ear_outer, verts=ear_outer.verts, matrix=Matrix.Rotation(side * 0.22, 3, "Z"))
        bmesh.ops.translate(ear_outer, verts=ear_outer.verts, vec=Vector((ex, 0.036, 0.162)))
        finalize_mesh(f"EarOuter_{'R' if side > 0 else 'L'}", ear_outer, dark_fur, head_grp, subsurf=1)

        ear_in = bm_sphere(0.042, 0.024, 0.044, 10, 8)
        bmesh.ops.rotate(ear_in, verts=ear_in.verts, matrix=Matrix.Rotation(side * -0.46, 3, "Y"))
        bmesh.ops.rotate(ear_in, verts=ear_in.verts, matrix=Matrix.Rotation(side * 0.22, 3, "Z"))
        bmesh.ops.translate(ear_in, verts=ear_in.verts, vec=Vector((ex * 0.98, 0.052, 0.160)))
        finalize_mesh(f"EarInner_{'R' if side > 0 else 'L'}", ear_in, inner_ear, head_grp)

    # Long expressive curved spotted cheetah tail with cream-white tip matching 03_Pepe_-_elemental_powers.jpg
    tail_grp = create_empty("Tail", (0, -0.24, 0.02), body_grp)
    t_pts = [(0, 0.0, 0.0), (0, -0.15, 0.03), (0, -0.30, 0.12), (0, -0.39, 0.26)]
    finalize_mesh("TailBody", bm_tube_along_points(t_pts, [0.044, 0.038, 0.033, 0.027], segs=10), fur_mat, tail_grp, subsurf=1)
    t_tip = [(0, -0.38, 0.25), (0, -0.43, 0.34)]
    finalize_mesh("TailTip", bm_tube_along_points(t_tip, [0.027, 0.021], segs=8), cream_fur, tail_grp)

    # Four stout adorable cub legs with big plush spotted paws
    leg_coords = [
        ("LegFL", -0.108, 0.155),
        ("LegFR", 0.108, 0.155),
        ("LegBL", -0.110, -0.155),
        ("LegBR", 0.110, -0.155),
    ]
    for lname, lx, ly in leg_coords:
        lgrp = create_empty(lname, (lx, ly, 0.22), root)
        l_rings = [
            (0.02, 0.062, 0.068, 0.0, 0.0),
            (-0.07, 0.052, 0.056, 0.0, -0.005),
            (-0.15, 0.046, 0.050, 0.0, 0.004),
            (-0.20, 0.054, 0.062, 0.0, 0.015),
        ]
        finalize_mesh(f"{lname}_Limb", bm_loft(l_rings, segs=12), fur_mat, lgrp, subsurf=1)
        finalize_mesh(f"{lname}_Paw", bm_sphere(0.060, 0.074, 0.036, 12, 8, (0, 0.024, -0.205)), cream_fur, lgrp)

    export_glb("pepe.glb")


# ---------------------------------------------------------------------------
# 5. Upgraded Tall Helios Robot Guard (Gold & White + 3D Sun-Ray Armor + Single Golden Eye + Arm Blasters)
# ---------------------------------------------------------------------------
def build_helios_guard(armor_tex: str):
    clear_scene()
    root = create_empty("Root", (0, 0, 0))

    white_armor = make_mat("HeliosWhite", (0.92, 0.90, 0.86, 1.0), metallic=0.35, roughness=0.26, tex_path=armor_tex)
    gold_armor = make_mat("HeliosGold", (0.88, 0.68, 0.18, 1.0), metallic=0.90, roughness=0.20)
    joint_dark = make_mat("HeliosJoint", (0.12, 0.13, 0.16, 1.0), metallic=0.82, roughness=0.34)
    eye_glow = make_mat("HeliosEye", (1.0, 0.78, 0.16, 1.0), emission=(1.0, 0.74, 0.12, 1.0), emission_strength=3.6)

    # Tall ~2.12m imposing humanoid silhouette
    body_grp = create_empty("Body", (0, 0, 1.08), root)
    # Armored pelvis + mechanical spine pistons
    finalize_mesh("Pelvis", bm_loft([(-0.08, 0.14, 0.12, 0, 0), (0.04, 0.18, 0.14, 0, 0), (0.12, 0.13, 0.11, 0, 0)], segs=12), joint_dark, body_grp)
    finalize_mesh("WaistCore", bm_capsule(0.10, 0.11, 0.22, 12, (0, 0, 0.16)), joint_dark, body_grp)
    for px in (-0.085, 0.085):
        finalize_mesh("WaistPiston", bm_capsule(0.022, 0.022, 0.22, 8, (px, 0.04, 0.16)), gold_armor, body_grp)

    # Sleek sculpted white-and-gold chest chassis
    torso_grp = create_empty("TorsoUpper", (0, 0, 0.22), body_grp)
    chest_rings = [
        (0.00, 0.14, 0.11, 0, 0),
        (0.16, 0.22, 0.16, 0, 0.01),
        (0.36, 0.29, 0.19, 0, 0.02),
        (0.48, 0.25, 0.15, 0, 0.0),
        (0.54, 0.12, 0.10, 0, 0.0),
    ]
    finalize_mesh("ChestArmor", bm_loft(chest_rings, segs=12), white_armor, torso_grp)
    # Gold pectoral chevron & glowing golden sun reactor core
    finalize_mesh("GoldChestTrim", bm_box(0.42, 0.36, 0.10, 0.02, (0, 0.02, 0.34)), gold_armor, torso_grp)
    finalize_mesh("ChestSunCore", bm_sphere(0.072, 0.042, 0.072, 14, 10, (0, 0.195, 0.34)), eye_glow, torso_grp)

    # Radial 3D Golden Sun-Ray Fins flaring behind shoulders (matching Helios ships!)
    for i in range(7):
        ang = -math.pi * 0.42 + (i / 6.0) * math.pi * 0.84
        fin = bm_box(0.036, 0.075, 0.34, 0.006)
        bmesh.ops.rotate(fin, verts=fin.verts, matrix=Matrix.Rotation(ang, 3, "Y"))
        dx = math.sin(ang) * 0.28
        dz = 0.42 + math.cos(ang) * 0.22
        bmesh.ops.translate(fin, verts=fin.verts, vec=Vector((dx, -0.14, dz)))
        finalize_mesh(f"SunRayFin_{i}", fin, gold_armor, torso_grp)

    # Head: sleek white/gold sentinel helmet + 3D sun-ray crown + single glowing golden cyclops eye!
    head_grp = create_empty("Head", (0, 0, 0.54), torso_grp)
    finalize_mesh("Neck", bm_capsule(0.058, 0.068, 0.10, 10, (0, 0, 0.04)), joint_dark, head_grp)
    helmet_rings = [
        (0.08, 0.085, 0.115, 0, 0.01),
        (0.16, 0.125, 0.155, 0, 0.01),
        (0.24, 0.122, 0.148, 0, 0.0),
        (0.30, 0.082, 0.098, 0, -0.01),
    ]
    finalize_mesh("Helmet", bm_loft(helmet_rings, segs=14), white_armor, head_grp, subsurf=1)
    # Dark horizontal visor slot
    finalize_mesh("VisorRecess", bm_box(0.19, 0.06, 0.065, 0.012, (0, 0.135, 0.19)), joint_dark, head_grp)
    # Single prominent glowing golden Helios cyclops eye!
    finalize_mesh("HeliosEye", bm_sphere(0.052, 0.036, 0.042, 14, 10, (0, 0.162, 0.19)), eye_glow, head_grp)
    # Tall 3D gold sun-ray crest on top of helmet
    finalize_mesh("GoldCrest", bm_box(0.036, 0.24, 0.13, 0.008, (0, -0.01, 0.30)), gold_armor, head_grp)

    # Arms with gold sun-ray pauldrons & integrated forearm plasma blasters!
    for side in ("right", "left"):
        s = 1.0 if side == "right" else -1.0
        aname = "RightArm" if side == "right" else "LeftArm"
        agrp = create_empty(aname, (s * 0.34, 0, 0.40), torso_grp)
        finalize_mesh(f"{aname}_Pauldron", bm_sphere(0.115, 0.125, 0.105, 14, 10, (s * 0.02, 0, 0.02)), gold_armor, agrp)
        finalize_mesh(f"{aname}_Upper", bm_capsule(0.052, 0.060, 0.34, 10, (0, 0, -0.18)), joint_dark, agrp)
        finalize_mesh(f"{aname}_Forearm", bm_loft([(0.0, 0.062, 0.066, 0, 0), (-0.18, 0.072, 0.078, 0, 0.02), (-0.34, 0.054, 0.060, 0, 0.03)], segs=10), white_armor, agrp, location=(0, 0, -0.35))
        # Integrated arm plasma blaster on BOTH arms (heavier primary cannon on right arm)
        blaster_len = 0.36 if side == "right" else 0.26
        finalize_mesh(f"{aname}_BlasterBody", bm_box(0.088, blaster_len, 0.098, 0.016, (0, 0.14, -0.62)), gold_armor, agrp)
        finalize_mesh(f"{aname}_BlasterMuzzle", bm_capsule(0.030, 0.030, 0.10, 10, (0, 0.14 + blaster_len * 0.5, -0.62)), eye_glow, agrp)

    # Tall articulated legs (LeftLeg -> LeftShin, RightLeg -> RightShin)
    for side in ("right", "left"):
        s = 1.0 if side == "right" else -1.0
        lname = "RightLeg" if side == "right" else "LeftLeg"
        sname = "RightShin" if side == "right" else "LeftShin"
        lgrp = create_empty(lname, (s * 0.155, 0, 1.02), root)
        sgrp = create_empty(sname, (0, 0, -0.48), lgrp)
        finalize_mesh(f"{lname}_Thigh", bm_loft([(0.02, 0.088, 0.096, 0, 0), (-0.24, 0.080, 0.088, 0, 0), (-0.46, 0.066, 0.074, 0, 0)], segs=10), white_armor, lgrp)
        finalize_mesh(f"{sname}_Knee", bm_sphere(0.070, 0.078, 0.070, 12, 8, (0, 0.03, 0)), gold_armor, sgrp)
        finalize_mesh(f"{sname}_Shin", bm_loft([(0.0, 0.068, 0.076, 0, 0), (-0.24, 0.074, 0.082, 0, -0.01), (-0.45, 0.056, 0.064, 0, 0)], segs=10), white_armor, sgrp)
        finalize_mesh(f"{sname}_Foot", bm_box(0.135, 0.28, 0.11, 0.022, (0, 0.05, -0.50)), joint_dark, sgrp)

    export_glb("helios_guard.glb")


# ---------------------------------------------------------------------------
# 6. Helios Boss Warship (Mission 1 Phase 1 & Final Cutscene)
# ---------------------------------------------------------------------------
def build_helios_boss(armor_tex: str):
    """Helios Mothership matching 06_Helios_mothership.jpg:
    Long spear-shaped pearl-white hull tapering to a razor-sharp prow with glowing gold edges,
    ornate golden cathedral spires & dorsal ridge, ventral fin, 4 gun turrets, and opening docking bay."""
    clear_scene()
    root = create_empty("HeliosBossRoot", (0, 0, 0))

    white_hull = make_mat("BossWhiteHull", (0.95, 0.94, 0.90, 1.0), metallic=0.28, roughness=0.24, tex_path=armor_tex)
    gold_trim = make_mat("BossGoldTrim", (0.94, 0.74, 0.24, 1.0), metallic=0.90, roughness=0.18)
    gold_edge = make_mat(
        "BossGoldEdge", (1.0, 0.84, 0.34, 1.0), metallic=0.86, roughness=0.16,
        emission=(1.0, 0.78, 0.22, 1.0), emission_strength=1.55,
    )
    dark_hull = make_mat("BossDarkHull", (0.12, 0.14, 0.18, 1.0), metallic=0.80, roughness=0.38)
    gold_glow = make_mat("BossGoldGlow", (1.0, 0.82, 0.24, 1.0), emission=(1.0, 0.78, 0.18, 1.0), emission_strength=3.2)
    bay_glow = make_mat("BossBayCyan", (0.25, 0.92, 1.0, 1.0), emission=(0.25, 0.92, 1.0, 1.0), emission_strength=3.5)
    turret_core = make_mat("TurretCoreRed", (1.0, 0.25, 0.15, 1.0), emission=(1.0, 0.22, 0.12, 1.0), emission_strength=3.4)

    # 1. Enormous elongated spear-shaped pearl-white hull (+Y is sharp forward prow)
    hull_rings = [
        (-15.5, 2.4, 1.4, 0, 0.2),   # stern tail
        (-11.0, 5.8, 2.8, 0, 0.4),   # broad aft wings / cathedral base
        (-5.5,  6.4, 3.2, 0, 0.5),   # widest mid-aft citadel hull
        (1.0,   4.2, 2.3, 0, 0.2),   # mid tapering hull
        (8.5,   2.1, 1.3, 0, 0.0),   # long spear shaft
        (15.5,  0.85, 0.65, 0, -0.1), # narrow spear tip
        (19.5,  0.18, 0.16, 0, -0.15), # razor prow point
    ]
    bm_hull = bm_loft(hull_rings, segs=12)
    bmesh.ops.rotate(bm_hull, verts=bm_hull.verts, matrix=Matrix.Rotation(-math.pi * 0.5, 3, "X"))
    finalize_mesh("BossHull", bm_hull, white_hull, root)

    # Glowing golden spear edge rails running all the way from prow to aft flanks
    for side in (-1, 1):
        pts = [
            (side * 0.22, 19.4, -0.10),
            (side * 2.15, 8.5, 0.05),
            (side * 4.25, 1.0, 0.25),
            (side * 6.45, -5.5, 0.55),
            (side * 5.85, -11.0, 0.45),
        ]
        finalize_mesh(f"SpearGoldEdge_{side}", bm_tube_along_points(pts, [0.16, 0.22, 0.26, 0.28, 0.22], segs=8), gold_edge, root)
        # Ventral gold keel strip
        finalize_mesh(f"HullGlowStrip_{side}", bm_box(0.28, 18.0, 0.36, 0.06, (side * 3.6, 1.5, -0.4)), gold_glow, root)

    # 2. Ornate Golden Cathedral-Like Spires rising along the mid-aft dorsal citadel (matching 06!)
    spire_specs = [
        # (x, y, z_base, height, r_base, is_gold)
        (0.0,  -5.2, 2.8, 7.6, 1.45, True),    # Central grand cathedral spire
        (-1.4, -4.6, 2.6, 6.2, 1.05, False),   # Left inner spire
        (1.4,  -4.6, 2.6, 6.2, 1.05, False),   # Right inner spire
        (-2.6, -5.8, 2.4, 5.0, 0.85, True),    # Left mid spire
        (2.6,  -5.8, 2.4, 5.0, 0.85, True),    # Right mid spire
        (0.0,  -2.2, 2.5, 5.2, 1.10, True),    # Forward ridge spire
        (0.0,  -8.2, 2.6, 5.8, 1.15, False),   # Aft tall spire
        (0.0, -12.8, 1.8, 6.4, 0.55, True),    # Needle stern mast spire
        (-1.8, -8.5, 2.2, 4.2, 0.72, True),
        (1.8,  -8.5, 2.2, 4.2, 0.72, True),
    ]
    for si, (sx, sy, sz, sh, sr, is_g) in enumerate(spire_specs):
        sp = bm_capsule(sr * 0.06, sr, sh, 8, (sx, sy, sz + sh * 0.5))
        finalize_mesh(f"CathedralSpire_{si}", sp, gold_edge if is_g else white_hull, root)

    # Sleek ventral needle fin under stern (matching 06_Helios_mothership.jpg)
    vfin = bm_capsule(0.55, 0.04, 6.2, 8, (0.0, -12.2, -3.6))
    finalize_mesh("VentralSpireFin", vfin, white_hull, root)

    # Swept pearl-white & gold lateral wing blades flanking the aft hull
    for side in (-1, 1):
        for fi, (fy, fz, flen, fang) in enumerate([
            (-7.2, 0.2, 9.2, 0.22),
            (-3.2, 0.6, 7.6, 0.08),
        ]):
            fin = bm_box(flen, 2.4, 0.42, 0.08)
            bmesh.ops.rotate(fin, verts=fin.verts, matrix=Matrix.Rotation(side * fang, 3, "Z"))
            bmesh.ops.translate(fin, verts=fin.verts, vec=Vector((side * (5.2 + flen * 0.36), fy, fz)))
            finalize_mesh(f"WingBlade_{'R' if side > 0 else 'L'}_{fi}", fin, white_hull if fi == 0 else gold_trim, root)

    # Glowing golden stern thrusters
    for ex in (-2.4, 0.0, 2.4):
        eng = bm_capsule(1.15, 1.35, 1.8, 14)
        bmesh.ops.rotate(eng, verts=eng.verts, matrix=Matrix.Rotation(math.pi * 0.5, 3, "X"))
        bmesh.ops.translate(eng, verts=eng.verts, vec=Vector((ex, -15.6, 0.2)))
        finalize_mesh(f"SternNozzle_{ex:.1f}", eng, gold_trim, root)
        finalize_mesh(f"SternGlow_{ex:.1f}", bm_sphere(0.95, 0.55, 0.95, 12, 8, (ex, -16.2, 0.2)), gold_glow, root)

    # Glowing recessed Docking Bay on the front-ventral hull (opens when 4 turrets destroyed!)
    bay_grp = create_empty("DockingBay", (0, 6.2, -1.5), root)
    finalize_mesh("BayFrame", bm_box(4.6, 3.8, 2.6, 0.18, (0, 0, 0)), dark_hull, bay_grp)
    finalize_mesh("BayInnerGlow", bm_box(3.4, 2.2, 1.7, 0.08, (0, 0.4, 0)), bay_glow, bay_grp)
    finalize_mesh("BayDoorL", bm_box(1.9, 0.35, 2.1, 0.06, (-0.95, 1.85, 0)), gold_trim, bay_grp)
    finalize_mesh("BayDoorR", bm_box(1.9, 0.35, 2.1, 0.06, (0.95, 1.85, 0)), gold_trim, bay_grp)

    # 4 Heavy Gold Gun Turrets (Turret_0 .. Turret_3) mounted on clear dorsal hardpoints
    turret_locs = [
        ("Turret_0", (-3.8, 3.8, 2.2)),
        ("Turret_1", (3.8, 3.8, 2.2)),
        ("Turret_2", (-5.6, -5.2, 2.8)),
        ("Turret_3", (5.6, -5.2, 2.8)),
    ]
    for tname, tloc in turret_locs:
        tgrp = create_empty(tname, tloc, root)
        finalize_mesh(f"{tname}_Base", bm_capsule(1.15, 1.35, 0.9, 12, (0, 0, 0.3)), dark_hull, tgrp)
        finalize_mesh(f"{tname}_Dome", bm_sphere(1.05, 1.18, 0.88, 14, 10, (0, 0, 0.95)), gold_trim, tgrp)
        finalize_mesh(f"{tname}_Core", bm_sphere(0.45, 0.45, 0.45, 10, 8, (0, 0.85, 1.05)), turret_core, tgrp)
        for bx in (-0.38, 0.38):
            bar = bm_capsule(0.16, 0.20, 2.4, 10)
            bmesh.ops.rotate(bar, verts=bar.verts, matrix=Matrix.Rotation(math.pi * 0.5, 3, "X"))
            bmesh.ops.translate(bar, verts=bar.verts, vec=Vector((bx, 1.65, 1.0)))
            finalize_mesh(f"{tname}_Barrel_{bx:.1f}", bar, white_hull, tgrp)

    export_glb("helios_boss.glb")


# ---------------------------------------------------------------------------
# 7. Boarding Ship Parts (5 parts) + Huge Golden Power Core Reactor
# ---------------------------------------------------------------------------
def build_boarding_parts(robo_tex: str):
    clear_scene()
    steel_mat = make_mat("PartSteel", (0.28, 0.32, 0.38, 1.0), metallic=0.86, roughness=0.30, tex_path=robo_tex)
    gold_mat = make_mat("PartGold", (0.88, 0.68, 0.20, 1.0), metallic=0.90, roughness=0.20)
    red_mat = make_mat("PartRed", (0.78, 0.16, 0.18, 1.0), metallic=0.58, roughness=0.28)
    cyan_glow = make_mat("PartCyanGlow", (0.25, 0.90, 1.0, 1.0), emission=(0.25, 0.90, 1.0, 1.0), emission_strength=3.0)
    orange_glow = make_mat("PartOrangeGlow", (1.0, 0.55, 0.15, 1.0), emission=(1.0, 0.55, 0.15, 1.0), emission_strength=3.0)
    blue_glow = make_mat("PartBlueGlow", (0.20, 0.55, 1.0, 1.0), emission=(0.20, 0.55, 1.0, 1.0), emission_strength=3.2)
    gold_glow = make_mat("CoreGoldGlow", (1.0, 0.80, 0.18, 1.0), emission=(1.0, 0.76, 0.14, 1.0), emission_strength=3.6)
    green_glow = make_mat("PartGreenGlow", (0.25, 1.0, 0.58, 1.0), emission=(0.25, 1.0, 0.58, 1.0), emission_strength=3.0)

    # 1. Part_Engine
    eng = create_empty("Part_Engine", (0, 0, 0.45))
    finalize_mesh("EngineBody", bm_capsule(0.28, 0.34, 0.72, 16, (0, 0, 0)), steel_mat, eng)
    finalize_mesh("EngineRing1", bm_capsule(0.36, 0.36, 0.10, 16, (0, 0, 0.18)), gold_mat, eng)
    finalize_mesh("EngineRing2", bm_capsule(0.36, 0.36, 0.10, 16, (0, 0, -0.18)), gold_mat, eng)
    finalize_mesh("EngineCore", bm_sphere(0.22, 0.22, 0.44, 14, 10, (0, 0, 0)), orange_glow, eng)

    # 2. Part_Cannon
    can = create_empty("Part_Cannon", (2.2, 0, 0.45))
    finalize_mesh("CannonHousing", bm_box(0.46, 0.62, 0.28, 0.04, (0, 0, 0)), red_mat, can)
    for bx in (-0.13, 0.13):
        bm_bar = bm_capsule(0.06, 0.06, 0.68, 12)
        bmesh.ops.rotate(bm_bar, verts=bm_bar.verts, matrix=Matrix.Rotation(math.pi * 0.5, 3, "X"))
        bmesh.ops.translate(bm_bar, verts=bm_bar.verts, vec=Vector((bx, 0.36, 0.02)))
        finalize_mesh("CannonBarrel", bm_bar, steel_mat, can)
    finalize_mesh("CannonRail", bm_box(0.10, 0.70, 0.06, 0.01, (0, 0.18, 0.15)), cyan_glow, can)

    # 3. Part_ShieldGen
    shd = create_empty("Part_ShieldGen", (4.4, 0, 0.45))
    finalize_mesh("ShieldFrame", bm_capsule(0.38, 0.38, 0.22, 8, (0, 0, 0)), steel_mat, shd)
    finalize_mesh("ShieldCapTop", bm_capsule(0.22, 0.32, 0.14, 8, (0, 0, 0.18)), gold_mat, shd)
    finalize_mesh("ShieldCapBot", bm_capsule(0.32, 0.22, 0.14, 8, (0, 0, -0.18)), gold_mat, shd)
    finalize_mesh("ShieldOrb", bm_sphere(0.22, 0.22, 0.28, 14, 12, (0, 0, 0)), blue_glow, shd)

    # 4. Part_Thruster (Mission 1 extra part)
    thr = create_empty("Part_Thruster", (6.6, 0, 0.45))
    finalize_mesh("ThrusterNozzle", bm_capsule(0.20, 0.38, 0.68, 14, (0, 0, 0)), gold_mat, thr)
    finalize_mesh("ThrusterCoil", bm_sphere(0.26, 0.26, 0.24, 12, 10, (0, 0, -0.12)), green_glow, thr)

    # 5. Part_CoreCell (Mission 1 extra part)
    cell = create_empty("Part_CoreCell", (8.8, 0, 0.45))
    finalize_mesh("CellFrame", bm_box(0.42, 0.42, 0.68, 0.05, (0, 0, 0)), steel_mat, cell)
    finalize_mesh("CellCore", bm_capsule(0.18, 0.18, 0.56, 12, (0, 0, 0)), gold_glow, cell)

    # 6. PowerCore (Huge glowing golden reactor in Mission 1 central chamber!)
    core = create_empty("PowerCore", (13.0, 0, 0.0))
    finalize_mesh("CorePedestal", bm_capsule(1.15, 1.35, 0.55, 12, (0, 0, 0.275)), steel_mat, core)
    finalize_mesh("CoreCap", bm_capsule(1.25, 1.05, 0.55, 12, (0, 0, 3.35)), gold_mat, core)
    finalize_mesh("CorePillar", bm_capsule(0.68, 0.68, 2.75, 16, (0, 0, 1.82)), gold_glow, core)
    # 4 vertical golden containment vanes
    for i in range(4):
        ang = i * math.pi * 0.5
        vane = bm_box(0.18, 0.45, 2.75, 0.03)
        bmesh.ops.rotate(vane, verts=vane.verts, matrix=Matrix.Rotation(ang, 3, "Z"))
        bmesh.ops.translate(vane, verts=vane.verts, vec=Vector((math.cos(ang) * 0.96, math.sin(ang) * 0.96, 1.82)))
        finalize_mesh(f"CoreVane_{i}", vane, gold_mat, core)

    export_glb("boarding_parts.glb")


# ---------------------------------------------------------------------------
# 8. Build All Models (or --only=heroes for fast Asher/Ashlyn/Pepe rebuild)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import sys
    only_heroes = "--only=heroes" in sys.argv

    patch_tex = extract_star_command_patch()
    sleeve_patch_tex = make_sleeve_patch()
    name_tape_tex = make_name_tape_texture()
    suit_tex = make_flight_suit_texture()
    armor_tex = make_boarding_armor_texture()
    robo_tex = make_robotic_arm_texture()
    pepe_fur_tex, pepe_head_tex = make_pepe_textures()
    helios_tex = make_helios_armor_texture()

    asher_hair_tex = make_hair_texture("asher_hair.png", (212, 174, 96), (244, 214, 138), (156, 120, 62))
    ashlyn_hair_tex = make_hair_texture("ashlyn_hair.png", (222, 188, 108), (248, 224, 152), (166, 132, 72))

    # Expressive faces cropped from our freshly prepared official portraits
    asher_face = make_face_atlas_from_portrait(
        os.path.join(PORTRAIT_DIR, "asher.png"),
        "asher_face.png",
        skin_rgb=(218, 176, 146),
        crop_box=(0.30, 0.14, 0.72, 0.56),
        target_u_span=0.38,
        target_v_range=(0.12, 0.84),
        brighten=1.08,
    )
    ashlyn_face = make_face_atlas_from_portrait(
        os.path.join(PORTRAIT_DIR, "ashlyn.png"),
        "ashlyn_face.png",
        skin_rgb=(224, 182, 154),
        crop_box=(0.28, 0.16, 0.70, 0.58),
        target_u_span=0.38,
        target_v_range=(0.12, 0.84),
        brighten=1.08,
    )

    # 1a. Asher Sebastopol — Navy Flight Suit (cutscenes / mission control / hangar)
    clear_scene()
    build_humanoid_rig(
        "Root", (0, 0, 0), suit_tex, patch_tex, robo_tex, asher_face,
        skin_rgba=(0.85, 0.69, 0.57, 1.0),
        hair_rgba=(0.83, 0.68, 0.38, 1.0),
        hair_style="asher",
        is_female=False,
        robotic_side="right",
        is_commander=False,
        has_pistol=False,
        suit_tint=(0.94, 0.96, 1.0, 1.0),
        hair_tex=asher_hair_tex,
        sleeve_patch_tex=sleeve_patch_tex,
        name_tape_tex=name_tape_tex,
        is_armor=False,
    )
    export_glb("asher.glb")

    # 1b. Asher Sebastopol — Black Boarding Armor (boarding missions)
    clear_scene()
    build_humanoid_rig(
        "Root", (0, 0, 0), armor_tex, patch_tex, robo_tex, asher_face,
        skin_rgba=(0.85, 0.69, 0.57, 1.0),
        hair_rgba=(0.83, 0.68, 0.38, 1.0),
        hair_style="asher",
        is_female=False,
        robotic_side="right",
        is_commander=False,
        has_pistol=True,
        suit_tint=(0.92, 0.94, 0.98, 1.0),
        hair_tex=asher_hair_tex,
        sleeve_patch_tex=sleeve_patch_tex,
        name_tape_tex=name_tape_tex,
        is_armor=True,
    )
    export_glb("asher_armor.glb")

    # 2a. Ashlyn Sebastopol — Navy Flight Suit (robotic RIGHT arm!)
    clear_scene()
    build_humanoid_rig(
        "Root", (0, 0, 0), suit_tex, patch_tex, robo_tex, ashlyn_face,
        skin_rgba=(0.88, 0.71, 0.60, 1.0),
        hair_rgba=(0.87, 0.74, 0.42, 1.0),
        hair_style="ashlyn",
        is_female=True,
        robotic_side="right",
        is_commander=False,
        has_pistol=False,
        suit_tint=(0.94, 0.96, 1.0, 1.0),
        hair_tex=ashlyn_hair_tex,
        sleeve_patch_tex=sleeve_patch_tex,
        name_tape_tex=name_tape_tex,
        is_armor=False,
    )
    export_glb("ashlyn.glb")

    # 2b. Ashlyn Sebastopol — Black Boarding Armor (robotic RIGHT arm!)
    clear_scene()
    build_humanoid_rig(
        "Root", (0, 0, 0), armor_tex, patch_tex, robo_tex, ashlyn_face,
        skin_rgba=(0.88, 0.71, 0.60, 1.0),
        hair_rgba=(0.87, 0.74, 0.42, 1.0),
        hair_style="ashlyn",
        is_female=True,
        robotic_side="right",
        is_commander=False,
        has_pistol=True,
        suit_tint=(0.92, 0.94, 0.98, 1.0),
        hair_tex=ashlyn_hair_tex,
        sleeve_patch_tex=sleeve_patch_tex,
        name_tape_tex=name_tape_tex,
        is_armor=True,
    )
    export_glb("ashlyn_armor.glb")

    # 5. Pepe (Big-eyed Baby Cheetah Cub)
    build_pepe(pepe_fur_tex, pepe_head_tex)

    if not only_heroes:
        commander_face = make_face_atlas_from_portrait(
            os.path.join(PORTRAIT_DIR, "commander.png"),
            "commander_face.png",
            skin_rgb=(190, 146, 118),
            crop_box=(0.24, 0.14, 0.74, 0.64),
            target_u_span=0.36,
            target_v_range=(0.12, 0.84),
            brighten=1.10,
        )

        # 3. Veteran Star Command Commander (dark olive-charcoal uniform + gold epaulettes)
        clear_scene()
        build_humanoid_rig(
            "Root", (0, 0, 0), armor_tex, patch_tex, robo_tex, commander_face,
            skin_rgba=(0.74, 0.57, 0.46, 1.0),
            hair_rgba=(0.56, 0.58, 0.62, 1.0),
            hair_style="commander",
            is_female=False,
            robotic_side="none",
            is_commander=True,
            has_pistol=False,
            suit_tint=(0.72, 0.74, 0.68, 1.0),
        )
        export_glb("commander.glb")

        # 4. Mission Control Crew
        clear_scene()
        crew_specs = [
            ("Crew_0", False, "crew_short", (184, 142, 114), (0.72, 0.55, 0.44, 1.0), (0.20, 0.14, 0.10, 1.0), (65, 48, 36), (62, 92, 118), (156, 98, 92), True),
            ("Crew_1", True,  "crew_bun",   (204, 166, 142), (0.80, 0.65, 0.55, 1.0), (0.38, 0.18, 0.12, 1.0), (92, 46, 30), (68, 114, 86), (176, 102, 102), False),
            ("Crew_2", False, "crew_short", (118, 82, 62),   (0.46, 0.32, 0.24, 1.0), (0.09, 0.08, 0.08, 1.0), (26, 22, 20), (54, 42, 32),  (118, 68, 62),  True),
            ("Crew_3", True,  "crew_wavy",  (176, 138, 106), (0.69, 0.54, 0.41, 1.0), (0.14, 0.11, 0.09, 1.0), (36, 28, 22), (78, 56, 40),  (162, 96, 90),  False),
        ]
        for idx, (cname, fem, hstyle, s_rgb, s_rgba, h_rgba, brow, iris, lip, stub) in enumerate(crew_specs):
            cface = make_procedural_crew_face(f"{cname}_face.png", s_rgb, brow, iris, lip, has_stubble=stub)
            build_humanoid_rig(
                cname, (idx * 2.5, 0, 0), suit_tex, patch_tex, robo_tex, cface,
                skin_rgba=s_rgba,
                hair_rgba=h_rgba,
                hair_style=hstyle,
                is_female=fem,
                robotic_side="none",
                is_commander=False,
                has_pistol=False,
                suit_tint=(0.82, 0.88, 0.96, 1.0),
            )
        export_glb("crew.glb")

        # 6. Tall Helios Robot Guard
        build_helios_guard(helios_tex)

        # 7. Huge Helios Mothership (Mission 1)
        build_helios_boss(helios_tex)

        # 8. Boarding Parts (5 parts) + Power Core
        build_boarding_parts(robo_tex)

    print("All stylized character, Pepe, and Helios models built successfully!")
