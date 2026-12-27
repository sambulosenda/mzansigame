"""
The hatchback and the sedan computers show. Both models are by Antonis_zks on Sketchfab (CC BY 4.0), fetched from the Objaverse
collection. Here they are fitted to the game's axles and height, thinned out, and their materials turned into the game's own.
Badges are left off, and so are the wheels, which the game draws itself so they can turn.

    python3 -m venv v && v/bin/pip install bpy scipy
    v/bin/python pipeline/cars.py fetch WORK && v/bin/python pipeline/cars.py make WORK

Writes public/fine/cars.json. `src/fine/models.ts` reads it.
"""
import base64, gzip, json, math, os, sys, urllib.request
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FROM = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'
STEP = 1 / 10000
# What a part is made of. The game's side of this list is KINDS in src/fine/models.ts.
PAINT, GLASS, TRIM, GRILLE, CHROME, LIGHT, RED, PLATE = range(8)

# The model's number, where its axles are and the game's, how high it should stand, its half width without mirrors, and what each material is: (kind, triangles near, triangles far).
CARS = {
    'hatch': dict(id='4a169a5dec9f4407a47aa9b74f6bf5e4', axles=(-1.17, 0.65), to=(1.22, -1.18), high=1.42, half=0.6, parts={
        '023': (PAINT, 7000, 800), '048': (TRIM, 900, 0), '040': (GLASS, 700, 130), '027': (TRIM, 700, 0), '024': (CHROME, 260, 0), '025': (GRILLE, 700, 40), '026': (GRILLE, 160, 14),
        '049': (GRILLE, 160, 14), '045': (LIGHT, 500, 30), '046': (LIGHT, 120, 0), '039': (RED, 420, 30), '043': (LIGHT, 0, 0), '050': (RED, 60, 0), '051': (GRILLE, 160, 14), '053': (PLATE, 12, 12), '054': (PLATE, 12, 12)}),
    'sedan': dict(id='95f32d0d23bf4db48b1b28843385685f', axles=(-3.26, 1.905), to=(1.22, -1.35), high=1.37, half=1.62, parts={
        '018': (PAINT, 7000, 800), '020': (TRIM, 900, 0), '019': (GLASS, 700, 130), '038': (GRILLE, 700, 30), '022': (TRIM, 420, 24), '021': (TRIM, 300, 0), '060': (GRILLE, 420, 20), '059': (GRILLE, 260, 20),
        '062': (CHROME, 420, 30), '063': (LIGHT, 52, 0), '064': (TRIM, 100, 0), '066': (LIGHT, 16, 0), '057': (RED, 420, 30), 'material_0': (TRIM, 260, 0), '052': (TRIM, 100, 0), '056': (TRIM, 700, 40), '058': (GRILLE, 260, 20),
        '073': (CHROME, 260, 0), '071': (PLATE, 12, 12), '072': (PLATE, 12, 12)}),
}

def fetch(work):
    get = lambda p: urllib.request.urlopen(urllib.request.Request(FROM + p, headers={'User-Agent': 'asset-fetch'}), timeout=90).read()
    paths = json.loads(gzip.decompress(get('object-paths.json.gz'))); os.makedirs(work, exist_ok=True)
    for name, c in CARS.items(): open(f"{work}/{c['id']}.glb", 'wb').write(get(paths[c['id']])); print('fetched', name)

def make(work):
    import bpy, bmesh, numpy as np
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    out, blob = {}, bytearray(); MIDDLE = Vector((-0.1, 0.75, 0))
    for name, car in CARS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f"{work}/{car['id']}.glb")
        (a0, a1), (b0, b1) = car['axles'], car['to']; along = (b1 - b0) / (a1 - a0)
        by = {}
        for o in [o for o in bpy.data.objects if o.type == 'MESH']:
            key = o.data.materials[0].name.replace('Material.', '').split('.')[0]
            if key in car['parts']: by.setdefault(key, []).append(o)
        assert set(by) == set(car['parts']), (name, set(car['parts']) - set(by))
        top = max((o.matrix_world @ v.co).z for key in by for o in by[key] for v in o.data.vertices)
        lift = (car['high'] - top * abs(along)) / top ** 2
        def fit(p):
            # The front looks along -x in the model and +x in the game. The roof is raised more than the sills, so the wheels still fit their arches.
            return (b0 + (p.x - a0) * along, p.z * abs(along) + lift * p.z ** 2, p.y * 0.855 / car['half'])
        every, joined = [], []
        for o in (o for l in by.values() for o in l):
            o.data.calc_loop_triangles(); n = len(every); every += [Vector(fit(o.matrix_world @ v.co)) for v in o.data.vertices]; joined += [tuple(n + i for i in t.vertices) for t in o.data.loop_triangles]
        whole_car = BVHTree.FromPolygons(every, joined)
        for lod in (0, 1):
            P, N, K, I = [], [], [], []
            for key, (kind, *most) in car['parts'].items():
                if not most[lod]: continue
                for o in by[key]:
                    me = o.data; me.calc_loop_triangles()
                    pts = [Vector(fit(o.matrix_world @ v.co)) for v in me.vertices]; tris = [tuple(t.vertices) for t in me.loop_triangles]
                    # The models show both sides of everything and the game only the front. What can be seen only from behind is turned, and a pane behind another is left out.
                    kept = []
                    for t in tris:
                        a, b, c = (pts[i] for i in t); mid = (a + b + c) / 3; n = (b - a).cross(c - a)
                        if n.length == 0: continue
                        n.normalize(); free = [whole_car.ray_cast(mid + n * k * 1e-3, n * k)[0] is None for k in (1, -1)]
                        if free == [False, True] or (free[0] == free[1] or kind in (GLASS, RED)) and n.dot(mid - MIDDLE) < 0: t = t[::-1]; n = -n
                        if kind != GLASS or whole_car.ray_cast(mid + n * 1e-3, n, 0.04)[0] is None: kept.append(t)
                    tris = kept
                    g = bpy.data.meshes.new('part'); g.from_pydata([p[:] for p in pts], [], tris); q = bpy.data.objects.new('part', g); bpy.context.scene.collection.objects.link(q)
                    # From far away the bars of a grille are one dark patch.
                    if lod and kind == GRILLE:
                        b = bmesh.new(); b.from_mesh(g); hull = bmesh.ops.convex_hull(b, input=b.verts)
                        bmesh.ops.delete(b, geom=[e for e in set(hull['geom_interior'] + hull['geom_unused'])], context='VERTS'); b.to_mesh(g); b.free()
                    w = q.modifiers.new('weld', 'WELD'); w.merge_threshold = 2e-4 if lod == 0 else 0.006
                    whole = q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); whole.calc_loop_triangles()
                    # The true shape says which way every point of the thin one faces, so reflections stay as smooth as the model's.
                    nrm = [t.normal.copy() for t in whole.loop_triangles]; vn = [v.normal.copy() for v in whole.vertices]; idx = [tuple(t.vertices) for t in whole.loop_triangles]; vs = [v.co.copy() for v in whole.vertices]
                    tree = BVHTree.FromPolygons(vs, idx)
                    from mathutils.interpolate import poly_3d_calc
                    def faces(at, flat):
                        spot, _, f, _ = tree.find_nearest(at)
                        n = sum((vn[i] * k for i, k in zip(idx[f], poly_3d_calc([vs[i] for i in idx[f]], spot))), Vector())
                        # Across a sharp edge the point's own side counts.
                        return n.normalized() if n.length > 1e-6 and n.normalized().dot(nrm[f]) > 0.75 else nrm[f]
                    # A panel with too many loose edges to thin is stitched up more coarsely until it fits.
                    n0 = len(idx); d = q.modifiers.new('thin', 'DECIMATE'); d.ratio = min(1, most[lod] / n0); d.use_symmetry = lod == 0; d.symmetry_axis = 'Z'
                    while True:
                        thin = q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); thin.calc_loop_triangles(); left = len(thin.loop_triangles)
                        if not lod or left < most[lod] * 1.3 + 12 or w.merge_threshold > 0.05: break
                        w.merge_threshold *= 1.5; d.ratio = min(1, most[lod] / max(1, left / d.ratio if d.ratio == 1 else n0))
                    lo, hi = [Vector(min(v[k] for v in vs) for k in range(3)), Vector(max(v[k] for v in vs) for k in range(3))]; seen = {}
                    for t in thin.loop_triangles:
                        co = [thin.vertices[i].co for i in t.vertices]; mid = (co[0] + co[1] + co[2]) / 3
                        # Lamp bowls fold over themselves, so they get both sides.
                        for side in ((1, -1) if kind == LIGHT else (1,)):
                            for i, c in list(zip(t.vertices, co))[::side]:
                                n = faces(c.lerp(mid, 0.12), t.normal)
                                if kind == LIGHT and n.dot(t.normal) * side < 0: n = -n
                                k = (i, side if kind == LIGHT else 0, *(round(v, 1) for v in n))
                                if k not in seen: seen[k] = len(P); P.append([min(max(c[a], lo[a]), hi[a]) for a in range(3)]); N.append(n[:]); K.append(kind)
                                I.append(seen[k])
                    bpy.data.objects.remove(q)
            core = len(P)
            # Thinning opens seams between panels. A dark body just inside shows through them, not the street behind.
            ends = [min(p.x for p in every) + 0.05, max(p.x for p in every) - 0.05]; first = core; ROWS, ROUND = 20, 14
            for i in range(ROWS):
                x = ends[0] + (ends[1] - ends[0]) * i / (ROWS - 1); centre = Vector((x, 0.55, 0))
                for j in range(ROUND):
                    way = Vector((0, math.sin(math.tau * j / ROUND), math.cos(math.tau * j / ROUND))); hit = whole_car.ray_cast(centre + way * 3, -way, 3)[0]
                    far = max(0.02, (hit - centre).length - 0.035) if hit else 0.3
                    if way.y < 0.1: far = min(far, 0.3 / max(0.3, -way.y), 0.55)
                    P.append((centre + way * far)[:]); N.append(way[:]); K.append(GRILLE)
                if i: I += [k for j in range(ROUND) for a, b, c, d in [(first + (i - 1) * ROUND + j, first + (i - 1) * ROUND + (j + 1) % ROUND, first + i * ROUND + j, first + i * ROUND + (j + 1) % ROUND)] for k in (a, c, b, b, c, d)]
            for i in (0, ROWS - 1): I += [k for j in range(1, ROUND - 1) for k in ((first + i * ROUND, first + i * ROUND + j + 1, first + i * ROUND + j) if i else (first, first + j, first + j + 1))]
            P, N, K, I = np.array(P), np.array(N), np.array(K), np.array(I).reshape(-1, 3)
            print('  ', {k: sum(1 for t in I if K[t[0]] == k) for k in set(K.tolist())}); assert len(P) < 65536
            # Faces are listed so that each looks the way its corners do.
            real = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); back = ((real * N[I].sum(1)).sum(1) < 0) & (K[I[:, 0]] != LIGHT) & (I[:, 0] < core); I[back] = I[back][:, ::-1]
            print(name, lod, len(I), 'triangles', len(P), 'points', back.sum(), 'turned', P.min(0).round(2), P.max(0).round(2), flush=True)
            out[f'{name}-{lod}'] = {'count': len(P), 'corners': I.size, 'from': len(blob)}
            blob += np.round(P / STEP).astype('<i2').tobytes() + I.astype('<u2').tobytes() + np.round(N * 127).astype('i1').tobytes() + K.astype('u1').tobytes(); blob += b'\0' * (-len(blob) % 4)
    json.dump({'items': out, 'data': base64.b64encode(blob).decode()}, open(f'{HERE}/public/fine/cars.json', 'w'), separators=(',', ':'))
    print(len(blob) // 1024, 'KB')

if __name__ == '__main__': {'fetch': fetch, 'make': make}[sys.argv[1]](sys.argv[2])
