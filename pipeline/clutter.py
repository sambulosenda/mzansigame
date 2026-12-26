"""
What stands about in the street on computers: plants, bags, boxes, tables, meters and things screwed to walls.
The models are by Poly Haven (CC0). Here they are thinned out, put together, and their pictures laid on one sheet.

    python3 -m venv v && v/bin/pip install bpy pillow
    v/bin/python pipeline/clutter.py fetch WORK && v/bin/python pipeline/clutter.py make WORK

Writes public/fine/clutter.json (the shapes), clutter.webp (colours) and clutter-shape.webp (bumps and shine).
"""
import base64, json, math, os, re, sys, urllib.request
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ACROSS, CELL, PAD = 5, 408, 6
STEP = 1 / 7000

# name: list of (model, which of its meshes, most triangles, (x, y, z), turn in degrees, size)
ITEMS = {
    'aircon': [('exterior_aircon_unit', 'unit$', 800, (0.5, 0, 0), 0, 1)],
    'bags': [('trashbag', '', 320, (0, 0, 0), 0, 1.15), ('trashbag', '', 320, (0.5, 0.06, 0), 130, 1), ('trashbag', '', 260, (0.22, -0.38, 0), 250, 0.85)],
    'bag': [('trashbag', '', 320, (0, 0, 0), 40, 1.1)],
    'boxes': [('cardboard_box_01', '', 260, (0, 0, 0), 0, 1), ('cardboard_box_01', '', 260, (0.46, 0.05, 0), 70, 0.9), ('cardboard_box_01', '', 260, (0.05, 0.02, 0.34), 24, 0.85)],
    'planter': [('planter_box_02', '', 500, (0, 0, 0), 0, 1), ('calathea_orbifolia_01', '_a$', 900, (-0.38, 0, 0.33), 20, 0.95), ('calathea_orbifolia_01', '_c$', 600, (0.02, 0.02, 0.33), 80, 1.1), ('calathea_orbifolia_01', '_a$', 900, (0.4, 0, 0.33), 200, 0.85)],
    'tree': [('planter_box_03', '', 600, (0, 0, 0), 0, 0.8), ('pachira_aquatica_01', '_d$', 3200, (0, 0, 0.55), 0, 1.05)],
    'pot': [('planter_pot_clay', '', 260, (0, 0, 0), 0, 1.9), ('pachira_aquatica_01', '_c$', 2000, (0, 0, 0.32), 40, 0.9)],
    'fern': [('planter_pot_clay', '', 260, (0, 0, 0), 0, 1.6), ('calathea_orbifolia_01', '_a$', 1000, (0, 0, 0.27), 0, 1.15)],
    'manhole': [('water_manhole_cover', '', 260, (0, 0, 0), 0, 1)],
    'meter': [('utility_box_01', '', 420, (0, 0, 0), 0, 1)],
    'cabinet': [('utility_box_02', '', 520, (0, 0, 0), 0, 1)],
    'board': [('standing_chalkboard_01', '', 500, (0, 0, 0), 0, 0.72)],
    'table': [('outdoor_table_chair_set_01', '', 2000, (0, 0, 0), 0, 1)],
    'chair': [('plastic_monobloc_chair_01', '', 700, (0, 0, 0), 0, 1)],
    'camera': [('security_camera_01', '', 400, (0, 0, 0), 0, 1)],
    'can': [('metal_trash_can', '^metal_trash_can$', 700, (-0.5, 0, 0), 0, 0.95)],
    'lamp': [('industrial_wall_lamp', '', 500, (0, 0, 0), 0, 1)],
    'power': [('power_box_01', 'box$', 300, (0, 0, 0), 0, 1), ('power_box_01', 'door$', 300, (0, 0, 0), 0, 1)],
    'trolley': [('hand_truck', '', 900, (0, 0, 0), 0, 1)],
    'weed': [('weed_plant_02', '_a_', 500, (0, 0, 0), 0, 1.2), ('weed_plant_02', '_b_', 400, (0.22, 0.05, 0), 60, 1.2)],
}
MODELS = sorted({p[0] for parts in ITEMS.values() for p in parts})

def fetch(work):
    get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch'}), timeout=60).read()
    for n in MODELS:
        d = f'{work}/{n}'
        if os.path.exists(f'{d}/ok'): continue
        g = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']['1k']['gltf']
        for u, p in [(g['url'], f'{d}/{n}.gltf')] + [(v['url'], f'{d}/{k}') for k, v in g['include'].items()]:
            os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(get(u))
        open(f'{d}/ok', 'w').close(); print('fetched', n)

def make(work):
    import bpy, numpy as np
    from mathutils import Matrix, Vector
    from PIL import Image
    cells, sheet, shape = {}, Image.new('RGBA', (ACROSS * CELL,) * 2), Image.new('RGB', (ACROSS * CELL,) * 2, (128, 128, 200))
    def cell(model, material):
        """Lays one material's pictures on the sheet and says where."""
        file = json.load(open(f'{work}/{model}/{model}.gltf'))
        m = next(m for m in file['materials'] if m['name'] == re.sub(r'\.\d+$', '', material) or m['name'] == material)
        pbr = m.get('pbrMetallicRoughness', {})
        at = lambda t: f"{work}/{model}/{file['images'][file['textures'][t['index']]['source']]['uri']}" if t else None
        colour, arm, bump = at(pbr.get('baseColorTexture')), at(pbr.get('metallicRoughnessTexture')), at(m.get('normalTexture'))
        key = colour or material
        if key in cells: return cells[key]
        k = len(cells); assert k < ACROSS * ACROSS, 'The sheet is full'
        cells[key] = k
        inner, x, y = CELL - PAD * 2, k % ACROSS * CELL, k // ACROSS * CELL
        base = Image.open(colour).convert('RGBA') if colour else Image.new('RGBA', (inner, inner), (200, 200, 195, 255))
        base = np.asarray(base.resize((inner, inner), Image.LANCZOS)).copy()
        rough = np.full((inner, inner), 150, np.uint8)
        if arm:
            a = np.asarray(Image.open(arm).convert('RGB').resize((inner, inner), Image.LANCZOS)); rough = a[..., 1]
            # Corners where light doesn't reach are darkened for good.
            if m.get('occlusionTexture'): base[..., :3] = (base[..., :3] * (0.35 + 0.65 * a[..., :1] / 255)).astype(np.uint8)
        n = np.asarray(Image.open(bump).convert('RGB').resize((inner, inner), Image.LANCZOS)) if bump else np.full((inner, inner, 3), 128, np.uint8)
        if (base[..., 3] < 250).any():
            # Round the edge of a leaf the background would show as a rim, so spread the leaf's own colour under it.
            solid = base[..., 3] > 128; mean = base[solid][:, :3].mean(0)
            base[~solid, :3] = mean
        pad = lambda a: np.pad(a, ((PAD, PAD), (PAD, PAD)) + ((0, 0),) * (a.ndim - 2), 'edge')
        sheet.paste(Image.fromarray(pad(base)), (x, y)); shape.paste(Image.fromarray(pad(np.dstack([n[..., 0], n[..., 1], rough]))), (x, y))
        return k
    out, blob = {}, bytearray()
    for name, parts in ITEMS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        P, N, U, I = [], [], [], []
        for model, which, most, at, turn, size in parts:
            had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{work}/{model}/{model}.gltf')
            new = [o for o in bpy.data.objects if o not in had and o.type == 'MESH' and re.search(which, re.sub(r'\.\d+$', '', o.name))]
            assert new, (model, which)
            whole = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in new)
            # Something picked out of a row of several stands in the middle.
            home = Vector((new[0].location.x, new[0].location.y, 0)) if which and name not in ('aircon', 'can', 'power') else Vector((-at[0], 0, 0)) if name in ('aircon', 'can') else Vector()
            place = Matrix.Translation(Vector((0, at[1], at[2])) if name in ('aircon', 'can') else Vector(at)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4) @ Matrix.Translation(-home)
            for o in new:
                mod = o.modifiers.new('thin', 'DECIMATE'); mod.ratio = min(1, most / whole)
                g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); g.calc_loop_triangles()
                m = place @ o.matrix_world; turnN = m.to_3x3().inverted().transposed(); uv = g.uv_layers.active.data; seen = {}
                for t in g.loop_triangles:
                    slot = cell(model, o.material_slots[t.material_index].material.name)
                    mid = np.mean([uv[l].uv[:] for l in t.loops], 0); base = np.floor(mid)
                    for l in t.loops:
                        v, n = g.loops[l].vertex_index, (turnN @ g.corner_normals[l].vector).normalized()
                        u = np.clip(np.array(uv[l].uv[:]) - base, 0, 1)
                        key = (v, slot, *np.round(u, 3), *(round(c, 1) for c in n))
                        if key not in seen:
                            p = m @ g.vertices[v].co; seen[key] = len(P)
                            # From Blender's axes to the game's: up is y.
                            P.append((p.x, p.z, -p.y)); N.append((n.x, n.z, -n.y))
                            U.append(((slot % ACROSS + (PAD + u[0] * (CELL - PAD * 2)) / CELL) / ACROSS, (slot // ACROSS + (PAD + (1 - u[1]) * (CELL - PAD * 2)) / CELL) / ACROSS))
                        I.append(seen[key])
        P = np.array(P); assert len(P) < 65536
        out[name] = {'count': len(P), 'corners': len(I), 'from': len(blob), 'low': [round(float(v), 3) for v in P.min(0)], 'high': [round(float(v), 3) for v in P.max(0)]}
        blob += np.round(P / STEP).astype('<i2').tobytes() + np.round(np.array(U) * 65535).astype('<u2').tobytes() + np.array(I, '<u2').tobytes() + np.round(np.array(N) * 127).astype('i1').tobytes()
        blob += b'\0' * (-len(blob) % 4)
        print(name, len(I) // 3, 'triangles', out[name]['low'], out[name]['high'], flush=True)
    d = f'{HERE}/public/fine'; os.makedirs(d, exist_ok=True)
    json.dump({'items': out, 'data': base64.b64encode(blob).decode()}, open(f'{d}/clutter.json', 'w'), separators=(',', ':'))
    sheet.save(f'{d}/clutter.webp', quality=84, method=6); shape.save(f'{d}/clutter-shape.webp', quality=84, method=6)
    print(len(cells), 'pictures', len(blob) // 1024, 'KB')

if __name__ == '__main__': {'fetch': fetch, 'make': make}[sys.argv[1]](sys.argv[2])
