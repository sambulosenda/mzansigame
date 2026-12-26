"""
Makes the shops and rooms behind Long Street's windows (public/fine/rooms.webp and rooms-far.webp).

Each room is furnished with Poly Haven models (CC0), lit, and photographed once from across the street with a path tracer.
The second picture holds how far into the room each dot is, so the game can look round things in the first one (src/fine/rooms.ts).

  python3 -m venv v && v/bin/pip install bpy pillow      once; Blender without its window
  v/bin/python pipeline/rooms.py fetch WORK              downloads the models, about 150 MB
  v/bin/python pipeline/rooms.py draw WORK books cafe …  draws some rooms, or all of them; two minutes each on four cores
  v/bin/python pipeline/rooms.py sheet WORK              puts them together in public/fine
"""
import json, math, os, random, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 512
# Metres wide, high and deep, and how far in front of the glass the picture is taken from. The same numbers are in src/fine/rooms.ts.
SHOP, HOME, BACK = (4.2, 3.9, 6.0), (3.2, 3.4, 4.5), 5.0
MODELS = """BarberShopChair_01 Camera_01 CashRegister_01 GothicBed_01 GreenChair_01 Television_01 Ukulele_01 bananas bar_chair_round_01 boombox brass_vase_01
calathea_orbifolia_01 cardboard_box_01 carrot_cake carved_wooden_elephant cassette_player ceiling_fan ceramic_vase_01 ceramic_vase_02 ceramic_vase_03 ceramic_vase_04 ClassicNightstand_01
classic_laptop coffee_table_round_01 croissant desk_lamp_arm_01 dining_chair_02 drawer_cabinet food_apple_01 food_avocado_01 hanging_industrial_lamp lemon marble_bust_01 metal_office_desk
modern_arm_chair_01 modern_ceiling_lamp_01 modern_coffee_table_01 modern_wooden_cabinet ornate_mirror_01 plastic_crate_01 plastic_crate_02 potted_plant_01 potted_plant_02 potted_plant_04
round_wooden_table_01 sofa_02 sofa_03 strawberry_chocolate_cake sweet_potato tea_set_01 throw_pillows_01 vintage_suitcase wall_clock wicker_basket_01 wicker_basket_02 wine_bottles_01
wooden_crate_01 wooden_table_02""".split()


def fetch(work):
    def get(url): return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch'}), timeout=60).read()
    def one(name):
        to = f'{work}/{name}'
        if os.path.exists(f'{to}/ok'): return
        g = json.loads(get(f'https://api.polyhaven.com/files/{name}'))['gltf']['1k']['gltf']
        for path, url in [(f'{name}.gltf', g['url']), *((k, v['url']) for k, v in g['include'].items())]:
            os.makedirs(os.path.dirname(f'{to}/{path}'), exist_ok=True)
            open(f'{to}/{path}', 'wb').write(get(url))
        open(f'{to}/ok', 'w').close()
    with ThreadPoolExecutor(6) as pool: list(pool.map(one, MODELS))


class Room:
    """An open-fronted box. x runs along the glass, y into the room and z up, in metres."""
    def __init__(self, work, name, size, seed):
        import bpy
        self.bpy, self.work, self.name, self.size, self.r = bpy, work, name, size, random.Random(seed)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene, self.kept, self.mats = bpy.context.scene, {}, {}

    # --- What things are made of
    def paint(self, colour, rough=0.6, metal=0.0, glow=0.0):
        key = (tuple(colour), rough, metal, glow)
        if key not in self.mats:
            m = self.bpy.data.materials.new('paint'); m.use_nodes = True
            b = m.node_tree.nodes['Principled BSDF']
            b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
            if glow: b.inputs['Emission Color'].default_value = (*colour, 1); b.inputs['Emission Strength'].default_value = glow
            self.mats[key] = m
        return self.mats[key]

    def scan(self, look, metres, tint=(1, 1, 1), rough=0.6):
        """One of the game's own scanned surfaces, laid by the object's place in the room."""
        key = (look, metres, tint, rough)
        if key not in self.mats:
            m = self.bpy.data.materials.new(look); m.use_nodes = True
            t, b = m.node_tree, m.node_tree.nodes['Principled BSDF']
            image, place, scale, mix = (t.nodes.new(k) for k in ('ShaderNodeTexImage', 'ShaderNodeTexCoord', 'ShaderNodeMapping', 'ShaderNodeVectorMath'))
            image.image = self.bpy.data.images.load(f'{HERE}/public/looks/{look}.jpg'); image.projection = 'BOX'; image.projection_blend = 0.1
            scale.inputs['Scale'].default_value = (1 / metres,) * 3; mix.operation = 'MULTIPLY'; mix.inputs[1].default_value = tint
            t.links.new(place.outputs['Object'], scale.inputs[0]); t.links.new(scale.outputs[0], image.inputs[0])
            t.links.new(image.outputs[0], mix.inputs[0]); t.links.new(mix.outputs[0], b.inputs['Base Color'])
            b.inputs['Roughness'].default_value = rough
            self.mats[key] = m
        return self.mats[key]

    def dyed(self, rough=0.75):
        """Takes its colour from each corner of the shape."""
        if 'dyed' not in self.mats:
            m = self.bpy.data.materials.new('dyed'); m.use_nodes = True
            a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'dye'
            b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
            m.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
            self.mats['dyed'] = m
        return self.mats['dyed']

    # --- Shapes
    def mesh(self, points, faces, mat, dye=None):
        me = self.bpy.data.meshes.new('m'); me.from_pydata(points, [], faces)
        if dye:
            a = me.color_attributes.new('dye', 'FLOAT_COLOR', 'POINT')
            for i, c in enumerate(dye): a.data[i].color = (*c, 1)
        me.materials.append(mat); me.update()
        o = self.bpy.data.objects.new('m', me); self.scene.collection.objects.link(o)
        return o

    def box(self, x, y, z, dx, dy, dz, mat):
        return self.boxes([(x, y, z, dx, dy, dz, None)], mat)

    def boxes(self, list_, mat=None):
        points, faces, dye = [], [], []
        for x, y, z, dx, dy, dz, colour in list_:
            n = len(points)
            points += [(x + a * dx, y + b * dy, z + c * dz) for c in (0, 1) for b in (0, 1) for a in (0, 1)]
            faces += [tuple(n + k for k in f) for f in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))]
            dye += [colour] * 8
        return self.mesh(points, faces, mat or self.dyed(), None if mat else dye)

    def shell(self, walls, floor, ceiling=None, back=None):
        w, h, d = self.size
        self.box(-0.1, 0, -0.1, w + 0.2, d + 0.1, 0.1, floor)
        self.box(-0.1, 0, h, w + 0.2, d + 0.1, 0.1, ceiling or self.paint((0.72, 0.71, 0.68)))
        self.box(-0.1, 0, 0, 0.1, d, h, walls); self.box(w, 0, 0, 0.1, d, h, walls)
        self.box(0, d, 0, w, 0.1, h, back or walls)
        for args in ((0, 0, 0, 0.02, d, 0.12), (w - 0.02, 0, 0, 0.02, d, 0.12), (0, d - 0.02, 0, w, 0.02, 0.12)): self.box(*args, self.paint((0.5, 0.48, 0.44)))

    def put(self, name, x, y, z=0, turn=0, size=1, part=None):
        """A model standing with its middle at x, y. `part` keeps only the pieces whose names hold it. `turn` is in degrees; at 0 it faces the glass."""
        bpy = self.bpy
        if name not in self.kept:
            was = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=f'{self.work}/{name}/{name}.gltf')
            self.kept[name] = [(o.name, o.data, o.matrix_world.copy()) for o in bpy.data.objects if o not in was and o.type == 'MESH']
            for o in [o for o in bpy.data.objects if o not in was]: bpy.data.objects.remove(o)
        from mathutils import Matrix
        pieces = self.kept[name]
        if part is not None: pieces = [pieces[part % len(pieces)]]
        # A single piece of a set stands on its own middle.
        if part is not None:
            c = [pieces[0][2] @ __import__('mathutils').Vector(b) for b in pieces[0][1].vertices and self.bounds(pieces[0][1])]
            mid = Matrix.Translation((-(min(p.x for p in c) + max(p.x for p in c)) / 2, -(min(p.y for p in c) + max(p.y for p in c)) / 2, -min(p.z for p in c)))
        else: mid = Matrix.Identity(4)
        at = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4) @ mid
        for _, data, world in pieces:
            o = bpy.data.objects.new(name, data); o.matrix_world = at @ world; self.scene.collection.objects.link(o)

    @staticmethod
    def bounds(me):
        xs, ys, zs = zip(*(v.co for v in me.vertices))
        return [(a, b, c) for a in (min(xs), max(xs)) for b in (min(ys), max(ys)) for c in (min(zs), max(zs))]

    # --- What shops sell
    def along(self, wall, s, out, z, ds, dout, dz, colour=None):
        """A box against a wall: `s` along it, `out` from it. Walls are 'l', 'r' and 'b' for left, right and back."""
        w, _, d = self.size
        return {'l': (out, s, z, dout, ds, dz, colour), 'r': (w - out - dout, s, z, dout, ds, dz, colour), 'b': (s, d - out - dout, z, ds, dout, dz, colour)}[wall]

    def shelves(self, wall, s0, s1, tiers, deep, wood, low=0.1, fill=None, back=True):
        """Shelving along a wall. `fill(s0, s1, z, high)` gives what stands on each board."""
        top, bits, goods = tiers[-1], [], []
        for z in tiers: bits.append(self.along(wall, s0, 0, z, s1 - s0, deep, 0.03))
        k = max(1, round((s1 - s0) / 0.95))
        for i in range(k + 1): bits.append(self.along(wall, s0 + (s1 - s0) * i / k - 0.015, 0, low, 0.03, deep, top - low + 0.03))
        if back: bits.append(self.along(wall, s0, 0, low, s1 - s0, 0.015, top - low))
        self.boxes(bits, wood)
        for z, up in zip(tiers, tiers[1:]):
            for i in range(k): goods += (fill or self.books)(wall, s0 + (s1 - s0) * i / k + 0.02, s0 + (s1 - s0) * (i + 1) / k - 0.02, z + 0.03, up - z - 0.05, deep)
        if goods: self.boxes(goods)

    SPINES = [(0.5, 0.07, 0.05), (0.05, 0.12, 0.28), (0.6, 0.52, 0.38), (0.03, 0.03, 0.035), (0.08, 0.2, 0.11), (0.62, 0.3, 0.05), (0.7, 0.68, 0.62), (0.2, 0.1, 0.06), (0.1, 0.3, 0.36), (0.45, 0.4, 0.1), (0.3, 0.06, 0.14), (0.75, 0.6, 0.1)]
    def books(self, wall, s0, s1, z, high, deep):
        r, s, out = self.r, s0, []
        while s < s1 - 0.05:
            if r.random() < 0.05: s += r.uniform(0.03, 0.14); continue
            wide, tall, thick = r.uniform(0.014, 0.05), min(high, r.uniform(0.17, 0.27)), deep * r.uniform(0.6, 0.85)
            c, k = r.choice(self.SPINES), r.uniform(0.6, 1.3)
            out.append(self.along(wall, s, 0.02, z, wide - 0.002, thick, tall, tuple(min(1, v * k) for v in c)))
            # A label across the spine.
            if wide > 0.025: out.append(self.along(wall, s + 0.004, 0.02, z + tall * r.uniform(0.55, 0.75), wide - 0.01, thick + 0.001, tall * 0.1, (0.75, 0.7, 0.55)))
            s += wide
        return out

    def groceries(self, wall, s0, s1, z, high, deep):
        r, s, out = self.r, s0, []
        while s < s1 - 0.12:
            # The same thing several times over, as shops stack it.
            wide, tall, c, n = r.uniform(0.07, 0.17), min(high, r.uniform(0.12, 0.3)), r.choice([(0.7, 0.05, 0.03), (0.8, 0.5, 0.03), (0.05, 0.25, 0.5), (0.1, 0.4, 0.12), (0.8, 0.78, 0.7), (0.35, 0.15, 0.06), (0.75, 0.3, 0.05)]), r.randint(2, 5)
            for _ in range(n):
                if s > s1 - wide: break
                out.append(self.along(wall, s, 0.03, z, wide - 0.006, deep - r.uniform(0.04, 0.08), tall, c))
                out.append(self.along(wall, s + 0.006, 0.03, z + tall * 0.35, wide - 0.018, deep - 0.035, tall * 0.3, (0.85, 0.82, 0.74)))
                s += wide
        return out

    def bottles(self, x, y, z, count, step, along='x'):
        r = self.r
        for i in range(count):
            self.put('wine_bottles_01', x + (i * step if along == 'x' else 0), y + (i * step if along == 'y' else 0), z, r.uniform(0, 360), r.uniform(0.85, 1.05), part=r.randint(0, 3))

    def clothes(self, x, y, z, long, along, palette, tall=(0.7, 1.05)):
        """A rail of clothes on hangers, seen mostly from the side. `z` is the height of the rail."""
        r, points, faces, dye, s = self.r, [], [], [], 0.05
        while s < long - 0.04:
            wide, high, thick, c, k = r.uniform(0.4, 0.5), r.uniform(*tall), r.uniform(0.025, 0.05), r.choice(palette), r.uniform(0.65, 1.2)
            waves, off = r.uniform(18, 34), r.uniform(0, 6)
            for face in (-1, 1):
                n, U, V = len(points), 14, 8
                for v in range(V + 1):
                    for u in range(U + 1):
                        a, b = u / U * 2 - 1, v / V
                        # Shoulders slope from the hanger and cloth hangs in folds below.
                        drop = 0.02 + 0.11 * abs(a) ** 1.5 * (1 - b) + b * high
                        half = wide / 2 * (1 if b < 0.2 else 0.86 + 0.1 * b)
                        fold = math.sin(a * waves / 4 + off) * 0.018 * b + face * thick * (0.5 + 0.2 * b) * (1 - abs(a) ** 6 * 0.8)
                        p = (s + fold, a * half)
                        points.append((x + p[0], y + p[1], z - 0.06 - drop) if along == 'x' else (x + p[1], y + p[0], z - 0.06 - drop))
                        dye.append(tuple(min(1, q * k * (0.94 + 0.06 * math.sin(a * waves))) for q in c))
                for v in range(V):
                    for u in range(U):
                        i = n + v * (U + 1) + u
                        faces.append((i, i + 1, i + U + 2, i + U + 1))
            s += thick + r.uniform(0.012, 0.03)
        o = self.mesh(points, faces, self.dyed(), dye)
        for p in o.data.polygons: p.use_smooth = True
        steel = self.paint((0.35, 0.35, 0.36), 0.3, 1)
        if along == 'x': self.boxes([(x, y - 0.012, z, long, 0.024, 0.024, None), (x, y - 0.012, 0, 0.024, 0.024, z, None), (x + long - 0.024, y - 0.012, 0, 0.024, 0.024, z, None)], steel)
        else: self.boxes([(x - 0.012, y, z, 0.024, long, 0.024, None), (x - 0.012, y, 0, 0.024, 0.024, z, None), (x - 0.012, y + long - 0.024, 0, 0.024, 0.024, z, None)], steel)

    def folded(self, x, y, z, across, deep, palette):
        bits, r = [], self.r
        for i in range(int(across / 0.33)):
            for j in range(int(deep / 0.4)):
                c, k, up = r.choice(palette), r.uniform(0.7, 1.1), 0
                for _ in range(r.randint(3, 7)):
                    bits.append((x + i * 0.33 + r.uniform(0, 0.015), y + j * 0.4 + r.uniform(0, 0.015), z + up, 0.27, 0.33, 0.026, tuple(q * k * r.uniform(0.9, 1.1) for q in c))); up += 0.028
        self.boxes(bits)

    # --- Pictures on walls
    def art(self, wall, s, z, wide, high, frame=(0.03, 0.025, 0.02)):
        """A painting made up here: hills under a sky, or blocks of colour."""
        from PIL import Image, ImageDraw, ImageFilter
        r, (W, H) = self.r, (200, max(60, int(200 * high / wide)))
        sky = r.choice([((235, 190, 130), (120, 150, 190)), ((240, 225, 200), (90, 140, 180)), ((230, 120, 80), (70, 50, 100)), ((215, 225, 225), (150, 180, 190))])
        im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
        if r.random() < 0.6:
            for y in range(H): d.line((0, y, W, y), fill=tuple(int(a + (b - a) * (1 - y / H)) for a, b in zip(*sky)))
            for k in range(4):
                base, a, b = H * (0.35 + 0.16 * k), r.uniform(0, 6), r.uniform(1.2, 3)
                tone = [(110, 120, 140), (90, 110, 90), (150, 120, 60), (70, 60, 40)][k]
                d.polygon([(0, H)] + [(x, base - H * 0.12 * (math.sin(x / W * b * 3 + a) + 0.4 * math.sin(x / W * b * 9 + a))) for x in range(0, W + 5, 5)] + [(W, H)], fill=tuple(int(v * r.uniform(0.8, 1.15)) for v in tone))
        else:
            d.rectangle((0, 0, W, H), fill=r.choice([(225, 215, 195), (40, 50, 70), (200, 90, 50)]))
            for _ in range(9):
                x, y, a, b = r.uniform(-20, W), r.uniform(-20, H), r.uniform(20, 90), r.uniform(20, 90)
                (d.ellipse if r.random() < 0.5 else d.rectangle)((x, y, x + a, y + b), fill=r.choice([(200, 60, 40), (240, 190, 60), (30, 90, 110), (230, 220, 205), (20, 20, 25), (110, 150, 120)]))
        path = f'{self.work}/art-{self.name}-{len(self.scene.collection.objects)}.png'; im.filter(ImageFilter.GaussianBlur(0.7)).save(path)
        m = self.bpy.data.materials.new('art'); m.use_nodes = True
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = self.bpy.data.images.load(path)
        m.node_tree.links.new(t.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        self.boxes([self.along(wall, s - 0.03, 0.0, z - 0.03, wide + 0.06, 0.03, high + 0.06)], self.paint(frame, 0.4))
        w, _, depth = self.size
        at = {'l': lambda a, b: (0.035, s + a * wide, z + b * high), 'r': lambda a, b: (w - 0.035, s + (1 - a) * wide, z + b * high), 'b': lambda a, b: (s + a * wide, depth - 0.035, z + b * high)}[wall]
        o = self.mesh([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], [(0, 1, 2, 3)], m)
        uv = o.data.uv_layers.new()
        for i, p in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[i].uv = p

    # --- Light
    def lamp(self, x, y, z, watts, colour=(1, 0.78, 0.52), size=0.12):
        l = self.bpy.data.lights.new('l', 'POINT'); l.energy = watts; l.color = colour; l.shadow_soft_size = size
        o = self.bpy.data.objects.new('l', l); o.location = (x, y, z); self.scene.collection.objects.link(o)

    def panel(self, x, y, wide, deep, watts, colour=(1, 0.95, 0.86)):
        """A flat light in the ceiling."""
        _, h, _ = self.size
        self.box(x - wide / 2, y - deep / 2, h - 0.03, wide, deep, 0.025, self.paint(colour, glow=5))
        self.sheet((x, y, h - 0.06), (0, 0, 0), wide, deep, watts, colour)

    def sheet(self, at, turn, wide, high, watts, colour):
        l = self.bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = wide, high, watts, colour
        o = self.bpy.data.objects.new('l', l); o.location, o.rotation_euler = at, turn; o.visible_camera = False; self.scene.collection.objects.link(o)

    def pendant(self, x, y, z, watts=45, shade=(0.03, 0.03, 0.035)):
        """A shade on a flex, with the bulb just showing."""
        _, h, _ = self.size
        n, points, faces = 24, [], []
        for up, wide in ((0, 0.19), (0.1, 0.15), (0.18, 0.05), (0.24, 0.03)):
            points += [(x + math.cos(i / n * 6.2832) * wide, y + math.sin(i / n * 6.2832) * wide, z + up) for i in range(n)]
        for k in range(3): faces += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
        self.mesh(points, faces, self.paint(shade, 0.35))
        self.box(x - 0.006, y - 0.006, z + 0.2, 0.012, 0.012, h - z - 0.2, self.paint((0.02, 0.02, 0.02)))
        self.bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=(x, y, z + 0.04))
        self.bpy.context.object.data.materials.append(self.paint((1, 0.72, 0.4), glow=25))
        self.lamp(x, y, z - 0.03, watts)

    # --- The photograph
    def draw(self, samples=160):
        import numpy as np
        from mathutils import Vector
        bpy, s, (w, h, d) = self.bpy, self.scene, self.size
        # Daylight from the street.
        self.sheet((w / 2, -0.05, h * 0.45), (-math.pi / 2, 0, 0), w, h * 0.8, 70, (0.86, 0.93, 1))
        world = bpy.data.worlds.new('w'); world.use_nodes = True; s.world = world
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.033, 0.036, 1)
        cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36 * BACK / w; cam.clip_start = 0.1
        o = bpy.data.objects.new('c', cam); o.location = (w / 2, -BACK, h / 2); o.rotation_euler = (math.pi / 2, 0, 0); s.collection.objects.link(o); s.camera = o
        s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.sample_clamp_indirect = 4
        s.render.resolution_x, s.render.resolution_y = SIZE, round(SIZE * h / w)
        s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = BRIGHT.get(self.name, 0)
        s.render.filepath = f'{self.work}/{self.name}.png'
        bpy.ops.render.render(write_still=True)
        # How far in each dot is, by looking along the same lines.
        deps, eye, far = bpy.context.evaluated_depsgraph_get(), Vector((w / 2, -BACK, h / 2)), np.zeros((SIZE, SIZE), np.uint8)
        for j in range(SIZE):
            for i in range(SIZE):
                way = Vector(((i + 0.5) / SIZE * w - w / 2, BACK, h / 2 - (j + 0.5) / SIZE * h)).normalized()
                hit, at, *_ = s.ray_cast(deps, eye, way)
                far[j, i] = round(max(0, min(1, (at.y if hit else d) / d)) * 255)
        from PIL import Image
        Image.fromarray(far).save(f'{self.work}/{self.name}-far.png')


# --- The rooms

WOOD, DARK, PALE = (0.3, 0.17, 0.085), (0.09, 0.05, 0.028), (0.55, 0.4, 0.25)

def books(o):
    o.shell(o.paint((0.42, 0.36, 0.27)), o.scan('planks', 2, (0.75, 0.6, 0.5), 0.4))
    wood, tiers = o.paint(WOOD, 0.45), [0.12, 0.45, 0.77, 1.09, 1.41, 1.73, 2.05, 2.37, 2.65]
    for wall, a, b in (('l', 0.7, 5.7), ('r', 0.7, 5.7), ('b', 0.35, 3.85)): o.shelves(wall, a, b, tiers, 0.27, wood)
    for y in (1.3, 3.4):
        o.boxes([(1.45, y, 0.72, 1.3, 1.1, 0.05, None), (1.5, y + 0.05, 0, 0.07, 0.07, 0.72, None), (2.63, y + 0.05, 0, 0.07, 0.07, 0.72, None), (1.5, y + 0.98, 0, 0.07, 0.07, 0.72, None), (2.63, y + 0.98, 0, 0.07, 0.07, 0.72, None)], wood)
        stacks = []
        for i in range(4):
            for j in range(3):
                up = 0
                for _ in range(o.r.randint(1, 8)):
                    t, c = o.r.uniform(0.015, 0.04), o.r.choice(o.SPINES)
                    stacks.append((1.5 + i * 0.31 + o.r.uniform(0, 0.03), y + 0.06 + j * 0.34 + o.r.uniform(0, 0.03), 0.77 + up, 0.2, 0.27, t, c)); up += t
        o.boxes(stacks)
    o.put('GreenChair_01', 3.2, 0.75, turn=-25)
    for x, y in ((1.3, 1.6), (2.9, 1.6), (1.3, 4.1), (2.9, 4.1)): o.pendant(x, y, 2.75, 55, (0.1, 0.16, 0.12))

def cafe(o):
    o.shell(o.paint((0.5, 0.42, 0.3)), o.scan('planks', 2, (0.6, 0.48, 0.4), 0.35), back=o.scan('brick', 2.2, (0.85, 0.75, 0.7)))
    dark, top = o.paint(DARK, 0.4), o.paint(PALE, 0.35)
    # The counter across the back, with cakes and cups on it.
    o.boxes([(1.1, 4.1, 0, 3.0, 0.65, 1.0, None)], dark); o.boxes([(1.02, 4.02, 1.0, 3.12, 0.78, 0.05, None)], top)
    o.boxes([(1.1 + k * 0.3, 4.075, 0.08, 0.26, 0.03, 0.84, None) for k in range(10)], o.paint((0.13, 0.2, 0.17), 0.5))
    o.put('CashRegister_01', 3.4, 4.4, 1.05, 180, 0.75)
    for n, x in (('carrot_cake', 1.4), ('strawberry_chocolate_cake', 1.85), ('carrot_cake', 2.3)): o.put(n, x, 4.3, 1.05)
    for k in range(5): o.put('croissant', 2.6 + (k % 3) * 0.13, 4.2 + (k // 3) * 0.13, 1.06, 30 * k)
    o.shelves('b', 0.9, 3.9, [1.5, 1.95, 2.4], 0.24, top, 1.5, lambda *a: [], False)
    for z in (1.53, 1.98): o.bottles(1.05, 5.85, z, 13, 0.21)
    for x in (1.0, 1.25, 1.5, 1.75, 2.0, 2.3, 2.6, 2.9, 3.2, 3.5): o.put(o.r.choice(['ceramic_vase_01', 'ceramic_vase_02', 'potted_plant_04', 'ceramic_vase_04']), x, 5.86, 2.43, o.r.uniform(0, 360), 0.8)
    for x, y in ((0.95, 1.0), (3.15, 1.25), (0.95, 2.75)):
        o.put('round_wooden_table_01', x, y, size=0.6, turn=20)
        for a in (0, 180): o.put('dining_chair_02', x + 0.62 * math.sin(math.radians(a + 60)), y + 0.62 * math.cos(math.radians(a + 60)), turn=-(a + 60))
        o.put('potted_plant_04', x, y, 0.61, size=0.6)
    for k in range(3): o.put('bar_chair_round_01', 1.7 + k * 0.7, 3.65)
    for s, z, w, h in ((0.9, 1.5, 0.6, 0.8), (1.8, 1.55, 0.8, 0.6), (3.0, 1.5, 0.5, 0.7)): o.art('l', s, z, w, h); o.art('r', s, z, w, h)
    o.put('potted_plant_01', 3.75, 0.5)
    for x, y in ((0.95, 1.0), (3.15, 1.25), (0.95, 2.75), (1.7, 4.3), (2.6, 4.3), (3.5, 4.3)): o.pendant(x, y, 2.25, 42)

LINEN = [(0.62, 0.56, 0.46), (0.05, 0.055, 0.07), (0.4, 0.13, 0.08), (0.08, 0.16, 0.28), (0.7, 0.68, 0.64), (0.25, 0.27, 0.15), (0.55, 0.3, 0.1)]
WAX = [(0.7, 0.16, 0.04), (0.8, 0.5, 0.04), (0.03, 0.22, 0.4), (0.05, 0.32, 0.2), (0.5, 0.05, 0.18), (0.75, 0.7, 0.6), (0.04, 0.04, 0.05)]
def clothes(o, palette=LINEN, walls=(0.66, 0.64, 0.6)):
    o.shell(o.paint(walls), o.scan('concrete', 3, (0.75, 0.74, 0.72), 0.3))
    o.clothes(0.42, 0.9, 1.72, 2.1, 'y', palette); o.clothes(0.42, 3.3, 1.72, 2.2, 'y', palette)
    o.clothes(3.78, 0.9, 1.72, 2.1, 'y', palette); o.clothes(3.78, 3.3, 1.72, 2.2, 'y', palette)
    o.clothes(0.9, 5.65, 1.75, 2.4, 'x', palette)
    o.boxes([(1.35, 2.1, 0.82, 1.5, 0.95, 0.04, None), (1.4, 2.15, 0, 0.05, 0.05, 0.82, None), (2.75, 2.15, 0, 0.05, 0.05, 0.82, None), (1.4, 2.95, 0, 0.05, 0.05, 0.82, None), (2.75, 2.95, 0, 0.05, 0.05, 0.82, None)], o.paint(PALE, 0.4))
    o.folded(1.45, 2.17, 0.86, 1.4, 0.85, palette)
    o.boxes([(1.5, 4.0, 0, 1.2, 0.55, 1.0, None)], o.paint(PALE, 0.4)); o.put('CashRegister_01', 2.3, 4.25, 1.0, 180, 0.7)
    o.put('potted_plant_02', 3.5, 0.5); o.put('ornate_mirror_01', 2.1, 5.95, 2.4, size=1.2)
    for wall in 'lr':
        o.shelves(wall, 0.9, 5.5, [2.05, 2.5], 0.32, o.paint(PALE, 0.4), 2.05, lambda *a: [], False)
    o.folded(0.03, 0.95, 2.08, 0.33, 4.6, palette); o.folded(3.88, 0.95, 2.08, 0.33, 4.6, palette)
    for y in (1.2, 2.9, 4.6): o.panel(2.1, y, 1.2, 0.18, 62)

def fabrics(o): clothes(o, WAX, (0.7, 0.62, 0.45))

def gallery(o):
    o.shell(o.paint((0.74, 0.73, 0.7)), o.scan('concrete', 3, (0.6, 0.59, 0.57), 0.2))
    for wall in 'lr':
        for s, w, h in ((0.7, 1.2, 0.9), (2.3, 0.9, 1.2), (3.6, 1.6, 1.1)): o.art(wall, s, 1.75 - h / 2, w, h)
    o.art('b', 0.9, 1.0, 2.4, 1.5)
    white = o.paint((0.78, 0.77, 0.75))
    for x, y, n, k, h in ((1.2, 1.3, 'marble_bust_01', 1, 1.05), (2.9, 2.2, 'brass_vase_01', 1, 0.8), (1.5, 3.6, 'carved_wooden_elephant', 4, 0.9), (3.0, 4.3, 'ceramic_vase_03', 1.4, 0.95)):
        o.box(x - 0.17, y - 0.17, 0, 0.34, 0.34, h, white); o.put(n, x, y, h, 20, k)
    for x in (0.75, 3.45):
        for y in (0.9, 2.3, 3.7, 5.0): o.lamp(x + (0.35 if x < 2 else -0.35), y, 3.5, 34, (1, 0.9, 0.76), 0.05)
    o.boxes([(0.7, 0.3, 3.55, 0.04, 5.3, 0.04, None), (3.45, 0.3, 3.55, 0.04, 5.3, 0.04, None)], o.paint((0.03, 0.03, 0.03)))

def curios(o):
    o.shell(o.paint((0.36, 0.2, 0.1)), o.scan('planks', 2, (0.7, 0.55, 0.45), 0.45))
    wood, things = o.paint(WOOD, 0.45), ['ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'brass_vase_01', 'carved_wooden_elephant', 'wicker_basket_02', 'marble_bust_01', 'cassette_player', 'Camera_01', 'wicker_basket_01']
    tiers = [0.3, 0.85, 1.4, 1.95, 2.5]
    for wall, a, b in (('l', 0.6, 5.6), ('r', 0.6, 5.6), ('b', 0.4, 3.8)):
        o.shelves(wall, a, b, tiers, 0.34, wood, fill=lambda *a: [])
        for z in tiers[:-1]:
            s = a + 0.2
            while s < b - 0.15:
                n = o.r.choice(things); k = {'carved_wooden_elephant': 3, 'brass_vase_01': 0.65, 'marble_bust_01': 0.85, 'cassette_player': 1.4, 'wicker_basket_01': 0.85, 'Camera_01': 1.3}.get(n, 1)
                x, y = {'l': (0.19, s), 'r': (4.01, s), 'b': (s, 5.81)}[wall]
                o.put(n, x, y, z + (0.2 if n == 'cassette_player' else 0.03), o.r.uniform(-30, 30) + {'l': 90, 'r': -90, 'b': 0}[wall], k); s += o.r.uniform(0.22, 0.4)
    o.put('wooden_table_02', 2.1, 2.2, turn=0, size=1.15); o.put('carved_wooden_elephant', 2.1, 2.1, 0.92, 10, 5); o.put('ceramic_vase_01', 1.7, 2.3, 0.92); o.put('ceramic_vase_04', 2.5, 2.3, 0.92)
    o.put('vintage_suitcase', 2.1, 3.9); o.put('wicker_basket_02', 1.2, 1.1, size=1.6); o.put('wicker_basket_01', 3.0, 1.0, size=1.6)
    for x, y in ((1.4, 1.4), (2.8, 2.6), (1.4, 3.8), (2.8, 5.0)): o.pendant(x, y, 2.7, 60, (0.35, 0.2, 0.06))

def records(o):
    o.shell(o.paint((0.12, 0.14, 0.15)), o.scan('planks', 2, (0.45, 0.38, 0.34), 0.4), o.paint((0.1, 0.1, 0.1)))
    wood, covers = o.paint(PALE, 0.45), []
    # Bins of records down both sides and the middle, each cover leaning on the one behind.
    for x in (0.12, 1.65, 3.18):
        for y in (1.0, 2.35, 3.7):
            o.boxes([(x, y, 0.55, 0.9, 1.15, 0.03, None), (x, y, 0.55, 0.02, 1.15, 0.28, None), (x + 0.88, y, 0.55, 0.02, 1.15, 0.28, None), (x, y, 0.55, 0.9, 0.02, 0.28, None), (x + 0.44, y, 0.55, 0.02, 1.15, 0.28, None), (x + 0.03, y + 0.05, 0, 0.05, 0.05, 0.55, None), (x + 0.82, y + 0.05, 0, 0.05, 0.05, 0.55, None)], wood)
            for i in range(2):
                for j in range(30): covers.append((x + 0.05 + i * 0.44, y + 0.06 + j * 0.035, 0.59, 0.36, 0.008, 0.33 + o.r.uniform(0, 0.04), tuple(o.r.uniform(0.6, 1.3) * v for v in o.r.choice(o.SPINES))))
    o.boxes(covers)
    for wall in 'lr':
        for z in (1.35, 1.78, 2.21):
            for s in range(10): o.art(wall, 0.7 + s * 0.47, z, 0.34, 0.34)
    for x in range(7): o.art('b', 0.5 + x * 0.47, 1.9, 0.34, 0.34)
    o.boxes([(0.7, 5.0, 0, 2.8, 0.5, 1.0, None)], o.paint(DARK, 0.4)); o.put('boombox', 1.2, 5.2, 1.0); o.put('CashRegister_01', 2.9, 5.2, 1.0, 180, 0.7); o.put('Ukulele_01', 2.1, 5.9, 1.2, size=1.4)
    for x, y in ((1.1, 1.5), (3.1, 1.5), (1.1, 3.4), (3.1, 3.4), (2.1, 5.0)): o.pendant(x, y, 2.75, 60, (0.4, 0.08, 0.04))

def grocer(o):
    o.shell(o.paint((0.6, 0.63, 0.55)), o.scan('slabs', 2, (0.95, 0.93, 0.88), 0.35))
    metal, tiers = o.paint((0.62, 0.62, 0.6), 0.4), [0.15, 0.55, 0.92, 1.29, 1.66, 2.03, 2.35]
    for wall, a, b in (('l', 1.9, 5.8), ('r', 0.8, 5.8), ('b', 0.5, 3.7)): o.shelves(wall, a, b, tiers, 0.4, metal, fill=o.groceries)
    o.boxes([(1.75, 2.6, 0.1, 0.7, 2.2, 0.04, None), (1.75, 2.6, 0.5, 0.7, 2.2, 0.04, None), (1.75, 2.6, 0.9, 0.7, 2.2, 0.04, None), (1.75, 2.6, 1.3, 0.7, 2.2, 0.04, None), (2.08, 2.6, 0.1, 0.03, 2.2, 1.24, None)], metal)
    stock = []
    for z in (0.14, 0.54, 0.94):
        for y in range(16): stock.append((1.78 + o.r.uniform(0, 0.03), 2.64 + y * 0.135, z, 0.28, 0.12, o.r.uniform(0.18, 0.33), o.r.choice([(0.7, 0.05, 0.03), (0.8, 0.5, 0.03), (0.05, 0.25, 0.5), (0.1, 0.4, 0.12), (0.8, 0.78, 0.7)])))
        for x in range(5): stock.append((1.77 + x * 0.133, 2.62, z, 0.12, 0.2, o.r.uniform(0.18, 0.3), o.r.choice([(0.7, 0.05, 0.03), (0.8, 0.5, 0.03), (0.05, 0.25, 0.5), (0.1, 0.4, 0.12)])))
    o.boxes(stock)
    # Fruit in crates by the window.
    for k, (n, size) in enumerate((('food_apple_01', 0.09), ('lemon', 0.075), ('food_avocado_01', 0.1), ('sweet_potato', 0.085))):
        x = 0.45 + k * 0.62
        o.box(x - 0.3, 0.75, 0, 0.6, 0.5, 0.5, o.paint(WOOD)); o.put('plastic_crate_02', x, 1.0, 0.5, size=1.1)
        for i in range(5):
            for j in range(4):
                for up in range(3): o.put(n, x - 0.2 + i * 0.095 + o.r.uniform(-0.01, 0.01), 0.84 + j * 0.1, 0.55 + up * size * 0.8 + (0.04 if n in ('lemon', 'sweet_potato') else 0), o.r.uniform(0, 360))
    o.boxes([(0.1, 1.45, 0, 0.7, 0.35, 1.0, None)], o.paint(WOOD)); o.put('CashRegister_01', 0.5, 1.6, 1.0, 180, 0.7)
    for y in (1.2, 3.0, 4.8): o.panel(1.2, y, 0.9, 0.16, 48, (0.93, 0.98, 1)); o.panel(3.0, y, 0.9, 0.16, 48, (0.93, 0.98, 1))

def bar(o):
    o.shell(o.paint((0.1, 0.13, 0.11)), o.scan('planks', 2, (0.5, 0.38, 0.32), 0.3), o.paint((0.07, 0.07, 0.07)), o.scan('brick', 2.2, (0.6, 0.5, 0.46)))
    dark = o.paint(DARK, 0.3)
    o.boxes([(2.75, 1.0, 0, 0.55, 4.2, 1.08, None)], dark); o.boxes([(2.65, 0.92, 1.08, 0.75, 4.36, 0.06, None)], o.paint((0.3, 0.15, 0.06), 0.2))
    for k in range(5): o.put('bar_chair_round_01', 2.35, 1.35 + k * 0.78, turn=10 * k)
    o.shelves('r', 0.9, 5.4, [1.1, 1.5, 1.9, 2.3], 0.22, dark, 1.1, lambda *a: [])
    for z in (1.13, 1.53, 1.93): o.bottles(4.08, 1.05, z, 30, 0.142, 'y')
    for y in (1.1, 2.6, 4.2):
        o.put('round_wooden_table_01', 0.85, y, size=0.6)
        for a in (30, 170): o.put('dining_chair_02', 0.85 + 0.6 * math.sin(math.radians(a)), y + 0.6 * math.cos(math.radians(a)), turn=-a)
        o.put('wine_bottles_01', 0.8, y, 0.61, part=1)
        o.art('l', y - 0.3, 1.5, 0.65, 0.8)
    o.art('b', 0.7, 1.4, 1.4, 1.0)
    for y in (1.3, 2.4, 3.5, 4.6): o.pendant(3.0, y, 2.1, 34, (0.3, 0.12, 0.02))
    for y in (1.1, 2.6, 4.2): o.pendant(0.85, y, 2.05, 26, (0.3, 0.12, 0.02))
    o.sheet((4.0, 3.2, 2.36), (0, 0.5, 0), 0.05, 4.2, 30, (1, 0.6, 0.25))

def lounge(o):
    o.shell(o.paint((0.62, 0.42, 0.2)), o.scan('planks', 2, (0.8, 0.65, 0.52), 0.4), back=o.paint((0.1, 0.24, 0.25)))
    o.box(0.8, 1.2, 0, 2.6, 2.6, 0.012, o.paint((0.45, 0.14, 0.09), 0.95))
    o.put('sofa_03', 2.1, 4.3); o.put('sofa_02', 0.6, 2.4, turn=90); o.put('modern_arm_chair_01', 3.4, 2.2, turn=-80)
    o.put('coffee_table_round_01', 2.0, 2.5, size=0.8); o.put('potted_plant_01', 0.5, 5.2, size=1.3); o.put('potted_plant_02', 3.7, 5.3, size=1.2); o.put('potted_plant_04', 2.0, 2.5, 0.4); o.put('throw_pillows_01', 2.4, 4.15, 0.45)
    o.shelves('r', 3.2, 4.9, [0.9, 1.25, 1.6, 1.95], 0.25, o.paint(WOOD), 0.9)
    for s, w, h in ((0.9, 1.0, 0.7), (2.2, 1.0, 0.7)): o.art('b', s, 1.5, w, h)
    o.art('l', 1.5, 1.4, 1.3, 0.9); o.art('l', 3.2, 1.4, 0.7, 0.9)
    o.put('ceiling_fan', 2.1, 3.0, 3.9)
    for x, y in ((1.0, 1.6), (3.2, 1.6), (1.0, 4.6), (3.2, 4.6)): o.pendant(x, y, 2.5, 52, (0.6, 0.5, 0.35))

def barber(o):
    o.shell(o.paint((0.55, 0.6, 0.6)), o.scan('slabs', 1.6, (0.55, 0.55, 0.56), 0.25), back=o.paint((0.5, 0.09, 0.07)))
    for k in range(3):
        y = 1.3 + k * 1.5
        o.put('BarberShopChair_01', 1.35, y, turn=80); o.put('BarberShopChair_01', 2.95, y, turn=-80)
        for wall, x in (('l', 0.02), ('r', 4.13)):
            o.boxes([(x, y - 0.4, 1.0, 0.05, 0.85, 1.15, None)], o.paint((0.85, 0.87, 0.88), 0.03, 1))
        o.boxes([(0, y - 0.5, 0.85, 0.35, 1.05, 0.05, None), (3.85, y - 0.5, 0.85, 0.35, 1.05, 0.05, None)], o.paint((0.1, 0.1, 0.1), 0.2))
        for x in (0.2, 4.0): o.bottles(x, y - 0.35, 0.9, 4, 0.14, 'y')
    o.put('sofa_02', 2.1, 5.45); o.art('b', 0.8, 1.6, 1.0, 0.8); o.art('b', 2.3, 1.6, 1.1, 0.8); o.put('potted_plant_02', 0.5, 5.5)
    for y in (1.3, 2.8, 4.3): o.panel(2.1, y, 2.2, 0.12, 80, (1, 0.97, 0.92))

def restaurant(o):
    o.shell(o.paint((0.4, 0.12, 0.07)), o.scan('planks', 2, (0.6, 0.45, 0.36), 0.3), back=o.paint((0.5, 0.4, 0.26)))
    cloth = o.paint((0.78, 0.75, 0.68), 0.85)
    for x in (1.0, 3.15):
        for y in (0.95, 2.55, 4.15):
            o.boxes([(x - 0.42, y - 0.42, 0.74, 0.84, 0.84, 0.03, None), (x - 0.42, y - 0.42, 0.5, 0.005, 0.84, 0.25, None), (x + 0.415, y - 0.42, 0.5, 0.005, 0.84, 0.25, None), (x - 0.42, y - 0.42, 0.5, 0.84, 0.005, 0.25, None)], cloth)
            o.box(x - 0.05, y - 0.05, 0, 0.1, 0.1, 0.74, o.paint(DARK))
            for a in (90, 270): o.put('dining_chair_02', x + 0.68 * math.sin(math.radians(a)), y, turn=-a)
            o.put('wine_bottles_01', x + 0.1, y + 0.15, 0.77, part=o.r.randint(0, 3)); o.put('ceramic_vase_02', x - 0.1, y + 0.1, 0.77, size=0.5)
            o.boxes([(x - 0.3, y - 0.13, 0.77, 0.24, 0.24, 0.012, None), (x + 0.08, y - 0.2, 0.77, 0.24, 0.24, 0.012, None)], o.paint((0.8, 0.8, 0.78), 0.15))
    for s in (0.7, 2.2, 3.7): o.art('l', s, 1.4, 0.9, 0.7); o.art('r', s, 1.4, 0.9, 0.7)
    o.put('modern_wooden_cabinet', 2.1, 5.65, size=1.1); o.bottles(1.2, 5.65, 0.75, 9, 0.2); o.art('b', 1.2, 1.5, 1.8, 0.9)
    for x in (1.0, 3.15):
        for y in (0.95, 2.55, 4.15): o.pendant(x, y, 2.0, 36, (0.25, 0.13, 0.04))

# Upstairs

def sitting(o):
    o.shell(o.paint((0.6, 0.55, 0.44)), o.scan('planks', 2, (0.75, 0.6, 0.5), 0.4))
    o.put('sofa_02', 1.6, 3.6); o.put('modern_coffee_table_01', 1.6, 2.3, turn=90, size=0.9); o.put('potted_plant_01', 2.75, 3.9); o.put('GreenChair_01', 0.6, 1.9, turn=60)
    o.shelves('l', 2.4, 4.1, [0.1, 0.45, 0.8, 1.15, 1.5, 1.85, 2.2], 0.27, o.paint(WOOD)); o.art('b', 1.0, 1.5, 1.2, 0.8); o.art('r', 1.6, 1.4, 0.8, 1.0)
    o.pendant(1.6, 2.3, 2.3, 95, (0.7, 0.6, 0.42)); o.lamp(2.8, 3.2, 1.5, 30)

def bedroom(o):
    o.shell(o.paint((0.42, 0.5, 0.52)), o.scan('planks', 2, (0.8, 0.66, 0.55), 0.4))
    o.put('GothicBed_01', 1.6, 3.35); o.put('ClassicNightstand_01', 0.45, 4.1); o.put('ClassicNightstand_01', 2.75, 4.1); o.art('b', 1.1, 1.9, 1.0, 0.7); o.art('l', 1.5, 1.5, 0.7, 0.9)
    o.put('potted_plant_02', 2.8, 1.2); o.pendant(1.6, 2.0, 2.5, 70, (0.75, 0.7, 0.6)); o.lamp(0.45, 4.0, 1.05, 22); o.lamp(2.75, 4.0, 1.05, 22)

def study(o):
    o.shell(o.paint((0.64, 0.63, 0.6)), o.scan('concrete', 3, (0.45, 0.43, 0.42), 0.6))
    o.put('metal_office_desk', 1.6, 2.2); o.put('classic_laptop', 1.4, 2.2, 0.76, 180, 0.75); o.put('desk_lamp_arm_01', 2.3, 2.35, 0.85); o.put('dining_chair_02', 1.5, 3.0); o.put('drawer_cabinet', 2.4, 4.2)
    o.shelves('l', 1.8, 4.2, [0.1, 0.45, 0.8, 1.15, 1.5, 1.85, 2.2], 0.27, o.paint((0.6, 0.6, 0.58))); o.art('b', 0.6, 1.4, 0.9, 1.1); o.put('potted_plant_04', 0.9, 2.2, 0.77, size=1.3)
    for y in (1.3, 3.2): o.panel(1.6, y, 1.1, 0.25, 65, (0.97, 0.98, 1))

def kitchen(o):
    o.shell(o.paint((0.68, 0.58, 0.36)), o.scan('slabs', 1.6, (0.9, 0.86, 0.8), 0.35))
    o.boxes([(0.1, 3.9, 0, 3.0, 0.6, 0.88, None), (0.1, 4.15, 1.5, 3.0, 0.35, 0.75, None)], o.paint((0.2, 0.33, 0.3), 0.45)); o.boxes([(0.1, 3.85, 0.88, 3.0, 0.65, 0.04, None)], o.paint(PALE, 0.35))
    o.boxes([(0.1 + 0.5 * k - 0.004, 3.89, 0.05, 0.008, 0.02, 0.8, None) for k in range(1, 6)] + [(0.1 + 0.5 * k - 0.004, 4.14, 1.52, 0.008, 0.02, 0.7, None) for k in range(1, 6)], o.paint((0.03, 0.05, 0.045)))
    o.bottles(0.4, 4.2, 0.92, 4, 0.14); o.put('potted_plant_04', 2.7, 4.1, 0.92); o.put('ceramic_vase_01', 2.2, 4.15, 0.92); o.put('tea_set_01', 1.5, 4.1, 0.92)
    o.put('wooden_table_02', 1.6, 2.1); o.put('dining_chair_02', 0.95, 2.1, turn=90); o.put('dining_chair_02', 2.25, 2.1, turn=-90); o.put('wicker_basket_01', 1.6, 2.1, 0.8); o.art('l', 1.6, 1.4, 0.8, 0.6)
    o.pendant(1.6, 2.1, 2.1, 80, (0.5, 0.1, 0.05))

SHOPS, HOMES = [books, cafe, clothes, gallery, curios, records, grocer, bar, lounge, barber, fabrics, restaurant], [sitting, bedroom, study, kitchen]
# Stops brighter or darker, so no window outshines the rest.
BRIGHT = {'gallery': -0.7, 'grocer': -0.7, 'study': -0.6, 'barber': -0.2, 'records': 0.5, 'bar': 0.7, 'curios': 0.2, 'restaurant': 0.2}

def sheet(work):
    from PIL import Image
    near, far = Image.new('RGB', (SIZE * 4, SIZE * 4)), Image.new('L', (SIZE * 4, SIZE * 4))
    for k, room in enumerate(SHOPS + HOMES):
        at = (k % 4 * SIZE, k // 4 * SIZE)
        near.paste(Image.open(f'{work}/{room.__name__}.png').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), at); far.paste(Image.open(f'{work}/{room.__name__}-far.png'), at)
    os.makedirs(f'{HERE}/public/fine', exist_ok=True)
    near.save(f'{HERE}/public/fine/rooms.webp', quality=86, method=6); far.save(f'{HERE}/public/fine/rooms-far.webp', quality=92, method=6)
    # Phones show them at half the size. How far things are must not be blended across edges.
    small = (SIZE * 2, SIZE * 2)
    near.resize(small, Image.LANCZOS).save(f'{HERE}/public/looks/phone/rooms.webp', quality=78, method=6); far.resize(small, Image.NEAREST).save(f'{HERE}/public/looks/phone/rooms-far.webp', quality=85, method=6)

if __name__ == '__main__':
    what, work, *names = sys.argv[1:]
    if what == 'fetch': fetch(work)
    elif what == 'sheet': sheet(work)
    else:
        for k, room in enumerate(SHOPS + HOMES):
            if names and room.__name__ not in names: continue
            o = Room(work, room.__name__, SHOP if room in SHOPS else HOME, 40 + k); room(o); o.draw(int(os.environ.get('SAMPLES', 160)))
            print('drew', room.__name__, flush=True)
